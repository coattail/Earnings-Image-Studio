"""Reconcile comparative disclosures after combining segment sources.

Apply to newly parsed and already published company objects. A replacement
table must reconcile, in the native currency, to the quarter's statement.
"""
from __future__ import annotations

import json
import re
from copy import deepcopy

try:
    from scripts.margin_metrics import MARGIN_FIELDS, complete_margin_metrics
    from scripts.revenue_growth import enrich_growth_rows
except ModuleNotFoundError:
    from margin_metrics import MARGIN_FIELDS, complete_margin_metrics
    from revenue_growth import enrich_growth_rows


# Amazon's Q4 2021 8-K, Supplemental Financial Information, Net Sales.
# The six columns separate advertising from the old Other line. The Q4 2020
# comparative also revises other categories, so use all rows of one table.
_AMAZON_URL = "https://www.sec.gov/Archives/edgar/data/1018724/000101872422000002/amzn-20211231xex991.htm"
_AMAZON_PERIODS = ("2020Q3", "2020Q4", "2021Q1", "2021Q2", "2021Q3", "2021Q4")
_AMAZON_MILLIONS = (
    ("onlinestores", "Online Stores", (48350, 66451, 52901, 53157, 49942, 66075)),
    ("thirdpartysellerservices", "Third Party Seller Services", (20436, 27327, 23709, 25085, 24252, 30320)),
    ("amazonwebservices", "Amazon Web Services", (11601, 12742, 13503, 14809, 16110, 17780)),
    ("subscriptionservices", "Subscription Services", (6572, 7061, 7580, 7917, 8148, 8123)),
    ("advertisingservices", "Advertising Services", (4982, 7350, 6381, 7451, 7612, 9716)),
    ("physicalstores", "Physical Stores", (3788, 4022, 3920, 4198, 4269, 4688)),
    ("otherservices", "Other Services", (416, 602, 524, 463, 479, 710)),
)

# Caterpillar's 2026 comparative columns report MP&E in place of ME&T.
# The older XBRL member is not an additional operating business.
_CAT_SEC = "https://www.sec.gov/Archives/edgar/data/18230/"
_CAT_2019_REPORT = _CAT_SEC + "000001823020000056/cat10k2019finalwexhibits.pdf#page=149"
_CAT_MILLIONS = {
    # MP&E, Financial Products, consolidated sales, filing date, source
    "2018Q1": (12150, 709, 12859, "2020-02-19", _CAT_2019_REPORT),
    "2018Q2": (13279, 732, 14011, "2020-02-19", _CAT_2019_REPORT),
    "2025Q1": (13378, 871, 14249, "2026-05-06", _CAT_SEC + "000001823026000021/cat-20260331.htm"),
    "2025Q2": (15674, 895, 16569, "2026-08-05", _CAT_SEC + "000001823026000046/cat-20260630.htm"),
    "2025Q3": (16726, 912, 17638, "2026-11-04", _CAT_SEC + "000001823026000057/cat-20260930.htm"),
    "2025Q4": (18202, 931, 19133, "2026-01-29",
               "https://www.caterpillar.com/content/dam/caterpillarDotCom/releases/4q25/4q25-caterpillar-inc-financial-results.pdf"),
}


