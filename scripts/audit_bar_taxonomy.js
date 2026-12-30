#!/usr/bin/env node
// Run the same classification pipeline as the browser, including its disclosure-period policy.
const path = require("node:path");
const { loadRuntime } = require("./direct_chart_render.cjs");
const root = path.resolve(__dirname, "..");
const { context, normalizeLoadedCompany } = loadRuntime(root);
const { companies } = require("../data/earnings-dataset.json");
const report = { companies: [], periods: 0, windows: 0, errors: [] };
const signature = q => Object.keys(q.segmentMap).filter(k => k !== "unclassified").sort().join("|");
const sum = rows => rows.reduce((value, row) => value + row.valueBn, 0);

for (const [index, payload] of companies.entries()) {
  const company = normalizeLoadedCompany(payload, index);
  const id = company.id;
  const build = (anchor, count) => context.buildRevenueSegmentBarHistory(company, anchor, count);
  const full = build(null, Number.MAX_SAFE_INTEGER);
  const error = (period, message) => report.errors.push({ id, period, message });
  if (!full?.quarters.length) {
    error(null, "No history");
    continue;
  }
  const quarters = full.quarters;
  const summary = { id, periods: quarters.length, totalOnly: [], unclassified: [], excess: [], gross: [],
    halfYears: [], isolatedChanges: [], derived: [] };
  report.companies.push(summary);
  report.periods += quarters.length;
  const byPeriod = new Map(quarters.map(q => [q.quarterKey, q]));
  if (byPeriod.size !== quarters.length) error(null, "Duplicate period");
  for (const [i, q] of quarters.entries()) {
    const k = q.quarterKey;
    const rows = q.segmentRows;
    const keys = new Set(rows.map(r => r.key));
    const totalOnly = keys.has("reportedrevenue");
    if (totalOnly) summary.totalOnly.push(k);
    if (keys.has("unclassified")) summary.unclassified.push(k);
    if (q.reconciliationMode.includes("segment-total-exceeds-revenue")) summary.excess.push(k);
    if (q.reconciliationMode === "official-gross-components") summary.gross.push(k);
    if (q.isDerivedIncrementalPeriod) summary.halfYears.push(k);
    if (q.hasDerivedComponents) summary.derived.push(k);
    if (i && i + 1 < quarters.length && signature(quarters[i-1]) === signature(quarters[i+1]) &&
        signature(q) !== signature(quarters[i-1])) summary.isolatedChanges.push(k);
    if (q.isImputedSegments || q.isBackfilledSegments || q.isSmoothedSegments) error(k, "Estimated from other periods");
    if (!rows.length || keys.size !== rows.length || keys.size !== Object.keys(q.segmentMap).length ||
        rows.some(r => !r.key || !Number.isFinite(r.valueBn) || r.valueBn < 0 || r.valueBn !== q.segmentMap[r.key])) {
      error(k, "Invalid segment rows or map");
    }
    if (totalOnly && rows.length !== 1) error(k, "Total mixed with components");
    if ((q.entry?.revenueClassificationMetricMode === "annual-mix-proxy" || q.rawSegmentSource === "fallback-reported") &&
        !totalOnly) error(k, "No quarterly disclosure for these categories");
    const tolerance = .0005 * (q.rawSegmentRows.length + 2) + 1e-8;
    const gap = q.totalRevenueBn - sum(rows);
    if (!(q.totalRevenueBn > 0 && Number.isFinite(q.totalRevenueBn)) || gap > tolerance ||
        (gap < -tolerance && !summary.excess.includes(k))) error(k, "Unexplained difference");
    if (Math.abs(sum(q.rawSegmentRows) + (q.segmentMap.unclassified || 0) - sum(rows)) > tolerance) {
      error(k, "Display grouping lost or duplicated an amount");
    }
    if (gap < -Math.max(tolerance, .2 * q.totalRevenueBn) && !q.entry?.officialRevenueReconciliation) {
      error(k, "Check for overlapping categories or cumulative totals");
    }
    const bridge = q.entry?.officialRevenueReconciliation;
    if (bridge && !q.isDerivedIncrementalPeriod && Number.isFinite(bridge.valueBn) &&
        Math.abs(gap - bridge.valueBn * q.displayScaleFactor) > Math.max(tolerance, .005 * q.totalRevenueBn)) {
      error(k, "Filed adjustment does not reconcile");
    }
  }

  function checkWindow(window, expected) {
    report.windows++;
    const anchor = expected.at(-1).quarterKey;
    if (window?.anchorQuarterKey !== anchor || window.quarters.length !== expected.length) {
      error(anchor, "Incorrect reporting window");
      return;
    }
    const used = new Set(window.quarters.flatMap(q => Object.keys(q.segmentMap)));
    const stats = window.segmentStats.map(s => s.key);
    if (used.size !== stats.length || stats.some(key => !used.has(key)) ||
        stats.slice().reverse().join("|") !== window.stackOrder.join("|")) error(anchor, "Stack and legend disagree");
    for (const [i, q] of window.quarters.entries()) {
      const ref = expected[i];
      if (q.quarterKey !== ref.quarterKey || q.totalRevenueBn !== ref.totalRevenueBn ||
          JSON.stringify(q.segmentMap) !== JSON.stringify(ref.segmentMap)) error(q.quarterKey, "Window changed the data");
    }
    for (const s of window.segmentStats) {
      if (!s.color || s.color !== full.colorBySegment[s.key]) error(anchor, "Unstable color for " + s.key);
    }
  }
  checkWindow(full, quarters);
  for (const count of [8, 30]) checkWindow(build(null, count), quarters.slice(-count));
  // A different anchor may deliberately select a different official Alibaba
  // reporting basis. Compare windows ending on the same side of that change.
  for (const [i, q] of quarters.entries()) {
    const ref = id === "alibaba" ? build(q.quarterKey, 30).quarters : quarters.slice(0, i + 1);
    checkWindow(build(q.quarterKey, 8), ref.slice(-8));
  }
}

if (!report.companies.length) report.errors.push({ message: "No companies" });
if (process.argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
else {
  console.log("Revenue history audit", report.companies.length, "companies,", report.periods, "periods,", report.windows, "windows");
  for (const field of ["totalOnly", "unclassified", "excess", "gross", "isolatedChanges"]) {
    console.log(field, report.companies.reduce((n, row) => n + row[field].length, 0));
  }
  for (const issue of report.errors) console.error(issue.id, issue.period, issue.message);
}
if (report.errors.length) process.exitCode = 1;
