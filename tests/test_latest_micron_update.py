import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PERIOD = '2026Q4'


class LatestMicronUpdateTests(unittest.TestCase):
    def test_latest_index_and_all_rebuild_caches_agree_on_official_release(self):
        dataset = json.loads((ROOT / 'data/earnings-dataset.json').read_text())
        company = next(c for c in dataset['companies'] if c['id'] == 'micron')
        index = json.loads((ROOT / 'data/dataset-index.json').read_text())
        latest = next(c for c in index['companies'] if c['id'] == 'micron')
        cache = json.loads((ROOT / 'data/cache/micron.json').read_text())
        # Keep verifying the release when the next quarterly index rolls over.
        self.assertGreaterEqual(company['quarters'][-1], PERIOD)
        self.assertEqual(latest['latestQuarter'], company['quarters'][-1])
        current = latest['latestQuarter']
        self.assertEqual(company['financials'][current], latest['financials'][current])
        q = company['financials'][PERIOD]
        self.assertEqual(q, cache['financials'][PERIOD])
        official = json.loads((ROOT / 'data/cache/official-financials/micron.json').read_text())
        for field in ['revenueBn', 'operatingIncomeBn', 'netIncomeBn', 'taxBn', 'dilutedEps',
                      'netAssetsBn', 'capexBn', 'operatingCashFlowBn', 'freeCashFlowBn']:
            self.assertEqual(q[field], official['financials'][PERIOD][field], field)
        self.assertEqual(q['fiscalLabel'], 'FY2027 Q1')
        self.assertEqual(q['periodEnd'], '2026-12-03')
        self.assertEqual(q['chartQuality']['status'], 'ready')
        self.assertEqual([q['revenueBn'], q['operatingIncomeBn'], q['netIncomeBn']], [63.613, 52.763, 47.211])
        self.assertAlmostEqual(q['revenueYoyPct'], (63.613 / 13.643 - 1) * 100, places=3)
        self.assertTrue(all(row.get('yoyPct') is not None and row.get('qoqPct') is not None
                            for row in q['officialRevenueSegments']))
        self.assertEqual(q['parserFinancialValidation']['issues'], [])
        self.assertEqual(company['coverage']['classification']['blockers'], [])
        for path in ['official-segments', 'official-revenue-structures']:
            payload = json.loads((ROOT / f'data/cache/{path}/micron.json').read_text())['quarters'][PERIOD]
            rows = payload['segments'] if isinstance(payload, dict) else payload
            self.assertEqual([r['valueBn'] for r in rows], [20.909, 20.892, 13.485, 8.323])
            self.assertEqual([r['valueBn'] for r in q['officialRevenueSegments']], [r['valueBn'] for r in rows])

    def test_quarterly_flows_reconcile_to_reported_annual_totals_and_gaap_bridge(self):
        c = json.loads((ROOT / 'data/cache/micron.json').read_text())
        periods = ['2025Q4', '2026Q1', '2026Q2', '2026Q3']
        for field, total in {'revenueBn': 133.188, 'operatingIncomeBn': 99.340, 'netIncomeBn': 84.969}.items():
            self.assertAlmostEqual(sum(c['financials'][p][field] for p in periods), total, places=3)
        q = c['financials']['2026Q3']
        self.assertAlmostEqual(q['costOfRevenueBn'] + q['grossProfitBn'], q['revenueBn'], places=3)
        self.assertAlmostEqual(sum(r['valueBn'] for r in q['officialOpexBreakdown']) + q['operatingIncomeBn'], q['grossProfitBn'], places=3)
        self.assertAlmostEqual(q['pretaxIncomeBn'] - q['taxBn'] + q['equityMethodIncomeBn'], q['netIncomeBn'], places=3)
        self.assertAlmostEqual(q['revenueYoyPct'], (54.229 / 11.315 - 1) * 100, places=3)


if __name__ == '__main__':
    unittest.main()
