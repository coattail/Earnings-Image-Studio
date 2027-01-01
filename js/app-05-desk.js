/* Product UI around the existing financial normalization and SVG renderers. */
(function initializeDesk(globalScope) {
  "use strict";
  const STORAGE_KEY = "earnings-desk.preferences.v1";
  const DRAFT_KEY = "earnings-desk.layouts.v1";
  const $ = (id) => document.getElementById(id);
  const esc = (value) => escapeHtml(value);
  const financialFields = [
    ["营收", "revenueBn", "revenueBn"],
    ["营收成本", "costOfRevenueBn", "costOfRevenueBn"],
    ["毛利润", "grossProfitBn", "grossProfitBn"],
    ["营业费用", "operatingExpensesBn", "operatingExpensesBn"],
    ["营业利润", "operatingIncomeBn", "operatingProfitBn"],
    ["营业外净额", "nonOperatingBn", "nonOperatingBn"],
    ["税前利润", "pretaxIncomeBn", "pretaxIncomeBn"],
    ["所得税", "taxBn", "taxBn"],
    ["净利润", "netIncomeBn", "netProfitBn"],
  ];
  const issueLabels = {
    "revenue-segment-coverage-low": "营收分部覆盖不足",
    "cost-breakdown-coverage-low": "成本分类覆盖不足",
    "opex-breakdown-coverage-low": "营业费用分类覆盖不足",
    "missing-revenue": "缺少营收",
    "missing-net-income": "缺少净利润",
  };
  const ui = {
    favorites: new Set(), onlyFavorites: false, sort: "cap", zoom: 100, table: false, busy: true,
    history: null, rows: [], headers: [], snapshot: null, company: null,
    undo: {}, redo: {}, toastTimer: null, initialized: false, exportBusy: false,
  };
  function number(value) {
    if (value === null || value === undefined || value === "" || typeof value === "boolean") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  function decimal(value, digits = 2) {
    const n = number(value);
    if (n === null) return "—";
    const precision = n && Math.abs(n) < 0.5 * 10 ** -digits ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: digits };
    return n.toLocaleString("zh-CN", precision);
  }
  function percent(value) { return number(value) === null ? "—" : `${decimal(value, 1)}%`; }
  function safeUrl(value) {
    try {
      const url = new URL(String(value));
      return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch (_) { return null; }
  }
  function readStorage(key) {
    try { const value = JSON.parse(globalScope.localStorage?.getItem(key) || "null"); return isPlainObject(value) ? value : {}; }
    catch (_) { return {}; }
  }
  function writeStorage(key, payload) {
    try { globalScope.localStorage?.setItem(key, JSON.stringify(payload)); } catch (_) { /* Storage may be disabled. */ }
  }
  function toast(message) {
    const node = $("toast");
    if (!node) return;
    node.textContent = message;
    node.hidden = false;
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(() => { node.hidden = true; }, 3500);
  }
  function persist() {
    if (!state.selectedCompanyId || !state.selectedQuarter) return;
    const selection = {
      company: state.selectedCompanyId, quarter: state.selectedQuarter,
      view: currentChartViewMode(), lang: currentChartLanguage(),
      range: state.historyRange || 30, basis: state.barHistoryBasis || "recast", table: ui.table,
      segment: currentChartViewMode() === "bars" ? state.barSegmentKey : null,
    };
    writeStorage(STORAGE_KEY, { ...selection, favorites: [...ui.favorites], sort: ui.sort, keepQuarter: !!state.keepQuarterOnCompanySwitch });
    let url;
    try {
      url = new URL(globalScope.location.href);
      url.searchParams.set("company", selection.company);
      url.searchParams.set("quarter", selection.quarter);
      url.searchParams.set("view", selection.view);
      url.searchParams.set("lang", selection.lang);
      if (selection.view === "bars") url.searchParams.set("range", selection.range); else url.searchParams.delete("range");
      if (selection.segment) url.searchParams.set("segment", selection.segment); else url.searchParams.delete("segment");
      if (selection.view === "bars" && canUseRecastBarHistory(ui.company, state.selectedQuarter)) url.searchParams.set("basis", selection.basis); else url.searchParams.delete("basis");
      if (ui.table) url.searchParams.set("table", "1"); else url.searchParams.delete("table");
      globalScope.history.replaceState(null, "", url);
    } catch (_) { /* Rendering also works without URL/history access. */ }
    // Sharing still needs the current selection if the browser blocked replaceState.
    return url?.href;
  }
  function selectionFrom(saved, params) {
    // A shared selection takes precedence over every saved selection field.
    const hasSharedSelection = ["company", "quarter", "view", "lang", "range", "basis", "segment", "table"].some((key) => params.has(key));
    const input = hasSharedSelection ? Object.fromEntries(params) : saved;
    return {
      company: String(input.company || ""), quarter: String(input.quarter || ""),
      view: input.view === "bars" ? "bars" : "sankey", lang: input.lang === "en" ? "en" : "zh",
      range: [8, 12, 30].includes(Number(input.range)) ? Number(input.range) : 30,
      basis: input.basis === "reported" ? "reported" : "recast",
      segment: input.view === "bars" && typeof input.segment === "string" ? input.segment : null,
      table: input.table === true || input.table === "1",
    };
  }
  function restore() {
    const saved = readStorage(STORAGE_KEY);
    let params = new URLSearchParams();
    try { params = new URL(globalScope.location.href).searchParams; } catch (_) {}
    const selection = selectionFrom(saved, params);
    const company = getCompany(selection.company) || getCompany(state.selectedCompanyId);
    if (!company) return;
    state.selectedCompanyId = company.id;
    state.selectedQuarter = renderableQuarterKeys(company).includes(selection.quarter) ? selection.quarter : null;
    state.chartViewMode = selection.view;
    state.uiLanguage = selection.lang;
    state.historyRange = selection.range;
    state.barHistoryBasis = selection.basis;
    state.barSegmentKey = selection.company === company.id ? selection.segment : null;
    state.keepQuarterOnCompanySwitch = saved.keepQuarter === true;
    ui.table = selection.table;
    ui.sort = ["ticker", "periods"].includes(saved.sort) ? saved.sort : "cap";
    if ($("companySort")) $("companySort").value = ui.sort;
    ui.favorites = new Set((Array.isArray(saved.favorites) ? saved.favorites : []).filter((id) => typeof id === "string" && getCompany(id)));
    if ($("historyRangeSelect")) $("historyRangeSelect").value = String(state.historyRange);
    if ($("barBasisSelect")) $("barBasisSelect").value = state.barHistoryBasis;
    if ($("keepQuarterCheckbox")) $("keepQuarterCheckbox").checked = state.keepQuarterOnCompanySwitch;
    const drafts = readStorage(DRAFT_KEY);
    state.editor.overridesBySession = Object.fromEntries(Object.entries(drafts).slice(-120).filter(([key]) => /^[-a-z0-9]+::\d{4}Q[1-4]::sankey$/.test(key)).map(([key, values]) => [key, sanitizeEditorNodeOverrides(values)]));
  }
  function marketCapLabel(company) {
    const cap = number(company.marketCapUsd);
    if (!(cap > 0)) return "市值暂无";
    return `市值 $${decimal(cap / (cap >= 1e12 ? 1e12 : 1e9), 2)}${cap >= 1e12 ? "T" : "B"}`;
  }
  function companyMark(company) {
    const color = /^#[0-9a-f]{6}$/i.test(company.brand?.primary || "") ? company.brand.primary : "#465eea";
    const asset = getLogoAsset(company.id);
    const logoUrl = /^data:image\/(?:png|jpeg|webp|svg\+xml);base64,/i.test(asset?.dataUrl || "") ? asset.dataUrl :
      (/^\.\/data\/logos\/[a-f0-9]+\.(?:svg|png|jpg|webp)$/.test(asset?.previewUrl || "") ? asset.previewUrl : null);
    const wordmark = number(asset?.width) > number(asset?.height) * 2;
    return `<span class="company-avatar${logoUrl ? " has-logo" : ""}" style="--avatar-color:${color};--avatar-bg:${color}12" aria-hidden="true">${logoUrl ? `<img class="company-logo${wordmark ? " is-wordmark" : ""}" src="${esc(logoUrl)}" alt="" decoding="async" loading="lazy" />` : ""}<span class="company-logo-fallback">${esc(String(company.ticker).slice(0, 3))}</span></span>`;
  }
  function periodCount(company) { return company.coverage?.quarterCount || company.quarters?.length || 0; }
  function renderCompanyList() {
    if (!refs.companyList) return;
    const search = String(refs.companySearch?.value || "").trim().toLowerCase();
    const matches = companies().filter((company) => (!ui.onlyFavorites || ui.favorites.has(company.id)) && (!search || companySearchValue(company).includes(search)));
    if (ui.sort === "ticker") matches.sort((a, b) => String(a.ticker).localeCompare(String(b.ticker), "en"));
    if (ui.sort === "periods") matches.sort((a, b) => periodCount(b) - periodCount(a));
    if ($("sortText")) $("sortText").textContent = $("companySort").selectedOptions[0].textContent;
    if ($("companyCountPill")) $("companyCountPill").textContent = companies().length;
    state.filteredCompanyIds = matches.map((company) => company.id);
    refs.companyList.innerHTML = matches.length ? matches.map((company) => {
      const active = company.id === state.selectedCompanyId;
      const favorite = ui.favorites.has(company.id);
      const name = company.nameZh || company.nameEn || company.ticker;
      const cap = marketCapLabel(company);
      const detail = `${periodCount(company)} 期财报 · ${cap}${company.marketCapAsOf ? ` · 美元市值 · ${company.marketCapAsOf} · ${company.marketCapSource || ""}` : ""}`;
      return `<div class="company-row${active ? " is-active" : ""}">
        <button class="company-card" type="button" data-company-id="${esc(company.id)}" aria-pressed="${active}" title="${esc(name)} · ${esc(detail)}">
          <span class="rank">#${company.rank}</span>${companyMark(company)}
          <span class="company-info"><strong>${esc(name)}</strong><span>${esc(company.ticker)}</span></span>
          <span class="cap">${ui.sort === "periods" ? `${periodCount(company)} 期` : cap.replace("市值 ", "")}</span>
        </button>
        <button class="favorite-btn" type="button" data-favorite-id="${esc(company.id)}" aria-label="${favorite ? "取消收藏" : "收藏"}${esc(name)}" aria-pressed="${favorite}">
          <svg class="icon" aria-hidden="true"><use href="#i-star"/></svg>
        </button></div>`;
    }).join("") : `<div class="empty-companies"><strong>${search ? "没有找到匹配公司" : "还没有收藏公司"}</strong><p>${search ? "试试中文名、英文名或股票代码" : "点击公司旁的 ☆，建立常看列表"}</p><button type="button" data-clear-filters>查看全部公司</button></div>`;
    if (!ui.listReady && matches.length) {
      ui.listReady = true;
      const active = refs.companyList.querySelector?.(".company-row.is-active");
      if (active) active.scrollIntoView({ block: "nearest" });
    }
    const dates = [...new Set(companies().map(company => company.marketCapAsOf).filter(Boolean))].sort();
    if ($("companySortStatus")) $("companySortStatus").textContent = `${$("sortText")?.textContent || "市值降序"}${dates.length ? ` · 更新 ${dates[0]}${dates.length > 1 ? `—${dates.at(-1)}` : ""}` : " · 暂无市值数据"}`;
    if ($("capDate")) $("capDate").textContent = dates.length ? "市值更新 " + dates.at(-1) : "市值暂无";
    if ($("companyResults")) $("companyResults").textContent = `找到 ${matches.length} 家公司`;
    if ($("favoriteCount")) $("favoriteCount").textContent = ui.favorites.size;
    ["allCompaniesBtn", "favoriteCompaniesBtn"].forEach((id, index) => {
      $(id)?.classList.toggle("is-active", index === Number(ui.onlyFavorites));
      $(id)?.setAttribute("aria-pressed", String(index === Number(ui.onlyFavorites)));
    });
  }
  function syncCompany() {
    refs.companyList?.querySelectorAll("[data-company-id]").forEach((node) => {
      const active = node.getAttribute("data-company-id") === state.selectedCompanyId;
      node.classList.toggle("is-active", active);
      node.setAttribute("aria-pressed", String(active));
      node.closest(".company-row")?.classList.toggle("is-active", active);
    });
  }
  function setBusy(busy) {
    ui.busy = busy;
    $("chartPanel")?.setAttribute("aria-busy", String(busy));
    $("analysis")?.classList.toggle("is-loading", busy);
    if (busy && $("chartTip")) $("chartTip").hidden = true;
    syncExportButtons();
  }
  function syncExportButtons() {
    ["downloadSvgBtn", "downloadPngBtn", "downloadHdBtn", "downloadCsvBtn", "editImageBtn", "dataViewBtn", "shareViewBtn", "openSourcesBtn"].forEach((id) => {
      if ($(id)) $(id).disabled = ui.busy || ui.exportBusy || !ui.snapshot || (id === "downloadCsvBtn" && !ui.rows.length) || (id === "editImageBtn" && !isInteractiveSankeyEditable());
    });
  }
  function fail(message) {
    ui.snapshot = null; ui.rows = []; ui.headers = [];
    state.currentSnapshot = null;
    const selected = getCompany(state.selectedCompanyId);
    ui.company = selected;
    ui.history = null;
    if (selected) {
      updateHeading(selected, state.selectedQuarter);
      syncViews();
      persist();
    } else if (refs.chartTitle) refs.chartTitle.textContent = "数据载入失败";
    if (refs.chartMeta) refs.chartMeta.textContent = "数据暂不可用";
    setBusy(false);
    if ($("chartError")) $("chartError").hidden = false;
    if ($("chartErrorText")) $("chartErrorText").textContent = message || "请检查网络连接后重试，或选择其他报告期。";
    document.querySelector(".preview-stage")?.setAttribute("hidden", "");
    for (const id of ["dataTablePanel", "mobileProfitChain", "sourceDetails"]) if ($(id)) $(id).hidden = true;
    if ($("insightStrip")) $("insightStrip").innerHTML = "";
    ui.lastMark = null;
    if ($("analysisCurrencyPill")) $("analysisCurrencyPill").textContent = "—";
    if ($("availablePeriodBtn")) {
      const pending = selected?.financials?.[state.selectedQuarter]?.chartQuality?.status === "pending";
      $("availablePeriodBtn").hidden = !pending;
      $("retryRenderBtn").hidden = pending;
      $("errorTrendBtn").hidden = !pending || currentChartViewMode() === "bars";
    }
    resetMetrics();
    if ($("dataTableOutput")) $("dataTableOutput").innerHTML = "";
    ["kpiRevenueValue", "kpiGrossMarginValue", "kpiOperatingMarginValue", "kpiNetMarginValue", "kpiRevenueDelta", "kpiGrossMarginDelta", "kpiOperatingMarginDelta", "kpiNetMarginDelta"].forEach((id) => { if ($(id)) $(id).textContent = "—"; });
  }

  function grossComponentTotal(snapshot) {
    if (snapshot.officialRevenueStyle !== "visa-revenue-components") return null;
    const total = (snapshot.businessGroups || []).reduce((sum, group) => sum + (number(group.valueBn) || 0), 0);
    return total > number(snapshot.revenueBn) ? total : null;
  }
  function insights(snapshot) {
    const result = [];
    const yoy = number(snapshot.revenueYoyPct);
    if (yoy !== null) result.push(`营收同比<strong>${yoy >= 0 ? "增长" : "下降"} ${decimal(Math.abs(yoy), 1)}%</strong>`);
    const groups = (snapshot.businessGroups || []).filter((row) => number(row.valueBn) !== null).slice().sort((a, b) => Number(b.valueBn) - Number(a.valueBn));
    const top = groups[0];
    const gross = grossComponentTotal(snapshot);
    const total = gross || number(snapshot.revenueBn);
    if (groups.length > 1 && total > 0 && top && top.valueBn <= total * 1.01) {
      const label = localizeChartItemName(top);
      result.push(`${esc(label)}占${gross ? "扣除客户激励前营收" : "营收"} <strong>${percent(top.valueBn / total * 100)}</strong>`);
    }
    const delta = number(snapshot.operatingMarginYoyDeltaPp);
    if (delta !== null) result.push(`营业利润率同比<strong>${delta >= 0 ? "提高" : "下降"} ${decimal(Math.abs(delta), 1)} 个百分点</strong>`);
    return result.slice(0, 3);
  }
  function evidenceWarnings(snapshot, company, history) {
    const entry = company.financials?.[snapshot.quarterKey] || {};
    const warnings = [];
    const groups = [...(snapshot.businessGroups || []), ...(snapshot.leftDetailGroups || []).flatMap((group) => group.items || [])];
    if (groups.some((row) => row.inferredFromQuarter)) warnings.push("部分业务金额按邻近报告期的结构推算，不属于当期直接披露。请结合原始财报核验。");
    if (groups.some((row) => row.syntheticResidual)) warnings.push("部分业务金额由营收合计减去已披露分部计算得到，属于差额补齐。");
    if (/history-harmonized/i.test(snapshot.sourceLabel || "")) warnings.push("当前业务结构按历史图的分类规则整理本期披露，类别名称可能与原文不同。");
    if (snapshot.operatingExpensesSourceReliable === false || snapshot.nonOperatingSourceReliable === false) warnings.push("部分利润桥项目由财务恒等式对账计算，未直接采用原始字段。数据表可对照原始值与图中金额。");
    if (snapshot.bridgeCoverageMode === "revenue-only") warnings.push("本期利润项目不完整，图表仅展示可用的营收数据。");
    if (entry.statementPresentationNote) warnings.push(entry.statementPresentationNote);
    if (snapshot.usesFxConversion) warnings.push(`金额已由 ${snapshot.sourceCurrency} 折算为 ${snapshot.displayCurrency}，比例系数 ${decimal(snapshot.displayScaleFactor, 6)}。数据中未明确提供汇率的日期及类型。`);
    if (history?.convertedQuarterCount > 0) warnings.push(`历史图有 ${history.convertedQuarterCount} 个报告期经过币种换算；不同期间的折算会影响增长比较。`);
    if (history?.imputedQuarterCount > 0 || history?.smoothedQuarterCount > 0 || history?.quarters?.some((quarter) => quarter.isBackfilledSegments)) warnings.push("历史图部分报告期包含结构推算、平滑或历史回填，不能视作全部来自当期直接披露。相关变化仅供对照原文。\n");
    if (history?.missingQuarterCount > 0) warnings.push(`历史窗口内 ${history.missingQuarterCount} 个报告期缺少可用数据，图表连续不代表原始披露完整。`);
    if (history?.basis === "recast") warnings.push(history.basisNoteZh);
    else if (!history && snapshot.revenueRestatementNote) warnings.push(snapshot.revenueRestatementNote);
    else if (history?.taxonomyBreaks?.length || (!history?.focusedSegment && (entry.officialRevenueTaxonomyChangedFromPreviousQuarter || entry.officialRevenueTaxonomyChangedFromPriorYear))) warnings.push("业务分类在历史期间发生变化。跨期比较时，请留意分部的披露范围。");
    if (history?.quarters?.some(usesGrossComponents)) warnings.push("营收趋势按扣除客户激励前的分项收入计算合计和占比。财务指标显示扣除客户激励后的净营收。");
    if (showBarRevenueDifference(history)) warnings.push("部分报告期的分部合计与营收合计存在差额。数据表列出差额，具体原因请核对财报。");
    const meta = entry.statementMeta || {};
    if (number(entry.statementSpanQuarters || meta.statementSpanQuarters || meta.spanQuarters) > 1) warnings.push(`本期原始期间覆盖 ${entry.statementSpanQuarters || meta.statementSpanQuarters || meta.spanQuarters} 个季度，请勿将累计值与单季值直接比较。`);
    return warnings;
  }
  function fieldSourceRows(entry) {
    return Object.entries(entry.fieldSources || {}).flatMap(([field, value]) => (Array.isArray(value) ? value : [value]).map((info) => ({ field, info: isPlainObject(info) ? info : { label: String(info || "未标明") } })));
  }
  function collectSources(entry, company, snapshot) {
    const output = new Map();
    const add = (url, label, exact = false) => {
      const href = safeUrl(url);
      if (href && !output.has(href)) output.set(href, { href, label, exact });
    };
    add(entry.statementSourceUrl, "本期财务数据来源", true);
    add(snapshot.revenueRestatementSourceUrl, "官方业务收入历史重列（第 15、17 页）", true);
    (Array.isArray(entry.statementSourceUrls) ? entry.statementSourceUrls : []).forEach((url) => add(url, "单季计算依据", true));
    fieldSourceRows(entry).forEach(({field, info}) => add(info?.sourceUrl, info?.label || field, true));
    [...(entry.officialRevenueSegments || []), ...(entry.officialRevenueDetailGroups || []).flatMap((group) => group.items || [])].forEach((row) => add(row.sourceUrl, row.periodEnd && row.periodEnd !== entry.periodEnd ? `业务分部披露（截至 ${row.periodEnd}）` : "业务分部披露", !row.periodEnd || row.periodEnd === entry.periodEnd));
    if (!output.size) add(company.statementSourceUrl, "公司财务数据入口（非本期原文）", false);
    return [...output.values()].slice(0, 8);
  }
  function sourcePanel(snapshot, company, history) {
    const entry = company.financials?.[snapshot.quarterKey] || {};
    const meta = entry.statementMeta || {};
    const sources = collectSources(entry, company, snapshot);
    if (history?.recastSourceUrl) sources.unshift({ href: history.recastSourceUrl, label: "官方历史分部重列（第 15 页）", exact: true });
    const warnings = evidenceWarnings(snapshot, company, history);
    const sourceCurrency = entry.statementCurrency || snapshot.sourceCurrency || company.reportingCurrency || "未标明";
    const mode = entry.statementValueMode || meta.statementValueMode || meta.valueMode || "";
    const span = number(entry.statementSpanQuarters || meta.statementSpanQuarters || meta.spanQuarters);
    const periodMode = span > 1 ? `累计 ${span} 季` : /derived/i.test(mode) ? "单季（由累计值计算）" : /quarter|discrete|single/i.test(mode) || span === 1 ? "单季" : "未明确标注单季 / 累计";
    const standard = entry.accountingStandard || meta.accountingStandard || "原始数据未标明，见披露原文";
    $("sourceSummary").textContent = `${sources.some((item) => item.exact) ? "已关联本期数据来源" : "本期原文待补充"} · ${warnings.length ? `${warnings.length} 项口径提示` : "可展开核验"}`;
    const facts = [["报告期间", `${entry.fiscalLabel || snapshot.quarterKey} · 截至 ${entry.periodEnd || "未标明"}`], ["期间口径", periodMode], ["披露币种 / 显示币种", `${sourceCurrency} / ${snapshot.displayCurrency || "USD"}`], ["会计准则", standard], ["披露日期", entry.statementFilingDate || meta.filingDate || "未提供"], ["数据集生成时间", `${formatDatasetGeneratedAt(state.dataset?.generatedAt)}（本机时区）`]];
    $("sourceOverview").innerHTML = facts.map(([label, value]) => `<div class="source-fact"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join("");
    $("sourceLinks").innerHTML = sources.length ? sources.map((source) => `<a class="source-link" href="${esc(source.href)}" target="_blank" rel="noopener noreferrer">${esc(source.label)} ↗</a>`).join("") : '<p class="analysis-hint">本期没有可用的原文链接，建议在公司投资者关系页面核验。</p>';
    $("sourceWarnings").innerHTML = warnings.map((warning) => `<p>${esc(warning)}</p>`).join("");
    const fieldNames = Object.fromEntries(financialFields.map(([label, raw]) => [raw, label]));
    const fields = fieldSourceRows(entry);
    $("fieldSourceTable").innerHTML = fields.length ? `<table><caption>数据构建时记录的字段来源</caption><thead><tr><th scope="col">字段</th><th scope="col">来源记录</th><th scope="col">原文</th></tr></thead><tbody>${fields.map(({field, info}) => `<tr><th scope="row">${esc(fieldNames[field] || field)}</th><td>${esc(info?.label || info?.adapterId || "未标明")}</td><td>${safeUrl(info?.sourceUrl) ? `<a href="${esc(safeUrl(info.sourceUrl))}" target="_blank" rel="noopener noreferrer">查看 ↗</a>` : "未提供链接"}</td></tr>`).join("")}</tbody></table>` : '<p class="analysis-hint">本期没有逐字段来源记录。</p>';
    const diagnostic = entry.extractionDiagnostics;
    const issues = Array.isArray(diagnostic?.issues) ? diagnostic.issues : [];
    $("diagnosticsNote").textContent = diagnostic ? `构建时解析检查${issues.length ? `记录：${issues.map((issue) => issueLabels[issue] || issue).join("；")}` : "未记录问题"}。该记录可能早于后续补充数据，不代表财报审计意见或数据准确率。` : "本期没有解析检查记录。未记录问题不代表数据已通过人工核验。";
  }
  function barPeriodLabel(quarter) {
    // A second-half bar is derived from the annual filing, not the full fiscal year.
    if (quarter.isDerivedIncrementalPeriod) return quarter.label || quarter.quarterKey;
    return quarter.entry?.fiscalLabel || quarter.label || quarter.quarterKey;
  }
  function usesGrossComponents(quarter) {
    return quarter.reconciliationMode === "official-gross-components";
  }
  function barRevenueDifference(quarter) {
    const total = number(quarter.totalRevenueBn);
    if (total === null || quarter.hasRevenueValue === false || quarter.isMissingQuarterData) return null;
    const values = Object.values(quarter.segmentMap || {}).map(number).filter(value => value !== null);
    if (!values.length) return null;
    return Number((total - values.reduce((sum, amount) => sum + amount, 0)).toFixed(3));
  }
  function showBarRevenueDifference(history) {
    // A drilldown intentionally hides the remaining stack. In full view, allow
    // half a unit of rounding per value (the chart keeps three decimal places).
    return !history?.focusedSegment && history?.quarters?.some(quarter => {
      const difference = barRevenueDifference(quarter);
      const rounding = (Object.keys(quarter.segmentMap || {}).length + 1) * 0.0005;
      return difference !== null && Math.abs(difference) > rounding;
    });
  }
  function barDataStatus(company, history, quarter) {
    if (quarter.hasRevenueValue === false || quarter.isMissingQuarterData) return "本期数据缺失";
    const labels = [];
    if (history.basis === "recast") {
      if (quarter.quarterKey < history.recastFirstQuarter) labels.push("原始披露（原分类）");
      else labels.push(BAR_RECAST_HISTORIES[company.id]?.quarters?.[quarter.quarterKey] ? "官方历史重列" : "当期披露（新口径）");
    }
    if (quarter.wasReportedOnlyRaw) labels.push("仅有营收总额");
    const treatment = barSegmentTreatment(company, quarter, history.focusedSegment?.key);
    if (treatment.derived) labels.push("含当期差额计算的分部");
    if (treatment.bridge) labels.push("按后续口径归并");
    if (quarter.isDerivedIncrementalPeriod) labels.push("下半年（全年减上半年）");
    if (usesGrossComponents(quarter)) labels.push("扣除客户激励前");
    if (quarter.isImputedSegments) labels.push("包含推算分类");
    else if (quarter.isBackfilledSegments) labels.push("包含历史回填");
    else if (quarter.isSmoothedSegments) labels.push("包含平滑处理");
    const focus = history.focusedSegment;
    if (focus && number(quarter.segmentMap?.[focus.key]) === null) labels.push("本期无该分部数据");
    if ((!focus || focus.key === "unclassified") && number(quarter.segmentMap?.unclassified) > 0) labels.push("含未分类差额");
    return labels.join(" · ") || "按图表分类列示";
  }
  function buildBarTable(company, history) {
    const { quarters, focusedSegment, segmentStats = [] } = history;
    const showDifference = showBarRevenueDifference(history);
    const totalLabel = quarters.every(usesGrossComponents) ? "扣除客户激励前营收合计（十亿）" : "营收合计（十亿）";
    const headers = ["报告期", "财务期间", "显示币种", totalLabel, ...segmentStats.map(localizedBarSegmentName)];
    if (showDifference) headers.push("营收合计减分部合计（十亿）");
    headers.push("数据状态");
    const rows = quarters.map(quarter => {
      const missing = quarter.hasRevenueValue === false || quarter.isMissingQuarterData;
      const currency = quarter.displayCurrency || history.primaryDisplayCurrency || "USD";
      const row = [quarter.quarterKey, barPeriodLabel(quarter), currency, missing ? null : number(quarter.totalRevenueBn),
        ...segmentStats.map(segment => missing ? null : number(quarter.segmentMap?.[segment.key]))];
      if (showDifference) row.push(barRevenueDifference(quarter));
      row.push(barDataStatus(company, history, quarter));
      return row;
    });
    const caption = focusedSegment ? barChartTitle(company, focusedSegment) : `${company.nameZh || company.nameEn} · 当前窗口分部营收`;
    let note = "金额单位为十亿，币种见各行。空白表示本期无可用金额。";
    if (history.basis === "recast") note += history.basisNoteZh + "。";
    if (showDifference) note += "差额按表中营收合计减去各分部金额计算，负值表示分部合计较高。";
    return { headers, rows, caption, note };
  }
  function buildTable(snapshot, company, history) {
    if (history) return buildBarTable(company, history);
    if (currentChartViewMode() === "bars") {
      return { headers: [], rows: [], caption: "暂无可用的分部历史数据", note: "请选择其他报告期。" };
    }
    const entry = resolveSankeyFinancialEntry(company.financials?.[snapshot.quarterKey]) || {};
    const scale = number(snapshot.displayScaleFactor) || 1;
    const headers = ["财务项目", `原始数据（${entry.statementCurrency || snapshot.sourceCurrency || "USD"} 十亿）`, `图中金额（${snapshot.displayCurrency || "USD"} 十亿）`, "处理说明"];
    const rows = financialFields.map(([label, rawKey, displayKey]) => {
      if (entry.costOfRevenuePresentationOnly && rawKey === "costOfRevenueBn") return [label, null, null, "未单独披露，合并列入营业费用"];
      if (entry.costOfRevenuePresentationOnly && rawKey === "grossProfitBn") return ["营业费用扣除前收入", null, number(snapshot[displayKey]) * scale, "绘图承接营收，非已披露毛利"];
      const raw = number(entry[rawKey]);
      const snapshotRaw = number(snapshot[displayKey]);
      const shown = snapshotRaw === null ? null : snapshotRaw * scale;
      const differs = raw !== null && shown !== null && Math.abs(raw * scale - shown) > Math.max(.001, Math.abs(shown) * .0001);
      const provenance = entry.fieldSources?.[rawKey];
      const sourceDerived = /derived|inferred|residual|reconcil/i.test(`${provenance?.adapterId || ""} ${provenance?.label || ""} ${entry.statementValueMode || ""}`);
      const treatment = raw === null ? (shown === null ? "未提供" : "计算 / 对账补齐") : differs ? "已对账调整，见原始数据" : sourceDerived ? "数据处理后字段，见来源" : "取自数据集字段";
      return [label, raw, shown, treatment];
    });
    for (const group of snapshot.businessGroups || []) {
      const raw = (entry.officialRevenueSegments || []).find((item) => (item.memberKey && item.memberKey === group.memberKey) || item.name === group.name);
      const value = number(group.valueBn);
      const treatment = group.inferredFromQuarter ? `按 ${group.inferredFromQuarter} 结构推算` : group.syntheticResidual ? "由营收差额计算" : snapshot.revenueBasis === "official-recast" ? "官方历史重列（第 15 页）" : /history-harmonized/i.test(snapshot.sourceLabel || "") ? "本期披露按历史图分类归并" : raw ? "业务分类，见原文核验" : "图中业务分类，见来源";
      rows.push([`业务 · ${localizeChartItemName(group)}`, number(raw?.valueBn), value === null ? null : value * scale, treatment]);
    }
    if (snapshot.revenueBasis === "official-recast") {
      for (const detail of snapshot.leftDetailGroups || []) {
        const raw = entry.officialRevenueDetailGroups.find((row) => row.memberKey === detail.id);
        rows.push([`业务明细 · ${localizeChartItemName(detail)}`, number(raw?.valueBn), number(detail.valueBn) * scale, "官方历史重列（第 17 页）"]);
      }
    }
    return { headers, rows, caption: `${company.nameZh || company.nameEn} · ${snapshot.fiscalLabel} 财务数据对照`, note: "单位为十亿（B）。原始数据指本项目数据集中的字段，不保证等同于财报直接披露值；图中金额可能经过币种折算或对账计算。具体依据请查看下方来源记录。" };
  }
  function renderTable(snapshot, company, history) {
    const payload = buildTable(snapshot, company, history);
    ui.rows = payload.rows; ui.headers = payload.headers;
    $("dataTableOutput").innerHTML = `<table><caption>${esc(payload.caption)}</caption><thead><tr>${payload.headers.map((label, index) => `<th scope="col"${index > 0 ? ' class="numeric"' : ""}>${esc(label)}</th>`).join("")}</tr></thead><tbody>${payload.rows.map((row) => `<tr>${row.map((value, index) => index === 0 ? `<th scope="row">${esc(value)}</th>` : `<td${typeof value === "number" ? ' class="numeric"' : ""}>${esc(typeof value === "number" ? decimal(value, 3) : value ?? "—")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    $("dataTableNote").textContent = payload.note;
  }
  function csvText(headers, rows) {
    const cell = (value) => {
      const raw = value === null || value === undefined ? "" : String(value);
      // Keep numeric negatives numeric; escape formula-like external strings.
      const text = typeof value === "string" && /^[\s]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
      return `"${text.replaceAll('"', '""')}"`;
    };
    return "\uFEFF" + [headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
  }
  function exportCsv() {
    if (ui.busy || !ui.rows.length) return;
    downloadBlob(new Blob([csvText(ui.headers, ui.rows)], { type: "text/csv;charset=utf-8" }), `${currentFilenameStem()}-data.csv`);
    toast("当前视图数据已导出为 CSV");
    $("exportMenu").open = false;
  }
  function updateHeading(company, key, fiscalLabel) {
    const entry = company.financials?.[key];
    $("companyMark").innerHTML = companyMark(company);
    refs.chartTitle.textContent = company.nameZh || company.nameEn;
    $("companyTicker").textContent = company.ticker;
    refs.chartMeta.textContent = company.nameEn;
    refs.quarterHint.textContent = entry?.periodEnd ? "截至 " + entry.periodEnd : key;
    refs.quarterHint.title = "自然季度 " + key;
    $("periodText").textContent = fiscalLabel || entry?.fiscalLabel || key;
    const latest = renderableQuarterKeys(company).slice().sort().at(-1);
    $("latestQuarterBtn").disabled = key === latest;
    $("latestQuarterBtn").textContent = key !== latest ? "回到最新" :
      (company.latestQuarter > key || company.quarters?.at(-1) > key ? "最新可用" : "最新一期");
    $("languageText").textContent = currentChartLanguage() === "en" ? "English" : "中文";
  }

  const metrics = {
    Revenue: ["revenueBn", "revenueYoyPct"],
    GrossMargin: ["grossMarginPct", "grossMarginYoyDeltaPp"],
    OperatingMargin: ["operatingMarginPct", "operatingMarginYoyDeltaPp"],
    NetMargin: ["netMarginPct", "netMarginYoyDeltaPp"],
  };
  function metricValue(snapshot, value, money) {
    const n = number(value);
    if (n === null) return "—";
    if (!money) return formatPct(n);
    return (n < 0 ? "−" : "") + formatBillionsInCurrency(n * (number(snapshot.displayScaleFactor) || 1), snapshot.displayCurrency || "USD");
  }
  function metricSeries(company, snapshot) {
    const keys = renderableQuarterKeys(company).filter(key => key <= snapshot.quarterKey).sort().slice(-12);
    return keys.map(key => {
      const current = key === snapshot.quarterKey;
      const entry = company.financials?.[key];
      const data = current ? snapshot : entry?.chartQuality?.status === "pending" ? null : buildSnapshot(company, key);
      const values = {};
      for (const [id, [field]] of Object.entries(metrics)) {
        const money = id === "Revenue";
        const comparable = data && (!money || (data.displayCurrency || "USD") === (snapshot.displayCurrency || "USD")) &&
          (id !== "GrossMargin" || (data.grossProfitLabel || "") === (snapshot.grossProfitLabel || ""));
        const raw = comparable ? number(data[field]) : null;
        const value = money && raw !== null ? raw * (number(data.displayScaleFactor) || 1) : raw;
        values[id] = { value, label: metricValue(data, raw, money) };
      }
      return { key, label: data?.fiscalLabel || key, values, current, available: !!data };
    });
  }
  function sparkline(values, id) {
    const valid = values.filter(v => v !== null);
    if (valid.length < 2) return "";
    const min = Math.min(...valid), max = Math.max(...valid);
    const paths = [];
    let path = [];
    values.forEach((v, i) => {
      if (v === null) { path = []; return; }
      if (!path.length) paths.push(path);
      path.push([3 + 94 * i / (values.length - 1), max === min ? 21 : 36 - 31 * (v - min) / (max - min)]);
    });
    const lines = paths.map(points => {
      const d = "M" + points.join(" L");
      const [x, y] = points.at(-1);
      return `<path d="${d} V44 H${points[0][0]} Z" fill="url(#area${id})"/>
        <path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
        <circle cx="${x}" cy="${y}" r="2.6" fill="currentColor"/>`;
    }).join("");
    return `<svg viewBox="0 0 101 44"><defs><linearGradient id="area${id}" x2="0" y2="1">
      <stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/>
      </linearGradient></defs>${lines}</svg>`;
  }
  function resetMetrics() {
    ui.series = null;
    for (const card of document.querySelectorAll("[data-metric]")) {
      card.disabled = true;
      $("spark" + card.dataset.metric).innerHTML = "";
    }
  }
  async function refreshMetrics(snapshot, company) {
    $("kpiGrossMarginLabel").textContent = snapshot.grossProfitLabel ? (/信用/.test(snapshot.grossProfitLabel) ? "信用准备后收入占比" : "费用前收入占比") : "毛利率";
    $("kpiGrossMarginLabel").classList.toggle("long-label", !!snapshot.grossProfitLabel);
    for (const [id, [field, change]] of Object.entries(metrics)) {
      const value = number(snapshot[field]);
      const qoq = id === "Revenue" && number(snapshot[change]) === null;
      const delta = number(qoq ? snapshot.revenueQoqPct : snapshot[change]);
      $("kpi" + id + "Value").textContent = metricValue(snapshot, value, id === "Revenue");
      const node = $("kpi" + id + "Delta");
      node.className = "kpi-delta";
      node.textContent = "暂无可比数据";
      if (value === null || delta === null) continue;
      const unit = id === "Revenue" ? "%" : " 个百分点";
      const trend = delta > 0 ? "↑" : delta < 0 ? "↓" : "";
      node.innerHTML = `<span>${qoq ? "环比" : "同比"}</span> <b>${trend} ${decimal(Math.abs(delta))}${unit}</b>`;
      node.classList.add(delta > 0 ? "is-positive" : delta < 0 ? "is-negative" : "is-neutral");
    }
    if (ui.series && ui.seriesKey === company.id + snapshot.quarterKey) return;
    resetMetrics();
    try {
      // Load only the selected company's history, after the main chart has rendered.
      const full = company.dataLoadMode === "latest-only" ? await ensureCompanyHistoricalDataLoaded(company.id) : company;
      if (ui.snapshot !== snapshot || company.id !== state.selectedCompanyId) return;
      if (snapshot.quarterKey !== state.selectedQuarter) { requestRenderCurrent(); return; }
      ui.series = metricSeries(full, snapshot);
      ui.seriesKey = company.id + snapshot.quarterKey;
      for (const card of document.querySelectorAll("[data-metric]")) {
        const id = card.dataset.metric;
        $("spark" + id).innerHTML = sparkline(ui.series.map(row => row.values[id].value), id);
        card.disabled = ui.series.length < 2;
        card.title = card.disabled ? "暂无更多报告期" : "查看最近 " + ui.series.length + " 期，点击报告期可跳转";
      }
    } catch (_) {
      // History can be unavailable while the latest-only view is fully usable.
      if (ui.snapshot === snapshot) resetMetrics();
    }
  }
  function openMetric(id) {
    if (ui.busy || !ui.series) return;
    $("metricTitle").textContent = refs.chartTitle.textContent + " · " + $("kpi" + id + "Label").textContent;
    $("metricNote").textContent = "截至所选报告期共 " + ui.series.length + " 期，点击任意一期查看财报。横线表示数据缺失或口径不同。";
    const max = Math.max(...ui.series.map(row => Math.abs(row.values[id].value)), .00001);
    $("metricRows").innerHTML = ui.series.slice().reverse().map(row => {
      const { value, label } = row.values[id];
      return `<button data-period="${esc(row.key)}" aria-current="${row.current}" ${row.available ? "" : "disabled"}>
        <span>${esc(row.label)}</span><i><i style="width:${Math.abs(value) / max * 100}%" class="${value < 0 ? "negative" : ""}"></i></i>
        <strong>${esc(label)}</strong></button>`;
    }).join("");
    $("metricDialog").showModal();
    $("metricDialog").scrollTop = 0;
  }
  // Use the renderer's actual marks, including rolled-up and restated series.
  function bindChartTips(snapshot, history, marks) {
    ui.lastMark = null;
    const tips = new WeakMap();
    const fields = {
      revenue: ["营业收入", snapshot.revenueBn],
      gross: [snapshot.grossProfitLabel || "毛利润", snapshot.grossProfitBn],
      cost: [snapshot.costLabel || "营业成本", snapshot.costOfRevenueBn],
      operating: ["营业利润", snapshot.operatingProfitBn],
      "operating-expenses": ["营业费用", snapshot.operatingExpensesBn],
      net: ["净利润", snapshot.netProfitBn],
    };
    for (const [group, items] of Object.entries(marks.groups)) {
      items.forEach((item, i) => {
        if (!item) return;
        const label = group === "source" || group === "left-detail"
          ? localizeChartItemName(item)
          : item.nameZh || translateBusinessLabelToZh(item.name || "") || item.name;
        fields[group + "-" + i] = [label, item.valueBn];
      });
    }
    function add(node, label, value, total, currency, period, denominator = "营收") {
      if (!label || number(value) === null) return;
      const share = total > 0 && value !== total ? " · 占" + denominator + " " + percent(value / total * 100) : "";
      tips.set(node, `<span>${esc(period)}</span><strong>${esc(label)}</strong>${esc(currency)} ${decimal(value, 3)}B${share}`);
    }
    const outputs = refs.chartOutput;
    const gross = grossComponentTotal(snapshot);
    outputs.querySelectorAll("[data-edit-node-visible-id]").forEach(node => {
      const id = node.dataset.editNodeVisibleId;
      const [name, raw] = fields[id] || [];
      const scale = number(snapshot.displayScaleFactor) || 1;
      const grossUnit = gross && id.startsWith("source-");
      if (number(raw) !== null) add(node, localizeChartPhrase(name), raw * scale, (grossUnit ? gross : snapshot.revenueBn) * scale,
        snapshot.displayCurrency || "USD", snapshot.fiscalLabel || snapshot.quarterKey, grossUnit ? "扣除客户激励前营收" : "营收");
    });
    const selectable = new Set();
    outputs.querySelectorAll("[data-bar-series] > :is(rect,path)").forEach((node, index) => {
      const mark = marks.segments[index];
      if (!mark?.key) return;
      const segment = history.segmentStats.find(item => item.key === mark.key);
      const q = mark.quarter;
      add(node, localizedBarSegmentName(segment) || mark.key, mark.value, q.totalRevenueBn,
        q.displayCurrency || history.primaryDisplayCurrency, barPeriodLabel(q), usesGrossComponents(q) ? "扣除客户激励前营收" : "营收");
      if (!history.focusedSegment) {
        node.dataset.barSegment = mark.key;
        selectable.add(mark.key);
      }
    });
    if (selectable.size) outputs.querySelector("svg").setAttribute("role", "group");
    outputs.querySelectorAll("[data-bar-legend]").forEach(node => {
      const key = node.dataset.barLegend;
      if (!selectable.has(key)) return;
      const segment = history.segmentStats.find(item => item.key === key);
      node.dataset.barSegment = key;
      node.setAttribute("role", "button");
      node.setAttribute("tabindex", "0");
      node.setAttribute("aria-label", `单独查看${localizedBarSegmentName(segment)}的营收趋势`);
    });
    ui.tips = tips;
  }
  function selectBarSegment(key, keyboard = false) {
    if (ui.busy || currentChartViewMode() !== "bars" || key === state.barSegmentKey) return;
    ui.focusAfterRender = keyboard ? (key ? "resetBarSegmentBtn" : "barsTab") : null;
    state.barSegmentKey = key;
    requestRenderCurrent();
  }
  function showTip(event) {
    const tip = $("chartTip");
    const target = event.target.matches("[data-edit-hit]") ? event.target.previousElementSibling : event.target;
    const html = ui.tips?.get(target);
    tip.hidden = !html || state.editor.enabled || ui.busy;
    if (tip.hidden) return;
    if (ui.lastMark !== event.target) {
      tip.innerHTML = html;
      ui.lastMark = event.target;
    }
    const x = event.clientX + 14;
    tip.style.left = Math.max(8, x + tip.offsetWidth + 8 > innerWidth ? event.clientX - tip.offsetWidth - 14 : x) + "px";
    tip.style.top = Math.max(8, Math.min(innerHeight - tip.offsetHeight - 8, event.clientY - tip.offsetHeight - 10)) + "px";
  }
  function zoom(value) {
    const canvas = $("previewCanvas");
    const center = canvas.scrollWidth ? (canvas.scrollLeft + canvas.clientWidth / 2) / canvas.scrollWidth : .5;
    const vertical = canvas.scrollHeight ? (canvas.scrollTop + canvas.clientHeight / 2) / canvas.scrollHeight : .5;
    ui.zoom = clamp(value, 100, 300);
    canvas.style.setProperty("--zoom", ui.zoom + "%");
    canvas.classList.toggle("zoomed", ui.zoom > 100);
    $("zoomReset").textContent = ui.zoom + "%";
    $("zoomOut").disabled = ui.zoom === 100;
    $("zoomChartBtn").disabled = ui.zoom === 300;
    canvas.scrollLeft = center * canvas.scrollWidth - canvas.clientWidth / 2;
    canvas.scrollTop = vertical * canvas.scrollHeight - canvas.clientHeight / 2;
  }
  function syncViews() {
    const bars = currentChartViewMode() === "bars";
    if ($("chartPanel")) $("chartPanel").dataset.view = bars ? "bars" : "sankey";
    for (const [id, active] of [["sankeyTab", !bars], ["barsTab", bars]]) {
      $(id)?.classList.toggle("is-active", active);
      $(id)?.setAttribute("aria-pressed", String(active));
    }
    if ($("historyRangeLabel")) $("historyRangeLabel").hidden = !bars;
    $("resetBarSegmentBtn").hidden = !bars || !ui.history?.focusedSegment;
    const recastCompany = !!BAR_RECAST_HISTORIES[ui.company?.id];
    if ($("barBasisLabel")) $("barBasisLabel").hidden = !bars || !recastCompany;
    if ($("barBasisSelect")) {
      $("barBasisSelect").value = ui.history?.basis === "recast" ? "recast" : "reported";
      $("barBasisSelect").querySelector('[value="recast"]').disabled = !canUseRecastBarHistory(ui.company, state.selectedQuarter);
    }
    if ($("dataViewBtn")) { $("dataViewBtn").querySelector("span").textContent = ui.table ? "返回图表" : "数据表"; $("dataViewBtn").setAttribute("aria-pressed", String(ui.table)); }
    if ($("dataTablePanel")) $("dataTablePanel").hidden = !ui.table;
    const preview = document.querySelector(".preview-stage");
    if (preview) preview.hidden = ui.table;
    if ($("mobileProfitChain")) $("mobileProfitChain").hidden = bars || ui.table;
    if ($("chartEditGroup")) $("chartEditGroup").hidden = bars || ui.table;
    if ($("editingActions")) $("editingActions").hidden = !state.editor.enabled || bars || ui.table;
    if (refs.editImageBtn) refs.editImageBtn.setAttribute("aria-pressed", String(state.editor.enabled));
    if (refs.resetImageBtn) refs.resetImageBtn.textContent = "重置排版";
    const basis = ui.history?.basis === "recast" ? "最新口径重列" :
      ui.history?.quarters?.every(usesGrossComponents) ? "扣除客户激励前" : "按各期分类列示";
    const focus = ui.history?.focusedSegment;
    const hint = focus
      ? (ui.history.quarters.some(q => q.segmentMap[focus.key] == null) ? " · “—” 表示该期无分部数据" : "")
      : " · 点按柱块或图例查看单项营收";
    $("chartCaption").textContent = bars && !ui.history ? "暂无可用的分部历史数据" : ui.table ? "表格可横向滚动，支持导出 CSV" :
      bars ? `共 ${ui.history?.quarters?.length || 0} 期 · ${basis}${hint}` : "点按图中节点查看金额和营收占比";
    syncUndoButtons();
    syncFullscreen();
  }
  function setMode(mode) {
    if (mode === currentChartViewMode()) return;
    state.chartViewMode = mode;
    state.editor.enabled = false; state.editor.selectedNodeId = null; state.editor.dragging = null;
    requestRenderCurrent();
  }
  function refresh(snapshot, company, history, marks) {
    if (!$("chartPanel")) return;
    // A drag changes only SVG geometry. Rebuild the table, provenance and hit map on release.
    if (state.editor.dragging && ui.company === company && ui.snapshot?.quarterKey === snapshot.quarterKey) {
      ui.snapshot = snapshot;
      setBusy(false);
      return;
    }
    ui.snapshot = snapshot; ui.company = company; ui.history = history;
    $("chartErrorText").textContent = "";
    $("chartError").hidden = true; $("sourceDetails").hidden = false;
    updateHeading(company, snapshot.quarterKey, snapshot.fiscalLabel);
    refreshMetrics(snapshot, company);
    bindChartTips(snapshot, history, marks);
    $("heroCoverageText").textContent = `${state.dataset?.companyCount || companies().length} 家公司 · 持续跟踪财报`;
    if (refs.companyCountPill) refs.companyCountPill.textContent = companies().length;
    $("toolbarUpdatedLabel").textContent = "数据更新于";
    $("toolbarUpdatedAt").setAttribute("datetime", state.dataset?.generatedAt || "");
    $("toolbarUpdatedAt").title = "数据集生成时间，不代表当前公司财报的发布日期；按本机时区显示";
    $("insightStrip").innerHTML = `<span class="insight-label">本期速览</span><div class="insight-items">${insights(snapshot).map((value) => `<span>${value}</span>`).join("") || "可用同比数据不足，查看下方本期数据"}</div>`;
    $("mobileProfitChain").innerHTML = [["营收", snapshot.revenueBn], ["毛利润", snapshot.grossProfitBn], ["营业利润", snapshot.operatingProfitBn], ["净利润", snapshot.netProfitBn]].map(([label, value]) => `<div class="profit-step"><span>${label}</span><strong>${esc(metricValue(snapshot, value, true))}</strong></div>`).join("");
    sourcePanel(snapshot, company, history);
    renderTable(snapshot, company, history);
    const svg = refs.chartOutput?.querySelector("svg");
    const viewBox = String(svg?.getAttribute("viewBox") || "").split(/\s+/).map(Number);
    $("exportDimensions").textContent = viewBox.length === 4 ? `原始画布 ${Math.round(viewBox[2])} × ${Math.round(viewBox[3])} px · 超清 3×` : "选择导出格式";
    syncCompany(); syncViews(); setBusy(false); persist();
    if (ui.focusAfterRender) {
      $(ui.focusAfterRender).focus();
      ui.focusAfterRender = null;
    }
  }
  function rememberEdit() {
    const key = currentEditorSessionKey();
    const stack = ui.undo[key] || (ui.undo[key] = []);
    const before = deepClone(currentEditorOverrides());
    if (JSON.stringify(stack[stack.length - 1]) !== JSON.stringify(before)) stack.push(before);
    if (stack.length > 40) stack.shift();
    ui.redo[key] = [];
    syncUndoButtons();
  }
  function saveDrafts() { writeStorage(DRAFT_KEY, Object.fromEntries(Object.entries(state.editor.overridesBySession).slice(-120))); syncUndoButtons(); }
  function editHistory(direction) {
    const key = currentEditorSessionKey();
    const from = (direction === "undo" ? ui.undo : ui.redo)[key] || [];
    if (!from.length || ui.busy) return;
    const to = direction === "undo" ? ui.redo : ui.undo;
    (to[key] || (to[key] = [])).push(deepClone(currentEditorOverrides()));
    state.editor.overridesBySession[key] = from.pop();
    saveDrafts(); requestRenderCurrent();
  }
  function syncUndoButtons() {
    const key = currentEditorSessionKey();
    if ($("undoEditBtn")) $("undoEditBtn").disabled = !(ui.undo[key]?.length);
    if ($("redoEditBtn")) $("redoEditBtn").disabled = !(ui.redo[key]?.length);
  }
  async function copyShare() {
    try {
      if (!globalScope.navigator?.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await globalScope.navigator.clipboard.writeText($("shareUrl").value);
      toast("视图链接已复制"); $("shareDialog").close();
    } catch (_) {
      $("shareUrl").focus(); $("shareUrl").select();
      $("shareHelp").textContent = "链接已选中。按 Ctrl+C 或 ⌘C 复制，手机上可长按复制。";
    }
  }
  function share() {
    $("shareUrl").value = persist() || globalScope.location.href;
    const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(globalScope.location.hostname);
    $("shareHelp").textContent = local ? "这是本地预览地址，可在这台电脑上恢复当前公司、报告期和视图。" : "复制链接后，可恢复当前公司、报告期和图表设置。";
    $("shareDialog").showModal();
  }
  function syncFullscreen() {
    const active = !!document.fullscreenElement || $("chartPanel").classList.contains("is-expanded");
    const button = $("fullscreenBtn");
    button.title = active ? "退出全屏" : "全屏查看";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(active));
    $("zoomControls").hidden = active || ui.table;
    $("chartTip").hidden = true;
  }
  async function fullscreen() {
    const panel = $("chartPanel");
    if (document.fullscreenElement) return document.exitFullscreen();
    if (panel.classList.contains("is-expanded")) {
      panel.classList.remove("is-expanded");
    } else {
      try { if (panel.requestFullscreen) return await panel.requestFullscreen(); } catch (_) {}
      panel.classList.add("is-expanded");
    }
    syncFullscreen();
  }
  function bindPicker(on) {
    const drawer = $("drawer"), picker = $("companyPicker"), toggle = $("mobileCompanyToggle");
    if (!drawer) return;
    const mobile = globalScope.matchMedia("(max-width: 900px)");
    const workspace = picker.parentElement;
    function layout() {
      if (drawer.open) drawer.close();
      if (mobile.matches) drawer.append(picker);
      else workspace.prepend(picker);
      toggle.setAttribute("aria-expanded", String(!mobile.matches && !workspace.classList.contains("compact")));
    }
    function openPicker(search) {
      if (mobile.matches) {
        if (!drawer.open) drawer.showModal();
      } else workspace.classList.remove("compact");
      toggle.setAttribute("aria-expanded", "true");
      if (search) { refs.companySearch.focus(); refs.companySearch.select(); }
      else refs.companyList.querySelector(".is-active")?.scrollIntoView({ block: "nearest" });
    }
    layout();
    mobile.addEventListener("change", layout);
    on("mobileCompanyToggle", "click", () => {
      if (!mobile.matches && !workspace.classList.contains("compact")) {
        workspace.classList.add("compact");
        toggle.setAttribute("aria-expanded", "false");
      } else openPicker(false);
    });
    on("drawer", "close", () => { if (mobile.matches) toggle.setAttribute("aria-expanded", "false"); });
    on("drawer", "click", e => { if (e.target === drawer) drawer.close(); });
    on("closeDrawer", "click", () => drawer.close());
    on("companyList", "click", e => {
      if (drawer.open && e.target.closest("[data-company-id]")) {
        drawer.close();
        $("analysis").scrollIntoView({ block: "start" });
      }
    });
    on("companySort", "change", e => { ui.sort = e.target.value; renderCompanyList(); persist(); });
    on("companySearch", "keydown", e => {
      if (e.isComposing) return;
      const first = refs.companyList.querySelector("[data-company-id]");
      if (e.key === "Enter") { e.preventDefault(); first?.click(); }
      if (e.key === "ArrowDown") { e.preventDefault(); first?.focus(); }
    });
    on("companyList", "keydown", e => {
      const row = e.target.closest(".company-row");
      if (!row || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
      e.preventDefault();
      const next = e.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
      if (!next && e.key === "ArrowUp") refs.companySearch.focus();
      next?.querySelector("[data-company-id]")?.focus();
    });
    return openPicker;
  }
  function init() {
    if (ui.initialized || !$("chartPanel")) return;
    ui.initialized = true;
    const on = (id, event, fn) => $(id)?.addEventListener(event, fn);
    const openPicker = bindPicker(on);
    on("shortcutsBtn", "click", () => $("shortcuts").showModal());
    document.querySelectorAll("[data-metric]").forEach(card => card.addEventListener("click", () => openMetric(card.dataset.metric)));
    on("metricRows", "click", event => {
      const key = event.target.closest("[data-period]")?.dataset.period;
      if (!key) return;
      $("metricDialog").close();
      if (key !== state.selectedQuarter) selectQuarter(key);
    });
    on("chartOutput", "pointermove", showTip);
    on("chartOutput", "pointerdown", showTip);
    on("chartOutput", "click", event => {
      const key = event.target.closest("[data-bar-segment]")?.dataset.barSegment;
      if (key) selectBarSegment(key);
    });
    on("chartOutput", "keydown", event => {
      const key = event.target.dataset.barSegment;
      if (!key || !["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      selectBarSegment(key, true);
    });
    on("resetBarSegmentBtn", "click", event => selectBarSegment(null, event.detail === 0));
    on("chartOutput", "pointerleave", event => { if (event.pointerType !== "touch") $("chartTip").hidden = true; });
    document.addEventListener("scroll", () => { if ($("chartTip")) $("chartTip").hidden = true; }, true);
    document.addEventListener("error", (event) => {
      const logo = event.target;
      if (!logo.matches?.("img.company-logo")) return;
      logo.closest(".company-avatar")?.classList.remove("has-logo");
      logo.remove();
    }, true);
    on("allCompaniesBtn", "click", () => { ui.onlyFavorites = false; renderCompanyList(); });
    on("favoriteCompaniesBtn", "click", () => { ui.onlyFavorites = true; renderCompanyList(); });
    on("companyList", "click", (event) => {
      const favorite = event.target.closest("[data-favorite-id]");
      if (favorite) {
        const id = favorite.dataset.favoriteId;
        if (ui.favorites.has(id)) ui.favorites.delete(id); else ui.favorites.add(id);
        const saved = readStorage(STORAGE_KEY);
        writeStorage(STORAGE_KEY, { ...saved, favorites: [...ui.favorites] });
        const rowIndex = state.filteredCompanyIds.indexOf(id);
        renderCompanyList();
        const buttons = refs.companyList.querySelectorAll("[data-favorite-id]");
        (buttons[Math.min(rowIndex, buttons.length - 1)] || $("favoriteCompaniesBtn")).focus({ preventScroll: true });
      }
      if (event.target.closest("[data-clear-filters]")) { ui.onlyFavorites = false; refs.companySearch.value = ""; renderCompanyList(); }
    });
    on("keepQuarterCheckbox", "change", (event) => { state.keepQuarterOnCompanySwitch = event.target.checked; persist(); });
    on("latestQuarterBtn", "click", () => {
      const keys = renderableQuarterKeys(getCompany(state.selectedCompanyId)).slice().sort((a, b) => quarterSortValue(b) - quarterSortValue(a));
      if (keys[0]) selectQuarter(keys[0]);
    });
    on("sankeyTab", "click", () => setMode("sankey"));
    on("barsTab", "click", () => setMode("bars"));
    on("historyRangeSelect", "change", (event) => { state.historyRange = Number(event.target.value); requestRenderCurrent(); });
    on("barBasisSelect", "change", (event) => { state.barHistoryBasis = event.target.value === "reported" ? "reported" : "recast"; requestRenderCurrent(); });
    on("dataViewBtn", "click", () => { ui.table = !ui.table; syncViews(); persist(); });
    on("fullscreenBtn", "click", fullscreen);
    if ($("previewCanvas")) zoom(100);
    on("zoomChartBtn", "click", () => zoom(ui.zoom + 50));
    on("zoomOut", "click", () => zoom(ui.zoom - 50));
    on("zoomReset", "click", () => zoom(100));
    on("openSourcesBtn", "click", () => { $("sourceDetails").open = true; $("sourceDetails").scrollIntoView({ block: "nearest" }); });
    on("downloadCsvBtn", "click", exportCsv);
    on("shareViewBtn", "click", share);
    on("copyShareBtn", "click", copyShare);
    on("undoEditBtn", "click", () => editHistory("undo"));
    on("redoEditBtn", "click", () => editHistory("redo"));
    on("errorTrendBtn", "click", () => setMode("bars"));
    on("availablePeriodBtn", "click", async () => {
      const id = state.selectedCompanyId;
      const pending = state.selectedQuarter;
      const token = state.renderToken;
      setBusy(true);
      try {
        const full = await ensureCompanyHistoricalDataLoaded(id);
        if (id !== state.selectedCompanyId || token !== state.renderToken) return;
        const previous = renderableQuarterKeys(full).filter(key => key < pending && !chartPublicationIssue(full, key)).sort().at(-1);
        if (previous) selectQuarter(previous);
        else fail("暂时没有可用的更早报告期。");
      } catch (error) {
        if (id === state.selectedCompanyId && token === state.renderToken) fail(error.message);
      }
    });
    on("retryRenderBtn", "click", async () => {
      if (!state.dataset) { globalScope.location.reload(); return; }
      await renderCurrent();
    });
    document.addEventListener("fullscreenchange", syncFullscreen);
    document.addEventListener("click", (event) => {
      if (!event.target.closest("#exportMenu")) $("exportMenu").open = false;
      if (!event.target.closest("#chartOutput")) $("chartTip").hidden = true;
    });
    document.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || event.isComposing || document.querySelector("dialog[open]")) return;
      if (event.key === "Escape") {
        if ($("exportMenu").open) $("exportMenu").querySelector("summary").focus();
        $("exportMenu").open = false;
        $("chartPanel").classList.remove("is-expanded");
        syncFullscreen();
        return;
      }
      if (event.target.closest("input, select, textarea, [contenteditable='true']")) return;
      const key = event.key.toLowerCase();
      if (event.ctrlKey || event.metaKey || event.altKey) {
        if (state.editor.enabled && !ui.table && (event.ctrlKey || event.metaKey) && key === "z") {
          event.preventDefault();
          editHistory(event.shiftKey ? "redo" : "undo");
        }
        return;
      }
      const expanded = document.fullscreenElement || $("chartPanel")?.classList.contains("is-expanded");
      if (key === "/" && !expanded) { event.preventDefault(); openPicker(true); }
      if (key === "?" && !expanded) $("shortcuts").showModal();
      if (key === "t") $("dataViewBtn").click();
      if (key === "f" && (expanded || ui.snapshot)) fullscreen();
      if (event.target.closest(".table-wrap, #previewCanvas.zoomed") || state.editor.dragging) return;
      if (key === "arrowleft" || key === "arrowright") {
        event.preventDefault();
        selectAdjacentQuarter(key === "arrowleft" ? "previous" : "next");
      }
    });
    globalScope.addEventListener?.("popstate", () => { restore(); syncQuarterOptions({ preferReplica: false }); renderCompanyList(); requestRenderCurrent(); });
    setBusy(true);
  }
  function exporting(busy) { ui.exportBusy = busy; syncExportButtons(); if (!busy && $("exportMenu")) $("exportMenu").open = false; }
  globalScope.EarningsDesk = Object.freeze({ init, restore, refresh, renderCompanyList, syncCompany, setBusy, fail, rememberEdit, saveDrafts, exporting, toast, selectionFrom, safeUrl, csvText, buildTable, metricSeries, sparkline, evidenceWarnings, collectSources, insights });
})(globalThis);
