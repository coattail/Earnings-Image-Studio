import unittest
from copy import deepcopy

from scripts.oil_history import repair_oil_history


class OilHistoryTests(unittest.TestCase):
    def repaired(self, company, revenue, keys):
        payload = {"id": company, "officialRevenueStructureHistory": {"quarters": {}},
                   "financials": {q: {"revenueBn": total, "officialRevenueSegments": [
                       {"memberKey": key, "valueBn": 1, "yoyPct": 999} for key in keys
                   ]} for q, total in revenue.items()}}
        self.assertIs(repair_oil_history(payload), payload)
        before = deepcopy(payload)
        self.assertEqual(repair_oil_history(payload), before)
        amounts = {}
        for q, entry in payload["financials"].items():
            rows = entry["officialRevenueSegments"]
            self.assertEqual(payload["officialRevenueStructureHistory"]["quarters"][q]["segments"], rows)
            self.assertTrue(all(r["sourceUrl"].startswith("https://www.sec.gov/") for r in rows))
            if q.endswith("Q4"):
                self.assertIn("comparativeSourceUrl", rows[0])
            amounts[q] = {r["memberKey"]: r["valueBn"] for r in rows}
        return amounts

    def test_chevron_global_sales_after_eliminations(self):
        amounts = self.repaired("chevron", {"2020Q4": 24.843, "2023Q3": 51.922, "2023Q4": 48.933},
                                ["upstream", "downstream"])
        self.assertEqual(amounts["2020Q4"]["allothersegments"], -0.058)
        self.assertEqual(amounts["2023Q3"], {"upstream": 10.858, "downstream": 41.032, "allothersegments": 0.032})
        self.assertAlmostEqual(sum(amounts["2023Q4"].values()), 48.933)

    def test_exxon_excludes_equity_income_and_other_nonsegment_amounts(self):
        amounts = self.repaired("exxon", {"2022Q1": 87.734, "2022Q2": 111.265, "2022Q4": 95.429},
                                ["salesotheroperatingrevenue", "incomefromequityaffiliates", "otherrevenue"])
        for rows in amounts.values():
            self.assertEqual(set(rows), {"energyproducts", "upstream", "chemicalproducts", "specialtyproducts"})
        self.assertEqual(amounts["2022Q1"]["energyproducts"], 66.568)
        self.assertEqual(amounts["2022Q2"]["upstream"], 11.059)
        self.assertAlmostEqual(sum(amounts["2022Q4"].values()), 93.147)

    def test_unrelated_or_mismatched_statements_stay_unchanged(self):
        for company in ("chevron", "exxon", "other"):
            payload = {"id": company, "financials": {"2022Q1": {"revenueBn": 1.25}}}
            self.assertEqual(repair_oil_history(deepcopy(payload)), payload)
