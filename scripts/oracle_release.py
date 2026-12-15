"""Read Oracle's GAAP expense rows and fiscal offering matrix from the 8-K."""
from datetime import date
import re

from official_financials import _extract_html_tables


COSTS = {"Cloud and software": "云及软件成本", "Hardware": "硬件成本", "Services": "服务成本"}
OPEX = {"Sales and marketing": "销售及营销", "Research and development": "研发",
        "General and administrative": "一般及行政", "Amortization of intangible assets": "无形资产摊销",
        "Restructuring and other": "重组及其他"}
SEGMENTS = ("Cloud", "Hardware", "Software", "Services")
NAMES_ZH = {"Cloud": "云业务", "Software": "软件", "Hardware": "硬件", "Services": "服务",
            "Cloud infrastructure": "云基础设施", "Cloud applications": "云应用",
            "Software license": "软件许可", "Software support": "软件支持"}
DETAILS = {"Software support": "Software", "Software license": "Software",
           "Cloud applications": "Cloud", "Cloud infrastructure": "Cloud"}


def amounts(row):
    # Ignore currency markers and percentage columns. All values are USD millions.
    return [int(cell.replace(",", "")) for cell in row[1:] if re.fullmatch(r"[0-9,]*[0-9]", cell)]


def enrich_oracle_release(entry, html):
    if not entry.get("periodEnd") or entry.get("statementCurrency") != "USD":
        return
    end = date.fromisoformat(entry["periodEnd"])
    fq = {8: 1, 11: 2, 2: 3, 5: 4}.get(end.month)
    if not fq or not entry.get("revenueBn") or entry.get("operatingIncomeBn") is None:
        return
    fy = end.year + int(end.month >= 8)
    revenue = round(entry["revenueBn"] * 1000)
    operating = round(entry["operatingIncomeBn"] * 1000)
    tables = _extract_html_tables(html)

    def item(name, amount, **kwargs):
        return dict(name=name, memberKey=name.lower().replace(" ", ""), valueBn=amount / 1000,
                    sourceUrl=entry["statementSourceUrl"], filingDate=entry["statementFilingDate"],
                    sourceForm="QuarterlyResultsRelease", **kwargs)

    for rows in tables:
        if len(rows) < 3 or rows[0][0] != f"Three Months Ended {end:%B} {end.day}," or rows[1][0] != str(end.year):
            continue
        # Hardware and Services appear in both sections. Only take the costs
        # between OPERATING EXPENSES and Total operating expenses.
        labels = [row[0].lower().rstrip(":") for row in rows]
        if "operating expenses" not in labels or "total operating expenses" not in labels:
            continue
        start, stop = labels.index("operating expenses"), labels.index("total operating expenses")
        values = {r[0]: numbers[0] for r in rows[start+1:stop] if (numbers := amounts(r))}
        if set(values) != COSTS.keys() | OPEX.keys() or sum(values.values()) != revenue - operating:
            continue
        if amounts(rows[stop])[:1] != [revenue - operating]:
            continue
        if "net income" in labels:
            income = amounts(rows[labels.index("net income")])
            if len(income) == 2 and income[1] and income[0] == round(entry["netIncomeBn"] * 1000):
                entry["netIncomeYoyPct"] = round(100 * (income[0] / income[1] - 1), 3)
        cost = sum(values[name] for name in COSTS)
        entry.update(costOfRevenueBn=cost/1000, grossProfitBn=(revenue-cost)/1000,
                     grossMarginPct=round(100*(revenue-cost)/revenue, 3),
                     operatingExpensesBn=(revenue-cost-operating)/1000,
                     otherOpexBn=(values["Amortization of intangible assets"] + values["Restructuring and other"])/1000,
                     officialCostBreakdown=[item(k, values[k], nameZh=v) for k, v in COSTS.items()],
                     officialOpexBreakdown=[item(k, values[k], nameZh=v) for k, v in OPEX.items()])
        break

    for rows in tables:
        if len(rows) < 3 or rows[0] != [f"Fiscal {fy-1}", f"Fiscal {fy}"]:
            continue
        if [v.upper() for v in rows[1]] != ["Q1", "Q2", "Q3", "Q4", "TOTAL"] * 2:
            continue
        # Unreported future quarters are blank. The final cell is YTD.
        matrix = {row[0]: nums for row in rows[2:] if len(nums := amounts(row)) == 6 + fq}
        if not set((*SEGMENTS, *DETAILS, "Total revenues")) <= matrix.keys():
            continue
        current = {name: nums[4+fq] for name, nums in matrix.items()}
        if current["Total revenues"] != revenue or sum(current[k] for k in SEGMENTS) != revenue:
            continue
        if any(sum(current[k] for k, p in DETAILS.items() if p == parent) != current[parent]
               for parent in set(DETAILS.values())):
            continue

        def offering(name, **kwargs):
            nums = matrix[name]
            value, prior, previous = current[name], nums[fq-1], nums[3+fq if fq > 1 else 3]
            prior_total = matrix["Total revenues"][fq-1]
            mix = 100 * value / revenue
            return item(name, value, nameZh=NAMES_ZH[name], mixPct=round(mix, 3),
                        yoyPct=round(100*(value/prior-1), 3) if prior else None,
                        qoqPct=round(100*(value/previous-1), 3) if previous else None,
                        mixYoyDeltaPp=round(mix-100*prior/prior_total, 3) if prior_total else None, **kwargs)

        entry.update(fiscalYear=str(fy), fiscalQuarter=f"Q{fq}", fiscalLabel=f"FY{fy} Q{fq}",
                     statementFiscalPeriodSource="official-heading", officialRevenueStyle="oracle-revenue-bridge",
                     officialRevenueSegments=[offering(k) for k in SEGMENTS],
                     officialRevenueDetailGroups=[offering(k, targetName=p) for k, p in DETAILS.items()])
        break
