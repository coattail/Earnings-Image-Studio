import json
import sys
import unittest
from copy import deepcopy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import build_dataset
from official_revenue_structures import parse_tencent_revenue_rows
from revenue_history_corrections import apply_revenue_history_corrections, tencent_statement_segments


class RevenueHistoryTests(unittest.TestCase):
    def test_latest_filing_revision_keeps_its_own_value(self):
        rows = [
            {"memberKey": "advertisingservices", "filingDate": "2021-01-10", "valueBn": 5.0},
            {"memberKey": "advertising", "filingDate": "2022-01-10", "valueBn": 3.0},
        ]
        for order in (rows, rows[::-1]):
            result, = build_dataset.dedupe_revenue_segment_rows("amazon", order)
            self.assertEqual((result["valueBn"], result["filingDate"]), (3.0, "2022-01-10"))

    def test_segment_sums_do_not_override_a_balanced_statement(self):
        financials = {f"202{i}Q1": {"revenueBn": 15, "costOfRevenueBn": 10, "grossProfitBn": 5,
                                    "officialRevenueSegments": [{"valueBn": 14}, {"valueBn": 1}]}
                      for i in range(6)}
        financials["2025Q1"]["officialRevenueSegments"].append({"valueBn": 14})
        build_dataset.normalize_revenue_outliers_after_segment_refresh(financials, "official-segment-cache")
        self.assertEqual(financials["2025Q1"]["revenueBn"], 15)

    def test_comparative_columns_replace_mixed_rows_and_refresh_dependent_rates(self):
        amazon = {"id": "amazon", "financials": {
            "2021Q1": {"revenueBn": 108.518, "officialRevenueSegments": [
                {"memberKey": "otherservices", "valueBn": 6.905},
                {"memberKey": "advertisingservices", "valueBn": 6.381}]},
            "2021Q4": {"revenueBn": 137.412},
            "2022Q1": {"revenueBn": 116.444, "officialRevenueSegments": []},
        }}
        apply_revenue_history_corrections(amazon)
        other = [next(r["valueBn"] for r in amazon["financials"][q]["officialRevenueSegments"]
                      if r["memberKey"] == "otherservices") for q in ("2021Q1", "2021Q4")]
        self.assertEqual(other, [0.524, 0.710])

        cat = {"id": "caterpillar", "financials": {
            "2025Q1": {"revenueBn": 27.627, "qualityFlags": ["revenue-aligned-to-corrected-segment-sum"]},
            "2025Q2": {"revenueBn": 32.243},
            "2026Q1": {"revenueBn": 17.415, "revenueYoyPct": -36.964},
        }}
        apply_revenue_history_corrections(cat)
        self.assertEqual(cat["financials"]["2025Q1"]["revenueBn"], 14.249)
        self.assertEqual(cat["financials"]["2025Q2"]["revenueBn"], 16.569)
        self.assertEqual(cat["financials"]["2026Q1"]["revenueYoyPct"], 22.219)
        self.assertEqual(cat["financials"]["2025Q1"]["qualityFlags"], [])

    def test_tencent_split_labels_units_and_period_guard(self):
        text = """CONSOLIDATED INCOME STATEMENT
In RMB ‘000 (unless otherwise stated)
1Q2012 4Q2011 1Q2012 1Q2011
Revenues 9,647,858 7,922,451 9,647,858 6,338,420
Internet VAS 7,381,621 6,401,763
Mobile & Telecom VAS 913,842 854,310
Online advertising
e-Commerce transactions
540,113
752,817
598,438
-
Others 59,465 67,940
Cost of revenues (3,836,317)"""
        rows, _ = parse_tencent_revenue_rows(text, "2012Q1", "quarterly", "source.pdf", "2012-05-16")
        self.assertEqual([r["valueBn"] for r in rows], [7.381621, .913842, .540113, .752817, .059465])
        for invalid in (text.replace("1Q2012", "1Q2013"), text.replace("9,647,858", "9,000,000"),
                        text.replace("‘000", "unknown")):
            self.assertEqual(tencent_statement_segments(invalid, "2012Q1", "url", "date"), [])

    def test_palantir_quarterly_and_annual_columns(self):
        payload = json.loads((ROOT / "data/cache/palantir.json").read_text())
        financials = payload["financials"]
        amounts = {q: entry["revenueBn"] for q, entry in financials.items()}
        for q in ("2019Q3", "2020Q1", "2020Q2"):
            financials[q].update(fiscalYear=str(int(q[:4]) + 1), fiscalLabel="wrong year")
        for q in ("2019Q3", "2019Q4", "2020Q1", "2020Q2", "2020Q3", "2020Q4",
                  "2021Q1", "2021Q2", "2021Q4", "2025Q4"):
            financials[q].pop("officialRevenueSegments", None)
        apply_revenue_history_corrections(payload)
        for q in ("2019Q1", "2019Q2"):
            self.assertFalse(financials[q].get("officialRevenueSegments"))
        for q, entry in financials.items():
            self.assertEqual(entry["fiscalLabel"], f"FY{q[:4]} {q[-2:]}")
            self.assertEqual(entry["revenueBn"], amounts[q])
            if "2019Q3" <= q <= "2021Q4" or q == "2025Q4":
                rows = entry["officialRevenueSegments"]
                self.assertEqual([r["memberKey"] for r in rows], ["governmentoperating", "commercial"])
                self.assertLessEqual(abs(sum(r["valueBn"] for r in rows) - amounts[q]), 0.0005)
                if q.endswith("Q4"):
                    self.assertIn("interimSourceUrl", rows[0])
        self.assertEqual([r["valueBn"] for r in financials["2025Q4"]["officialRevenueSegments"]],
                         [0.729665, 0.677137])
        self.assertEqual(payload, apply_revenue_history_corrections(deepcopy(payload)))

    def test_repair_survives_supplement_replay_and_keeps_reported_growth(self):
        for cid in ("amazon", "tencent", "caterpillar"):
            with self.subTest(company=cid):
                payload = json.loads((ROOT / f"data/cache/{cid}.json").read_text())
                build_dataset.apply_statement_supplements(payload)
                apply_revenue_history_corrections(payload)
                for q, entry in payload["financials"].items():
                    rows = entry["officialRevenueSegments"]
                    self.assertEqual(len(rows), len({r["memberKey"] for r in rows}), q)
                    self.assertAlmostEqual(sum(r["valueBn"] for r in rows), entry["revenueBn"], places=6, msg=q)
                self.assertEqual(payload, apply_revenue_history_corrections(deepcopy(payload)))
                if cid == "tencent":
                    rows = {r["memberKey"]: r for r in payload["financials"]["2023Q1"]["officialRevenueSegments"]}
                    self.assertEqual(rows["others"]["valueBn"], 0.984)
                    self.assertEqual(rows["fintechandbusinessservices"]["yoyPct"], 14)
                    self.assertEqual(len(payload["financials"]["2012Q1"]["officialRevenueSegments"]), 5)
                    self.assertEqual(len(payload["financials"]["2014Q4"]["officialRevenueSegments"]), 4)
                if cid == "amazon":
                    rows = payload["financials"]["2022Q1"]["officialRevenueSegments"]
                    self.assertEqual(next(r["yoyPct"] for r in rows if r["memberKey"] == "otherservices"), 26.15)
