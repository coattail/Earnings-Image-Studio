"""Operating segment sales from the SEC business-segment tables (USD millions)."""
from copy import deepcopy

try:
    from .revenue_growth import enrich_growth_rows
except ImportError:
    from revenue_growth import enrich_growth_rows


# Chevron: Total Upstream, Total Downstream, Total All Other. The United
# States rows above these totals exclude international sales and precede
# intersegment eliminations. Use each segment's own FY and 9M for Q4.
_CVX = {
    "2018Q1": (7261, 28646, 61),
    "2018Q2": (7318, 33115, 58),
    "2018Q3": (8774, 33274, 57),
    "2018Q4": (33069 - 23353, 125597 - 95035, 236 - 176),
    "2019Q1": (8440, 25683, 66),
    "2019Q2": (7935, 28328, 60),
    "2019Q3": (7508, 27210, 61),
    "2019Q4": (31707 - 23883, 107912 - 81221, 246 - 187),
    "2020Q1": (8126, 21514, 65),
    "2020Q2": (4657, 11236, 33),
    "2020Q3": (5701, 18259, 37),
    "2020Q4": (26311 - 18484, 68083 - 51009, 77 - 135),
    "2021Q1": (9351, 21701, 24),
    "2021Q2": (9533, 26559, 25),
    "2021Q3": (11975, 30538, 39),
    "2021Q4": (43992 - 30859, 111490 - 78798, 124 - 88),
    "2022Q1": (14250, 38048, 16),
    "2022Q2": (15849, 49485, 38),
    "2022Q3": (18229, 45247, 32),
    "2022Q4": (63293 - 48328, 172308 - 132780, 116 - 86),
    "2023Q1": (12311, 36501, 30),
    "2023Q2": (10145, 37035, 36),
    "2023Q3": (10858, 41032, 32),
    "2023Q4": (45742 - 33314, 151038 - 114568, 133 - 98),
}
_CVX_DOCS = {
    "2019Q1": ("000009341019000014/cvx03312019-10qdoc.htm", "2019-05-02"),
    "2019Q2": ("000009341019000029/cvx06302019-10qdoc.htm", "2019-08-07"),
    "2019Q3": ("000009341019000038/cvx09302019-10qdoc.htm", "2019-11-07"),
    "2019Q4": ("000009341020000010/cvx12312019-10kdoc.htm", "2020-02-21"),
    "2020Q1": ("000009341020000020/cvx03312020-10qdoc.htm", "2020-05-06"),
    "2020Q2": ("000009341020000039/cvx-20200630.htm", "2020-08-05"),
    "2020Q3": ("000009341020000050/cvx-20200930.htm", "2020-11-05"),
    "2020Q4": ("000009341021000009/cvx-20201231.htm", "2021-02-25"),
    "2021Q1": ("000009341021000015/cvx-20210331.htm", "2021-05-06"),
    "2021Q2": ("000009341021000036/cvx-20210630.htm", "2021-08-05"),
    "2021Q3": ("000009341021000046/cvx-20210930.htm", "2021-11-04"),
    "2021Q4": ("000009341022000019/cvx-20211231.htm", "2022-02-24"),
    "2022Q1": ("000009341022000026/cvx-20220331.htm", "2022-05-04"),
    "2022Q2": ("000009341022000066/cvx-20220630.htm", "2022-08-04"),
    "2022Q3": ("000009341022000075/cvx-20220930.htm", "2022-11-03"),
    "2022Q4": ("000009341023000009/cvx-20221231.htm", "2023-02-23"),
    "2023Q1": ("000009341023000066/cvx-20230331.htm", "2023-05-04"),
    "2023Q2": ("000009341023000079/cvx-20230630.htm", "2023-08-03"),
    "2023Q3": ("000009341023000088/cvx-20230930.htm", "2023-11-02"),
    "2023Q4": ("000009341024000013/cvx-20231231.htm", "2024-02-26"),
}
_CVX_LABELS = (("upstream", "Upstream"), ("downstream", "Downstream"), ("allothersegments", "All Other Segments"))

