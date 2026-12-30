"""Period-specific corrections shared by cache, refresh and publication builds."""
from __future__ import annotations

from copy import deepcopy

try:
    from .netflix_history import repair_netflix_history
    from .oil_history import repair_oil_history
    from .meituan_history import repair_meituan_history
    from .release_chart_quality import stamp_chart_quality
    from .margin_metrics import MARGIN_FIELDS, complete_margin_metrics
    from .revenue_growth import enrich_growth_rows
    from .alphabet_history import repair_alphabet_history
    from .asml_history import repair_asml_history
    from .samsung_history import repair_samsung_history
    from .ko_lly_history import repair_ko_lly_history
    from .revenue_history_corrections import apply_revenue_history_corrections
except ImportError:
    from netflix_history import repair_netflix_history
    from oil_history import repair_oil_history
    from meituan_history import repair_meituan_history
    from release_chart_quality import stamp_chart_quality
    from margin_metrics import MARGIN_FIELDS, complete_margin_metrics
    from revenue_growth import enrich_growth_rows
    from alphabet_history import repair_alphabet_history
    from asml_history import repair_asml_history
    from samsung_history import repair_samsung_history
    from ko_lly_history import repair_ko_lly_history
    from revenue_history_corrections import apply_revenue_history_corrections


def repair_historical_revenue(payload: dict) -> dict:
    company = payload.get("id")
    if company in {"chevron", "exxon"}:
        return repair_oil_history(payload)
    if company == "netflix":
        return repair_netflix_history(payload)
    if company == "meituan":
        return repair_meituan_history(payload)
    if company == "alphabet":
        return repair_alphabet_history(payload)
    if company == "samsung":
        return repair_samsung_history(payload)
    if company == "asml":
        return repair_asml_history(payload)
    if company in {"coca-cola", "eli-lilly"}:
        return repair_ko_lly_history(payload)
    if company in {"nvidia", "broadcom", "tesla", "berkshire", "jnj", "home-depot", "netease", "costco"}:
        return _repair_periods(payload)
    return apply_revenue_history_corrections(payload)


BERKSHIRE_REVENUE_SEGMENT_LABELS = {
    "insurancecorporateother": ("Insurance, Corporate & Other", "保险、企业及其他"),
    "pilottravelcentersllc": ("Pilot Travel Centers", "Pilot 旅行中心"),
    "mclanecompany": ("McLane Company", "麦克莱恩公司"),
    "manufacturingbusinesses": ("Manufacturing businesses", "制造业务"),
    "burlingtonnorthernsantafecorporation": ("BNSF Railway", "伯灵顿北方圣太菲铁路"),
    "berkshirehathawayenergycompany": ("Berkshire Hathaway Energy", "伯克希尔哈撒韦能源"),
    "serviceretailbusinesses": ("Service & Retail businesses", "服务与零售业务"),
}


BERKSHIRE_FY2026_Q1_REPORT_URL = "https://www.berkshirehathaway.com/qtrly/1stqtr26.pdf"


def berkshire_report_segments():
    # Note 24, pp. 26–27. Use the same table for both sides of each
    # comparison. XBRL customer contracts omit leasing and other revenues.
    amounts = {
        "insurancecorporateother": (25312 + 866, 25375 + 766),
        "pilottravelcentersllc": (11245, 10430),
        "mclanecompany": (11936, 12175),
        "manufacturingbusinesses": (20672, 18766),
        "burlingtonnorthernsantafecorporation": (5994, 5720),
        "berkshirehathawayenergycompany": (6661, 6356),
        "serviceretailbusinesses": (10989, 10137),
    }
    rows = []
    for key, (current, prior) in amounts.items():
        name, zh = BERKSHIRE_REVENUE_SEGMENT_LABELS[key]
        rows.append(dict(
            memberKey=key, name=name, nameZh=zh, valueBn=current / 1000,
            yoyPct=round((current / prior - 1) * 100, 2), qoqPct=None, suppressQoQGrowth=True,
            mixPct=round(current / 93675 * 100, 1),
            mixYoyDeltaPp=round((current / 93675 - prior / 89725) * 100, 1),
            sourceUrl=BERKSHIRE_FY2026_Q1_REPORT_URL, sourceForm="FY2026 Q1 Form 10-Q",
            filingDate="2026-05-02", supportLines=None, supportLinesZh=None,
            metricMode=None, validationEligible=False, validationNotes=[
                "operating-business-bucket-disclosure", "berkshire-stable-operating-business-taxonomy",
                "berkshire-fy2026-q1-official-report-supplement",
            ],
        ))
    return rows


