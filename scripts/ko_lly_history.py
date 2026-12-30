"""Rebuild two overlapping histories from the issuers' disaggregation tables.

All source amounts below are USD millions. A year-end filing is *not* a
fourth-quarter observation: use its annual column less the nine-month column
from the same year's September 10-Q. Retain both sources for each difference.
"""
from __future__ import annotations

from copy import deepcopy

try:
    from .revenue_growth import enrich_growth_rows
except ImportError:
    from revenue_growth import enrich_growth_rows


_SEC = "https://www.sec.gov/Archives/edgar/data/"

# Coca-Cola, Operating Segments. Total net operating revenues in column order:
# EMEA, Latin America, North America, Asia Pacific, Global Ventures (zero when
# not a separate segment), Bottling Investments, Corporate, eliminations, total.
# The 2019 Q1 comparative includes CCBA, consistent with the 2019 10-K.
_KO = {
    "2018Q1": ("2018-05-01", "000002134418000023/a2018033010-q.htm",
               (1841, 998, 2680, 1218, 0, 1051, 18, -180, 7626)),
    "2018Q2": ("2018-07-26", "000002134418000032/a2018062910-q.htm",
               (2170, 1031, 3117, 1517, 0, 1235, 65, -208, 8927)),
    "2018Q3": ("2018-10-30", "000002134418000042/a2018092810-q.htm",
               (1972, 1003, 3127, 1423, 0, 909, 14, -203, 8245), (5983, 3032, 8924, 4158, 0, 3195, 97, -591, 24798)),
    "2018Q4": ("2019-02-21", "000002134419000014/a2018123110-k.htm",
               (7702, 4014, 11768, 5197, 0, 3771, 105, -701, 31856)),
    "2019Q1": ("2020-04-24", "000002134420000014/a2020032710-q.htm",
               (1772, 896, 2683, 1187, 585, 1810, 32, -271, 8694)),
    "2019Q2": ("2019-07-25", "000002134419000034/a2019062810-q.htm",
               (1930, 1003, 3162, 1540, 635, 2026, 23, -322, 9997)),
    "2019Q3": ("2019-10-24", "000002134419000042/a2019092710-q.htm",
               (1828, 1045, 3138, 1462, 629, 1684, 24, -303, 9507), (5530, 2944, 8983, 4189, 1849, 5520, 79, -896, 28198)),
    "2019Q4": ("2020-02-24", "000002134420000006/a2019123110-k.htm",
               (7058, 4118, 11915, 5327, 2562, 7440, 94, -1248, 37266)),
    "2020Q1": ("2020-04-24", "000002134420000014/a2020032710-q.htm",
               (1725, 930, 2850, 1128, 573, 1658, 31, -294, 8601)),
    "2020Q2": ("2020-07-22", "000002134420000041/ko-20200626.htm",
               (1210, 755, 2648, 1183, 295, 1263, -12, -192, 7150)),
    "2020Q3": ("2020-10-22", "000002134420000046/ko-20200925.htm",
               (1693, 809, 3088, 1334, 513, 1475, 6, -266, 8652), (4628, 2494, 8586, 3645, 1381, 4396, 25, -752, 24403)),
    "2020Q4": ("2021-02-25", "000002134421000008/ko-20201231.htm",
               (6057, 3499, 11477, 4722, 1991, 6265, 46, -1043, 33014)),
    "2021Q1": ("2021-04-27", "000002134421000014/ko-20210402.htm",
               (1623, 909, 2937, 1402, 570, 1896, 17, -334, 9020)),
    "2021Q2": ("2021-07-26", "000002134421000024/ko-20210702.htm",
               (2017, 1067, 3381, 1503, 707, 1738, 17, -301, 10129)),
    "2021Q3": ("2021-10-28", "000002134421000030/ko-20211001.htm",
               (1915, 1137, 3479, 1374, 753, 1665, 25, -306, 10042), (5555, 3113, 9797, 4279, 2030, 5299, 59, -941, 29191)),
    "2021Q4": ("2022-02-22", "000002134422000009/ko-20211231.htm",
               (7193, 4143, 13190, 5291, 2805, 7203, 85, -1255, 38655)),
    "2022Q1": ("2022-04-28", "000002134422000016/ko-20220401.htm",
               (1833, 1214, 3590, 1411, 729, 2044, 25, -355, 10491)),
    "2022Q2": ("2022-07-27", "000002134422000034/ko-20220701.htm",
               (2184, 1140, 4030, 1566, 695, 2079, 23, -392, 11325)),
    "2022Q3": ("2022-10-26", "000002134422000042/ko-20220930.htm",
               (1987, 1267, 4201, 1427, 679, 1786, 29, -313, 11063), (6004, 3621, 11821, 4404, 2103, 5909, 77, -1060, 32879)),
    "2022Q4": ("2023-02-21", "000002134423000011/ko-20221231.htm",
               (7523, 4910, 15674, 5445, 2843, 7891, 94, -1376, 43004)),
    "2023Q1": ("2023-04-26", "000002134423000024/ko-20230331.htm",
               (2024, 1386, 3904, 1371, 707, 1946, 25, -383, 10980)),
    "2023Q2": ("2023-07-27", "000002134423000048/ko-20230630.htm",
               (2188, 1378, 4367, 1567, 765, 2042, 30, -365, 11972)),
    "2023Q3": ("2023-10-24", "000002134423000060/ko-20230929.htm",
               (2176, 1574, 4463, 1402, 779, 1859, 40, -340, 11953), (6388, 4338, 12734, 4340, 2251, 5847, 95, -1088, 34905)),
    "2023Q4": ("2024-02-20", "000002134424000009/ko-20231231.htm",
               (8078, 5830, 16774, 5455, 3064, 7860, 126, -1433, 45754)),
    "2024Q1": ("2024-05-02", "000002134424000017/ko-20240329.htm",
               (1973, 1527, 4174, 1469, 730, 1817, 27, -417, 11300)),
    "2024Q2": ("2024-07-29", "000002134424000044/ko-20240628.htm",
               (2339, 1650, 4812, 1512, 768, 1539, 30, -287, 12363)),
    "2024Q3": ("2024-10-24", "000002134424000060/ko-20240927.htm",
               (2019, 1639, 4984, 1349, 781, 1316, 18, -252, 11854), (6331, 4816, 13970, 4330, 2279, 4672, 75, -956, 35517)),
    "2024Q4": ("2025-02-20", "000002134425000011/ko-20241231.htm",
               (8122, 6459, 18649, 5546, 3129, 6223, 97, -1164, 47061)),
    "2025Q1": ("2025-05-01", "000002134425000029/ko-20250328.htm",
               (2657, 1477, 4361, 1421, 0, 1463, 26, -276, 11129)),
    "2025Q2": ("2025-07-24", "000002134425000061/ko-20250627.htm",
               (3176, 1587, 5029, 1572, 0, 1411, 39, -279, 12535)),
    "2025Q3": ("2025-10-23", "000162828025046054/ko-20250926.htm",
               (2996, 1573, 5253, 1506, 0, 1346, 34, -253, 12455), (8829, 4637, 14643, 4499, 0, 4220, 99, -808, 36119)),
    "2025Q4": ("2026-02-20", "000162828026010047/ko-20251231.htm",
               (11513, 6334, 19586, 5638, 0, 5735, 144, -1009, 47941)),
    "2026Q1": ("2026-04-30", "000162828026028802/ko-20260403.htm",
               (3012, 1678, 4893, 1508, 0, 1640, 32, -291, 12472)),
    "2026Q2": ("2026-07-29", "000162828026050503/ko-20260703.htm",
               (3240, 1839, 5408, 1581, 0, 1527, 37, -252, 13380)),
    "2026Q3": ("2026-10-28", "000162828026067844/ko-20261002.htm",
               (3104, 1958, 5386, 1563, 0, 1523, 38, -192, 13380)),
}

