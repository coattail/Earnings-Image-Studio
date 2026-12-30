"""Restore missing Samsung statements only when the archived quarter reconciles."""
from __future__ import annotations

from copy import deepcopy

try:
    from .margin_metrics import complete_margin_metrics
    from .revenue_growth import enrich_growth_rows
except ImportError:
    from margin_metrics import complete_margin_metrics
    from revenue_growth import enrich_growth_rows


# Last non-empty project snapshot before a failed upstream refresh. KRW billions:
# revenue, cost, SG&A, R&D, operating income, pretax income, tax, net income.
_ARCHIVE_URL = ("https://github.com/coattail/Earnings-Image-Studio/blob/"
                "60dff4fc8e1b981e4a202c47d2ed03510f42c1c9/data/cache/samsung.json")
_ARCHIVE = {
    "2021Q4": (76564.799, 44941.342,  9204.824,  6471.726, 13873.856, 14371.827,  3524.377, 10643.791),
    "2022Q1": (77781.498, 47072.057, 10118.565,  5922.232, 14121.409, 15069.840,  3745.212, 11129.094),
    "2022Q2": (77203.607, 46269.748, 10036.035,  6254.874, 14097.045, 14460.758,  3361.953, 10954.515),
    "2022Q3": (76781.680, 48072.237, 11018.255,  6269.581, 10852.045, 11854.958,  2465.760,  9143.900),
    "2022Q4": (70469.862, 48629.713,  9356.094,  6476.966,  4315.221,  5050.634, -18788.815, 23510.924),
    "2023Q1": (63745.371, 46007.093,  9946.781,  6578.734,   640.178,  1826.380,   251.780,  1401.252),
    "2023Q2": (60005.533, 41647.190,  9899.241,  7198.555,   668.547,  1712.995,   -10.576,  1547.018),
    "2023Q3": (67404.652, 46618.726, 10751.916,  7012.543,  2433.534,  3942.601, -1901.570,  5501.304),
    "2023Q4": (67775.494, 46108.580,  1942.093, 14559.724,  2826.976,  3536.265, -2820.835,  6023.401),
    "2024Q1": (71915.601, 45886.332, 11015.176,  7820.040,  6606.009,  7706.723,   952.015,  6621.030),
    "2024Q2": (74068.302, 44312.026, 10667.985,  8049.113, 10443.878, 11595.344,  1753.999,  9642.653),
    "2024Q3": (79098.731, 49095.083, 11348.350,  8866.970,  9183.371, 10320.412,   219.508,  9781.547),
    "2024Q4": (75785.302, 47265.936,  9953.631, 10258.102,  6489.952,  7913.011,   156.368,  7580.333),
    "2025Q1": (79140.503, 51009.931, 11792.012,  9032.741,  6685.272,  9151.576,   928.698,  8028.407),
    "2025Q2": (74566.317, 49069.566, 11172.556,  9019.290,  4676.057,  5756.129,   639.694,  4934.034),
    "2025Q3": (86061.747, 52569.620, 11874.350,  8824.050, 12166.062, 13545.563,  1319.816, 12006.461),
    "2025Q4": (93805.938, 49535.513, 10775.717, 10940.392, 20001.051, 21181.471,  1474.666, 19360.956),
    "2026Q1": (133873.444, 51960.271, 12649.082, 11336.713, 57232.797, 58828.434, 11603.162, 47101.190),
}
_Q2_URL = "https://images.samsung.com/is/content/samsung/assets/global/ir/docs/2026_2Q_conference_eng.pdf"


def _restore_statement(entry, values, url, label):
    revenue, cost, sgna, rnd, operating, pretax, tax, net = values
    amounts = {
        "revenueBn": revenue, "costOfRevenueBn": cost, "grossProfitBn": round(revenue - cost, 3),
        "sgnaBn": sgna, "rndBn": rnd, "operatingExpensesBn": round(revenue - cost - operating, 3),
        "operatingIncomeBn": operating, "nonOperatingBn": round(pretax - operating, 3),
        "pretaxIncomeBn": pretax, "taxBn": tax, "netIncomeBn": net,
    }
    for field in ("parserFinancialFieldSources", "parserFinancialCandidateCounts", "parserFinancialValidation"):
        entry.pop(field, None)
    entry.update(amounts, statementCurrency="KRW", statementSpanQuarters=1,
                 statementValueMode="reported", effectiveTaxRatePct=round(tax / pretax * 100, 3))
    for field in amounts:
        entry.setdefault("fieldSources", {})[field] = {
            "sourceUrl": url, "label": label,
            "adapterId": "samsung-history-cache" if url == _ARCHIVE_URL else "official_financials",
        }