def _repair_berkshire_pilot(q, entry, rows):
    key = "pilottravelcentersllc"
    pilot = rows.get(key)
    if not pilot:
        return False
    note = "berkshire-quarterized-from-neighbor-average"
    notes = pilot.get("validationNotes") or []
    if q == "2024Q4":
        # The 10-K has a discrete Oct–Dec context in official-segments/berkshire.json.
        flags = entry.get("qualityFlags") or []
        if "berkshire-quarterized-segment-outlier" in flags:
            entry["qualityFlags"] = [flag for flag in flags if flag != "berkshire-quarterized-segment-outlier"]
        if pilot.get("valueBn") == 10.721 and note not in notes:
            return False
        pilot.update(valueBn=10.721, periodStart="2024-10-01", periodEnd="2024-12-31",
                     sourceUrl="https://www.sec.gov/Archives/edgar/data/1067983/000095017025025210/brka-20241231_htm.xml",
                     sourceForm="10-K", filingDate="2025-02-24", validationNotes=[n for n in notes if n != note])
        return True
    if note in notes:
        # Never publish a neighboring quarter as a reported amount.
        del rows[key]
        entry["officialRevenueSegments"] = list(rows.values())
        return True
    return False


# Values in millions of USD, sourced from the "Quarterly data" tables for
# 2018-20 and the consolidated income statements in the repository's
# stockanalysis-financials/berkshire.json for 2021-25. For those five years
# we also require gross profit + cost of sales to confirm the same total.
_BERKSHIRE_TOTALS = {
    2018: (58473, 62200, 63450, 63714),
    2019: (60678, 63598, 64972, 65368),
    2020: (61265, 56840, 63024, 64381),
    2021: (64599, 69114, 70583, 71889),
    2022: (70843, 76201, 76904, 78072),
    2023: (85393, 92503, 93210, 93376),
    2024: (89869, 93653, 92995, 94916),
    2025: (89725, 92515, 94972, 94232),
}


def _berkshire_total(q, entry, rows):
    year = int(q[:4])
    if year not in _BERKSHIRE_TOTALS or "insurancecorporateother" not in rows:
        return False
    total = _BERKSHIRE_TOTALS[year][int(q[-1]) - 1] / 1000
    # XBRL's revenue-from-contracts subtotal excludes the insurance line.
    subtotal = sum(row["valueBn"] for key, row in rows.items() if key != "insurancecorporateother")
    if abs(subtotal - entry["revenueBn"]) > .002 or entry["revenueBn"] == total:
        return False
    if year >= 2021:
        if abs((entry.get("grossProfitBn") or 0) + (entry.get("costOfRevenueBn") or 0) - total) > .002:
            return False
        url = "https://stockanalysis.com/stocks/brk.b/financials/?p=quarterly"
    else:
        year = max(2019, year)
        url = f"https://www.berkshirehathaway.com/{year}ar/{year}10-k.pdf#page={113 if year == 2019 else 117}"
    entry["revenueBn"] = total
    entry.setdefault("fieldSources", {})["revenueBn"] = dict(
        adapterId="consolidated_quarterly_revenue", label="Consolidated quarterly revenue", sourceUrl=url)
    return True