_KO_LABELS = (
    ("emea", "EMEA", "欧洲、中东和非洲"),
    ("latinamerica", "Latin America", "拉丁美洲"),
    ("northamerica", "North America", "北美"),
    ("pacific", "Asia Pacific", "亚太"),
    ("globalventures", "Global Ventures", "全球创投业务"),
    ("bottlinginvestments", "Bottling Investments", "装瓶投资"),
)

# Lilly, Revenue by product. Use only therapeutic-area subtotals, excluding
# individual drugs, geographic columns and the separate collaboration axis.
# Annual US + non-US, then 9M worldwide, in the same order as _lilly_labels.
_LILLY_Q4 = {
    2019: ("2020-02-19", "000005947820000057/lly-20191231x10xk.htm", "000005947819000278/lly-9302019x10q.htm",
           (12814.4, 4614.4, 1793.3, 1722.9, 1374.4), (9281.7, 3357.3, 1245.4, 1272.6, 1048.5)),
    2020: ("2021-02-17", "000005947821000083/lly-20201231.htm", "000005947820000155/lly-20200930.htm",
           (11834.4, 5319.3, 2461.9, 1831.3, 3092.8), (8530.9, 3803.5, 1761.2, 1356.7, 1647.5)),
    2021: ("2022-02-23", "000005947822000068/lly-20211231.htm", "000005947821000216/lly-20210930.htm",
           (13188.1, 5741.3, 3360.8, 1898.5, 4129.9), (9560.6, 4332.4, 2404.2, 1427.8, 2593.5)),
    2022: ("2023-02-22", "000005947823000082/lly-20221231.htm", "000005947822000250/lly-20220930.htm",
           (14464.8, 5666.2, 3344.6, 1546.2, 3519.7), (10489, 4015, 2411, 1160.9, 3163.7)),
    2023: ("2024-02-21", "000005947824000065/lly-20231231.htm", "000005947823000284/lly-20230930.htm",
           (19667.6, 6658.3, 3797.5, 2878.5, 1122.2), (13921.6, 4774.1, 2693.2, 2515.8, 866)),
    2024: ("2025-02-19", "000005947825000067/lly-20241231.htm", "000005947824000245/lly-20240930.htm",
           (29520.9, 8752.4, 4392.9, 1473.4, 903), (20414.6, 6200.5, 3102, 1080.4, 712.4)),
    2025: ("2026-02-12", "000005947826000013/lly-20251231.htm", "000005947825000254/lly-20250930.htm",
           (48221, 9376, 5247, 1391, 943), (33728.9, 6768.7, 3706, 931.8, 751.6)),
}