def _restore_q2(entry):
    # Appendices 1 and 2, 2Q 26 columns. SG&A of 29.8 trillion includes R&D
    # of 16.0 trillion. Exclude nested MX and Memory from the four unit totals.
    if entry.get("revenueBn") is None:
        _restore_statement(entry, (171500, 52200, 13800, 16000, 89500, 94400, 22800, 71600),
                           _Q2_URL, "Samsung 2Q 2026 results, appendix 1")
        entry.update(statementSource="official-ir-earnings-release", statementSourceUrl=_Q2_URL,
                     statementFilingDate="2026-07-30", displayCurrency="USD", displayScaleFactor=0.0006975)
        entry["fieldSources"]["displayScaleFactor"] = {
            "adapterId": "frankfurter", "label": "KRW/USD · 2026-07-30",
            "sourceUrl": "https://api.frankfurter.app/2026-07-30?from=KRW&to=USD",
        }
    entry.update(officialRevenueStyle="samsung-business-unit-bridge",
                 revenueClassificationSource="samsung-official-earnings-presentation",
                 revenueClassificationSourceUrl=_Q2_URL)
    source = {"sourceUrl": _Q2_URL, "sourceForm": "Samsung 2Q 2026 results, appendix 2", "filingDate": "2026-07-30"}
    entry["officialRevenueSegments"] = [
        {**source, "memberKey": key, "name": name, "nameZh": zh, "valueBn": value,
         "metricMode": "official-business-unit-sales"}
        for key, name, zh, value in (
            ("dx", "Device eXperience (DX)", "DX 设备体验", 48000),
            ("ds", "Device Solutions (DS)", "DS 设备解决方案", 127500),
            ("sdc", "Samsung Display (SDC)", "SDC 三星显示", 7500),
            ("harman", "Harman", "哈曼", 4600),
        )
    ]
    entry["officialRevenueReconciliation"] = {
        **source, "name": "Intersegment eliminations and reconciliation", "nameZh": "分部间交易抵销及调节",
        "valueBn": round(entry["revenueBn"] - sum(row["valueBn"] for row in entry["officialRevenueSegments"]), 3),
        "valueMethod": "reported-unit-sales-less-consolidated-revenue",
    }


def repair_samsung_history(payload: dict) -> dict:
    """Keep valid statements and use the published revenue bridge as an independent check."""
    if payload.get("id") != "samsung":
        return payload
    financials = payload.get("financials") or {}
    repaired = set()
    for q, values in _ARCHIVE.items():
        entry = financials.get(q)
        if not entry or entry.get("statementCurrency") != "KRW" or entry.get("revenueBn") is not None:
            continue
        bridge = entry.get("officialRevenueReconciliation") or {}
        rows = entry.get("officialRevenueSegments") or []
        if not rows or bridge.get("valueBn") is None:
            continue
        if abs(sum(row["valueBn"] for row in rows) + bridge["valueBn"] - values[0]) > 0.05:
            continue
        _restore_statement(entry, values, _ARCHIVE_URL, "Samsung · historical statement from project archive")
        repaired.add(q)
    second = financials.get("2026Q2")
    # Accept higher-precision statements only within the published 0.1T rounding interval.
    if (second and second.get("statementCurrency") == "KRW"
            and (second.get("revenueBn") is None or abs(second["revenueBn"] - 171500) <= 50)
            and not second.get("officialRevenueSegments")):
        _restore_q2(second)
        repaired.add("2026Q2")
    if not repaired:
        return payload
    third = financials.get("2026Q3") or {}
    if ("2026Q2" in repaired and (third.get("officialRevenueTaxonomyChangeSourceUrl") or "").endswith("2026_3Q_conference_eng.pdf")
            and {row["memberKey"] for row in third.get("officialRevenueSegments", [])} == {"dx", "ds", "sdc", "harman"}):
        # The missing second quarter triggered a false change in the automatic release.
        third.pop("officialRevenueTaxonomyChangeVerified", None)
        third.pop("officialRevenueTaxonomyChangeSourceUrl", None)
        third["officialRevenueTaxonomyChangedFromPreviousQuarter"] = False
        by_key = {row["memberKey"]: row for row in third["officialRevenueSegments"]}
        third["officialRevenueSegments"] = [by_key[row["memberKey"]] for row in second["officialRevenueSegments"]]

    affected = set()
    for q, entry in financials.items():
        prev = f"{int(q[:4]) - 1}Q4" if q.endswith("Q1") else f"{q[:4]}Q{int(q[-1]) - 1}"
        year = f"{int(q[:4]) - 1}{q[4:]}"
        if not repaired.intersection((q, prev, year)):
            continue
        affected.add(q)
        for key, metric in ((prev, "revenueQoqPct"), (year, "revenueYoyPct")):
            base = financials.get(key, {}).get("revenueBn")
            if entry.get(metric) is None and base and entry.get("revenueBn"):
                entry[metric] = round((entry["revenueBn"] / base - 1) * 100, 3)
    complete_margin_metrics(financials, quarters=sorted(affected))
    comparable = {q: e if q in affected else deepcopy(e) for q, e in financials.items()}
    enrich_growth_rows(comparable, "officialRevenueSegments")
    return payload
