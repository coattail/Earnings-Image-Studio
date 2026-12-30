"""Meituan's reported quarter uses the segment totals, not the revenue-type rows."""
from copy import deepcopy
import unittest

from scripts.meituan_history import repair_meituan_history


def sample():
    def quarter(core, other):
        return {"revenueBn": core + other, "officialRevenueSegments": [
            {"memberKey": "corelocalcommerce", "valueBn": core},
            {"memberKey": "newinitiatives", "valueBn": other},
        ]}

    return {"id": "meituan", "financials": {
        "2024Q4": quarter(65.567, 22.920),
        "2025Q3": quarter(67.447, 28.041),
        "2025Q4": {"periodEnd": "2025-12-31", "statementCurrency": "CNY", "revenueBn": 92.096,
                   "displayScaleFactor": 0.14284},
        "2026Q1": quarter(64.063, 26.976),
    }}


class MeituanHistoryTests(unittest.TestCase):
    def test_reported_quarter_in_rmb_and_adjacent_comparisons(self):
        payload = sample()
        original_q3 = deepcopy(payload["financials"]["2025Q3"])
        self.assertIs(repair_meituan_history(payload), payload)
        financials = payload["financials"]
        segments = financials["2025Q4"]["officialRevenueSegments"]
        self.assertEqual([row["memberKey"] for row in segments], ["corelocalcommerce", "newinitiatives"])
        self.assertEqual([row["valueBn"] for row in segments], [64.834633, 27.261796])
        self.assertAlmostEqual(sum(row["valueBn"] for row in segments), 92.096429)
        self.assertTrue(all(row["sourceUrl"].endswith("2026042400179.pdf") for row in segments))
        self.assertEqual([row["mixPct"] for row in segments], [70.4, 29.6])
        self.assertEqual(segments[0]["qoqPct"], -3.87)
        self.assertEqual(segments[0]["yoyPct"], -1.12)
        self.assertEqual(financials["2026Q1"]["officialRevenueSegments"][0]["qoqPct"], -1.19)
        self.assertEqual(financials["2025Q3"], original_q3)
        self.assertEqual(payload["officialRevenueStructureHistory"]["quarters"]["2025Q4"]["segments"], segments)
        before = deepcopy(payload)
        self.assertEqual(repair_meituan_history(payload), before)

    def test_refuse_mismatched_quarter_currency_total_or_existing_rows(self):
        for change in ({"periodEnd": "2025-09-30"}, {"statementCurrency": "USD"},
                       {"revenueBn": 92.098}, {"officialRevenueSegments": [{"valueBn": 92.096}]}):
            with self.subTest(change=change):
                payload = sample()
                payload["financials"]["2025Q4"].update(change)
                before = deepcopy(payload)
                self.assertEqual(repair_meituan_history(payload), before)
        payload = sample()
        payload["id"] = "another-company"
        before = deepcopy(payload)
        self.assertEqual(repair_meituan_history(payload), before)
