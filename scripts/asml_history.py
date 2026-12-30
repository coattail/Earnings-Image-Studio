"""Restore ASML statements displaced by assigning its 52-week dates to calendar quarters."""
from __future__ import annotations

from copy import deepcopy

try:
    from scripts.margin_metrics import MARGIN_FIELDS, complete_margin_metrics
    from scripts.revenue_growth import enrich_growth_rows
except ModuleNotFoundError:
    from margin_metrics import MARGIN_FIELDS, complete_margin_metrics
    from revenue_growth import enrich_growth_rows


# ASML Form 6-K, Exhibit 99.3, US GAAP statements of operations, current
# THREE-month column. The cash-flow and YTD columns are not interchangeable.
# End date, filing date, SEC accession suffix, filing-date EUR/USD (Frankfurter
# FX cache), then EUR millions: systems, service, cost of sales, R&D, SG&A,
# other operating income, interest & other (signed), tax, post-tax equity income.
_STATEMENTS = {
    "2021Q1": ("2021-04-04", "2021-04-21", "21000012", 1.2007, 3128.8, 1235.1, 2011.5,  623.4,  168.4,    0.0,  -12.1,  230.3,   13.2),
    "2021Q2": ("2021-07-04", "2021-07-21", "21000016", 1.1772, 2949.6, 1070.6, 1975.6,  633.8,  171.8,    0.0,   -9.8,  204.2,   13.2),
    "2021Q3": ("2021-10-03", "2021-10-20", "21000019", 1.1623, 4111.1, 1130.2, 2529.9,  609.2,  182.9,    0.0,  -10.5,  270.9,  102.3),
    "2021Q4": ("2021-12-31", "2022-01-19", "22000004", 1.1345, 3463.2, 1522.4, 2285.0,  680.6,  202.5,  213.7,  -12.2,  316.0,   70.4),
    "2022Q1": ("2022-04-03", "2022-04-20", "22000016", 1.0830, 2287.2, 1247.2, 1803.4,  738.7,  207.7,    0.0,  -15.6,  114.4,   40.7),
    "2022Q2": ("2022-07-03", "2022-07-20", "22000019", 1.0199, 4140.5, 1290.0, 2766.0,  789.1,  222.0,    0.0,  -10.8,  246.2,   14.5),
    "2022Q3": ("2022-10-02", "2022-10-19", "22000022", 0.9778, 4254.7, 1523.6, 2784.6,  819.4,  235.8,    0.0,  -15.1,  252.0,   30.1),
    "2022Q4": ("2022-12-31", "2023-01-25", "23000003", 1.0878, 4747.9, 1682.3, 3119.3,  906.3,  280.4,    0.0,   -3.1,  357.3,   52.7),
    "2023Q1": ("2023-04-02", "2023-04-19", "23000019", 1.0933, 5341.8, 1404.4, 3333.0,  947.9,  260.3,    0.0,   12.2,  302.6,   41.2),
    "2023Q2": ("2023-07-02", "2023-07-19", "23000026", 1.1222, 5606.1, 1296.2, 3358.3,  999.9,  281.1,    0.0,   16.7,  403.9,   65.9),
    "2023Q3": ("2023-10-01", "2023-10-18", "23000029", 1.0565, 5308.2, 1364.8, 3211.4,  991.4,  287.8,    0.0,    7.1,  343.7,   47.6),
    "2023Q4": ("2023-12-31", "2024-01-24", "24000003", 1.0905, 5682.5, 1554.5, 3519.7, 1041.3,  284.1,    0.0,    5.2,  385.6,   36.6),
}


