import copy
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from earnings_release import parse_release
from official_revenue_structures import XIAOMI_QUARTERLY_PDF_URLS, _parse_xiaomi_quarter_item
from release_chart_completion import complete_current_chart, enrich_broadcom_partitions, enrich_pdf_partition
from release_chart_quality import chart_issues, chart_fingerprint
from verify_earnings_deployment import fingerprint
from sankey_statement_backfill import parse_inline_statements


class ReleaseComparativeTests(unittest.TestCase):
    def test_oracle_quarterly_costs_and_fiscal_matrix(self):
        # Condensed FY27 Q2 exhibit. Amounts alternate with percentages,
        # and the last offering column is six months, not the latest quarter.
        income = [
            ['Three Months Ended November 30,', '% Increase'],
            ['2026', '% of Revenues', '2025', '% of Revenues'],
            ['REVENUES'], ['Cloud', '14,328', '65%', '7,977', '50%'],
            ['Hardware', '723', '3%', '776', '5%'], ['Services', '1,401', '6%', '1,428', '9%'],
            ['Total revenues', '22,089', '100%', '16,058', '100%'],
            ['OPERATING EXPENSES'], ['Cloud and software', '7,783', '35%', '3,990', '25%'],
            ['Hardware', '254', '1%', '215', '1%'], ['Services', '1,083', '5%', '1,169', '7%'],
            ['Sales and marketing', '1,823', '8%', '2,149', '13%'],
            ['Research and development', '2,524', '11%', '2,561', '16%'],
            ['General and administrative', '425', '2%', '409', '3%'],
            ['Amortization of intangible assets', '179', '1%', '407', '3%'],
            ['Restructuring and other', '588', '3%', '427', '3%'],
            ['Total operating expenses', '14,659', '66%', '11,327', '71%'],
            ['OPERATING INCOME', '7,430', '34%', '4,731', '29%'],
            ['NET INCOME', '4,958', '22%', '6,135', '38%'],
        ]
        matrix = [
            ['Fiscal 2026', 'Fiscal 2027'], ['Q1', 'Q2', 'Q3', 'Q4', 'TOTAL'] * 2,
            ['Cloud', 7186, 7977, 8914, 9913, 33989, 11607, 14328, 25936],
            ['Software license', 766, 939, 1150, 1881, 4737, 655, 793, 1447],
            ['Software support', 4955, 4938, 4969, 4943, 19804, 4895, 4844, 9740],
            ['Software', 5721, 5877, 6119, 6824, 24541, 5550, 5637, 11187],
            ['Hardware', 670, 776, 714, 924, 3084, 774, 723, 1496],
            ['Services', 1349, 1428, 1443, 1523, 5743, 1414, 1401, 2815],
            ['Total revenues', 14926, 16058, 17190, 19184, 67357, 19345, 22089, 41434],
            ['Cloud applications', 3839, 3898, 4026, 4126, 15889, 4219, 4291, 8510],
            ['Cloud infrastructure', 3347, 4079, 4888, 5787, 18100, 7388, 10037, 17426],
        ]
        def table(rows):
            return '<table>' + ''.join('<tr>' + ''.join(f'<td>{v}</td>' for v in r) + '</tr>' for r in rows) + '</table>'
        def parse():
            html = 'Consolidated Statements of Income (in millions)' + table(income) + table(matrix)
            return parse_release(html, {'id': 'oracle'}, 'https://www.sec.gov/orcl-ex99_1.htm', '2026-12-14')
        entries = parse()
        self.assertEqual(entries['2025Q4']['revenueBn'], 16.058)
        current = entries['2026Q4']
        self.assertEqual(current['fiscalLabel'], 'FY2027 Q2')
        self.assertEqual(current['grossProfitBn'], 12.969)
        self.assertEqual(current['operatingExpensesBn'], 5.539)
        self.assertEqual(current['officialRevenueDetailGroups'][-1]['valueBn'], 10.037)
        self.assertEqual(len(current['officialOpexBreakdown']), 5)
        matrix[-1][-2] = 17426
        income[8][1] = '7,784'
        invalid = parse()['2026Q4']
        self.assertFalse(invalid.get('officialRevenueDetailGroups'))
        self.assertIsNone(invalid.get('grossProfitBn'))

    def test_broadcom_release_keeps_quarterly_segments_and_separate_expenses(self):
        company = json.loads((ROOT / 'data/cache/broadcom.json').read_text())
        prior = company['financials']['2026Q3']
        entry = {
            'periodEnd': '2026-11-01', 'statementFilingDate': '2026-12-09',
            'fiscalYear': '2026', 'fiscalQuarter': 'Q4', 'statementCurrency': 'USD',
            'revenueBn': 35.442, 'costOfRevenueBn': 11.457, 'operatingExpensesBn': 4.549,
        }
        summary = [
            ['Revenue by segment'], ['(Dollars in millions)', 'Q4 26', 'Q4 25', 'Change'],
            ['Semiconductor solutions', '$', '26,534', '75%', '$', '11,072', '61%', '+140%'],
            ['Infrastructure software', '8,908', '25', '6,943', '39', '+28%'],
            ['Total revenue', '$', '35,442', '100%', '$', '18,015', '100%'],
        ]
        income = [
            ['Fiscal Quarter Ended', 'Fiscal Year Ended'],
            ['November 1, 2026', 'August 2, 2026', 'November 2, 2025', 'November 1, 2026'],
            ['Cost of revenue:'],
            ['Cost of revenue', '9,938', '7,624', '4,213', '27,542'],
            ['Amortization of acquisition-related intangible assets', '1,500', '1,499', '1,545', '5,922'],
            ['Restructuring charges', '19', '12', '8', '54'],
            ['Total cost of revenue', '11,457', '9,135', '5,766', '33,518'],
            ['Gross profit', '23,985', '20,456', '12,249', '73,013'],
            ['Research and development', '2,971', '2,895', '2,981', '11,826'],
            ['Selling, general and administrative', '1,023', '996', '1,107', '4,093'],
            ['Amortization of acquisition-related intangible assets', '506', '507', '507', '2,026'],
            ['Restructuring and other charges', '49', '103', '146', '326'],
            ['Total operating expenses', '4,549', '4,501', '4,741', '18,271'],
        ]
        url = 'https://www.sec.gov/current'
        annual = [summary[0], ['(Dollars in millions)', 'FY 26', 'FY 25', 'Change'], *summary[2:]]
        enrich_broadcom_partitions([annual], prior, entry, url)
        self.assertNotIn('officialRevenueSegments', entry)
        enrich_broadcom_partitions([summary, income], prior, entry, url)
        for field, amounts in (
            ('officialRevenueSegments', [26.534, 8.908]),
            ('officialCostBreakdown', [9.938, 1.5, .019]),
            ('officialOpexBreakdown', [2.971, 1.023, .506, .049]),
        ):
            self.assertEqual([row['valueBn'] for row in entry[field]], amounts)
            self.assertTrue(all(row['sourceUrl'] == url and row['filingDate'] == '2026-12-09' for row in entry[field]))

    def test_xiaomi_q3_2026_uses_renamed_segment_and_current_table_columns(self):
        url = XIAOMI_QUARTERLY_PDF_URLS['2026Q3']
        header = "in the third quarter of 2026 and the third quarter of 2025:\n(RMB in millions)"
        text = f"""
        Revenue by segment {header}
        Smartphone × AIoT 83,355.9 77.7% 84,110.6 74.4%
        NEV, AI and other new initiatives 23,883.6 22.3% 29,010.1 25.6%
        Revenue by line of our smartphone × AIoT segment {header}
        Smartphones 45,578.6 42.5% 45,969.0 40.6%
        IoT and lifestyle products 27,153.3 25.3% 27,552.1 24.4%
        Internet services 9,450.2 8.8% 9,380.5 8.3%
        Other related businesses 1,173.8 1.1% 1,209.0 1.1%
        Total revenue of smartphone × AIoT segment 83,355.9 77.7% 84,110.6 74.4%
        Cost of sales by segment {header}
        Smartphone × AIoT 66,326.5 61.8% 65,558.4 58.0%
        NEV, AI and other new initiatives 19,298.5 18.0% 21,626.1 19.1%
        Cost of sales by line of our smartphone × AIoT segment {header}
        Smartphones 41,396.7 38.6% 40,873.5 36.1%
        IoT and lifestyle products 21,263.2 19.8% 20,957.0 18.5%
        Internet services 2,477.8 2.3% 2,169.8 1.9%
        Other related businesses 1,188.8 1.1% 1,558.1 1.5%
        Total cost of sales of smartphone × AIoT segment 66,326.5 61.8% 65,558.4 58.0%
        """
        with patch('official_revenue_structures._extract_pdf_text_fast', return_value=text) as fetch:
            _, data, filing = _parse_xiaomi_quarter_item('2026Q3', url)
        fetch.assert_called_once_with(url)
        self.assertEqual(filing['filingDate'], '2026-11-24')
        self.assertEqual([(row['memberKey'], row['valueBn']) for row in data['segments']], [
            ('smartphonexaiot', 83.356), ('smartevaiandothernewinitiatives', 23.884),
        ])
        self.assertTrue(data['segments'][1]['name'].startswith('NEV'))
        self.assertEqual([row['valueBn'] for row in data['detailGroups']], [45.579, 27.153, 9.45, 1.174])
        self.assertEqual([row['valueBn'] for row in data['costBreakdown']], [41.397, 21.263, 2.478, 1.189, 19.299])
        entry = {'revenueBn': 107.239525}
        enrich_pdf_partition({'id': 'xiaomi', 'financials': {'2026Q3': entry}}, None, url, pages=[text])
        self.assertEqual(entry['officialRevenueSegments'], data['segments'])
        self.assertEqual(entry['officialRevenueDetailGroups'], data['detailGroups'])
        self.assertEqual(entry['officialCostBreakdown'], data['costBreakdown'])

    def test_native_columns_exclude_dollar_translations_and_preserve_actual_quarter_dates(self):
        html = (ROOT / 'tests/fixtures/netease-q2-2026-release.html').read_text()
        result = parse_release(html, {'id':'netease','reportingCurrency':'CNY'}, 'https://www.sec.gov/current', '2026-08-20')
        self.assertEqual(result['2026Q2']['revenueBn'], 30.106546)
        self.assertEqual(result['2026Q2']['netIncomeBn'], 6.980656)
        self.assertEqual(result['2026Q1']['revenueBn'], 30.591281)
        self.assertEqual(result['2025Q2']['revenueBn'], 27.891664)
        self.assertAlmostEqual(result['2026Q2']['grossMarginYoyDeltaPp'], 5.75)
        wrapped = html.replace('Three Months Ended', 'Three\nMonths Ended')
        self.assertEqual(parse_release(wrapped, {'id':'netease','reportingCurrency':'CNY'},
                                      'https://www.sec.gov/current', '2026-08-20')['2026Q2']['revenueBn'], 30.106546)

    def test_explicit_total_revenue_wins_over_a_net_sales_inline_tag(self):
        html = '''<xbrli:context id="q"><xbrli:period><xbrli:startdate>2026-05-01</xbrli:startdate><xbrli:enddate>2026-07-31</xbrli:enddate></xbrli:period></xbrli:context>
        <xbrli:unit id="usd"><xbrli:measure>iso4217:USD</xbrli:measure></xbrli:unit><table>
        <tr><td>Net sales</td><td><ix:nonfraction name="us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax" contextref="q" unitref="usd" scale="9">100</ix:nonfraction></td></tr>
        <tr><td>Total revenues</td><td><ix:nonfraction name="us-gaap:Revenues" contextref="q" unitref="usd" scale="9">102</ix:nonfraction></td></tr>
        <tr><td>Net income</td><td><ix:nonfraction name="us-gaap:NetIncomeLoss" contextref="q" unitref="usd" scale="9">10</ix:nonfraction></td></tr></table>'''
        result = parse_inline_statements(html, 'sample', 'https://www.sec.gov/current')
        self.assertEqual(result['2026Q3']['revenueBn'], 102)

    def test_three_quarter_columns_and_two_ytd_columns_keep_current_actuals_and_yoy(self):
        html = (ROOT / 'tests/fixtures/amd-q3-2026-release.html').read_text()
        url = 'https://www.sec.gov/Archives/edgar/data/2488/000000248826000188/q32026991.htm'
        result = parse_release(html, {'id': 'amd', 'reportingCurrency': 'USD'}, url, '2026-11-03')
        current = result['2026Q3']
        self.assertEqual(result['2025Q3']['statementSpanQuarters'], 1)
        for field, expected in {'revenueBn':13.377,'costOfRevenueBn':6.167,'grossProfitBn':7.210,
                                'sgnaBn':1.298,'rndBn':2.803,'otherOpexBn':.277,'taxBn':-.555,
                                'operatingMarginYoyDeltaPp':7.435,'profitMarginYoyDeltaPp':4.707}.items():
            self.assertAlmostEqual(current[field], expected, places=6, msg=field)
        self.assertEqual({r['name'] for r in current['officialOpexBreakdown']},
                         {'Selling, general and administrative','R&D'})
        company = json.loads((ROOT / 'data/cache/amd.json').read_text())
        company['financials'] = {q:e for q,e in company['financials'].items() if q < '2026Q3'}
        company['financials']['2026Q3'] = current
        complete_current_chart(company, {}, documents=[(url, html, '2026-11-03')])
        self.assertEqual(chart_issues(company), [])
        self.assertEqual({r['memberKey']:r['valueBn'] for r in current['officialRevenueSegments']},
                         {'datacenter':8.546,'client':2.949,'gaming':.773,'embedded':1.109})

    def test_deployment_checks_share_margin_and_cost_validation_with_published_caches(self):
        company = {'id':'sample','financials':{'2026Q3':{'grossMarginYoyDeltaPp':1.2,'costOfRevenueBn':3}}}
        baseline = fingerprint({'companies':[company]})
        self.assertEqual(baseline['sample'], chart_fingerprint(company))
        for field in ['grossMarginYoyDeltaPp','operatingMarginYoyDeltaPp','profitMarginYoyDeltaPp','costOfRevenueBn']:
            changed = copy.deepcopy(company)
            changed['financials']['2026Q3'][field] = 99
            self.assertNotEqual(baseline, fingerprint({'companies':[changed]}), field)
