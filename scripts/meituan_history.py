"""Restore the standalone December 2025 quarter disclosed in Meituan's annual report."""
from copy import deepcopy
from math import isclose

try:
    from .revenue_growth import enrich_growth_rows
except ImportError:  # scripts/build_data.py
    from revenue_growth import enrich_growth_rows


_REPORT = "https://www.hkexnews.hk/listedco/listconews/sehk/2026/0424/2026042400179.pdf"
# Page 7, Financial information by segment, Three months ended December 31,
# 2025, Total revenues, RMB thousands. No annual figures or FX conversion.
_REVENUES = (
    ("corelocalcommerce", "Core local commerce", "核心本地商业", 64_834_633),
    ("newinitiatives", "New initiatives", "新业务", 27_261_796),
)


def repair_meituan_history(payload):
    if payload.get("id") != "meituan":
        return payload
    financials = payload.get("financials") or {}
    entry = financials.get("2025Q4") or {}
    if (entry.get("officialRevenueSegments") or entry.get("periodEnd") != "2025-12-31"
            or entry.get("statementCurrency") != "CNY"
            or not isclose(entry.get("revenueBn") or 0, 92.096429, abs_tol=0.0005)):
        return payload

    field = "officialRevenueSegments"
    entry[field] = [
        {"memberKey": key, "name": name, "nameZh": zh, "valueBn": amount / 1_000_000,
         "sourceUrl": _REPORT, "sourceForm": "Annual Report, p. 7", "filingDate": "2026-04-24"}
        for key, name, zh, amount in _REVENUES
    ]
    # Only this quarter and its immediate successor gain new comparisons.
    comparisons = {q: deepcopy(financials[q]) for q in ("2024Q4", "2025Q1", "2025Q3")
                   if q in financials}
    comparisons["2025Q4"] = entry
    if "2026Q1" in financials:
        comparisons["2026Q1"] = financials["2026Q1"]
    enrich_growth_rows(comparisons, field)
    history = payload.setdefault("officialRevenueStructureHistory", {})
    history.setdefault("quarters", {}).setdefault("2025Q4", {})["segments"] = deepcopy(entry[field])
    filings = history.setdefault("filingsUsed", [])
    if not any(f.get("pdf") == _REPORT for f in filings):
        filings.append({"title": "Meituan 2025 Annual Report, p. 7", "quarter": "2025Q4",
                        "filingDate": "2026-04-24", "pdf": _REPORT})
    return payload