# 2018 predates the Elanco separation. The later comparative columns exclude
# animal health, so use the original segment information including Elanco.
_LILLY_2018 = {
    "2018Q1": ("2018-04-27", "000005947818000136/lly-3312018x10q.htm",
               (2698.7, 956.6, 178.7, 472.7, 70.5, 561.5, 761.3)),
    "2018Q2": ("2018-07-25", "000005947818000188/lly-6302018x10q.htm",
               (2954.9, 1110.1, 264.7, 471.0, 69.5, 693.0, 792.1)),
    "2018Q3": ("2018-11-06", "000005947818000256/lly-9302018x10q.htm",
               (2837.9, 1064.2, 319.5, 427.2, 56.6, 583.8, 772.7),
               (8491.6, 3130.9, 762.9, 1370.9, 189.1, 1845.7, 2326.0)),
    "2018Q4": ("2019-02-19", "000005947819000082/lly-20181231x10xk.htm",
               (11702.1, 4260.5, 1140.0, 1820.7, 235.3, 2254.3, 3142.5)),
}


# KO statements with a missing quarter, a mixed presentation (CCBA) or an
# annual-minus-nine-months calculation using different accounting bases.
# End date, filing date, document, revenue, cost, SG&A, other operating
# charges, pretax income, tax, net income attributable to shareholders.
_KO_STATEMENTS = {
    "2018Q4": ("2018-12-31", "2019-02-14", "000002134419000010/a2018q4earningsreleaseex-9.htm",
               7058, 2721, 2538, 163, 787, -5, 870),
    "2019Q1": ("2019-03-29", "2020-04-24", "000002134420000014/a2020032710-q.htm",
               8694, 3365, 2767, 127, 2225, 522, 1678),
    "2019Q4": ("2019-12-31", "2020-01-30", "000002134420000002/a2019q4earningsrelease.htm",
               9068, 3566, 3224, 114, 2420, 355, 2042),
    "2021Q4": ("2021-12-31", "2022-02-10", "000002134422000004/a2021q4earningsreleaseex-9.htm",
               9464, 4088, 3336, 368, 2960, 510, 2414),
    "2022Q2": ("2022-07-01", "2022-07-27", "000002134422000034/ko-20220701.htm",
               11325, 4830, 3203, 951, 2284, 384, 1905),
    "2026Q1": ("2026-04-03", "2026-04-30", "000162828026028802/ko-20260403.htm",
               12472, 4620, 3472, 21, 4611, 645, 3924),
}


