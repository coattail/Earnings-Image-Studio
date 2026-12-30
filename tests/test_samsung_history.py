from copy import deepcopy
import json
from pathlib import Path
import unittest

from scripts.samsung_history import repair_samsung_history


class SamsungHistoryTests(unittest.TestCase):
    def setUp(self):
        root = Path(__file__).resolve().parents[1]
        self.company = json.loads((root / "data/cache/samsung.json").read_text())
        self.financials = self.company["financials"]
        # Simulate the refresh which wiped the statement fields, but retained
        # independently published unit sales and intersegment reconciliations.
        for q, entry in self.financials.items():
            if "2021Q4" <= q <= "2026Q2":
                for k in ("revenueBn", "grossProfitBn", "operatingIncomeBn", "netIncomeBn", "revenueQoqPct"):
                    entry[k] = None
        self.financials["2026Q2"].pop("officialRevenueSegments", None)
        self.financials["2026Q2"].pop("officialRevenueReconciliation", None)

    def test_restore_statements_only_with_matching_consolidated_revenue(self):
        self.assertIs(repair_samsung_history(self.company), self.company)
        self.assertEqual(self.financials["2021Q4"]["revenueBn"], 76564.799)
        self.assertEqual(self.financials["2026Q1"]["revenueBn"], 133873.444)
        for q, entry in self.financials.items():
            if not "2021Q4" <= q <= "2026Q2":
                continue
            with self.subTest(quarter=q):
                self.assertGreater(entry["revenueBn"], 0)
                self.assertAlmostEqual(entry["revenueBn"] - entry["costOfRevenueBn"], entry["grossProfitBn"])
                rows = entry["officialRevenueSegments"]
                total = sum(r["valueBn"] for r in rows) + entry["officialRevenueReconciliation"]["valueBn"]
                self.assertAlmostEqual(total, entry["revenueBn"], delta=0.05)
        self.assertEqual(repair_samsung_history(deepcopy(self.company)), self.company)

    def test_2026_q2_uses_the_four_units_and_filing_date(self):
        self.financials["2026Q3"].update(
            officialRevenueTaxonomyChangeVerified=True, officialRevenueTaxonomyChangedFromPreviousQuarter=True,
            officialRevenueTaxonomyChangeSourceUrl=self.financials["2026Q3"]["statementSourceUrl"],
            revenueQoqPct=None,
        )
        repair_samsung_history(self.company)
        entry = self.financials["2026Q2"]
        self.assertEqual(entry["statementFilingDate"], "2026-07-30")
        self.assertEqual(entry["displayScaleFactor"], 0.0006975)
        self.assertEqual(entry["revenueBn"], 171500)
        self.assertEqual(entry["netIncomeBn"], 71600)
        self.assertEqual(entry["revenueQoqPct"], 28.106)
        rows = entry["officialRevenueSegments"]
        self.assertEqual({r["memberKey"]: r["valueBn"] for r in rows},
                         {"dx": 48000, "ds": 127500, "sdc": 7500, "harman": 4600})
        self.assertTrue(all(r["sourceUrl"].endswith("/2026_2Q_conference_eng.pdf") for r in rows))
        self.assertEqual(entry["officialRevenueReconciliation"]["valueBn"], -16100)
        self.assertFalse(self.financials["2026Q3"]["officialRevenueTaxonomyChangedFromPreviousQuarter"])
        self.assertEqual(self.financials["2026Q3"]["revenueQoqPct"], 13.878)

    def test_reject_incompatible_currency_or_new_source_and_keep_higher_precision(self):
        self.financials["2021Q4"]["statementCurrency"] = "USD"
        self.financials["2022Q1"]["officialRevenueReconciliation"]["valueBn"] -= 10
        self.financials["2022Q2"]["revenueBn"] = 77204
        self.financials["2026Q2"]["revenueBn"] = 171498
        repair_samsung_history(self.company)
        self.assertIsNone(self.financials["2021Q4"]["revenueBn"])
        self.assertIsNone(self.financials["2022Q1"]["revenueBn"])
        self.assertEqual(self.financials["2022Q2"]["revenueBn"], 77204)
        self.assertEqual(self.financials["2026Q2"]["revenueBn"], 171498)
        self.assertEqual(self.financials["2026Q2"]["officialRevenueReconciliation"]["valueBn"], -16102)
