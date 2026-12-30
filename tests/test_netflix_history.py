"""Netflix reported streaming regions exclude DVD revenue through September 2023."""
from copy import deepcopy
import json
from pathlib import Path
import unittest

from scripts.netflix_history import repair_netflix_history


class NetflixHistoryTests(unittest.TestCase):
    def test_restate_ucan_and_reconcile_all_dvd_quarters(self):
        payload = json.loads((Path(__file__).resolve().parents[1] / "data/cache/netflix.json").read_text())
        financials = payload["financials"]
        later = {q: deepcopy(e) for q, e in financials.items() if q >= "2023Q4"}
        financials["2018Q1"].pop("officialRevenueSegments", None)
        financials["2019Q1"]["officialRevenueSegments"] = [
            {"memberKey": "streaming", "valueBn": 2.257}, {"memberKey": "dvd", "valueBn": .081}]
        self.assertIs(repair_netflix_history(payload), payload)
        history = payload["officialRevenueStructureHistory"]["quarters"]
        for year in range(2018, 2024):
            for n in range(1, 4 if year == 2023 else 5):
                q = f"{year}Q{n}"
                rows = financials[q]["officialRevenueSegments"]
                self.assertEqual([r["memberKey"] for r in rows], ["ucan", "emea", "latam", "apac", "dvd"])
                self.assertEqual(history[q]["segments"], rows)
                self.assertAlmostEqual(sum(r["valueBn"] for r in rows), financials[q]["revenueBn"], delta=.0005)
                self.assertTrue(all(r["valueBn"] > 0 and "sec.gov/" in r["sourceUrl"] for r in rows))
        self.assertEqual(history["2018Q1"]["segments"][0]["valueBn"], 1.976157)
        self.assertEqual(history["2019Q1"]["segments"][0]["valueBn"], 2.256851)
        self.assertEqual(history["2019Q4"]["segments"][0]["valueBn"], 2.671908)
        self.assertEqual(history["2020Q4"]["segments"][-1]["valueBn"], .054648)
        self.assertEqual(history["2023Q3"]["segments"][-1]["valueBn"], .022362)
        self.assertEqual(later, {q: financials[q] for q in later})
        before = deepcopy(payload)
        self.assertEqual(repair_netflix_history(payload), before)

    def test_do_not_override_mismatched_total_or_currency(self):
        payload = {"id": "netflix", "financials": {
            "2018Q1": {"revenueBn": 3.701, "statementCurrency": "CNY"},
            "2022Q1": {"revenueBn": 1.000},
        }}
        before = deepcopy(payload)
        self.assertEqual(repair_netflix_history(payload), before)
