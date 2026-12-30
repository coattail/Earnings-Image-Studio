"""Alphabet should show only the breakdown disclosed for each quarter."""
from copy import deepcopy
import json
from pathlib import Path
import unittest

from scripts.alphabet_history import repair_alphabet_history

ROOT = Path(__file__).resolve().parents[1]


def values(rows):
    return {r["memberKey"]: r["valueBn"] for r in rows}


class AlphabetHistoryTests(unittest.TestCase):
    def test_original_columns_are_kept_until_the_first_expanded_comparative(self):
        payload = {"id": "alphabet", "financials": {
            "2018Q1": {"revenueBn": 31.146, "officialRevenueSegments": [
                {"memberKey": "googleservices", "valueBn": 21.998}]},
            "2018Q4": {"revenueBn": 39.276},
            "2020Q3": {"revenueBn": 46.173},
        }}
        repair_alphabet_history(payload)
        early, expanded, losses = payload["financials"].values()
        self.assertEqual(values(early["officialRevenueSegments"]),
                         {"adrevenue": 26.642, "googleotherinclcloud": 4.354, "otherbets": .150})
        self.assertEqual(values(early["officialRevenueDetailGroups"]),
                         {"googleproperties": 21.998, "admob": 4.644})
        self.assertEqual(values(expanded["officialRevenueSegments"]),
                         {"adrevenue": 32.518, "googleplay": 4.771, "googlecloud": 1.709, "otherrevenue": .278})
        self.assertEqual(values(expanded["officialRevenueDetailGroups"]),
                         {"searchadvertising": 23.320, "youtube": 3.605, "admob": 5.593})
        self.assertEqual(values(losses["officialRevenueSegments"])["otherrevenue"], .156)  # 178 - 22

    def test_unmatched_total_and_newer_report_are_never_reallocated(self):
        for q, total in (("2018Q3", 40), ("2026Q3", 127.577)):
            original = {"revenueBn": total, "officialRevenueSegments": [{"memberKey": "x", "valueBn": total}]}
            payload = {"id": "alphabet", "financials": {q: deepcopy(original)}}
            repair_alphabet_history(payload)
            self.assertEqual(payload["financials"][q], original)

    def test_published_periods_and_ad_subtotals_are_complete(self):
        payload = json.loads((ROOT / "data/cache/alphabet.json").read_text())
        self.assertEqual(repair_alphabet_history(deepcopy(payload)), payload)
        for year in range(2018, 2027):
            for number in range(1, 5):
                quarter = f"{year}Q{number}"
                if quarter > "2026Q2":
                    continue
                with self.subTest(quarter=quarter):
                    entry = payload["financials"][quarter]
                    segments, details = entry["officialRevenueSegments"], entry["officialRevenueDetailGroups"]
                    history = payload["officialRevenueStructureHistory"]["quarters"][quarter]
                    self.assertEqual(values(segments), values(history["segments"]))
                    self.assertEqual(values(details), values(history["detailGroups"]))
                    self.assertAlmostEqual(sum(values(segments).values()), entry["revenueBn"], places=3)
                    self.assertAlmostEqual(sum(values(details).values()), values(segments)["adrevenue"], places=3)
                    self.assertTrue(all(r["targetName"] == "Ad Revenue" for r in details))
                    self.assertTrue(all(r["sourceUrl"] for r in segments + details))
                    self.assertFalse({"Google AdMob", "Google Play"} & {r["name"] for r in segments + details})
                    if quarter >= "2018Q4":
                        labels = {row["memberKey"]: row["name"] for row in segments + details}
                        self.assertEqual(labels["admob"], "Google Network")
                        self.assertEqual(labels["googleplay"], "Google other" if quarter < "2023Q4"
                                         else "Subscriptions, Platforms & Devices")


if __name__ == "__main__":
    unittest.main()
