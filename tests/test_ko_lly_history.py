"""Regression coverage for non-additive XBRL axes and cumulative quarters."""
from copy import deepcopy
import json
from pathlib import Path
import unittest

from scripts.ko_lly_history import repair_ko_lly_history

ROOT = Path(__file__).resolve().parents[1]


def segments(entry):
    return {row["memberKey"]: row["valueBn"] for row in entry["officialRevenueSegments"]}


class HistoricalTablesTests(unittest.TestCase):
    def test_lilly_does_not_add_individual_drugs_or_duplicate_comparatives(self):
        data = [
            ("cardiometabolichealth", 5.493), ("diabetesobesity", 5.493),
            ("oncology", 1.810), ("mounjaro", 1.806), ("immunology", .834),
            ("neuroscience", .389), ("otherproducttotal", .242),
            ("productserviceother", .041), ("collaborationotherrevenue", .972),
        ]
        entry = {"revenueBn": 8.768, "officialRevenueSegments": [
            dict(memberKey=k, valueBn=v, sourceUrl="https://example.org/10q") for k, v in data]}
        payload = {"id": "eli-lilly", "financials": {"2024Q1": entry}}
        repair_ko_lly_history(payload)
        self.assertEqual(segments(entry), {
            "cardiometabolichealth": 5.493, "oncology": 1.810, "immunology": .834,
            "neuroscience": .389, "productserviceother": .242,
        })
        self.assertEqual(payload["officialRevenueStructureHistory"]["quarters"]["2024Q1"]["segments"],
                         entry["officialRevenueSegments"])

    def test_ko_uses_the_quarter_not_the_full_year_or_six_month_table(self):
        financials = {
            "2025Q4": {"revenueBn": 11.822, "displayScaleFactor": 4.055236},
            "2026Q1": {"periodEnd": "2026-04-03", "revenueBn": None},
            "2026Q2": {"periodEnd": "2026-07-03", "revenueBn": 13.38},
            "2026Q3": {"periodEnd": "2026-07-03", "revenueBn": .001},
            "2026Q4": {"periodEnd": "2026-10-02", "revenueBn": 13.38, "revenueQoqPct": 1337900},
        }
        payload = {"id": "coca-cola", "financials": financials,
                   "officialRevenueStructureHistory": {"quarters": {"2026Q3": {"displayRevenueBn": 25.852}}}}
        repair_ko_lly_history(payload)
        self.assertEqual(payload["quarters"], ["2025Q4", "2026Q1", "2026Q2", "2026Q3"])
        self.assertEqual(financials["2025Q4"]["displayScaleFactor"], 1)
        self.assertEqual(segments(financials["2025Q4"])["northamerica"], 4.943)
        self.assertEqual(financials["2025Q4"]["officialRevenueReconciliation"]["valueBn"], -.156)
        self.assertEqual(financials["2026Q1"]["revenueBn"], 12.472)
        self.assertEqual(financials["2026Q2"]["periodEnd"], "2026-07-03")
        self.assertEqual(financials["2026Q3"]["periodEnd"], "2026-10-02")
        self.assertEqual(financials["2026Q3"]["revenueQoqPct"], 0)
        self.assertEqual(segments(financials["2026Q3"])["northamerica"], 5.386)
        self.assertEqual(payload["officialRevenueStructureHistory"]["quarters"]["2026Q3"]["displayRevenueBn"], 13.38)

    def test_all_audited_periods_reconcile_and_rebuild_identically(self):
        periods = [f"{year}Q{q}" for year in range(2018, 2027) for q in range(1, 5) if (year, q) <= (2026, 3)]
        for company in ("eli-lilly", "coca-cola"):
            payload = json.loads((ROOT / "data/cache" / (company + ".json")).read_text())
            self.assertEqual(repair_ko_lly_history(deepcopy(payload)), payload)
            for quarter in periods:
                with self.subTest(company=company, quarter=quarter):
                    entry = payload["financials"][quarter]
                    rows = entry["officialRevenueSegments"]
                    self.assertEqual(entry["calendarQuarter"], quarter)
                    self.assertEqual(entry["fiscalQuarter"], quarter[-2:])
                    self.assertEqual(len(segments(entry)), len(rows))
                    self.assertGreaterEqual(len(rows), 5)
                    adjustment = entry.get("officialRevenueReconciliation", {}).get("valueBn", 0)
                    self.assertAlmostEqual(sum(segments(entry).values()) + adjustment, entry["revenueBn"], delta=.003)
                    for row in rows:
                        self.assertTrue(row["sourceUrl"].startswith("https://www.sec.gov/"))
                        self.assertAlmostEqual(row["mixPct"], 100 * row["valueBn"] / entry["revenueBn"], delta=.051)
                        if quarter.endswith("Q4"):
                            self.assertEqual(row["valueMode"], "annual-minus-nine-months")
                            self.assertNotEqual(row["sourceUrl"], row["nineMonthSourceUrl"])

    def test_different_disclosure_and_future_period_survive(self):
        future = {"periodEnd": "2026-12-31", "revenueBn": 14,
                  "officialRevenueSegments": [{"memberKey": "new", "valueBn": 14, "yoyPct": 9}]}
        revised = {"periodEnd": "2019-03-29", "revenueBn": 9.1}
        payload = {"id": "coca-cola", "financials": {"2019Q1": deepcopy(revised), "2026Q4": deepcopy(future)}}
        repair_ko_lly_history(payload)
        self.assertEqual(payload["financials"]["2026Q4"], future)
        self.assertEqual(payload["financials"]["2019Q1"], revised)


if __name__ == "__main__":
    unittest.main()