def _statement(entry, end, filed, url, revenue, cost, sgna, other, pretax, tax, net, rnd=0):
    gross = revenue - cost
    expenses = sgna + other + rnd
    operating = gross - expenses
    entry.update(
        periodEnd=end, statementCurrency="USD", statementSource="official-quarter-statement-backfill",
        statementSourceUrl=url, statementFilingDate=filed, statementSpanQuarters=1, statementValueMode="direct",
        revenueBn=revenue / 1000, costOfRevenueBn=cost / 1000, grossProfitBn=round(gross / 1000, 4),
        sgnaBn=sgna / 1000, otherOpexBn=other / 1000, rndBn=rnd / 1000 if rnd else None,
        operatingExpensesBn=round(expenses / 1000, 4), operatingIncomeBn=round(operating / 1000, 4),
        nonOperatingBn=round((pretax - operating) / 1000, 4), pretaxIncomeBn=pretax / 1000,
        taxBn=tax / 1000, netIncomeBn=net / 1000, grossMarginPct=round(gross * 100 / revenue, 3),
        operatingMarginPct=round(operating * 100 / revenue, 3), profitMarginPct=round(net * 100 / revenue, 3),
        effectiveTaxRatePct=round(tax * 100 / pretax, 3),
    )


def _quarter_values(table, quarter, cik):
    filed, path, amounts, *_ = table[quarter]
    source = dict(sourceUrl=f"{_SEC}{cik}/{path}", filingDate=filed, sourceForm="10-Q")
    if quarter.endswith("Q4"):
        _, nine_path, _, nine_months = table[quarter[:4] + "Q3"]
        source.update(sourceForm="10-K", nineMonthSourceUrl=f"{_SEC}{cik}/{nine_path}",
                      valueMode="annual-minus-nine-months")
        amounts = [round(full - nine, 1) for full, nine in zip(amounts, nine_months)]
    return amounts, source


def _rows(labels, values, source):
    return [dict(memberKey=key, name=name, nameZh=zh, valueBn=round(amount / 1000, 4), **source)
            for (key, name, zh), amount in zip(labels, values) if amount > 0]


def _lilly_labels(year):
    if year < 2020:
        first = ("endocrinology", "Endocrinology", "内分泌")
    elif year < 2023:
        first = ("diabetes", "Diabetes", "糖尿病")
    elif year == 2023:
        first = ("diabetesobesity", "Diabetes and Obesity", "糖尿病与肥胖")
    else:
        first = ("cardiometabolichealth", "Cardiometabolic Health", "心血管与代谢健康")
    labels = [first, ("oncology", "Oncology", "肿瘤"),
              ("immunology", "Immunology", "免疫"), ("neuroscience", "Neuroscience", "神经科学")]
    if year == 2018:
        labels.extend([("otherpharmaceuticals", "Other Pharmaceuticals", "其他人用药物"),
                       ("cardiovascular", "Cardiovascular", "心血管"),
                       ("animalhealth", "Animal Health", "动物保健")])
    else:
        labels.append(("productserviceother", "Other", "其他产品与服务"))
    return labels