# Palantir's reportable-segment note, in USD thousands. The prospectus
# only breaks out H1 2019 as a whole, so its Q1/Q2 totals stay unsplit.
_PLTR_SEC = "https://www.sec.gov/Archives/edgar/data/1321655/"
_PLTR_Q3_2020 = "000119312520292177/d31861d10q.htm"
_PLTR_Q3_2021 = "000119312521323920/d178745d10q.htm"
_PLTR_FY_2020 = "000119312521060650/d65934d10k.htm"
_PLTR_QUARTERLY = {
    "2019Q3": (96801, 93740, "2020-11-13", _PLTR_Q3_2020),
    "2020Q1": (118127, 111200, "2021-05-12", "000119312521159222/d158374d10q.htm"),
    "2020Q2": (139569, 112320, "2021-08-12", "000095012321010430/d175251d10q.htm"),
    "2020Q3": (162561, 126805, "2020-11-13", _PLTR_Q3_2020),
    "2021Q1": (208420, 132814, "2021-05-12", "000119312521159222/d158374d10q.htm"),
    "2021Q2": (232119, 143523, "2021-08-12", "000095012321010430/d175251d10q.htm"),
}
_PLTR_Q4 = {
    # Full year less first nine months, in the same segment order.
    "2019Q4": ((345521, 397034), (242843, 270354), "2021-02-26", _PLTR_FY_2020, _PLTR_Q3_2020),
    "2020Q4": ((610198, 482475), (420257, 350325), "2021-02-26", _PLTR_FY_2020, _PLTR_Q3_2020),
    "2021Q4": ((897356, 644533), (658375, 450647), "2022-02-24", "000119312522050913/d273589d10k.htm", _PLTR_Q3_2021),
    "2025Q4": ((2402287, 2073159), (1672622, 1396022), "2026-02-17",
               "000132165526000011/pltr-20251231.htm", "000132165525000131/pltr-20250930.htm"),
}


def _row(key, name, value, url, form, date):
    return {"memberKey": key, "name": name, "valueBn": value, "sourceUrl": url,
            "sourceForm": form, "filingDate": date}


def _palantir_rows(quarter, entry):
    # SEC comparative contexts can carry the filing's fiscal year rather
    # than the year of the period in the comparative column.
    year = quarter[:4]
    if (quarter in {"2019Q3", "2020Q1", "2020Q2"} and str(entry.get("periodEnd", ""))[:4] == year
            and str(entry.get("fiscalYear")) == str(int(year) + 1)):
        entry.update(fiscalYear=year, fiscalLabel=f"FY{year} {quarter[-2:]}")
    if quarter in _PLTR_Q4:
        annual, nine_months, date, source, interim = _PLTR_Q4[quarter]
        government, commercial = (a - b for a, b in zip(annual, nine_months))
        metadata = {"derivedFrom": "annual-minus-nine-months", "interimSourceUrl": _PLTR_SEC + interim}
        form = "10-K / 10-Q"
    elif quarter in _PLTR_QUARTERLY:
        government, commercial, date, source = _PLTR_QUARTERLY[quarter]
        metadata = {}
        form = "10-Q"
    else:
        return []
    url = _PLTR_SEC + source
    return [{**_row("governmentoperating", "Government Operating", government / 1e6, url, form, date),
             "nameZh": "政府业务", **metadata},
            {**_row("commercial", "Commercial", commercial / 1e6, url, form, date),
             "nameZh": "商业业务", **metadata}]


def _cat_rows(quarter, entry):
    machinery, financial, total, date, url = _CAT_MILLIONS[quarter]
    # The first two periods only included equipment sales, while two 2025
    # periods counted equipment twice. Never displace a different restatement.
    legacy = quarter.startswith("2018")
    wrong_total = machinery if legacy else total + machinery
    if entry.get("revenueBn") == wrong_total / 1000:
        entry["revenueBn"] = total / 1000
        entry["fieldSources"] = {**(entry.get("fieldSources") or {}),
                                 "revenueBn": {"adapterId": "official_financials",
                                               "label": "Consolidated sales and revenues", "sourceUrl": url}}
        if entry.get("qualityFlags"):
            entry["qualityFlags"] = [flag for flag in entry["qualityFlags"]
                                     if flag != "revenue-aligned-to-corrected-segment-sum"]
    if legacy:
        return [_row("machineryenergytransportation", "Machinery Energy Transportation", machinery / 1000, url, "10-K", date),
                _row("financialproducts", "Financial Products", financial / 1000, url, "10-K", date)]
    form = "Earnings release" if quarter.endswith("Q4") else "10-Q"
    return [_row("machinerypowerenergy", "Machinery Power Energy", machinery / 1000, url, form, date),
            _row("financialproducts", "Financial Products", financial / 1000, url, form, date)]


