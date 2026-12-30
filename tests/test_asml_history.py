from copy import deepcopy
import json
from pathlib import Path
import unittest

from scripts.asml_history import repair_asml_history


# Independent reported totals from the current "three months ended" columns
# of the 6-K exhibits: net sales, gross profit, operating profit, net income.
_EXPECTED = {
    "2021Q1": (4.3639, 2.3524, 1.5606, 1.3314),
    "2021Q2": (4.0202, 2.0446, 1.2390, 1.0382),
    "2021Q3": (5.2413, 2.7114, 1.9193, 1.7402),
    "2021Q4": (4.9856, 2.7006, 2.0312, 1.7734),
    "2022Q1": (3.5344, 1.7310, 0.7846, 0.6953),
    "2022Q2": (5.4305, 2.6645, 1.6534, 1.4109),
    "2022Q3": (5.7783, 2.9937, 1.9385, 1.7015),
    "2022Q4": (6.4302, 3.3109, 2.1242, 1.8165),
    "2023Q1": (6.7462, 3.4132, 2.2050, 1.9558),
    "2023Q2": (6.9023, 3.5440, 2.2630, 1.9417),
    "2023Q3": (6.6730, 3.4616, 2.1824, 1.8934),
    "2023Q4": (7.2370, 3.7173, 2.3919, 2.0481),
}


class ASMLHistoryTests(unittest.TestCase):
    def setUp(self):
        root = Path(__file__).resolve().parents[1]
        self.company = json.loads((root / "data/cache/asml.json").read_text())
        self.financials = self.company["financials"]
        # Reproduce the StockAnalysis drift even after repairing the checked-in data.
        for quarter in _EXPECTED:
            entry = self.financials[quarter]
            if quarter.endswith("Q1"):
                entry["operatingIncomeBn"] = None
                entry["periodEnd"] = quarter[:4] + "-03-31"
            else:
                prior = quarter[:5] + str(int(quarter[-1]) - 1)
                entry.update(statementSourceUrl="https://stockanalysis.com/stocks/asml/financials/?p=quarterly",
                             fiscalQuarter=prior[4:], fiscalLabel=f"FY{prior[:4]} {prior[4:]}",
                             revenueBn=_EXPECTED[prior][0], revenueQoqPct=0)
                entry["officialRevenueSegments"][0]["mixPct"] = 0

    def test_all_twelve_statements_use_actual_fiscal_periods_and_reconcile(self):
        untouched = deepcopy(self.financials["2026Q3"])
        self.assertIs(repair_asml_history(self.company), self.company)
        history = self.company["officialRevenueStructureHistory"]["quarters"]
        for q, amounts in _EXPECTED.items():
            entry = self.financials[q]
            with self.subTest(quarter=q):
                self.assertEqual(tuple(entry[k] for k in ("revenueBn", "grossProfitBn", "operatingIncomeBn", "netIncomeBn")), amounts)
                self.assertEqual(entry["fiscalLabel"], f"FY{q[:4]} {q[4:]}")
                self.assertLess(entry["periodEnd"], entry["statementFilingDate"])
                self.assertTrue(entry["statementSourceUrl"].endswith("/financialstatementsusgaapq.htm"))
                rows = entry["officialRevenueSegments"]
                self.assertEqual(history[q]["segments"], rows)
                self.assertAlmostEqual(sum(r["valueBn"] for r in rows), amounts[0])
                self.assertTrue(all(r["sourceUrl"] == entry["statementSourceUrl"] for r in rows))
                self.assertEqual(rows[0]["mixPct"], round(rows[0]["valueBn"] / amounts[0] * 100, 1))
                self.assertAlmostEqual(entry["pretaxIncomeBn"] - entry["taxBn"] + entry["equityMethodIncomeBn"], amounts[3])
                self.assertAlmostEqual(amounts[1] - entry["rndBn"] - entry["sgnaBn"] + entry.get("otherOperatingIncomeBn", 0), amounts[2])
        self.assertEqual(self.financials["2021Q1"]["periodEnd"], "2021-04-04")
        self.assertEqual(self.financials["2021Q2"]["periodEnd"], "2021-07-04")
        self.assertEqual(self.financials["2023Q4"]["statementFilingDate"], "2024-01-24")
        self.assertEqual(self.financials["2023Q4"]["displayScaleFactor"], 1.0905)
        self.assertEqual(self.financials["2026Q3"], untouched)
        repaired = deepcopy(self.company)
        self.assertEqual(repair_asml_history(self.company), repaired)

    def test_comparisons_follow_the_corrected_quarter_and_do_not_bridge_gaps(self):
        self.financials["2024Q1"]["revenueQoqPct"] = 0
        self.financials["2024Q2"]["revenueYoyPct"] = 0
        del self.financials["2021Q3"]
        repair_asml_history(self.company)
        self.assertNotIn("2021Q3", self.financials)
        self.assertIsNone(self.financials["2021Q4"]["revenueQoqPct"])
        self.assertIsNone(self.financials["2022Q3"]["revenueYoyPct"])
        self.assertEqual(self.financials["2023Q2"]["revenueYoyPct"], 27.102)
        self.assertEqual(self.financials["2024Q1"]["revenueQoqPct"], -26.903)
        self.assertEqual(self.financials["2024Q2"]["revenueYoyPct"], -9.552)

    def test_unrelated_sources_and_companies_are_untouched(self):
        entry = {"statementSourceUrl": "https://example.org/restatement", "revenueBn": 42}
        payload = {"id": "asml", "financials": {"2022Q4": entry}}
        self.assertEqual(repair_asml_history(deepcopy(payload)), payload)
        self.company["id"] = "elsewhere"
        self.assertEqual(repair_asml_history(deepcopy(self.company)), self.company)