def _lilly_rows(quarter, entry):
    year = int(quarter[:4])
    labels = _lilly_labels(year)
    if quarter in _LILLY_2018:
        amounts, source = _quarter_values(_LILLY_2018, quarter, 59478)
        if quarter == "2018Q1" and entry.get("revenueBn") == 5.341:
            # The isolated product sales fact omits collaboration revenue.
            _statement(entry, "2018-03-31", source["filingDate"], source["sourceUrl"],
                       5700, 1571.3, 1500, 78.3, 1441, 223.6, 1217.4, 1176.9)
        return _rows(labels, amounts, source)
    if quarter.endswith("Q4") and year in _LILLY_Q4:
        filed, annual_path, nine_path, annual, nine = _LILLY_Q4[year]
        source = dict(sourceUrl=f"{_SEC}59478/{annual_path}", filingDate=filed, sourceForm="10-K",
                      nineMonthSourceUrl=f"{_SEC}59478/{nine_path}", valueMode="annual-minus-nine-months")
        return _rows(labels, [round(a - b, 1) for a, b in zip(annual, nine)], source)

    # The cached XBRL axis also contains drug names, collaboration revenue and
    # the same subtotal under a later comparative label. Never add these.
    by_key = {r["memberKey"]: r for r in entry.get("officialRevenueSegments") or [] if r.get("memberKey")}
    rows = []
    for key, name, zh in labels:
        row = by_key.get(key)
        if key == "productserviceother" and year <= 2025 and "otherproducttotal" in by_key:
            row = by_key["otherproducttotal"]
        if key == "diabetesobesity" and not row:
            # In FY23 the Q2 and Q3 subtotal was named Diabetes. The FY23
            # annual and the following Q3 comparative present the same amount.
            row = by_key.get("diabetes")
        if not row or not row.get("sourceUrl") or not isinstance(row.get("valueBn"), (int, float)):
            return []
        clean = dict(row, memberKey=key, name=name, nameZh=zh)
        if "mixed-hierarchy-product-disclosure" in (row.get("validationNotes") or []):
            clean.pop("validationNotes", None)
            clean.pop("validationEligible", None)
        rows.append(clean)
    return rows


def _align_ko_periods(payload, history):
    # A 52/53-week calendar can end in the first week of the next calendar
    # quarter. Resolve all collisions at once, retaining the actual statement
    # instead of a structure-only placeholder or the generic parser's $1m row.
    financials = payload["financials"]
    shifted = {"2021-04-02": "2021Q1", "2021-07-02": "2021Q2", "2021-10-01": "2021Q3",
               "2022-04-01": "2022Q1", "2022-07-01": "2022Q2",
               "2026-04-03": "2026Q1", "2026-07-03": "2026Q2", "2026-10-02": "2026Q3"}
    aligned = {}
    for old, entry in sorted(financials.items()):
        key = shifted.get(entry.get("periodEnd"), old)
        if key != old:
            history.pop(old, None)
        if key in aligned and (entry.get("revenueBn") or 0) <= .001:
            continue
        if old != key or entry.get("periodEnd") in shifted:
            entry.update(calendarQuarter=key, fiscalYear=key[:4], fiscalQuarter=key[4:], fiscalLabel=f"FY{key[:4]} {key[4:]}")
            if entry.get("chartQuality"):
                entry["chartQuality"]["quarter"] = key
        aligned[key] = entry
    if not aligned:
        return
    for quarter, (end, filed, path, *amounts) in _KO_STATEMENTS.items():
        if quarter in aligned or (quarter == "2021Q4" and "2021Q3" in aligned and "2022Q1" in aligned) or (
            quarter == "2022Q2" and "2022Q1" in aligned and "2022Q3" in aligned
        ):
            entry = aligned.setdefault(quarter, {})
            old_totals = {"2018Q4": 6.564, "2019Q1": 8.02, "2019Q4": 9.742}
            if entry.get("revenueBn") in (None, .001, old_totals.get(quarter)):
                entry.update(calendarQuarter=quarter, fiscalYear=quarter[:4], fiscalQuarter=quarter[4:],
                             fiscalLabel=f"FY{quarter[:4]} {quarter[4:]}")
                _statement(entry, end, filed, f"{_SEC}21344/{path}", *amounts)
    financials.clear()
    financials.update(sorted(aligned.items()))
    payload["quarters"] = sorted(aligned)