_TENCENT_LABELS = {
    "internetvas": ("Internet VAS", "互联网增值服务"),
    "mobiletelecomvas": ("Mobile & Telecom VAS", "移动及电信增值服务"),
    "vas": ("Value-added services", "增值服务"),
    "onlineadvertising": ("Online Advertising", "网络广告"),
    "marketingservices": ("Marketing Services", "营销服务"),
    "ecommercetransactions": ("e-Commerce Transactions", "电子商务交易"),
    "fintechandbusinessservices": ("FinTech and Business Services", "金融科技及企业服务"),
    "others": ("Others", "其他"),
}


def tencent_statement_segments(text: str, quarter: str, url: str, date: str) -> list[dict]:
    """Read the first *quarter* column of the consolidated income statement.

    Early releases used RMB thousands and separate Internet and Mobile VAS.
    Some PDF extractions place two labels before both first-column amounts.
    Never accept a fragment, an annual column or a mismatched unit.
    """
    match = re.search(r"(?im)^\s*Revenues\s+(\d[\d,]*)[^\n]*\n([\s\S]{1,850}?)^\s*Cost of revenues\b", text)
    if not match:
        return []
    header = text[max(0, match.start() - 180):match.start()].lower()
    first_period = re.search(r"\b([1-4])q(20\d\d)\b", header)
    if not first_period or f"{first_period[2]}Q{first_period[1]}" != quarter:
        return []
    if re.search(r"rmb\s*[‘’'„]?000|000\s*rmb|rmb in thousands", header):
        divisor = 1_000_000
    elif re.search(r"rmb in millions?", header):
        divisor = 1_000
    else:
        return []
    pending, rows = [], []
    for line in match[2].splitlines():
        label = re.sub(r"[^a-z]", "", line.lower())
        if label in _TENCENT_LABELS:
            pending.append(label)
        number = re.search(r"(?:^|\s)(\d[\d,]*)(?:\s|$)", line)
        if not pending or not number:
            continue
        key = pending.pop(0)
        name, zh = _TENCENT_LABELS[key]
        if key == "vas":
            key = "valueaddedservices"
        if key == "onlineadvertising" and quarter >= "2019Q1":
            key = "marketingservices"
            name, zh = _TENCENT_LABELS[key]
        value = int(number[1].replace(",", "")) / divisor
        rows.append({**_row(key, name, value, url, "IR PDF", date), "nameZh": zh})
    total = int(match[1].replace(",", "")) / divisor
    if pending or len(rows) < 2 or len({r["memberKey"] for r in rows}) != len(rows):
        return []
    return rows if abs(sum(r["valueBn"] for r in rows) - total) < 1e-8 else []


def _tencent_rows(quarter, entry):
    """Re-read the archived disclosure where the old extraction failed."""
    rows = entry.get("officialRevenueSegments") or []
    total = entry.get("revenueBn")
    if abs(sum(r.get("valueBn") or 0 for r in rows) - total) > 1e-7:
        url = entry.get("statementSourceUrl") or ""
        if not url.endswith(".pdf") or "tencent.com/" not in url:
            return []
        from document_parser import PARSED_CACHE_DIR, _cache_key
        path = PARSED_CACHE_DIR / f"{_cache_key(url)}-ocr.json"
        if not path.exists():
            return []
        document = json.loads(path.read_text(encoding="utf-8"))
        if document.get("url") != url:
            return []
        return tencent_statement_segments(document.get("text") or "", quarter, url, entry.get("statementFilingDate"))
    if "2013Q1" <= quarter <= "2018Q4":
        # The statement backfill and PDF extractor used different names for
        # the same rows. Do not collapse the two pre-2013 VAS lines.
        result = deepcopy(rows)
        for row in result:
            key = row.get("memberKey")
            if key in {"vas", "valueaddedservices", "marketingservices", "onlineadvertising"}:
                label = "vas" if key in {"vas", "valueaddedservices"} else "onlineadvertising"
                row["memberKey"] = "valueaddedservices" if label == "vas" else label
                row["name"], row["nameZh"] = _TENCENT_LABELS[label]
        return result
    return []


def _period_offset(quarter, offset):
    year, index = divmod(int(quarter[-1]) - 1 + offset, 4)
    return f"{int(quarter[:4]) + year}Q{index + 1}"