def _statement(quarter, entry):
    end, filed, accession, rate, systems, service, cost, rnd, sgna, other, interest, tax, equity = _STATEMENTS[quarter]
    folder = f"https://www.sec.gov/Archives/edgar/data/937966/0000937966{accession}/"
    url = folder + "financialstatementsusgaapq.htm"
    source = entry.get("statementSourceUrl") or ""
    # Do not replace a later amendment, unrelated manual override or restatement.
    if not (source.startswith(folder) or source.startswith("https://stockanalysis.com/stocks/asml/")):
        return False
    if entry.get("statementCurrency") not in (None, "EUR"):
        return False

    def bn(millions):
        return round(millions / 1000, 4)

    revenue = systems + service
    gross = revenue - cost
    expenses = rnd + sgna - other
    operating = gross - expenses
    pretax = operating + interest
    # ASML presents equity-method income below income taxes.
    amounts = {
        "revenueBn": bn(revenue), "costOfRevenueBn": bn(cost), "grossProfitBn": bn(gross),
        "rndBn": bn(rnd), "sgnaBn": bn(sgna), "operatingExpensesBn": bn(expenses),
        "operatingIncomeBn": bn(operating), "nonOperatingBn": bn(interest),
        "pretaxIncomeBn": bn(pretax), "taxBn": bn(tax), "equityMethodIncomeBn": bn(equity),
        "netIncomeBn": bn(pretax - tax + equity),
    }
    if other:
        amounts["otherOperatingIncomeBn"] = bn(other)
        entry["statementPresentationNote"] = "营业费用按研发、销售及管理费用减去其他营业收益后的净额列示。"
    entry.update(amounts)
    entry.update(calendarQuarter=quarter, fiscalYear=quarter[:4], fiscalQuarter=quarter[4:],
                 fiscalLabel=f"FY{quarter[:4]} {quarter[4:]}", periodEnd=end,
                 statementFilingDate=filed, statementSourceUrl=url, statementSource="official-earnings-release",
                 statementCurrency="EUR", statementValueMode="reported", statementSpanQuarters=1,
                 accountingStandard="US GAAP", displayCurrency="USD", displayScaleFactor=rate,
                 otherOpexBn=None, effectiveTaxRatePct=round(100 * tax / pretax, 6))
    entry["officialRevenueSegments"] = [
        {"memberKey": key, "name": label, "valueBn": bn(amount), "sourceUrl": url,
         "sourceForm": "6-K", "filingDate": filed}
        for key, label, amount in (("netsystemsales", "Net system sales", systems),
                                   ("installedbasemanagement", "Installed base management", service))
    ]
    entry["positiveAdjustments"], entry["belowOperatingItems"] = [], []
    for name, zh, value, basis in (
        ("Equity method income", "权益法投资收益", equity, "posttax"),
        ("Interest and other, net", "利息及其他净额", interest, "pretax"),
        ("Tax", "税项", -tax, "tax"),
    ):
        entry["positiveAdjustments" if value > 0 else "belowOperatingItems"].append({
            "name": name, "nameZh": zh, "valueBn": bn(abs(value)), "sourceUrl": url, "taxBasis": basis,
            "preserveForFlowConservation": True,
            "valueFormat": "positive-plus-precise" if value > 0 else "negative-parentheses-precise",
        })
    # Old parser scores and dates refer to the displaced statement.
    for key in ("parserFinancialFieldSources", "parserFinancialCandidateCounts", "parserFinancialValidation",
                "extractionDiagnostics", "statementMeta", "statementPeriodStart"):
        entry.pop(key, None)
    provenance = {"adapterId": "official_financials", "label": "ASML 6-K Exhibit 99.3", "sourceUrl": url}
    entry["fieldSources"] = {key: dict(provenance) for key in (*amounts, "officialRevenueSegments")}
    entry["fieldSources"]["displayScaleFactor"] = {
        "adapterId": "frankfurter", "label": f"EUR/USD · {filed}",
        "sourceUrl": f"https://api.frankfurter.app/{filed}?from=EUR&to=USD",
    }
    return True


def repair_asml_history(payload: dict) -> dict:
    """Repair existing periods only, including comparisons against corrected values."""
    if payload.get("id") != "asml":
        return payload
    financials = payload.get("financials") or {}
    history = (payload.get("officialRevenueStructureHistory") or {}).get("quarters") or {}
    fixed = {q for q in _STATEMENTS if isinstance(financials.get(q), dict) and _statement(q, financials[q])}
    if not fixed:
        return payload

    affected = set()
    for q, entry in financials.items():
        prior_year = f"{int(q[:4]) - 1}{q[4:]}"
        previous = f"{int(q[:4]) - 1}Q4" if q.endswith("Q1") else f"{q[:4]}Q{int(q[-1]) - 1}"
        if not fixed.intersection((q, previous, prior_year)):
            continue
        affected.add(q)
        if q in fixed:
            for margin, _, _ in MARGIN_FIELDS:
                entry[margin] = None
        if q in fixed or prior_year in fixed:
            for _, _, delta in MARGIN_FIELDS:
                entry[delta] = None
            net = entry.get("netIncomeBn")
            comparison = financials.get(prior_year, {}).get("netIncomeBn")
            entry["netIncomeYoyPct"] = round((net / comparison - 1) * 100, 3) if comparison and net is not None else None
        # Detailed technology amounts come from the presentation, unchanged.
        # Recompute their shares only, since the statement total has changed.
        for field in ("officialRevenueSegments", "officialRevenueDetailGroups"):
            for row in entry.get(field) or []:
                if q in fixed:
                    row["mixPct"] = None
                if q in fixed or prior_year in fixed:
                    row["mixYoyDeltaPp"] = None
        for baseline, metric, growth in ((previous, "qoqPct", "revenueQoqPct"),
                                         (prior_year, "yoyPct", "revenueYoyPct")):
            if q not in fixed and baseline not in fixed:
                continue
            prior = financials.get(baseline) or {}
            revenue, comparison = entry.get("revenueBn"), prior.get("revenueBn")
            entry[growth] = round((revenue / comparison - 1) * 100, 3) if comparison and revenue else None
            for row in entry.get("officialRevenueSegments") or []:
                row[metric] = None

    complete_margin_metrics(financials, quarters=sorted(affected))
    # Keep the unmodified quarters read-only when calculating historical growth.
    comparable = {q: e if q in affected else deepcopy(e) for q, e in financials.items()}
    for field in ("officialRevenueSegments", "officialRevenueDetailGroups"):
        enrich_growth_rows(comparable, field)
    for q in sorted(affected):
        entry = financials[q]
        if q in history and entry.get("officialRevenueSegments"):
            history[q]["segments"] = deepcopy(entry["officialRevenueSegments"])
            if q in fixed:
                history[q]["sourceUrl"] = entry["statementSourceUrl"]
        if q in fixed:
            extraction = payload.get("unifiedExtraction") or {}
            if q in extraction.get("provenance", {}):
                extraction["provenance"][q].update(deepcopy(entry["fieldSources"]))
            extraction.get("diagnostics", {}).pop(q, None)
    return payload