def _ko_rows(quarter, entry):
    values, source = _quarter_values(_KO, quarter, 21344)
    corporate, eliminations, consolidated = values[-3:]
    if entry.get("revenueBn") != consolidated / 1000:
        return []
    rows = _rows(_KO_LABELS, values, source)
    if quarter == "2022Q3" and entry.get("statementFilingDate") == "2022-07-01":
        # The trailing Q2 StockAnalysis column supplied a mismatched date.
        entry.update(statementFilingDate=source["filingDate"], statementSourceUrl=source["sourceUrl"])
        for field in ("statementFilingDate", "statementSourceUrl"):
            entry.setdefault("parserFinancialFieldSources", {})[field] = "official"
    if quarter == "2026Q2" and entry.get("statementSource") == "official-quarter-statement-backfill":
        entry["statementFilingDate"] = "2026-07-28"
        entry["effectiveTaxRatePct"] = round(100 * entry["taxBn"] / entry["pretaxIncomeBn"], 3)
        entry["statementMeta"] = {key: entry.get(key) for key in (
            "statementSource", "statementSourceUrl", "statementValueMode", "statementSpanQuarters"
        )}
    entry["officialRevenueReconciliation"] = dict(
        name="Corporate and intersegment reconciliation", nameZh="总部及内部交易抵销净额",
        valueBn=(corporate + eliminations) / 1000, kind="reported-basis-reconciliation",
        reportedBusinessTotalBn=sum(values[:-3]) / 1000, reportedConsolidatedRevenueBn=consolidated / 1000,
        components=[dict(name="Corporate", nameZh="公司总部", valueBn=corporate / 1000, **source),
                    dict(name="Eliminations", nameZh="内部交易抵销", valueBn=eliminations / 1000, **source)],
        **source,
    )
    # The filing-table parser had mistaken a footnote marker for an R&D amount.
    if entry.get("rndBn") == .001 and (entry.get("fieldSources") or {}).get("rndBn", {}).get("adapterId") == "generic_filing_tables":
        entry["rndBn"] = None
        entry["fieldSources"].pop("rndBn")
    return rows


def _refresh_metrics(financials, quarter, entry):
    year, q = int(quarter[:4]), int(quarter[5])
    prior = financials.get(f"{year - 1}Q{q}", {})
    previous = financials.get(f"{year}Q{q - 1}" if q > 1 else f"{year - 1}Q4", {})
    for field, target, baseline in (("revenueBn", "revenueYoyPct", prior),
                                    ("revenueBn", "revenueQoqPct", previous),
                                    ("netIncomeBn", "netIncomeYoyPct", prior)):
        if entry.get(field) is not None and (baseline.get(field) or 0) > 0:
            entry[target] = round((entry[field] / baseline[field] - 1) * 100, 3)
    for prefix in ("grossMargin", "operatingMargin", "profitMargin"):
        field = prefix + "Pct"
        if entry.get(field) is not None and prior.get(field) is not None:
            entry[prefix + "YoyDeltaPp"] = round(entry[field] - prior[field], 3)


