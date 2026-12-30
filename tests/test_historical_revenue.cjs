const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { context: ctx } = require("../scripts/direct_chart_render.cjs").loadRuntime(path.resolve(__dirname, ".."));

function series(data) {
  const financials = {};
  data.forEach(([revenueBn, rows], index) => {
    const key = "2024Q" + (index + 1);
    financials[key] = {
      calendarQuarter: key, revenueBn, statementCurrency: "USD", displayScaleFactor: 1,
      officialRevenueSegments: Object.entries(rows).map(([memberKey, valueBn]) => ({ memberKey, name: memberKey, valueBn })),
    };
  });
  return { id: "issuer", quarters: Object.keys(financials), financials };
}

test("similar shares cannot rename a disclosure or fill a missing quarter", () => {
  const c = series([[10, { a: 6, b: 3, c: 1 }], [10, {}], [10, { a: 6, b: 3, d: 1 }], [10, { a: 6, b: 3, c: 1 }]]);
  const h = ctx.buildRevenueSegmentBarHistory(c, null, 30);
  assert.deepEqual(Array.from(h.quarters, q => Object.keys(q.segmentMap)), [["a","b","c"],["reportedrevenue"],["a","b","d"],["a","b","c"]]);
  assert.equal(h.quarters[1].segmentMap.reportedrevenue, 10);
  assert.equal(ctx.buildRevenueSegmentBarHistory(c, "2023Q4", 30), null);
  assert.equal(ctx.buildRevenueSegmentBarHistory(c, "2024Q3", 1).quarters[0].segmentMap.d, 1);
});

test("the money unit is explicit even near 100 and Other is distinct from unexplained differences", () => {
  const c = series([[105, { units: 78, otherrevenue: 21 }], [95, { units: 78, otherrevenue: 21 }]]);
  const [partial, gross] = ctx.buildRevenueSegmentBarHistory(c, null).quarters;
  assert.deepEqual({ ...partial.segmentMap }, { units: 78, otherrevenue: 21, unclassified: 6 });
  assert.deepEqual({ ...gross.segmentMap }, { units: 78, otherrevenue: 21 });
  assert.equal(gross.reconciliationMode, "segment-total-exceeds-revenue");
  assert.equal(ctx.normalizeBarSourceRows({ revenueBn: 5 }, [{ name: "Sales", valueBn: 20, metricMode: "share" }])[0].valueBn, 1);
});

test("use the newer, lower revision and avoid duplicate child rows", () => {
  const entry = { revenueBn: 10, officialRevenueSegments: [
    { name: "Products", valueBn: 9, filingDate: "2024-08-01" },
    { name: "Products", valueBn: 8, filingDate: "2025-08-01" },
    { name: "Services", valueBn: 2 }
  ], officialRevenueDetailGroups: [
    { targetName: "Products", name: "Services", valueBn: 3 },
    { targetName: "Products", name: "Accessories", valueBn: 5 }
  ] };
  const { rows } = ctx.selectQuarterBarSource({id: "test"}, entry);
  assert.deepEqual(Array.from(rows, r => [r.key, r.valueBn]), [["products", 8], ["services", 2]]);
});

test("tiny disclosed amounts survive currency conversion and annual proxies are excluded", () => {
  const build = (company, key) => ctx.buildRevenueSegmentBarHistory(company, key, 1).quarters.at(-1);
  const q = build(require("../data/cache/tencent.json"), "2005Q3");
  assert.ok(q.segmentMap.others > 0 && q.segmentMap.others < .0005);
  const sk = build(require("../data/cache/sk-hynix.json"), "2021Q2");
  assert.deepEqual(Object.keys(sk.segmentMap), ["reportedrevenue"]);
  const byd = build(require("../data/cache/byd.json"), "2025Q4");
  assert.equal(byd.totalRevenueBn, Number(((803.965 - 371.281) * .14464).toFixed(3)));
  assert.equal(byd.label, "2025 H2");
});

test("new fields survive Alibaba's explicit mappings", () => {
  const rows = require("../data/cache/alibaba.json").financials["2026Q1"].officialRevenueSegments;
  const extra = { memberKey: "futureunit", name: "Future unit", valueBn: 1.2 };
  const result = ctx.buildAlibabaComparableBarRows({}, [...rows, extra]);
  assert.equal(result.find(row => row.id === "futureunit")?.valueBn, 1.2);
  const sum = items => items.reduce((n, row) => n + row.valueBn, 0);
  assert.ok(Math.abs(sum(result) - sum(rows) - 1.2) < .0001);
});
