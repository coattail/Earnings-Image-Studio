import unittest
from copy import deepcopy

from scripts.build_dataset import apply_berkshire_display_normalizations, supplement_berkshire_earnings_release_financials
from scripts.historical_revenue import repair_historical_revenue


class BerkshireHistoryTests(unittest.TestCase):
    def test_contract_rows_cannot_displace_operating_segments(self):
        payload = {"id": "berkshire", "financials": {}}
        supplement_berkshire_earnings_release_financials(payload)
        entry = payload["financials"]["2026Q1"]
        expected = deepcopy(entry["officialRevenueSegments"])
        history = payload["officialRevenueStructureHistory"]["quarters"]["2026Q1"]
        history.update(sourceUrl="contracts", segments=[])
        for row, value in zip(entry["officialRevenueSegments"], (26.461, 11.209, 11.728, 19.211, 5.921, 6.463, 8.605)):
            row.update(valueBn=value, sourceUrl="contracts")
        repair_historical_revenue(payload)
        self.assertEqual(entry["officialRevenueSegments"], expected)
        self.assertEqual(history["segments"], expected)
        self.assertEqual(history["sourceUrl"], "https://www.berkshirehathaway.com/qtrly/1stqtr26.pdf")
        self.assertEqual([row["valueBn"] for row in expected], [26.178, 11.245, 11.936, 20.672, 5.994, 6.661, 10.989])
        self.assertAlmostEqual(sum(row["valueBn"] for row in expected), 93.675)
        self.assertEqual(expected[1]["yoyPct"], 7.81)
        self.assertEqual(expected[1]["mixYoyDeltaPp"], round((11245 / 93675 - 10430 / 89725) * 100, 1))
        self.assertIsNone(expected[1]["qoqPct"])
        before = deepcopy(payload)
        self.assertEqual(repair_historical_revenue(payload), before)

    def test_pilot_uses_discrete_q4_instead_of_annual_or_neighbor(self):
        for old_value in (45.0, 10.584):
            def quarter(value):
                return {"revenueBn": 94.916, "officialRevenueSegments": [
                    {"memberKey": "pilottravelcentersllc", "valueBn": value, "qoqPct": 99}]}
            entry = quarter(old_value)
            entry["qualityFlags"] = ["other", "berkshire-quarterized-segment-outlier"]
            if old_value == 10.584:
                entry["officialRevenueSegments"][0]["validationNotes"] = ["berkshire-quarterized-from-neighbor-average"]
            payload = {"id": "berkshire", "financials": {"2024Q3": quarter(10.584), "2024Q4": entry,
                                                       "2025Q1": quarter(10.216)},
                       "officialRevenueStructureHistory": {"quarters": {"2024Q4": {}}}}
            apply_berkshire_display_normalizations(payload)
            pilot = entry["officialRevenueSegments"][0]
            self.assertEqual(pilot["valueBn"], 10.721)
            self.assertEqual(pilot["periodStart"], "2024-10-01")
            self.assertTrue(pilot["sourceUrl"].endswith("brka-20241231_htm.xml"))
            self.assertEqual(entry["qualityFlags"], ["other"])
            self.assertNotIn("berkshire-quarterized-from-neighbor-average", pilot["validationNotes"])
            self.assertEqual(pilot["qoqPct"], 1.29)
            self.assertEqual(payload["financials"]["2025Q1"]["officialRevenueSegments"][0]["qoqPct"], -4.71)
            self.assertEqual(payload["officialRevenueStructureHistory"]["quarters"]["2024Q4"]["segments"], [pilot])
            before = deepcopy(payload)
            self.assertEqual(apply_berkshire_display_normalizations(payload), before)
