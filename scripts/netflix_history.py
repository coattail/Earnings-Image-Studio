"""Reconcile Netflix regional streaming with separately reported US DVD revenue."""
from copy import deepcopy
from math import isclose

try:
    from .revenue_growth import enrich_growth_rows
except ImportError:
    from revenue_growth import enrich_growth_rows

_SEC = "https://www.sec.gov/Archives/edgar/data/1065280/"
Q1_20 = ("2020-04-21", "10-Q", _SEC + "000106528020000155/form10qq120.htm")
Q2_20 = ("2020-07-20", "10-Q", _SEC + "000106528020000309/form10qq220.htm")
Q3_20 = ("2020-10-22", "10-Q", _SEC + "000106528020000451/form10qq320.htm")
Q1_22 = ("2022-04-21", "10-Q", _SEC + "000106528022000145/nflx-20220331.htm")
Q2_22 = ("2022-07-22", "10-Q", _SEC + "000106528022000257/nflx-20220630.htm")
Q3_22 = ("2022-10-20", "10-Q", _SEC + "000106528022000368/nflx-20220930.htm")
Q1_23 = ("2023-04-21", "10-Q", _SEC + "000106528023000120/nflx-20230331.htm")
Q2_23 = ("2023-07-21", "10-Q", _SEC + "000106528023000198/nflx-20230630.htm")
Q3_23 = ("2023-10-20", "10-Q", _SEC + "000106528023000273/nflx-20230930.htm")
FY20 = ("2021-01-28", "10-K", _SEC + "000106528021000040/nflx-20201231.htm")
FY23 = ("2024-01-26", "10-K", _SEC + "000106528024000030/nflx-20231231.htm")
Q1_19 = ("2019-04-18", "10-Q", _SEC + "000106528019000157/form10q_q119.htm")
Q2_19 = ("2019-07-19", "10-Q", _SEC + "000106528019000260/form10qq219.htm")
Q3_19 = ("2019-10-18", "10-Q", _SEC + "000106528019000368/form10qq319.htm")
REGIONS = ("2019-12-16", "8-K", _SEC + "000106528019000441/a2019regionalreporting.htm")

# SEC filings, USD thousands. Each year's rows are Q1, Q2, Q3 and FY.
# 2018 regions come from the December 2019 restatement, DVD from 10-Q
# comparative columns. Later 10-Qs report both disclosures. Netflix ended
# DVD service in September 2023, leaving the subsequent regional rows complete.
_LABELS = (("UCAN", "美国和加拿大"), ("EMEA", "欧洲、中东及非洲"),
           ("LATAM", "拉丁美洲"), ("APAC", "亚太地区"), ("DVD", "DVD 租赁"))
_REPORTED = {
    2018: (
        (Q1_19, (1976157, 886649, 540182, 199117, 98751)),
        (Q2_19, (2049546, 975497, 568071, 221252, 92904)),
        (Q3_19, (2094850, 1004749, 562307, 248691, 88777)),
        (FY20, (8281532, 3963707, 2237697, 945816, 365589)),
    ),
    2019: (
        (Q1_20, (2256851, 1233379, 630472, 319602, 80688)),
        (Q2_20, (2501199, 1319087, 677136, 349494, 76200)),
        (Q3_20, (2621250, 1428040, 741434, 382304, 71877)),
        (FY20, (10051208, 5543067, 2795434, 1469521, 297217)),
    ),
    2020: (
        (Q1_20, (2702776, 1723474, 793453, 483660, 64328)),
        (Q2_20, (2839670, 1892537, 785368, 569140, 61571)),
        (Q3_20, (2933445, 2019083, 789384, 634891, 58834)),
        (FY20, (11455396, 7772252, 3156727, 2372300, 239381)),
    ),
    2021: (
        (Q1_22, (3170972, 2343674, 836647, 762414, 49575)),
        (Q2_22, (3234643, 2400480, 860882, 799480, 46292)),
        (Q3_22, (3257697, 2432239, 915297, 834002, 44232)),
        (FY23, (12972100, 9699819, 3576976, 3266601, 182348)),
    ),
    2022: (
        (Q1_22, (3350424, 2561831, 998948, 916754, 39810)),
        (Q2_22, (3537863, 2457235, 1030234, 907719, 37090)),
        (Q3_22, (3601565, 2375814, 1023945, 889037, 35228)),
        (FY23, (14084643, 9745015, 4069973, 3570221, 145698)),
    ),
    2023: (
        (Q1_23, (3608645, 2517641, 1070192, 933523, 31502)),
        (Q2_23, (3599448, 2562170, 1077435, 919273, 28975)),
        (Q3_23, (3735133, 2693146, 1142811, 948216, 22362)),
    ),
}


def repair_netflix_history(payload):
    if payload.get("id") != "netflix":
        return payload
    financials = payload.get("financials") or {}
    changed = {}
    for year, records in _REPORTED.items():
        for number, (source, values) in enumerate(records, 1):
            quarter = f"{year}Q{number}"
            entry = financials.get(quarter) or {}
            if number == 4:
                values = [v - sum(row[i] for _, row in records[:3]) for i, v in enumerate(values)]
            if (entry.get("statementCurrency", "USD") != "USD"
                    or not isclose(entry.get("revenueBn") or 0, sum(values) / 1e6, abs_tol=0.0005)):
                continue
            segments = []
            for (name, zh), value in zip(_LABELS, values):
                date, form, url = REGIONS if year == 2018 and name != "DVD" and number < 4 else source
                row = dict(name=name, nameZh=zh, memberKey=name.lower(), valueBn=value / 1e6,
                           filingDate=date, sourceForm=form, sourceUrl=url)
                if number == 4:
                    prior_sources = [s[2] for s, _ in records[:3]]
                    if year == 2018 and name != "DVD":
                        prior_sources = [REGIONS[2]]
                    row.update(derivation="FY - Q1 - Q2 - Q3", componentSourceUrls=prior_sources)
                segments.append(row)
            entry["officialRevenueSegments"] = segments
            entry["officialRevenueStyle"] = "netflix-regional-revenue"
            entry.pop("officialSegmentAxis", None)
            changed[quarter] = entry

    enrich_growth_rows(changed, "officialRevenueSegments")
    for quarter, entry in changed.items():
        history = payload.setdefault("officialRevenueStructureHistory", {}).setdefault("quarters", {})
        history.setdefault(quarter, {}).update(
            segments=deepcopy(entry["officialRevenueSegments"]), style=entry["officialRevenueStyle"])
    return payload