def apply_revenue_history_corrections(payload: dict) -> dict:
    """Normalize a single company in place, including comparisons that use repaired rows."""
    cid = payload.get("id")
    if cid not in {"amazon", "caterpillar", "tencent", "palantir"}:
        return payload
    financials = payload.get("financials") or {}
    history = (payload.get("officialRevenueStructureHistory") or {}).get("quarters")
    corrected = {}
    normalized = set()
    totals = set()
    for quarter, entry in financials.items():
        revenue = entry.get("revenueBn")
        if not revenue or entry.get("statementCurrency") not in (None, "CNY" if cid == "tencent" else "USD"):
            continue
        if cid == "amazon" and quarter in _AMAZON_PERIODS:
            column = _AMAZON_PERIODS.index(quarter)
            rows = [_row(key, name, values[column] / 1000, _AMAZON_URL, "8-K", "2022-02-03")
                    for key, name, values in _AMAZON_MILLIONS]
        elif cid == "caterpillar" and quarter in _CAT_MILLIONS:
            rows = _cat_rows(quarter, entry)
            if entry["revenueBn"] != revenue:
                totals.add(quarter)
        elif cid == "tencent":
            rows = _tencent_rows(quarter, entry)
        elif cid == "palantir":
            rows = _palantir_rows(quarter, entry)
        else:
            continue
        # Historical PLTR consolidated statements are rounded to USD millions,
        # whereas the segment note includes the last three digits.
        tolerance = 0.0005 if cid == "palantir" and revenue == round(revenue, 3) else 1e-7
        if not rows or abs(sum(r["valueBn"] for r in rows) - entry["revenueBn"]) > tolerance:
            continue
        previous = entry.get("officialRevenueSegments") or []
        before = {r.get("memberKey"): r for r in previous}
        keys = {r["memberKey"] for r in rows}
        changes = {r["memberKey"] for r in rows if before.get(r["memberKey"], {}).get("valueBn") != r["valueBn"]}
        if keys != set(before) or quarter in totals or len(previous) != len(rows):
            changes = keys | set(before)
        if changes:
            corrected[quarter] = changes
            for index, row in enumerate(rows):
                if row["memberKey"] not in changes:
                    rows[index] = before[row["memberKey"]]
            entry["officialRevenueSegments"] = rows
        elif cid == "tencent":
            entry["officialRevenueSegments"] = rows
        normalized.add(quarter)

    # Recompute only the quarter and direct comparisons using a repaired
    # denominator. Leave unrelated disclosed growth rates intact.
    if corrected:
        for quarter, entry in financials.items():
            for lag, metric, growth in ((1, "qoqPct", "revenueQoqPct"), (4, "yoyPct", "revenueYoyPct")):
                prior = _period_offset(quarter, -lag)
                if quarter in totals or prior in totals:
                    baseline = financials.get(prior, {}).get("revenueBn")
                    value = entry.get("revenueBn")
                    entry[growth] = round((value / baseline - 1) * 100, 3) if baseline and value else None
                if quarter not in corrected and prior not in corrected:
                    continue
                for row in entry.get("officialRevenueSegments") or []:
                    if (row.get("memberKey") not in corrected.get(quarter, ())
                            and row.get("memberKey") not in corrected.get(prior, ())):
                        continue
                    row[metric] = None
                    if lag == 4:
                        row["mixYoyDeltaPp"] = None
                    if quarter in corrected:
                        row["mixPct"] = None
    if totals:
        for quarter in totals:
            for margin, _, delta in MARGIN_FIELDS:
                financials[quarter].pop(margin, None)
                financials[quarter].pop(delta, None)
                following = financials.get(_period_offset(quarter, 4))
                if following:
                    following.pop(delta, None)
        affected = totals | {_period_offset(q, 4) for q in totals}
        complete_margin_metrics(financials, quarters=sorted(affected & set(financials)))
    if normalized:
        enrich_growth_rows(financials, "officialRevenueSegments")
    if isinstance(history, dict):
        for quarter, entry in financials.items():
            if quarter in normalized or (quarter in history and any(
                    _period_offset(quarter, -lag) in corrected for lag in (1, 4))):
                if entry.get("officialRevenueSegments"):
                    history.setdefault(quarter, {})["segments"] = deepcopy(entry["officialRevenueSegments"])
    return payload