# ExxonMobil: Sales and Other Operating Revenue, US + non-US by business.
# Keep the four businesses used by the existing XBRL hierarchy. The small
# corporate and financing line is separate and is never assigned to a product.
_XOM = {
    "2022Q1": (24853 + 41715, 2656 + 6343, 3094 + 4497, 1391 + 3178),
    "2022Q2": (34473 + 52804, 3958 + 7101, 3180 + 4497, 1653 + 3591),
    "2022Q4": (117824 + 188153 - 90650 - 144734, 14579 + 30585 - 10777 - 22214,
               10670 + 16949 - 8773 - 13207, 6152 + 13727 - 4659 - 10478),
}
_XOM_DOCS = {
    "2022Q1": ("000003408823000030/xom-20230331.htm", "2023-05-02"),
    "2022Q2": ("000003408823000048/xom-20230630.htm", "2023-08-01"),
    "2022Q3": ("000003408823000056/xom-20230930.htm", "2023-10-31"),
    "2022Q4": ("000003408823000020/xom-20221231.htm", "2023-02-22"),
}
_XOM_LABELS = (("energyproducts", "Energy Products"), ("upstream", "Upstream"),
               ("chemicalproducts", "Chemical Products"), ("specialtyproducts", "Specialty Products"))


def repair_oil_history(payload):
    cid = payload.get("id")
    if cid == "chevron":
        values, docs, labels, cik = _CVX, _CVX_DOCS, _CVX_LABELS, "93410"
    elif cid == "exxon":
        values, docs, labels, cik = _XOM, _XOM_DOCS, _XOM_LABELS, "34088"
    else:
        return payload
    # Some archived statements include other income. Do not allocate it.
    additional_totals = ({"2018Q1": {37764}} if cid == "chevron" else
                         {"2022Q1": {87734}, "2022Q2": {111265}, "2022Q4": {95429, 93164}})
    base = f"https://www.sec.gov/Archives/edgar/data/{cik}/"
    financials = payload.get("financials") or {}
    history = (payload.get("officialRevenueStructureHistory") or {}).get("quarters")
    changed = set()
    for q, amounts in values.items():
        entry = financials.get(q)
        if not entry or not entry.get("revenueBn") or entry.get("statementCurrency", "USD") != "USD":
            continue
        total = round(entry["revenueBn"] * 1000)
        if total != sum(amounts) and total not in additional_totals.get(q, set()):
            continue
        doc_q = q.replace("2018", "2019")  # 2019 filings include the 2018 comparatives.
        doc, date = docs[doc_q]
        rows = []
        for (key, name), amount in zip(labels, amounts):
            row = dict(memberKey=key, name=name, valueBn=amount / 1000, filingDate=date,
                       sourceUrl=base + doc, sourceForm="10-K" if q.endswith("Q4") else "10-Q")
            if q.endswith("Q4"):
                row.update(valueMethod="annual-minus-nine-months", comparativeSourceUrl=base + docs[doc_q[:4] + "Q3"][0])
            if total != sum(amounts):
                note = "partial-energy-product-disclosure" if cid == "exxon" else "partial-energy-business-disclosure"
                row.update(validationEligible=False, validationNotes=[note])
            rows.append(row)
        rows.sort(key=lambda r: -r["valueBn"])
        entry["officialRevenueSegments"] = rows
        changed.add(q)
    if not changed:
        return payload
    for q, entry in financials.items():
        year, n = int(q[:4]), int(q[-1])
        prior = f"{year-1}Q4" if n == 1 else f"{year}Q{n-1}"
        for row in entry.get("officialRevenueSegments") or []:
            if prior in changed:
                row.pop("qoqPct", None)
            if f"{year-1}Q{n}" in changed:
                row.pop("yoyPct", None)
                row.pop("mixYoyDeltaPp", None)
    enrich_growth_rows(financials, "officialRevenueSegments")
    if isinstance(history, dict):
        for q, entry in financials.items():
            if (q in changed or q in history) and entry.get("officialRevenueSegments"):
                history.setdefault(q, {})["segments"] = deepcopy(entry["officialRevenueSegments"])
    return payload
