"""Offline replays of November 2026 scheduled failures using official SEC tables."""
import copy
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import build_dataset as build
import watch_earnings as watch
from earnings_release import parse_release
from release_chart_completion import enrich_complete_partition
from release_chart_quality import chart_issues

CHRN_URL = 'https://www.sec.gov/Archives/edgar/data/1549084/000149315226047278/ex99-1.htm'
BRK_URL = 'https://www.sec.gov/Archives/edgar/data/1067983/000119312526452412/brka-20260930.htm'


class ScheduledFailureReplays(unittest.TestCase):
    def test_external_watch_retries_a_discovered_release_outside_the_calendar_window(self):
        from argparse import Namespace
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as directory:
            root = Path(directory)
            args = Namespace(universe=root/'universe.json', companies='', dry_run=False, report_path=root/'report.json',
                             state_path=root/'state.json', budget_seconds=60)
            args.universe.write_text(json.dumps({'companies': [{'id': 'costco', 'ticker': 'COST'}], 'local': {}}))
            detected = dict(companyId='costco', ticker='COST', needsUpdate=True, reason='earnings-release-detected',
                            remoteQuarter='2026Q4', remoteFilingDate='2026-12-10')
            absent = dict(companyId='costco', ticker='COST', needsUpdate=False, reason='no-new-earnings-release')
            synchronized = {**absent, 'localQuarter': '2026Q4', 'localFilingDate': '2026-12-10'}
            with patch('earnings_windows.release_window', return_value=(False, 'outside-company-earnings-window')), \
                 patch.object(watch, 'bounded_detect', side_effect=[detected, absent, synchronized]) as probe:
                self.assertEqual(watch.run(args), 0)
                self.assertEqual(watch.run(args), 1)
                self.assertEqual(watch.run(args), 0)
            self.assertEqual(probe.call_count, 3)
            state = json.loads(args.state_path.read_text())
            self.assertNotIn('pendingRelease', state['costco'])

    def test_twelve_week_earnings_exhibit_is_discovered_as_a_quarter(self):
        html = """<h1>First Quarter Fiscal Year 2027 Operating Results</h1>
        <p>Condensed Consolidated Statements of Income (dollars in millions)</p><table>
        <tr><td></td><td colspan="2">12 Weeks Ended</td></tr>
        <tr><td></td><td>November 22, 2026</td><td>November 23, 2025</td></tr>
        <tr><td>Total revenue</td><td>75,767</td><td>67,307</td></tr>
        <tr><td>Merchandise costs</td><td>66,002</td><td>58,510</td></tr>
        <tr><td>Selling, general and administrative</td><td>6,845</td><td>6,334</td></tr>
        <tr><td>Operating income</td><td>2,920</td><td>2,463</td></tr>
        <tr><td>Net income</td><td>2,514</td><td>2,001</td></tr></table>"""
        entries = parse_release(html, {'id': 'costco'}, 'https://example.test/exhibit.htm', '2026-12-10')
        current = entries['2026Q4']
        self.assertEqual((current['periodEnd'], current['fiscalLabel']), ('2026-11-22', 'FY2027 Q1'))
        self.assertEqual((current['revenueBn'], current['netIncomeBn']), (75.767, 2.514))
        self.assertAlmostEqual(current['grossProfitBn'], 9.765)
        self.assertAlmostEqual(current['operatingExpensesBn'], 6.845)
        self.assertEqual(entries['2025Q4']['revenueBn'], 67.307)

    def test_chrn_total_net_loss_keeps_dollar_precision_and_excludes_discontinued_subtotal(self):
        html = (ROOT / 'tests/fixtures/chronoscale-q1-fy2027.html').read_text()
        entries = parse_release(html, {'id': 'chronoscale'}, CHRN_URL, '2026-10-15')
        current = entries['2026Q3']
        self.assertEqual(current['periodEnd'], '2026-08-31')
        self.assertEqual(current['revenueBn'], .041482)
        self.assertEqual(current['netIncomeBn'], -.042484)
        self.assertEqual(current['operatingIncomeBn'], -.024887)
        self.assertEqual(current['operatingExpensesBn'], .020741)
        self.assertEqual(current['officialOpexBreakdown'][0]['valueBn'], .020741)
        self.assertAlmostEqual(current['revenueBn'] - current['costOfRevenueBn'] - current['operatingExpensesBn'], current['operatingIncomeBn'])
        # A discontinued/continuing-operations subtotal cannot stand in for total net loss.
        self.assertEqual(parse_release(html.replace('<td>Net loss</td>', '<td>Unrelated total</td>'), {'id': 'chronoscale'}, CHRN_URL, '2026-10-15'), {})

    def test_cash_flow_net_loss_and_deferred_revenue_are_not_a_quarterly_statement(self):
        html = """<p>Condensed Consolidated Statements of Cash Flows (Dollars in thousands)</p><table>
        <tr><td>Three Months Ended</td></tr><tr><td>August 31, 2026</td><td>August 31, 2025</td></tr>
        <tr><td>CASH FLOW FROM OPERATING ACTIVITIES</td></tr>
        <tr><td>Net loss</td><td>(42,484)</td><td>(11,243)</td></tr>
        <tr><td>Deferred revenue</td><td>93</td><td>80</td></tr></table>"""
        self.assertEqual(parse_release(html, {'id':'sample'}, CHRN_URL, '2026-10-15'), {})

    def test_vendor_fast_path_recovers_official_q3_categories_before_returning(self):
        cached = json.loads((ROOT / 'data/cache/berkshire.json').read_text())
        # Keep the stable previous-quarter structure regardless of future data refreshes.
        cached['financials'] = {q:e for q,e in cached['financials'].items() if q <= '2026Q2'}
        cached['quarters'] = sorted(cached['financials'])
        before = copy.deepcopy(cached)
        entry = dict(calendarQuarter='2026Q3', periodEnd='2026-09-30', statementCurrency='USD',
                     revenueBn=105.647, netIncomeBn=22.112, statementFilingDate='2026-11-09', statementSourceUrl=BRK_URL)
        html = (ROOT / 'tests/fixtures/berkshire-q3-2026-revenue.html').read_text()
        def complete(payload, company):
            return enrich_complete_partition(payload, html, BRK_URL)
        with patch.object(build, 'load_existing_dataset_companies_by_id', return_value={'berkshire': cached}), \
             patch('earnings_release.supplement_cached_release', side_effect=copy.deepcopy), \
             patch.object(build, 'fetch_stockanalysis_financial_history', return_value={'financials': {'2026Q3': entry}}), \
             patch('release_chart_completion.complete_current_chart', side_effect=complete) as completion:
            result = build.build_incremental_company_payload_for_dataset({'id':'berkshire'}, manual_company_overrides={}, fx_cache={})
        completion.assert_called_once()
        self.assertEqual(chart_issues(result), [])
        actual = {r['memberKey']:r['valueBn'] for r in result['financials']['2026Q3']['officialRevenueSegments']}
        self.assertEqual(actual, dict(insurancecorporateother=26.862, pilottravelcentersllc=16.116, mclanecompany=12.130,
            manufacturingbusinesses=23.961, burlingtonnorthernsantafecorporation=6.868, berkshirehathawayenergycompany=7.766, serviceretailbusinesses=11.944))
        self.assertAlmostEqual(sum(actual.values()), 105.647)
        for q,e in before['financials'].items():
            self.assertEqual(result['financials'][q], e)
        self.assertEqual(cached, before)

    def test_transient_discovery_timeout_retries_once_but_contract_failures_do_not(self):
        from official_segments import REQUEST_DEADLINE
        from earnings_diagnostics import SourceContractError
        original = REQUEST_DEADLINE.get()
        with patch.object(watch, 'detect', side_effect=[TimeoutError('stalled index'), {'reason':'up-to-date'}]) as detect:
            self.assertEqual(watch.bounded_detect({}, {}, False)['discoveryAttempts'], 2)
            self.assertEqual(detect.call_count, 2)
        for error in [TimeoutError('still unavailable'), SourceContractError('missing row', 'https://issuer.example')]:
            with patch.object(watch, 'detect', side_effect=error) as detect:
                with self.assertRaises(type(error)):
                    watch.bounded_detect({}, {}, False)
                self.assertEqual(detect.call_count, 2 if isinstance(error, TimeoutError) else 1)
        self.assertEqual(REQUEST_DEADLINE.get(), original)

    def test_failed_daily_probe_remains_eligible_next_poll(self):
        from argparse import Namespace
        import tempfile
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            dataset = root / 'dataset.json'
            dataset.write_text(json.dumps({'companies': [{'id':'alibaba'}]}))
            args = Namespace(universe=None, companies='', dry_run=False, report_path=root/'report.json',
                             state_path=root/'state.json', budget_seconds=660)
            with patch.object(watch, 'TOP30_COMPANIES', [{'id':'alibaba','ticker':'BABA'}]), \
                 patch.object(watch.checker, 'DATASET_PATH', dataset), \
                 patch('earnings_windows.release_window', return_value=(False,'outside-company-earnings-window')), \
                 patch.object(watch, 'bounded_detect', side_effect=TimeoutError('still unavailable')) as detect:
                self.assertEqual(watch.run(args), 1)
                self.assertNotIn('lastCalendarCheck', json.loads(args.state_path.read_text())['alibaba'])
                self.assertEqual(watch.run(args), 1)
                self.assertEqual(detect.call_count, 2)