# 2018 statements of operations in USD thousands. Q4 = annual less nine months.
_TESLA_2018 = {
    "2018Q1": (2735317, 410022, 263412, "000156459018011086/tsla-10q_20180331.htm"),
    "2018Q2": (3357681, 374408, 270142, "000156459018019254/tsla-10q_20180630.htm"),
    "2018Q3": (6098766, 399317, 326330, "000156459018026353/tsla-10q_20180930.htm"),
    "2018Q4": (18514983 - 12191764, 1555244 - 1183747, 1391041 - 859884,
               "000156459019003165/tsla-10k_20181231.htm"),
}
_TESLA_SEC = "https://www.sec.gov/Archives/edgar/data/1318605/"
_NVIDIA_PLATFORMS = "https://www.sec.gov/Archives/edgar/data/1045810/000104581019000007/q4fy19cfocommentary.htm"
_NETEASE_TABLE = "https://ir.netease.com/static-files/9e2e8211-07cc-4e50-8b27-de6a1f4e6616#page=14"


_COSTCO_REPORT = "https://www.sec.gov/Archives/edgar/data/909832/000090983218000013/R32.htm"
_COSTCO_SALES_AND_FEES = {"2018-02-18": (32279, 716), "2018-05-13": (31624, 737), "2018-09-02": (43414, 997)}
_JNJ_REPORT = "https://www.sec.gov/Archives/edgar/data/200406/000020040619000009/R49.htm"
_JNJ_2018 = {
    "2018-04-01": (3398, 9844, 6767), "2018-07-01": (3504, 10354, 6972),
    "2018-09-30": (3415, 10346, 6587), "2018-12-30": (3536, 10190, 6668),
}


def _costco_sales(entry, rows):
    values = _COSTCO_SALES_AND_FEES.get(entry.get("periodEnd"))
    if not values or set(rows) != {"membership"} or rows["membership"]["valueBn"] != values[1] / 1000:
        return False
    sales, fees = values
    if entry["revenueBn"] not in {sales / 1000, (sales + fees) / 1000}:
        return False
    if entry["revenueBn"] == sales / 1000:
        entry["revenueBn"] = (sales + fees) / 1000
        if values == (32279, 716):
            # FY18 Q2 merchandise cost, SG&A and preopening expenses from R32.
            entry.update(costOfRevenueBn=28.733, grossProfitBn=4.262, sgnaBn=3.234,
                         otherOpexBn=.012, operatingExpensesBn=3.246)
        for field in ("revenueBn", "grossProfitBn", "operatingExpensesBn", "otherOpexBn"):
            entry.setdefault("fieldSources", {})[field] = dict(
                adapterId="quarterly_results", label="FY2018 quarterly results", sourceUrl=_COSTCO_REPORT)
    entry["officialRevenueSegments"] = [
        dict(memberKey="netsales", name="Net sales", nameZh="净销售额", valueBn=sales / 1000,
             sourceUrl=_COSTCO_REPORT, sourceForm="10-K", periodEnd=entry["periodEnd"]), rows["membership"]]
    return True


def _difference(entry, known, key, name, zh):
    # Only for an exhaustive, issuer-specific partition of this same period.
    value = round(entry["revenueBn"] - sum(row["valueBn"] for row in known), 6)
    if value <= 0:
        return None
    return dict(memberKey=key, name=name, nameZh=zh, valueBn=value, syntheticResidual=True,
                valueMethod="consolidated-less-disclosed-components", periodEnd=entry.get("periodEnd"),
                sourceUrl=known[0].get("sourceUrl"), filingDate=known[0].get("filingDate"))


