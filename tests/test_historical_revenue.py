"""Publication and refresh invariants for the archived revenue disclosures."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from check_for_updates import filing_quarter
from historical_revenue import repair_historical_revenue
from release_chart_quality import chart_issues


class HistoricalRevenueTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.companies = {c["id"]: c for c in json.loads((ROOT / "data/earnings-dataset.json").read_text())["companies"]}

    def test_published_dataset_survives_refresh_and_matches_history(self):
        for cid, company in self.companies.items():
            with self.subTest(cid=cid):
                updated = repair_historical_revenue(deepcopy(company))
                self.assertTrue(updated == company, f"Non-idempotent historical repair for {cid}")
                cache = json.loads((ROOT / "data/cache" / f"{cid}.json").read_text())
                for q, entry in company["financials"].items():
                    cached = cache["financials"][q]
                    for field in ("revenueBn", "officialRevenueSegments", "officialRevenueReconciliation"):
                        self.assertTrue(cached.get(field) == entry.get(field), f"{cid} {q} {field} differs")

    def test_weekday_cutoffs_do_not_advance_the_fiscal_period(self):
        for name in ("coca-cola", "asml"):
            for end, expected in (("2026-01-02", "2025Q4"), ("2026-04-03", "2026Q1"),
                                  ("2026-07-03", "2026Q2"), ("2026-10-02", "2026Q3")):
                self.assertEqual(filing_quarter({"id": name}, end), expected)
        self.assertEqual(filing_quarter({"id": "other"}, "2026-04-03"), "2026Q2")

    def test_only_disjoint_businesses_are_added(self):
        for cid, q, keys in (
            ("jnj", "2023Q1", {"innovativemedicine", "medtech"}),
            ("home-depot", "2026Q1", {"products", "services"}),
            ("nvidia", "2018Q1", {"gaming", "professionalvisualization", "datacenter", "automotive", "oemip"}),
            ("netease", "2018Q4", {"gamesandrelatedvalueaddedservices", "ecommerce",
                                   "advertisingservices", "innovativebusinessesandothers"}),
        ):
            entry = self.companies[cid]["financials"][q]
            rows = entry["officialRevenueSegments"]
            self.assertEqual({r["memberKey"] for r in rows}, keys)
            self.assertAlmostEqual(sum(r["valueBn"] for r in rows), entry["revenueBn"], delta=.003)
        hd = self.companies["home-depot"]
        self.assertEqual(chart_issues(hd, "2026Q1"), [])
        self.assertEqual(hd["financials"]["2026Q1"]["chartQuality"]["status"], "ready")

    def test_automotive_includes_leases_and_credits(self):
        for q, entry in self.companies["tesla"]["financials"].items():
            if "2018Q1" <= q <= "2022Q4":
                rows = entry["officialRevenueSegments"]
                self.assertEqual({r["memberKey"] for r in rows}, {"auto", "services", "energygenerationstorage"})
                self.assertAlmostEqual(sum(r["valueBn"] for r in rows), entry["revenueBn"], delta=.001)

    def test_corrected_sales_survive_the_real_dataset_finalizer(self):
        from build_dataset import finalize_company_payload

        def amounts(company):
            return {q: (entry.get("revenueBn"), sorted((row["memberKey"], row["valueBn"])
                    for row in entry.get("officialRevenueSegments") or []))
                    for q, entry in company["financials"].items()}

        for cid in ("amazon", "asml", "caterpillar", "chevron", "coca-cola", "costco", "eli-lilly",
                    "exxon", "jnj", "meituan", "netflix", "samsung", "tencent", "tesla", "berkshire"):
            with self.subTest(company=cid):
                original = self.companies[cid]
                after = finalize_company_payload(original, deepcopy(original), original.get("statementPresets") or {})
                self.assertEqual(amounts(after), amounts(original))

    def test_early_sales_have_complete_components(self):
        entry = self.companies["costco"]["financials"]["2018Q1"]
        self.assertEqual(entry["revenueBn"], 32.995)
        self.assertEqual([r["valueBn"] for r in entry["officialRevenueSegments"]], [32.279, .716])
        self.assertAlmostEqual(entry["grossProfitBn"] - entry["operatingExpensesBn"], entry["operatingIncomeBn"])
        jnj = self.companies["jnj"]["financials"]
        self.assertEqual(jnj["2023Q1"]["fiscalLabel"], "FY2022 Q4")
        for q in ("2018Q2", "2018Q3", "2018Q4"):
            rows = jnj[q]["officialRevenueSegments"]
            self.assertAlmostEqual(sum(r["valueBn"] for r in rows), jnj[q]["revenueBn"])

    def test_refresh_never_names_a_residual_from_neighbors(self):
        from build_dataset import apply_revenue_structure_history
        quarters = ("2024Q1", "2024Q2", "2024Q3")
        data = {"id": "issuer", "financials": {k: {"revenueBn": 10} for k in quarters}}
        segments = [dict(memberKey=key, name=key, valueBn=value) for key, value in
                    (("hardware", 5), ("services", 3), ("parts", 2))]
        history = {"quarters": {k: {"segments": deepcopy(segments[:2] if k == "2024Q2" else segments)}
                                for k in quarters}}
        apply_revenue_structure_history(data, {"id": "issuer"}, history)
        self.assertEqual({r["memberKey"] for r in data["financials"]["2024Q2"]["officialRevenueSegments"]},
                         {"hardware", "services"})