if __name__ == '__main__': unittest.main()

class PeriodAndProvenanceTests(unittest.TestCase):
    def test_10q_promotion_preserves_provenance_of_cached_8k_expense_rows(self):
        from release_chart_completion import complete_current_chart

        release_url = 'https://www.sec.gov/Archives/edgar/data/354950/000035495026000184/hd_exhibit991x11012026.htm'
        filing_url = 'https://www.sec.gov/Archives/edgar/data/354950/000162828026075287/hd-20261101.htm'
        release_date, filing_date = '2026-11-17', '2026-11-20'
        statement = """<p>Consolidated Statements of Earnings (in millions)</p><table>
        <tr><td>Three Months Ended</td><td colspan="2"></td></tr>
        <tr><td></td><td>November 1, 2026</td><td>November 2, 2025</td></tr>
        <tr><td>Net sales</td><td>43,398</td><td>41,352</td></tr>
        <tr><td>Gross profit</td><td>14,220</td><td>13,815</td></tr>
        <tr><td>Selling, general and administrative</td><td>7,892</td><td>7,636</td></tr>
        <tr><td>Operating income</td><td>5,479</td><td>5,353</td></tr>
        <tr><td>Net earnings</td><td>3,713</td><td>3,600</td></tr>
        </table>"""
        partition = """<table>
        <tr><td>Three Months Ended (in millions)</td><td>November 1, 2026</td><td>November 2, 2025</td></tr>
        <tr><td>Net sales – products</td><td>41,901</td><td>39,874</td></tr>
        <tr><td>Net sales – services</td><td>1,497</td><td>1,478</td></tr>
        <tr><td>Net sales</td><td>43,398</td><td>41,352</td></tr>
        </table>"""
        company = {'id': 'home-depot'}
        current = parse_release(statement, company, release_url, release_date)['2026Q4']
        opex = current['officialOpexBreakdown'][0]
        self.assertEqual(opex['filingDate'], release_date)
        # Cached 8-K rows written before this fix carry only the document URL.
        del opex['filingDate']
        current['automaticEarnings'] = {'form': '8-K', 'filingDate': release_date}
        previous = {'revenueBn': 40, 'netIncomeBn': 3, 'officialRevenueSegments': [
            {'name': 'Products', 'memberKey': 'products', 'valueBn': 38},
            {'name': 'Services', 'memberKey': 'services', 'valueBn': 2},
        ]}
        payload = {'id': 'home-depot', 'financials': {'2026Q3': previous, '2026Q4': current}}
        documents = [(filing_url, statement + partition, filing_date)]
        for bad_source in ({'sourceUrl': 'https://example.test/undated'}, {'filingDate': '2026-10-30'}):
            with self.subTest(bad_source=bad_source):
                invalid = copy.deepcopy(payload)
                bad_row = invalid['financials']['2026Q4']['officialOpexBreakdown'][0]
                bad_row.update(bad_source)
                complete_current_chart(invalid, company, documents=documents)
                self.assertIn('unverified current-quarter source in officialOpexBreakdown', chart_issues(invalid))

        vendor = copy.deepcopy(payload)
        vendor_entry = vendor['financials']['2026Q4']
        vendor_entry['statementSource'] = 'stockanalysis'
        vendor_entry['statementSourceUrl'] = 'https://example.test/vendor'
        vendor_entry['officialOpexBreakdown'][0]['sourceUrl'] = vendor_entry['statementSourceUrl']
        complete_current_chart(vendor, company, documents=documents)
        self.assertIn('unverified current-quarter source in officialOpexBreakdown', chart_issues(vendor))

        complete_current_chart(payload, company, documents=documents)
        self.assertEqual(current['statementSourceUrl'], filing_url)
        self.assertEqual(current['statementFilingDate'], filing_date)
        self.assertEqual(current['statementAccession'], '0001628280-26-075287')
        self.assertEqual([(row['valueBn'], row['filingDate']) for row in current['officialRevenueSegments']],
                         [(41.901, filing_date), (1.497, filing_date)])
        self.assertEqual((opex['valueBn'], opex['sourceUrl'], opex['filingDate']), (7.892, release_url, release_date))
        watch.validate_refresh({'companyId': 'home-depot', 'remoteQuarter': '2026Q4'}, payload)

    def test_8k_without_revenue_detail_waits_for_exact_period_filing(self):
        from datetime import date
        from release_chart_completion import complete_current_chart

        class FilingWeek(date):
            @classmethod
            def today(cls):
                return cls(2026, 11, 19)

        period_end = '2026-11-01'
        url = 'https://www.sec.gov/Archives/edgar/data/354950/000035495026000184/hd_exhibit991x11012026.htm'
        item = dict(companyId='home-depot', remoteQuarter='2026Q4',
                    release=dict(quarter='2026Q4', reportDate=period_end, form='8-K'))
        entry = dict(periodEnd=period_end, revenueBn=43.398, netIncomeBn=3.674,
                     statementFilingDate='2026-11-17', statementSourceUrl=url, automaticEarnings={'form': '8-K'})
        previous = dict(revenueBn=40, netIncomeBn=3, officialRevenueSegments=[
            {'name': 'Products', 'valueBn': 38}, {'name': 'Services', 'valueBn': 2}])
        payload = dict(id='home-depot', financials={'2026Q3': previous, '2026Q4': entry})
        recent = dict(form=['10-Q'], reportDate=['2026-10-01'], filingDate=['2026-11-18'],
                      accessionNumber=['0000354950-26-000185'], primaryDocument=['hd.htm'])
        with patch('official_segments._request', return_value=b'<p>Earnings release</p>') as request, \
             patch('earnings_release._request_json', return_value={'directory': {'item': []}}), \
             patch('official_segments._request_json', return_value={'filings': {'recent': recent}}), \
             patch.object(watch, 'date', FilingWeek):
            complete_current_chart(payload, {'id': 'home-depot', 'cik': 354950})
            request.assert_called_once_with(url)
            with self.assertRaises(watch.AwaitingStatutoryFiling):
                watch.validate_refresh(item, payload)

            recent['reportDate'] = [period_end]
            complete_current_chart(payload, {'id': 'home-depot', 'cik': 354950})
            self.assertNotIn('chartCompletionAwaitingStatutoryFiling', entry)
            # Once the exact filing exists, missing categories are a genuine
            # parsing failure and must be reported again.
            with self.assertRaisesRegex(ValueError, 'incomplete Sankey chart'):
                watch.validate_refresh(item, payload)

    def test_waiting_for_statutory_filing_retains_retry_without_a_failed_run(self):
        from argparse import Namespace
        import tempfile

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            dataset = root / 'dataset.json'
            dataset.write_text(json.dumps({'companies': [{'id': 'home-depot'}]}))
            args = Namespace(universe=None, companies='', dry_run=False, report_path=root/'report.json',
                             state_path=root/'state.json', budget_seconds=660)
            item = dict(companyId='home-depot', needsUpdate=True, reason='earnings-release-detected',
                        remoteQuarter='2026Q4', remoteFilingDate='2026-11-17')
            with patch.object(watch, 'TOP30_COMPANIES', [{'id': 'home-depot', 'ticker': 'HD'}]), \
                 patch.object(watch.checker, 'DATASET_PATH', dataset), \
                 patch.object(watch, 'bounded_detect', return_value=item), \
                 patch.object(watch, 'refresh_one', side_effect=watch.AwaitingStatutoryFiling('awaiting 10-Q')):
                self.assertEqual(watch.run(args), 0)
            state = json.loads(args.state_path.read_text())['home-depot']
            self.assertEqual(state['pendingRelease']['quarter'], '2026Q4')
            self.assertNotIn('failure', state)
            report = json.loads(args.report_path.read_text())
            self.assertEqual(report['awaitingFilings'][0]['companyId'], 'home-depot')
            self.assertEqual(report['updatedCompanies'], [])

    def test_an_older_index_does_not_clear_a_previously_discovered_release(self):
        from argparse import Namespace
        import tempfile

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            dataset = root / 'dataset.json'
            dataset.write_text(json.dumps({'companies': [{'id': 'alibaba'}]}))
            args = Namespace(universe=None, companies='', dry_run=False, report_path=root/'report.json',
                             state_path=root/'state.json', budget_seconds=660)
            source = 'https://www.alibabagroup.com/en-US/document-pending'
            args.state_path.write_text(json.dumps({'alibaba': {'pendingRelease': {
                'quarter': '2026Q3', 'filingDate': '2026-11-19', 'sourceUrl': source,
            }}}))
            item = dict(companyId='alibaba', needsUpdate=False, reason='up-to-date',
                        remoteQuarter='2026Q2', localQuarter='2026Q2')
            with patch.object(watch, 'TOP30_COMPANIES', [{'id': 'alibaba', 'ticker': 'BABA'}]), \
                 patch.object(watch.checker, 'DATASET_PATH', dataset), \
                 patch.object(watch, 'bounded_detect', return_value=item):
                self.assertEqual(watch.run(args), 1)
            state = json.loads(args.state_path.read_text())['alibaba']
            self.assertEqual(state['pendingRelease']['quarter'], '2026Q3')
            self.assertEqual(state['failure']['sourceUrl'], source)
            report = json.loads(args.report_path.read_text())
            self.assertEqual(report['failedCompanies'], ['alibaba'])

    def test_monthly_6k_event_date_is_not_a_quarterly_statement(self):
        import check_for_updates as checker
        recent = dict(form=['6-K','20-F'], filingDate=['2026-11-10','2026-04-01'],
                      reportDate=['2026-10-31','2025-12-31'], accessionNumber=['monthly','annual'],
                      primaryDocument=['monthly.htm','annual.htm'])
        with patch.object(checker,'_resolve_cik',return_value=1), patch.object(checker,'_request_json',return_value={'filings':{'recent':recent}}):
            result = checker.latest_remote_sec_filing({'ticker':'TSM'})
        self.assertEqual(result['form'],'20-F')
        self.assertEqual(result['quarter'],'2025Q4')

    def test_complete_chart_with_old_vendor_date_still_recovers_official_statement_provenance(self):
        from release_chart_completion import complete_current_chart
        payload={'id':'sample','financials':{'2026Q3':dict(periodEnd='2026-09-30',revenueBn=105.647,netIncomeBn=22.112,
            statementFilingDate='2026-09-30',statementSourceUrl='https://vendor.example/financials',
            officialRevenueSegments=[{'name':'All revenue','memberKey':'all','valueBn':105.647}])}}
        html='''<p>Consolidated Statements of Earnings (in millions)</p><table>
        <tr><td>Three Months Ended</td></tr><tr><td>September 30, 2026</td><td>September 30, 2025</td></tr>
        <tr><td>Revenue</td><td>105647</td><td>94972</td></tr>
        <tr><td>Net income</td><td>22112</td><td>30796</td></tr></table>'''
        recent=dict(form=['10-Q'],reportDate=['2026-09-30'],filingDate=['2026-11-09'],
                    accessionNumber=['0001193125-26-452412'],primaryDocument=['brka-20260930.htm'])
        with patch('official_segments._request_json',return_value={'filings':{'recent':recent}}), \
             patch('official_segments._request',side_effect=lambda url:b'<html>Vendor</html>' if 'vendor.example' in url else html.encode()):
            complete_current_chart(payload,{'cik':1067983},require_filing_date='2026-11-09')
        entry=payload['financials']['2026Q3']
        self.assertEqual(entry['statementFilingDate'],'2026-11-09')
        self.assertEqual(entry['statementSourceUrl'],BRK_URL)
        self.assertEqual(entry['statementAccession'],'0001193125-26-452412')
        self.assertEqual(entry['revenueBn'],105.647)
        self.assertEqual(chart_issues(payload),[])