def _period_rows(cid, q, entry, rows):
    if cid == "tesla":
        if q in _TESLA_2018:
            auto, energy, service, doc = _TESLA_2018[q]
            if abs((auto + energy + service) / 1e6 - entry["revenueBn"]) > .00051:
                return None
            values = [("auto", "Automotive", auto), ("energygenerationstorage", "Energy Generation & Storage", energy),
                      ("services", "Services and other", service)]
            result = [dict(memberKey=key, name=name, valueBn=value / 1e6, sourceUrl=_TESLA_SEC + doc,
                           sourceForm="10-K" if q.endswith("Q4") else "10-Q") for key, name, value in values]
            if q.endswith("Q4"):
                for row in result:
                    row.update(valueMethod="annual-minus-nine-months", comparativeSourceUrl=_TESLA_SEC + _TESLA_2018["2018Q3"][3])
            return result
        # Auto sales (excluding credits/leases) and automotive revenue
        # were mixed in the archived XBRL rows. Services and Energy are disjoint.
        if "2019Q1" <= q <= "2022Q4" and set(rows) <= {"services", "energygenerationstorage", "auto"} and len(rows) >= 2:
            if "services" not in rows or "energygenerationstorage" not in rows:
                return None
            known = [rows["services"], rows["energygenerationstorage"]]
            auto = _difference(entry, known, "auto", "Automotive", "汽车业务")
            if auto and (rows.get("auto", {}).get("syntheticResidual") or rows.get("auto", {}).get("valueBn") != auto["valueBn"]):
                return known + [auto]
    if cid == "home-depot" and q <= "2026Q1":
        # Note 2 of the 10-K includes related services in the three lines.
        materials, tools, decor = ("majorproductline" + k for k in ("buildingmaterials", "hardlines", "dcor"))
        if set(rows) in ({materials, tools, "services"}, {materials, tools, decor, "services"}):
            known = [rows[materials], rows[tools]]
            last = rows.get(decor) or _difference(entry, known, decor, "Décor", "装饰用品")
            if last and abs(sum(r["valueBn"] for r in known + [last]) - entry["revenueBn"]) < .003:
                return known + [last]
        if set(rows) == {"services"} and "2024Q3" <= q <= "2026Q1":
            products = _difference(entry, [rows["services"]], "products", "Products", "产品")
            if products:
                return [products, rows["services"]]
    if cid == "jnj" and entry.get("periodEnd") in _JNJ_2018 and set(rows) == {"consumer", "innovativemedicine"}:
        consumer, medicine, devices = _JNJ_2018[entry["periodEnd"]]
        if (rows["consumer"]["valueBn"] == consumer / 1000 and rows["innovativemedicine"]["valueBn"] == medicine / 1000
                and entry["revenueBn"] == (consumer + medicine + devices) / 1000):
            return [rows["innovativemedicine"], dict(memberKey="medtech", name="Medical Devices",
                    nameZh="医疗器械", valueBn=devices / 1000, periodEnd=entry["periodEnd"],
                    sourceForm="10-K", sourceUrl=_JNJ_REPORT), rows["consumer"]]
    if cid == "jnj" and set(rows) == {"consumer", "innovativemedicine", "medtech"}:
        continuing = [rows["innovativemedicine"], rows["medtech"]]
        if abs(sum(r["valueBn"] for r in continuing) - entry["revenueBn"]) < .001:
            return continuing
    if cid == "netease" and q == "2018Q4" and abs(entry["revenueBn"] - 19.844275) < .001:
        # The Q4 PDF's adjacent annual column was previously used for the last line.
        values = {"gamesandrelatedvalueaddedservices": 11019553, "ecommerce": 6678673,
                  "advertisingservices": 760538, "innovativebusinessesandothers": 1385511}
        if set(rows) == set(values):
            return [dict(name=rows[key]["name"], memberKey=key, valueBn=value / 1e6,
                         sourceUrl=_NETEASE_TABLE, sourceForm="IR PDF", filingDate="2019-05-15")
                    for key, value in values.items()]
    if cid == "nvidia" and q in {"2018Q1", "2019Q1"}:
        values = (1739, 254, 606, 132, 180) if q == "2018Q1" else (954, 293, 679, 163, 116)
        labels = [("gaming", "Gaming"), ("professionalvisualization", "Professional Visualization"),
                  ("datacenter", "Data Center"), ("automotive", "Automotive"), ("oemip", "OEM and IP")]
        if sum(values) / 1000 == entry["revenueBn"]:
            return [dict(name=name, memberKey=key, valueBn=value / 1000, sourceUrl=_NVIDIA_PLATFORMS,
                         filingDate="2019-02-14", sourceForm="8-K") for (key, name), value in zip(labels, values)]
    return None


