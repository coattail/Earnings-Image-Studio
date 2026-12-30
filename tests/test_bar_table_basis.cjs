const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const runtime = require('../js/runtime-files.json');

function deskRuntime() {
  const document = { addEventListener() {}, getElementById() { return null; }, querySelectorAll() { return []; } };
  const ctx = vm.createContext({ document, window: { document, addEventListener() {} }, console, URL, URLSearchParams });
  for (const name of [...runtime.shared, ...runtime.browserSuffix]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', name), 'utf8'), ctx, { filename: name });
  }
  vm.runInContext("state.chartViewMode = 'bars'", ctx);
  return ctx;
}

test('BYD second-half columns and CSV match the bar period instead of the annual filing label', () => {
  const ctx = deskRuntime();
  const company = require('../data/cache/byd.json');
  const history = ctx.buildRevenueSegmentBarHistory(company, '2025Q4', 8);
  const q = history.quarters.at(-1);
  assert.equal(q.label, '2025 H2');
  assert.equal(q.entry.fiscalLabel, 'FY 2025');
  const table = ctx.EarningsDesk.buildTable({}, company, history);
  const row = table.rows.at(-1);
  assert.equal(row[1], q.label);
  assert.equal(row[3], q.totalRevenueBn);
  assert.match(row.at(-1), /全年减上半年/);
  const csv = ctx.EarningsDesk.csvText(table.headers, table.rows);
  assert.match(csv, /"2025Q4","2025 H2"/);
  assert.doesNotMatch(csv, /"FY 2025"/);
});

test('Visa totals and shares use the gross components basis in both full and focused histories', () => {
  const ctx = deskRuntime();
  const company = require('../data/cache/visa.json');
  const full = ctx.buildRevenueSegmentBarHistory(company, '2026Q3', 8);
  const snapshot = ctx.buildSnapshot(company, '2026Q3');
  assert.match(ctx.EarningsDesk.insights(snapshot).join(' '), /占扣除客户激励前营收 .*36\.2%/);
  for (const history of [full, ctx.focusBarSegment(full, full.segmentStats[0].key)]) {
    const table = ctx.EarningsDesk.buildTable({}, company, history);
    const filing = company.financials['2026Q3'];
    assert.equal(table.rows.at(-1)[3], Number((filing.revenueBn + filing.clientIncentivesBn).toFixed(3)));
    assert.match(table.headers[3], /扣除客户激励前/);
    assert.match(ctx.EarningsDesk.csvText(table.headers, table.rows), /扣除客户激励前/);
    assert.match(ctx.EarningsDesk.evidenceWarnings({ quarterKey: '2026Q3' }, company, history).join(' '), /扣除客户激励前.*占比/);
  }
});

test('table differences use the entire stack, preserve sign and never fill missing periods', () => {
  const ctx = deskRuntime();
  const segmentStats = [{ key: 'a', name: 'A' }, { key: 'b', name: 'B' }];
  const quarters = [{ a: 9.1, b: 1.2 }, { a: 0, b: 10 }, { b: 10 }, {}].map((segmentMap, index) => ({
    quarterKey: '2025Q' + (index + 1), totalRevenueBn: 10, isMissingQuarterData: index === 3, segmentMap,
  }));
  const history = { quarters, segmentStats };
  const table = ctx.EarningsDesk.buildTable({}, {}, history);
  assert.match(table.headers.at(-2), /营收合计减分部合计/);
  assert.deepEqual(Array.from(table.rows, row => row.at(-2)), [-0.3, 0, 0, null]);
  assert.ok(table.rows.every(row => row.length === table.headers.length));
  assert.match(ctx.EarningsDesk.csvText(table.headers, table.rows), /"-0.3"/);
  const rounded = ctx.EarningsDesk.buildTable({}, {}, { segmentStats, quarters: [
    { totalRevenueBn: 10, segmentMap: { a: 9, b: 1.001 } },
  ] });
  assert.ok(!rounded.headers.some(label => label.includes('合计减')));
  const focused = ctx.EarningsDesk.buildTable({}, {}, ctx.focusBarSegment(history, 'a'));
  assert.equal(focused.headers.length, 6);
  assert.equal(focused.rows[1][4], 0);
  assert.doesNotMatch(focused.rows[1].at(-1), /无该分部/);
  assert.equal(focused.rows[2][4], null);
  assert.match(focused.rows[2].at(-1), /无该分部/);
  assert.equal(focused.rows[3][3], null);
  assert.match(focused.rows[3].at(-1), /本期数据缺失/);
});

test('a bar view with no history cannot export the unrelated Sankey table', () => {
  const ctx = deskRuntime();
  const empty = ctx.EarningsDesk.buildTable({ quarterKey: '2020Q1', revenueBn: 42 }, {}, null);
  assert.equal(empty.rows.length, 0);
  assert.match(empty.caption, /暂无可用/);
});

test('shared links retain the current drilldown when the browser blocks address bar updates', () => {
  const ctx = deskRuntime();
  let share;
  const elements = {
    chartPanel: { setAttribute() {} }, shareUrl: {}, shareHelp: {}, shareDialog: { showModal() {} },
    shareViewBtn: { addEventListener(event, handler) { if (event === 'click') share = handler; } },
  };
  ctx.document.getElementById = id => elements[id];
  ctx.location = new URL('https://example.com/?company=apple&segment=iphone&table=1');
  ctx.history = { replaceState() { throw new Error('blocked'); } };
  vm.runInContext(`
    state.selectedCompanyId = 'alphabet';
    state.selectedQuarter = '2026Q3';
    state.barSegmentKey = 'googlecloud';
    state.historyRange = 12;
    EarningsDesk.init();
  `, ctx);
  share();
  const params = new URL(elements.shareUrl.value).searchParams;
  const selection = ctx.EarningsDesk.selectionFrom({}, params);
  assert.equal(selection.company, 'alphabet');
  assert.equal(selection.segment, 'googlecloud');
  assert.equal(selection.quarter, '2026Q3');
  assert.equal(selection.range, 12);
  assert.equal(selection.table, false);
});

test('the disclosure note in the CSV follows the selected series and tiny labels remain nonzero', () => {
  const ctx = deskRuntime();
  const c = require('../data/cache/tesla.json');
  const h = ctx.buildRevenueSegmentBarHistory(c, '2019Q2', 1);
  const status = key => ctx.EarningsDesk.buildTable({}, c, ctx.focusBarSegment(h, key)).rows.at(-1).at(-1);
  assert.match(status('auto'), /差额计算/);
  assert.doesNotMatch(status('services'), /差额计算/);
  assert.equal(ctx.formatBarSegmentValue(.000125, { maxRevenueBn: 4 }), '0.00013');
  assert.equal(ctx.formatBarSegmentValue(0, { maxRevenueBn: 4 }), '0');
});
