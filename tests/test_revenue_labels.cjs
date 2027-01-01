const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadRuntime } = require("../scripts/direct_chart_render.cjs");
const root = path.resolve(__dirname, "..");

// Exercise the public bundle as well as the source-only CLI runtime.
for (const compiled of [false, true]) {
  test(`AWS is consistent across both languages, reporting windows and exports (compiled=${compiled})`, () => {
    const { context: ctx, state, normalizeLoadedCompany, buildSnapshot } = loadRuntime(root, { compiled });
    const company = normalizeLoadedCompany(require("../data/cache/amazon.json"), 0);
    const key = "amazonwebservices";
    const before = JSON.stringify(company);
    for (const lang of ["zh", "en"]) {
      state.uiLanguage = lang;
      const title = lang === "zh" ? "亚马逊 · AWS营收趋势" : "Amazon · AWS Revenue";
      const snapshot = buildSnapshot(company, "2026Q3");
      const sankey = ctx.renderIncomeStatementSvg(snapshot, company);
      assert.match(sankey, />AWS<\/text>/);
      assert.doesNotMatch(sankey, /亚马逊云服务|Amazon Web Services|3rd party sellers/);
      const render = segmentKey => ctx.renderRevenueSegmentBarsSvg(snapshot, company, { segmentKey });
      const overview = render();
      const focus = render(key);
      assert.match(overview.svg, /data-bar-legend="amazonwebservices"[^]*?>AWS<\/text>/);
      assert.ok(focus.svg.includes(`aria-label="${title}"`));
      assert.equal(focus.history.focusedSegment.key, key);
      assert.equal(focus.history.focusedSegment.color, overview.history.colorBySegment[key]);
      for (const q of focus.history.quarters) {
        const row = company.financials[q.quarterKey]?.officialRevenueSegments?.find(r => r.memberKey === key);
        if (row) assert.equal(q.segmentMap[key], row.valueBn);
      }
      const earlier = ctx.buildRevenueSegmentBarHistory(company, "2021Q4", 4);
      assert.equal(ctx.localizedBarSegmentName(earlier.segmentStats.find(r => r.key === key)), "AWS");
      if (compiled) {
        for (const history of [null, overview.history, focus.history]) {
          const table = ctx.EarningsDesk.buildTable(snapshot, company, history);
          const csv = ctx.EarningsDesk.csvText(table.headers, table.rows);
          assert.match(csv, /AWS/);
          assert.doesNotMatch(csv, /亚马逊云服务|Amazon Web Services/);
          if (history?.focusedSegment) assert.equal(table.caption, title);
        }
      }
    }
    assert.equal(JSON.stringify(company), before);
  });
}

test("category labels respect the issuer, the disclosure period and the full scope of each row", () => {
  const { context: ctx, normalizeLoadedCompany, buildSnapshot } = loadRuntime(root);
  for (const [id, quarter, key, name, nameZh] of [
    ["alphabet", "2023Q3", "googleplay", "Google Other", "谷歌其他业务"],
    ["alphabet", "2023Q4", "googleplay", "Subscriptions, Platforms & Devices", "订阅、平台及设备"],
    ["alphabet", "2026Q3", "admob", "Google Network", "谷歌广告网络"],
    ["alphabet", "2026Q3", "youtube", "YouTube Ads", "YouTube 广告"],
    ["apple", "2026Q3", "wearables", "Wearables, Home & Accessories", "可穿戴设备、家居及配件"],
    ["apple", "2026Q3", "services", "Services", "服务"],
    ["tesla", "2026Q3", "services", "Services & Other", "服务及其他"],
    ["meta", "2026Q3", "realitylabs", "Reality Labs", "Reality Labs"],
    ["caterpillar", "2026Q3", "machinerypowerenergy", "Machinery, Power & Energy", "机械、动力与能源"],
  ]) {
    const company = normalizeLoadedCompany(require("../data/cache/" + id + ".json"), 0);
    const s = buildSnapshot(company, quarter);
    const group = [...s.businessGroups, ...s.leftDetailGroups].find(r => r.id === key);
    const bar = ctx.buildRevenueSegmentBarHistory(company, quarter, 4).segmentStats.find(r => r.key === key);
    for (const row of [group, bar]) {
      assert.deepEqual([row.name, row.nameZh], [name, nameZh], id + "/" + quarter + "/" + key);
    }
    for (const [language, label] of [["en", name], ["zh", nameZh]]) {
      assert.equal(ctx.resolveSourceLabelLines(group, { language, maxWidth: 1000 }).join(" "), label);
    }
  }
  const custom = { memberKey: "custom", name: "AWS Marketplace Fees", nameZh: "AWS 市场费用" };
  assert.equal(ctx.withRevenueDisplayLabel("amazon", custom), custom);
});

test("wrapped labels keep qualifiers intact and titles never append a duplicate measure", () => {
  const { context: ctx, state } = loadRuntime(root);
  for (const [label, lines] of [
    ["云应用（SaaS）", ["云应用", "（SaaS）"]],
    ["三星显示（SDC）", ["三星显示", "（SDC）"]],
    ["可穿戴设备、家居及配件", ["可穿戴设备、", "家居及配件"]],
  ]) {
    assert.deepEqual(Array.from(ctx.wrapRevenueLabel(label, 28, 166, 2)), lines);
  }
  state.uiLanguage = "en";
  for (const name of ["Service Revenues", "Net Sales", "Membership Fees", "Net Product Revenue"]) {
    assert.equal(ctx.barChartTitle({ nameEn: "Example" }, { name }), "Example · " + name);
  }
  state.uiLanguage = "zh";
  assert.equal(ctx.barChartTitle({ nameZh: "京东" }, { nameZh: "商品净收入" }), "京东 · 商品净收入趋势");
});
