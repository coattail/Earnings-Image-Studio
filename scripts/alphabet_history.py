"""Recover Alphabet's advertising and non-advertising revenue disclosures."""
from __future__ import annotations

from copy import deepcopy

try:
    from .revenue_growth import enrich_growth_rows
except ImportError:
    from revenue_growth import enrich_growth_rows


_SEC = "https://www.sec.gov/Archives/edgar/data/1652044/"
# Quarterly revenue-source tables, USD millions. In 2018 Q1–Q3 the Google
# properties figure includes YouTube ads, and Google other includes Cloud.
# The expanded 8-K only restated Q4 and annual figures for 2018. Do not
# distribute a full-year subtotal across the intervening quarters.
# Columns: Google properties or Search & other, YouTube ads, Google Network,
# Google other, Cloud, Other Bets, separately reported hedging gain/(loss).
_DISCLOSURES = {
    "2018Q1": ("2019-04-30", "000165204419000015/goog10-qq12019.htm", 21998, None, 4644, 4354, None, 150, None),
    "2018Q2": ("2019-07-26", "000165204419000023/goog10-qq22019.htm", 23262, None, 4825, 4425, None, 145, None),
    "2018Q3": ("2019-10-29", "000165204419000032/goog10-qq32019.htm", 24054, None, 4900, 4640, None, 146, None),
    "2018Q4": ("2020-02-03", "000165204420000004/googexhibit991q42019.htm", 23320, 3605, 5593, 4771, 1709, 154, 124),
    "2019Q1": ("2020-04-29", "000165204420000021/goog-20200331.htm", 22547, 3025, 5015, 3620, 1825, 170, 137),
    "2019Q2": ("2020-07-31", "000165204420000032/goog-20200630.htm", 23642, 3603, 5249, 4080, 2100, 162, 108),
    "2019Q3": ("2020-10-30", "000165204420000050/goog-20200930.htm", 24741, 3804, 5251, 4050, 2379, 155, 119),
    "2019Q4": ("2020-02-03", "000165204420000004/googexhibit991q42019.htm", 27185, 4717, 6032, 5264, 2614, 172, 91),
    "2020Q1": ("2020-04-29", "000165204420000021/goog-20200331.htm", 24502, 4038, 5223, 4435, 2777, 135, 49),
    "2020Q2": ("2020-07-31", "000165204420000032/goog-20200630.htm", 21319, 3812, 4736, 5124, 3007, 148, 151),
    "2020Q3": ("2020-10-30", "000165204420000050/goog-20200930.htm", 26338, 5037, 5720, 5478, 3444, 178, -22),
    "2020Q4": ("2021-02-02", "000165204421000006/googexhibit991q420.htm", 31903, 6885, 7411, 6674, 3831, 196, -2),
}


def _tables(quarter):
    filed, path, properties, youtube, network, other, cloud, bets, hedge = _DISCLOSURES[quarter]
    source = dict(sourceUrl=_SEC + path, filingDate=filed, sourceForm="8-K" if "exhibit" in path else "10-Q")

    def row(key, name, zh, amount, **extra):
        return dict(memberKey=key, name=name, nameZh=zh, valueBn=amount / 1000, **source, **extra)

    # Preserve the same member identifiers as the newer ad-funnel renderer.
    # Google Network is broader than AdMob, and Google other is broader than Play.
    details = [row("admob", "Google Network", "谷歌广告网络", network)]
    segments = [row("adrevenue", "Ad Revenue", "广告收入", properties + (youtube or 0) + network)]
    if youtube is None:
        details.insert(0, row("googleproperties", "Google properties", "谷歌自有平台", properties,
                              supportLines=["Includes YouTube ads"], supportLinesZh=["含 YouTube 广告"]))
        segments.extend([
            row("googleotherinclcloud", "Google other incl. Cloud", "谷歌其他收入（含云）", other),
            row("otherbets", "Other Bets", "其他创新业务", bets),
        ])
    else:
        details.insert(0, row("searchadvertising", "Google Search & other", "谷歌搜索及其他", properties))
        details.append(row("youtube", "YouTube ads", "YouTube 广告", youtube))
        segments.extend([
            row("googleplay", "Google other", "订阅、平台及设备", other),
            row("googlecloud", "Google Cloud", "谷歌云", cloud),
            row("otherrevenue", "Other Bets & hedging", "其他创新业务与套期保值", bets + hedge,
                supportLines=["Other Bets + hedging"], supportLinesZh=["其他创新业务及套期保值损益"]),
        ])
    for item in details:
        item["targetName"] = "Ad Revenue"
    return segments, details


def repair_alphabet_history(payload):
    """Replace partial XBRL facts only when both levels tie to a single table."""
    if payload.get("id") != "alphabet":
        return payload
    financials = payload.get("financials") or {}
    changed = set()
    for quarter in _DISCLOSURES:
        entry = financials.get(quarter) or {}
        if not entry.get("revenueBn") or entry.get("statementCurrency") not in (None, "USD"):
            continue
        segments, details = _tables(quarter)
        if abs(sum(r["valueBn"] for r in segments) - entry["revenueBn"]) > .0005:
            continue
        if abs(sum(r["valueBn"] for r in details) - segments[0]["valueBn"]) > .0005:
            continue
        entry.update(officialRevenueSegments=segments, officialRevenueDetailGroups=details,
                     officialRevenueStyle="ad-funnel-bridge", officialSegmentAxis="ProductOrServiceAxis",
                     revenueClassificationSourceUrl=segments[0]["sourceUrl"])
        changed.add(quarter)
    if changed:
        # 2021 still uses these rows as comparison periods. Recalculate missing
        # comparisons against the actual subtotals and their individual details.
        comparable = {q: e for q, e in financials.items() if q in changed or q.startswith("2021Q")}
        for field in ("officialRevenueSegments", "officialRevenueDetailGroups"):
            enrich_growth_rows(comparable, field)
    history = payload.setdefault("officialRevenueStructureHistory", {}).setdefault("quarters", {})
    for quarter, entry in financials.items():
        segments = entry.get("officialRevenueSegments") or []
        details = entry.get("officialRevenueDetailGroups") or []
        if "2021Q1" <= quarter <= "2026Q2" and entry.get("officialRevenueStyle") == "ad-funnel-bridge":
            # The Q3 FY23 10-Q still says Google other. The FY23 10-K names
            # that same line Google subscriptions, platforms, and devices.
            labels = {
                "googleplay": ("Google other" if quarter < "2023Q4" else "Subscriptions, Platforms & Devices",
                               "订阅、平台及设备"),
                "admob": ("Google Network", "谷歌广告网络"),
                "searchadvertising": ("Google Search & other", "谷歌搜索及其他"),
                "youtube": ("YouTube ads", "YouTube 广告"),
                "otherrevenue": ("Other Bets & hedging", "其他创新业务与套期保值"),
            }
            for row in segments + details:
                if row.get("memberKey") in labels:
                    row["name"], row["nameZh"] = labels[row["memberKey"]]
            if quarter == "2023Q4":
                entry["sankeyPreserveOfficialLabels"] = True
        elif quarter not in changed:
            continue
        if segments and (quarter in changed or quarter in history):
            history.setdefault(quarter, {}).update(
                segments=deepcopy(segments), detailGroups=deepcopy(details), style=entry.get("officialRevenueStyle"),
            )
    return payload