def _sync_provenance(payload, updated):
    """A shifted SEC period must not keep the old column's source links."""
    extraction = payload.get("unifiedExtraction") or {}
    provenance = extraction.get("provenance")
    if not isinstance(provenance, dict):
        return
    diagnostics = extraction.get("diagnostics") or {}
    financials = payload["financials"]
    ko = payload["id"] == "coca-cola"
    if ko and "2026Q4" not in financials:
        provenance.pop("2026Q4", None)
        diagnostics.pop("2026Q4", None)
    for q in updated:
        entry = financials[q]
        source = entry["revenueClassificationSourceUrl"]
        fields = provenance.setdefault(q, {})
        if ko and entry.get("rndBn") is None:
            fields.pop("rndBn", None)
        moved = ko and (q in _KO_STATEMENTS or "2021Q1" <= q <= "2022Q3" or q.startswith("2026"))
        if moved or (not ko and q == "2018Q1"):
            url = entry.get("statementSourceUrl") or source
            if not url.startswith(_SEC):
                url = source
            metadata = dict(adapterId="official_financials", label="SEC quarterly statement", sourceUrl=url)
            fields.clear()
            for key in ("revenueBn", "costOfRevenueBn", "grossProfitBn", "sgnaBn", "rndBn",
                        "otherOpexBn", "operatingExpensesBn", "operatingIncomeBn",
                        "nonOperatingBn", "pretaxIncomeBn", "taxBn", "netIncomeBn"):
                if entry.get(key) is not None:
                    fields[key] = deepcopy((entry.get("fieldSources") or {}).get(key) or metadata)
            fields["statementMeta"] = metadata
            if entry.get("extractionDiagnostics"):
                diagnostics[q] = deepcopy(entry["extractionDiagnostics"])
            else:
                diagnostics.pop(q, None)
        fields["officialRevenueSegments"] = dict(
            adapterId="official_revenue_structures", label="Official filing revenue structure", sourceUrl=source)


def repair_ko_lly_history(payload):
    """Apply verified historic periods only; do not rewrite future releases."""
    cid = payload.get("id")
    if cid not in {"coca-cola", "eli-lilly"} or not payload.get("financials"):
        return payload
    history = payload.setdefault("officialRevenueStructureHistory", {}).setdefault("quarters", {})
    if cid == "coca-cola":
        _align_ko_periods(payload, history)
    financials = payload["financials"]
    updated = []
    for quarter, entry in sorted(financials.items()):
        if (quarter not in _KO or not entry.get("revenueBn")
                or entry.get("statementCurrency") not in (None, "USD")):
            continue
        if cid == "coca-cola":
            rows = _ko_rows(quarter, entry)
            if not rows:
                continue
            entry["officialSegmentAxis"] = "StatementBusinessSegmentsAxis"
        else:
            rows = _lilly_rows(quarter, entry)
            if not rows or abs(sum(row["valueBn"] for row in rows) - entry["revenueBn"]) > .003:
                continue
        for row in rows:
            for key in ("mixPct", "qoqPct", "yoyPct", "mixYoyDeltaPp"):
                row.pop(key, None)
        entry["officialRevenueSegments"] = rows
        entry["displayCurrency"] = "USD"
        entry["displayScaleFactor"] = 1
        entry["revenueClassificationSourceUrl"] = rows[0]["sourceUrl"]
        continuity = (entry.get("sankeyStructureContinuity") or {}).get("sourceQuarter")
        if continuity not in financials or continuity >= quarter:
            entry.pop("sankeyStructureContinuity", None)
        if cid == "coca-cola" or quarter <= "2019Q1":
            _refresh_metrics(financials, quarter, entry)
        updated.append(quarter)
    # Limit growth recomputation to the audited time span so newer releases
    # retain their disclosed growth, restatement fields and taxonomy flags.
    enrich_growth_rows({q: financials[q] for q in updated}, "officialRevenueSegments")
    for quarter in updated:
        entry = financials[quarter]
        history.setdefault(quarter, {}).update(segments=deepcopy(entry["officialRevenueSegments"]),
                                               displayRevenueBn=entry["revenueBn"])
    _sync_provenance(payload, updated)
    return payload