def _repair_periods(payload):
    cid = payload["id"]
    financials = payload.get("financials") or {}
    history = (payload.get("officialRevenueStructureHistory") or {}).get("quarters") or {}
    changed, totals, pilot_changes = set(), set(), set()
    for q, entry in financials.items():
        if not entry.get("revenueBn"):
            continue
        if (cid, q) in {("nvidia", "2020Q2"), ("nvidia", "2020Q3"), ("broadcom", "2018Q1")}:
            year, fq = ("2021", f"Q{int(q[-1]) - 1}") if cid == "nvidia" else ("2018", "Q1")
            entry.update(fiscalYear=year, fiscalQuarter=fq, fiscalLabel=f"FY{year} {fq}")
        original = entry.get("officialRevenueSegments") or []
        rows = {r.get("memberKey"): r for r in original}
        if cid == "jnj" and entry.get("periodEnd") == "2023-01-01" and entry.get("fiscalQuarter") == "Q4":
            entry.update(fiscalYear="2022", fiscalLabel="FY2022 Q4")
        if cid == "costco":
            prior_revenue = entry["revenueBn"]
            if _costco_sales(entry, rows):
                changed.add(q)
                if prior_revenue != entry["revenueBn"]:
                    totals.add(q)
            continue
        if cid == "berkshire" and _repair_berkshire_pilot(q, entry, rows):
            changed.add(q)
            pilot_changes.add(q)
        if cid == "berkshire" and q == "2026Q1" and entry["revenueBn"] == 93.675:
            segments = berkshire_report_segments()
            if original != segments:
                entry["officialRevenueSegments"] = segments
                changed.add(q)
            if q in history:
                history[q].update(segments=deepcopy(segments), sourceUrl=BERKSHIRE_FY2026_Q1_REPORT_URL,
                                  sourceForm="FY2026 Q1 Form 10-Q", filingDate="2026-05-02")
            continue
        if cid == "berkshire" and _berkshire_total(q, entry, rows):
            totals.add(q)
            changed.add(q)
        replacement = _period_rows(cid, q, entry, rows)
        if replacement and replacement != original:
            entry["officialRevenueSegments"] = replacement
            changed.add(q)
    if not changed:
        return payload
    for q, entry in financials.items():
        year, number = int(q[:4]), int(q[-1])
        prior = f"{year-1}Q4" if number == 1 else f"{year}Q{number-1}"
        last_year = f"{year-1}Q{number}"
        if q in totals:
            for margin, _, _ in MARGIN_FIELDS:
                entry.pop(margin, None)
            provenance = (payload.get("unifiedExtraction") or {}).get("provenance", {})
            if q in provenance:
                provenance[q].update(deepcopy(entry["fieldSources"]))
        if q in totals or last_year in totals:
            for _, _, delta in MARGIN_FIELDS:
                entry.pop(delta, None)
        for previous, metric, growth in ((prior, "qoqPct", "revenueQoqPct"), (last_year, "yoyPct", "revenueYoyPct")):
            if q in totals or previous in totals:
                baseline = financials.get(previous, {}).get("revenueBn")
                entry[growth] = round((entry["revenueBn"] / baseline - 1) * 100, 3) if baseline else None
            if q not in changed and previous not in changed:
                continue
            for row in entry.get("officialRevenueSegments") or []:
                if cid == "berkshire" and q == "2026Q1" and row.get("sourceUrl") == BERKSHIRE_FY2026_Q1_REPORT_URL:
                    continue  # Both comparative columns come from Note 24.
                if q in changed:
                    row.pop("mixPct", None)
                if metric == "yoyPct":
                    row.pop("mixYoyDeltaPp", None)
                if cid != "berkshire" or (row.get("memberKey") == "pilottravelcentersllc"
                                          and (q in pilot_changes or previous in pilot_changes)):
                    row.pop(metric, None)
    if totals:
        complete_margin_metrics(financials)
    enrich_growth_rows(financials, "officialRevenueSegments")
    # A corrected historical period may still carry a stale publication block.
    # Re-run its full contract using only the information available up to then.
    for q in changed:
        if financials[q].get("chartQuality"):
            stamp_chart_quality({**payload, "financials": {key: row for key, row in financials.items() if key <= q}})
    for q, entry in financials.items():
        if q in history and (entry.get("officialRevenueSegments") or q in pilot_changes):
            history[q]["segments"] = deepcopy(entry["officialRevenueSegments"])
    return payload
