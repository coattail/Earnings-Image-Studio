function companyDisplay(company) {
  const nameZh = String(company?.nameZh || company?.nameEn || company?.ticker || "Unknown");
  const nameEn = String(company?.nameEn || company?.nameZh || company?.ticker || "Unknown");
  return `${nameZh} / ${nameEn}`;
}

function renderCompanyList() {
  if (globalThis.EarningsDesk) return globalThis.EarningsDesk.renderCompanyList();
  if (!refs.companyList) return;
  const search = refs.companySearch?.value?.trim()?.toLowerCase() || "";
  const filtered = companies().filter((company) => !search || companySearchValue(company).includes(search));
  state.filteredCompanyIds = filtered.map((company) => company.id);
  refs.companyList.innerHTML = filtered
    .map((company) => {
      const active = company.id === state.selectedCompanyId;
      const adr = company.isAdr ? `<span class="mini-badge">ADR</span>` : "";
      return `
        <button class="company-card ${active ? "is-active" : ""}" type="button" data-company-id="${company.id}">
          <div class="company-topline">
            <span>#${company.rank} · ${escapeHtml(company.ticker)}</span>
          </div>
          <div class="company-title">${escapeHtml(companyDisplay(company))}</div>
          <div class="company-subtitle">${escapeHtml(company.nameEn || company.nameZh || company.ticker)}</div>
          <div class="company-badges">
            ${adr}
            <span class="mini-badge">${company.coverage?.quarterCount || 0} 个季度</span>
          </div>
        </button>
      `;
    })
    .join("");
  syncActiveCompanyCard();
}

function syncActiveCompanyCard() {
  if (globalThis.EarningsDesk) return globalThis.EarningsDesk.syncCompany();
  if (!refs.companyList) return;
  refs.companyList.querySelectorAll("[data-company-id]").forEach((node) => {
    const isActive = node.getAttribute("data-company-id") === state.selectedCompanyId;
    node.classList.toggle("is-active", isActive);
  });
}

function requestRenderCurrent() {
  globalThis.EarningsDesk?.setBusy(true);
  if (state.pendingRenderFrame && typeof cancelAnimationFrame === "function") {
    cancelAnimationFrame(state.pendingRenderFrame);
  }
  const execute = () => {
    state.pendingRenderFrame = 0;
    void renderCurrent();
  };
  if (typeof requestAnimationFrame === "function") {
    state.pendingRenderFrame = requestAnimationFrame(execute);
  } else {
    execute();
  }
}

function selectCompany(companyId, { preferReplica = false, rerenderList = false } = {}) {
  const company = getCompany(companyId);
  if (!company) return;
  const isCompanySwitch = companyId !== state.selectedCompanyId;
  state.selectedCompanyId = companyId;
  if (isCompanySwitch) state.barSegmentKey = null;
  if (isCompanySwitch && !(state.keepQuarterOnCompanySwitch && renderableQuarterKeys(company).includes(state.selectedQuarter))) state.selectedQuarter = null;
  syncQuarterOptions({ preferReplica, preserveSelectedQuarter: !isCompanySwitch || !!state.keepQuarterOnCompanySwitch });
  if (rerenderList) {
    renderCompanyList();
  } else {
    syncActiveCompanyCard();
  }
  renderCoverage();
  setStatus(`正在刷新 ${company.nameEn} 分析图表...`);
  requestRenderCurrent();
}

function quarterOptionLabel(company, quarterKey) {
  const entry = company?.financials?.[quarterKey];
  if (!entry) return `自然季度 ${quarterKey}`;
  const end = entry.periodEnd || "-";
  const fiscal = entry.fiscalLabel || "";
  return `${fiscal || quarterKey} · ${end}`;
}

function isRenderableBridgeEntry(entry) {
  if (!entry) return false;
  const revenueBn = safeNumber(entry.revenueBn, null);
  if (!(revenueBn > 0.05)) return false;
  return (
    (entry.grossProfitBn !== null && entry.grossProfitBn !== undefined) ||
    (entry.costOfRevenueBn !== null && entry.costOfRevenueBn !== undefined) ||
    (entry.operatingIncomeBn !== null && entry.operatingIncomeBn !== undefined) ||
    (entry.netIncomeBn !== null && entry.netIncomeBn !== undefined) ||
    (entry.taxBn !== null && entry.taxBn !== undefined)
  );
}

function renderableQuarterKeys(company) {
  if (!company) return [];
  if (company?.dataLoadMode === "latest-only" && Array.isArray(company?.quarters) && company.quarters.length) {
    return company.quarters;
  }
  const quarterKeys = Array.isArray(company.quarters) ? company.quarters : [];
  const presetKeys = new Set(Object.keys(company.statementPresets || {}));
  const validQuarterKeys = quarterKeys.filter((quarterKey) => {
    if (presetKeys.has(quarterKey)) return true;
    return isRenderableBridgeEntry(company.financials?.[quarterKey]);
  });
  const baseQuarterKeys = validQuarterKeys.length ? validQuarterKeys : quarterKeys;
  const filteredQuarterKeys = filterQuarterKeysByClassificationPolicy(company, baseQuarterKeys);
  return filteredQuarterKeys.length ? filteredQuarterKeys : baseQuarterKeys;
}

function reportingCycleForQuarterKey(quarterKey) {
  const parsed = parseQuarterKey(quarterKey);
  if (!parsed) return null;
  if (parsed.quarter === 2) return "half-year";
  if (parsed.quarter === 4) return "annual";
  return "quarterly";
}

function quarterHasOfficialRevenueClassification(company, quarterKey) {
  const entry = company?.financials?.[quarterKey];
  if (Array.isArray(entry?.officialRevenueSegments) && entry.officialRevenueSegments.some((item) => safeNumber(item?.valueBn) > 0.02)) {
    return true;
  }
  const structurePayload = company?.officialRevenueStructureHistory?.quarters?.[quarterKey];
  return Array.isArray(structurePayload?.segments) && structurePayload.segments.some((item) => safeNumber(item?.valueBn) > 0.02);
}

function expenseBreakdownItems(entry) {
  if (Array.isArray(entry?.officialOpexBreakdown)) return entry.officialOpexBreakdown;
  if (Array.isArray(entry?.opexBreakdown)) return entry.opexBreakdown;
  return [];
}

function hasDirectOfficialExpenseCategories(entry) {
  return ["rndBn", "sgnaBn", "otherOpexBn"].some((fieldName) => safeNumber(entry?.[fieldName]) > 0.02);
}

const SUSPICIOUS_PLACEHOLDER_EXPENSE_KEYS = new Set([
  "financeexpense",
  "finance_expense",
  "fulfillment",
  "ga",
  "generaladministrative",
  "general_administrative",
  "rd",
  "rnd",
  "salesmarketing",
  "sales_marketing",
  "taxessurcharges",
  "taxes_surcharges",
]);

function normalizeSuspiciousExpenseKey(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function looksLikePlaceholderEchoExpenseCluster(items, repeatedValue) {
  const matchingItems = items.filter((item) => Number(Math.max(safeNumber(item?.valueBn), 0).toFixed(3)) === repeatedValue);
  if (matchingItems.length < 4) return false;
  const keys = new Set();
  matchingItems.forEach((item) => {
    [item?.taxonomyId, item?.memberKey, item?.name].forEach((rawValue) => {
      const normalized = normalizeSuspiciousExpenseKey(rawValue);
      if (normalized) keys.add(normalized);
    });
  });
  return [...keys].filter((key) => SUSPICIOUS_PLACEHOLDER_EXPENSE_KEYS.has(key)).length >= 4;
}

function isSuspiciousExpenseBreakdown(items, totalValueBn, entry = null) {
  const normalizedItems = normalizeBreakdownItems(items, null, "negative-parentheses");
  if (normalizedItems.length < 2) return false;
  const values = normalizedItems
    .map((item) => Number(Math.max(safeNumber(item?.valueBn), 0).toFixed(3)))
    .filter((value) => value > 0.0005);
  if (values.length < 2) return false;
  const targetTotalBn = Math.max(safeNumber(totalValueBn, entry?.operatingExpensesBn), 0);
  const rawSumBn = values.reduce((sum, value) => sum + value, 0);
  const maxItemBn = Math.max(...values);
  const counts = new Map();
  values.forEach((value) => {
    const key = value.toFixed(3);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  let repeatedValue = null;
  let repeatedCount = 0;
  counts.forEach((count, key) => {
    if (count > repeatedCount) {
      repeatedCount = count;
      repeatedValue = Number(key);
    }
  });
  const uniqueValueCount = counts.size;
  const equalCluster = values.length >= 4 && uniqueValueCount <= 1;
  const placeholderEchoCluster =
    repeatedCount >= 4 &&
    repeatedValue !== null &&
    looksLikePlaceholderEchoExpenseCluster(normalizedItems, repeatedValue);
  const rawSumFarAboveTarget =
    targetTotalBn > 0.05 &&
    rawSumBn > targetTotalBn * 1.35 + Math.max(0.35, targetTotalBn * 0.03);
  const itemFarAboveTarget =
    targetTotalBn > 0.05 &&
    maxItemBn > targetTotalBn * 1.08 + Math.max(0.12, targetTotalBn * 0.01);
  const referenceValues = entry
    ? [
        entry?.revenueBn,
        entry?.costOfRevenueBn,
        entry?.grossProfitBn,
        entry?.operatingIncomeBn,
        entry?.pretaxIncomeBn,
        entry?.taxBn,
        entry?.netIncomeBn,
      ]
        .map((value) => Number(Math.max(safeNumber(value), 0).toFixed(3)))
        .filter((value) => value > 0.02)
    : [];
  const echoesStatementValue =
    equalCluster &&
    referenceValues.some((value) => Math.abs(value - values[0]) <= Math.max(0.05, value * 0.0025));
  if (placeholderEchoCluster) return true;
  return equalCluster && (rawSumFarAboveTarget || itemFarAboveTarget || echoesStatementValue);
}

function hasUsableOfficialExpenseBreakdown(entry, totalValueBn = null) {
  const items = expenseBreakdownItems(entry);
  if (!items.length) return false;
  return !isSuspiciousExpenseBreakdown(items, totalValueBn, entry);
}

function quarterHasOfficialExpenseClassification(company, quarterKey) {
  const entry = company?.financials?.[quarterKey];
  return hasUsableOfficialExpenseBreakdown(entry, entry?.operatingExpensesBn) || hasDirectOfficialExpenseCategories(entry);
}

function filterQuarterKeysByClassificationPolicy(company, quarterKeys = []) {
  const policy = company?.classificationPolicy;
  if (!policy || !policy.displayOfficiallyClassifiedPeriodsOnly) return quarterKeys;
  const allowedCycles = Array.isArray(policy.displayPeriodTypes) && policy.displayPeriodTypes.length
    ? new Set(policy.displayPeriodTypes.map((item) => String(item || "").trim().toLowerCase()).filter(Boolean))
    : null;
  const requireRevenue = policy.requireDisplayRevenueClassification !== false;
  const requireExpense = !!policy.requireDisplayExpenseClassification;
  const filteredKeys = quarterKeys.filter((quarterKey) => {
    const cycle = reportingCycleForQuarterKey(quarterKey);
    if (allowedCycles && (!cycle || !allowedCycles.has(cycle))) return false;
    if (requireRevenue && !quarterHasOfficialRevenueClassification(company, quarterKey)) return false;
    if (requireExpense && !quarterHasOfficialExpenseClassification(company, quarterKey)) return false;
    return true;
  });
  return filteredKeys.length ? filteredKeys : quarterKeys;
}

function preferredQuarter(company, preferReplica, preserveSelectedQuarter = true) {
  const presetQuarters = Object.keys(company.statementPresets || {}).sort((left, right) => quarterSortValue(right) - quarterSortValue(left));
  if (preferReplica && presetQuarters.length) return presetQuarters[0];
  const availableQuarters = renderableQuarterKeys(company);
  if (preserveSelectedQuarter && state.selectedQuarter && availableQuarters.includes(state.selectedQuarter)) return state.selectedQuarter;
  return availableQuarters[availableQuarters.length - 1] || presetQuarters[0] || null;
}

function resolveDefaultLandingCompany() {
  const rankedCompanies = companies()
    .filter((company) => renderableQuarterKeys(company).length)
    .slice()
    .sort((left, right) => {
      const rankGap = safeNumber(left?.rank, Infinity) - safeNumber(right?.rank, Infinity);
      if (rankGap !== 0) return rankGap;
      return String(left?.ticker || "").localeCompare(String(right?.ticker || ""));
    });
  return rankedCompanies[0] || companies()[0] || null;
}

function initializeDefaultLandingSelection() {
  const company = resolveDefaultLandingCompany();
  if (!company) return;
  state.selectedCompanyId = company.id;
  state.selectedQuarter = null;
  state.chartViewMode = "sankey";
}

function adjacentQuarterKeys() {
  const quarterKeys = renderableQuarterKeys(getCompany(state.selectedCompanyId))
    .slice()
    .sort((left, right) => quarterSortValue(left) - quarterSortValue(right));
  const index = quarterKeys.indexOf(state.selectedQuarter);
  return {
    previous: index > 0 ? quarterKeys[index - 1] : null,
    next: index >= 0 ? quarterKeys[index + 1] || null : null,
  };
}

function syncQuarterNavigation() {
  const { previous, next } = adjacentQuarterKeys();
  if (refs.previousQuarterBtn) refs.previousQuarterBtn.disabled = !previous;
  if (refs.nextQuarterBtn) refs.nextQuarterBtn.disabled = !next;
}

function selectQuarter(quarterKey) {
  if (!refs.quarterSelect || !renderableQuarterKeys(getCompany(state.selectedCompanyId)).includes(quarterKey)) return;
  state.selectedQuarter = quarterKey;
  refs.quarterSelect.value = quarterKey;
  syncQuarterNavigation();
  requestRenderCurrent();
}

function selectAdjacentQuarter(direction) {
  const quarterKey = adjacentQuarterKeys()[direction];
  if (quarterKey) selectQuarter(quarterKey);
}

function syncQuarterOptions({ preferReplica, preserveSelectedQuarter = true } = { preferReplica: false, preserveSelectedQuarter: true }) {
  const company = getCompany(state.selectedCompanyId);
  if (!company || !refs.quarterSelect) {
    syncQuarterNavigation();
    return;
  }
  const nextQuarter = preferredQuarter(company, preferReplica, preserveSelectedQuarter);
  state.selectedQuarter = nextQuarter;
  refs.quarterSelect.innerHTML = renderableQuarterKeys(company)
    .slice()
    .sort((left, right) => quarterSortValue(right) - quarterSortValue(left))
    .map((quarterKey) => `<option value="${quarterKey}" ${quarterKey === nextQuarter ? "selected" : ""}>${escapeHtml(quarterOptionLabel(company, quarterKey))}</option>`)
    .join("");
  syncQuarterNavigation();
}

function summarizeCoverage(company, snapshot) {
  return "当前季度使用结构原型生成";
}

function resolveNormalizedOperatingStage(entry, grossProfitBn, costOfRevenueBn, operatingProfitBnBase) {
  const sourceOperatingExpensesBn =
    entry?.operatingExpensesBn !== null && entry?.operatingExpensesBn !== undefined ? Math.max(safeNumber(entry.operatingExpensesBn), 0) : null;
  const sourceOperatingProfitBn =
    entry?.operatingIncomeBn !== null && entry?.operatingIncomeBn !== undefined ? safeNumber(entry.operatingIncomeBn) : null;
  const revenueBn = entry?.revenueBn !== null && entry?.revenueBn !== undefined ? Math.max(safeNumber(entry.revenueBn), 0) : null;
  const disclosedOperatingExpensesBn = [entry?.sgnaBn, entry?.rndBn]
    .map((value) => (value !== null && value !== undefined ? Math.max(safeNumber(value), 0) : null))
    .filter((value) => value !== null)
    .reduce((sum, value) => sum + value, 0);
  const explicitOpexBreakdownSumBn = (
    Array.isArray(entry?.officialOpexBreakdown)
      ? entry.officialOpexBreakdown
      : Array.isArray(entry?.opexBreakdown)
        ? entry.opexBreakdown
        : []
  ).reduce((sum, item) => sum + Math.max(safeNumber(item?.valueBn), 0), 0);
  const hasGrossStage =
    revenueBn !== null &&
    grossProfitBn !== null &&
    grossProfitBn !== undefined &&
    costOfRevenueBn !== null &&
    costOfRevenueBn !== undefined;
  const totalCostsAdjustedOperatingExpensesBn =
    hasGrossStage && sourceOperatingExpensesBn !== null
      ? Math.max(sourceOperatingExpensesBn - Math.max(safeNumber(costOfRevenueBn), 0), 0)
      : null;
  const totalCostsOperatingProfitBn =
    revenueBn !== null && sourceOperatingExpensesBn !== null ? safeNumber(revenueBn) - sourceOperatingExpensesBn : null;
  const sourceLooksDerivedFromGrossBridge =
    sourceOperatingExpensesBn !== null &&
    sourceOperatingProfitBn !== null &&
    grossProfitBn !== null &&
    grossProfitBn !== undefined &&
    Math.abs(sourceOperatingProfitBn - (safeNumber(grossProfitBn) - sourceOperatingExpensesBn)) <=
      Math.max(0.35, sourceOperatingExpensesBn * 0.015);
  const totalCostsProxyLikely =
    sourceOperatingExpensesBn !== null &&
    hasGrossStage &&
    sourceOperatingExpensesBn > safeNumber(grossProfitBn) + 0.25 &&
    sourceOperatingExpensesBn <= safeNumber(revenueBn) + Math.max(0.35, safeNumber(revenueBn) * 0.02) &&
    totalCostsAdjustedOperatingExpensesBn !== null &&
    totalCostsAdjustedOperatingExpensesBn <= safeNumber(grossProfitBn) + Math.max(0.35, safeNumber(grossProfitBn) * 0.04);
  const shouldNormalizeFromTotalCosts =
    totalCostsProxyLikely &&
    sourceOperatingProfitBn === null &&
    !sourceLooksDerivedFromGrossBridge &&
    !(
      explicitOpexBreakdownSumBn > 0.05 &&
      sourceOperatingExpensesBn !== null &&
      Math.abs(explicitOpexBreakdownSumBn - sourceOperatingExpensesBn) <= Math.max(0.35, explicitOpexBreakdownSumBn * 0.05)
    ) &&
    (
      sourceOperatingProfitBn === null ||
      (totalCostsOperatingProfitBn !== null &&
        sourceOperatingProfitBn < totalCostsOperatingProfitBn - Math.max(0.4, Math.abs(totalCostsOperatingProfitBn) * 0.08)) ||
      (disclosedOperatingExpensesBn > 0.05 && totalCostsAdjustedOperatingExpensesBn >= disclosedOperatingExpensesBn - 0.35)
    );
  if (shouldNormalizeFromTotalCosts) {
    return {
      operatingProfitBn: totalCostsOperatingProfitBn,
      operatingExpensesBn: totalCostsAdjustedOperatingExpensesBn,
      sourceReliable: false,
      reconciled: totalCostsAdjustedOperatingExpensesBn,
      source: sourceOperatingExpensesBn,
      includesCostOfRevenue: true,
    };
  }
  const operatingExpensesResolution = resolveNormalizedOperatingExpenses(entry, grossProfitBn, operatingProfitBnBase);
  return {
    operatingProfitBn: operatingProfitBnBase,
    operatingExpensesBn: operatingExpensesResolution.value,
    sourceReliable: operatingExpensesResolution.sourceReliable,
    reconciled: operatingExpensesResolution.reconciled,
    source: operatingExpensesResolution.source,
    includesCostOfRevenue: false,
  };
}

function resolveNormalizedOperatingExpenses(entry, grossProfitBn, operatingProfitBn) {
  const sourceOperatingExpensesBn =
    entry?.operatingExpensesBn !== null && entry?.operatingExpensesBn !== undefined ? Math.max(safeNumber(entry.operatingExpensesBn), 0) : null;
  const revenueBn = entry?.revenueBn !== null && entry?.revenueBn !== undefined ? Math.max(safeNumber(entry.revenueBn), 0) : null;
  const explicitOpexBreakdownSumBn = (
    Array.isArray(entry?.officialOpexBreakdown)
      ? entry.officialOpexBreakdown
      : Array.isArray(entry?.opexBreakdown)
        ? entry.opexBreakdown
        : []
  ).reduce((sum, item) => sum + Math.max(safeNumber(item?.valueBn), 0), 0);
  const reconciledOperatingExpensesBn =
    grossProfitBn !== null && grossProfitBn !== undefined && operatingProfitBn !== null && operatingProfitBn !== undefined
      ? Math.max(safeNumber(grossProfitBn) - safeNumber(operatingProfitBn), 0)
      : null;
  if (sourceOperatingExpensesBn === null && reconciledOperatingExpensesBn === null) {
    return {
      value: null,
      sourceReliable: false,
      reconciled: null,
      source: null,
    };
  }
  if (sourceOperatingExpensesBn === null) {
    return {
      value: reconciledOperatingExpensesBn,
      sourceReliable: false,
      reconciled: reconciledOperatingExpensesBn,
      source: null,
    };
  }
  if (reconciledOperatingExpensesBn === null) {
    const exceedsRevenue = revenueBn !== null && sourceOperatingExpensesBn > revenueBn + 0.25;
    const exceedsGrossProfit =
      grossProfitBn !== null && grossProfitBn !== undefined && sourceOperatingExpensesBn > safeNumber(grossProfitBn) + 0.25;
    if (exceedsRevenue || exceedsGrossProfit) {
      return {
        value: 0,
        sourceReliable: false,
        reconciled: null,
        source: sourceOperatingExpensesBn,
      };
    }
    return {
      value: sourceOperatingExpensesBn,
      sourceReliable: true,
      reconciled: null,
      source: sourceOperatingExpensesBn,
    };
  }
  const delta = Math.abs(sourceOperatingExpensesBn - reconciledOperatingExpensesBn);
  const relativeDelta = reconciledOperatingExpensesBn > 0.05 ? delta / reconciledOperatingExpensesBn : delta;
  const exceedsGrossProfit =
    grossProfitBn !== null && grossProfitBn !== undefined && sourceOperatingExpensesBn > safeNumber(grossProfitBn) + 0.25;
  const explicitBreakdownMatchesSource =
    explicitOpexBreakdownSumBn > 0.05 &&
    Math.abs(explicitOpexBreakdownSumBn - sourceOperatingExpensesBn) <= Math.max(0.35, explicitOpexBreakdownSumBn * 0.05);
  const exceedsGrossBridgeResidual =
    sourceOperatingExpensesBn > reconciledOperatingExpensesBn + Math.max(0.02, Math.abs(reconciledOperatingExpensesBn) * 0.002);
  const sourceReliable =
    !exceedsGrossProfit &&
    !exceedsGrossBridgeResidual &&
    (
      delta <= 0.25 ||
      relativeDelta <= 0.08 ||
      (explicitBreakdownMatchesSource && relativeDelta <= 0.12)
    );
  return {
    value: sourceReliable ? sourceOperatingExpensesBn : reconciledOperatingExpensesBn,
    sourceReliable,
    reconciled: reconciledOperatingExpensesBn,
    source: sourceOperatingExpensesBn,
  };
}

function resolveNormalizedNonOperating(entry, operatingProfitBn, pretaxIncomeBn) {
  const sourceNonOperatingBn =
    entry?.nonOperatingBn !== null && entry?.nonOperatingBn !== undefined ? safeNumber(entry.nonOperatingBn) : null;
  const reconciledNonOperatingBn =
    pretaxIncomeBn !== null &&
    pretaxIncomeBn !== undefined &&
    operatingProfitBn !== null &&
    operatingProfitBn !== undefined
      ? safeNumber(pretaxIncomeBn) - safeNumber(operatingProfitBn)
      : null;
  if (sourceNonOperatingBn === null && reconciledNonOperatingBn === null) {
    return {
      value: null,
      sourceReliable: false,
      reconciled: null,
      source: null,
      usePretaxResidualLabel: false,
    };
  }
  if (sourceNonOperatingBn === null) {
    return {
      value: reconciledNonOperatingBn,
      sourceReliable: false,
      reconciled: reconciledNonOperatingBn,
      source: null,
      usePretaxResidualLabel: true,
    };
  }
  if (reconciledNonOperatingBn === null) {
    return {
      value: sourceNonOperatingBn,
      sourceReliable: true,
      reconciled: null,
      source: sourceNonOperatingBn,
      usePretaxResidualLabel: false,
    };
  }
  const delta = Math.abs(sourceNonOperatingBn - reconciledNonOperatingBn);
  const relativeDelta = Math.abs(reconciledNonOperatingBn) > 0.05 ? delta / Math.abs(reconciledNonOperatingBn) : delta;
  const sourceReliable = delta <= 0.25 || relativeDelta <= 0.08;
  return {
    value: sourceReliable ? sourceNonOperatingBn : reconciledNonOperatingBn,
    sourceReliable,
    reconciled: reconciledNonOperatingBn,
    source: sourceNonOperatingBn,
    usePretaxResidualLabel: !sourceReliable,
  };
}

function resolveNormalizedPretaxIncome(entry, operatingProfitBn) {
  const sourcePretaxIncomeBn =
    entry?.pretaxIncomeBn !== null && entry?.pretaxIncomeBn !== undefined ? safeNumber(entry.pretaxIncomeBn) : null;
  const netPlusTaxPretaxBn =
    entry?.netIncomeBn !== null &&
    entry?.netIncomeBn !== undefined &&
    entry?.taxBn !== null &&
    entry?.taxBn !== undefined
      ? safeNumber(entry.netIncomeBn) + safeNumber(entry.taxBn)
      : null;
  const operatingBridgePretaxBn =
    operatingProfitBn !== null &&
    operatingProfitBn !== undefined &&
    entry?.nonOperatingBn !== null &&
    entry?.nonOperatingBn !== undefined
      ? safeNumber(operatingProfitBn) + safeNumber(entry.nonOperatingBn)
      : null;
  const alignsWith = (left, right) => {
    if (left === null || left === undefined || right === null || right === undefined) return false;
    const tolerance = Math.max(0.25, Math.abs(safeNumber(right)) * 0.05);
    return Math.abs(safeNumber(left) - safeNumber(right)) <= tolerance;
  };
  if (sourcePretaxIncomeBn === null) {
    return {
      value: netPlusTaxPretaxBn !== null ? netPlusTaxPretaxBn : operatingBridgePretaxBn,
      sourceReliable: false,
      source: null,
      reconciled: netPlusTaxPretaxBn !== null ? netPlusTaxPretaxBn : operatingBridgePretaxBn,
    };
  }
  if (alignsWith(sourcePretaxIncomeBn, netPlusTaxPretaxBn) || alignsWith(sourcePretaxIncomeBn, operatingBridgePretaxBn)) {
    return {
      value: sourcePretaxIncomeBn,
      sourceReliable: true,
      source: sourcePretaxIncomeBn,
      reconciled: sourcePretaxIncomeBn,
    };
  }
  if (netPlusTaxPretaxBn !== null) {
    return {
      value: netPlusTaxPretaxBn,
      sourceReliable: false,
      source: sourcePretaxIncomeBn,
      reconciled: netPlusTaxPretaxBn,
    };
  }
  if (operatingBridgePretaxBn !== null) {
    return {
      value: operatingBridgePretaxBn,
      sourceReliable: false,
      source: sourcePretaxIncomeBn,
      reconciled: operatingBridgePretaxBn,
    };
  }
  return {
    value: sourcePretaxIncomeBn,
    sourceReliable: true,
    source: sourcePretaxIncomeBn,
    reconciled: sourcePretaxIncomeBn,
  };
}

function buildGenericBreakdown(entry) {
  const rawItems = [];
  if (entry.rndBn && entry.rndBn > 0.05) {
    rawItems.push({
      key: "rndBn",
      name: "R&D",
      valueBn: entry.rndBn,
      color: "#E43B54",
    });
  }
  if (entry.sgnaBn && entry.sgnaBn > 0.05) {
    rawItems.push({
      key: "sgnaBn",
      name: "SG&A",
      valueBn: entry.sgnaBn,
      color: "#F15B6C",
    });
  }
  if (entry.otherOpexBn && entry.otherOpexBn > 0.05) {
    rawItems.push({
      key: "otherOpexBn",
      name: "Other OpEx",
      valueBn: entry.otherOpexBn,
      color: "#FB7185",
    });
  }
  const decorate = (item) => ({
    ...item,
    pctOfRevenue: entry.revenueBn ? (safeNumber(item.valueBn) / entry.revenueBn) * 100 : null,
    note: entry.revenueBn ? formatShareMetricNote((safeNumber(item.valueBn) / entry.revenueBn) * 100, { basis: "of revenue" }) : "",
  });
  const targetOperatingExpensesBn = Math.max(safeNumber(entry.operatingExpensesBn), 0);
  if (!rawItems.length) return [];
  if (targetOperatingExpensesBn <= 0.05) {
    return rawItems.map(decorate);
  }
  const tolerance = 0.08;
  const rawSum = rawItems.reduce((sum, item) => sum + safeNumber(item.valueBn), 0);
  const rawFitsTarget = rawItems.every((item) => safeNumber(item.valueBn) <= targetOperatingExpensesBn + tolerance);
  if (rawFitsTarget && rawSum <= targetOperatingExpensesBn + tolerance) {
    const items = rawItems.map(decorate);
    if (targetOperatingExpensesBn - rawSum > tolerance) {
      items.push(
        decorate({
          name: "Residual OpEx",
          valueBn: targetOperatingExpensesBn - rawSum,
          color: "#FB7185",
        })
      );
    }
    return items;
  }
  if (rawItems.length === 1) {
    return [
      decorate({
        ...rawItems[0],
        valueBn: Math.min(safeNumber(rawItems[0].valueBn), targetOperatingExpensesBn),
      }),
    ];
  }
  const anchoredItems = rawItems.filter(
    (item) => item.key !== "otherOpexBn" && safeNumber(item.valueBn) <= targetOperatingExpensesBn + tolerance
  );
  let anchoredSum = anchoredItems.reduce((sum, item) => sum + safeNumber(item.valueBn), 0);
  const items = [];
  if (anchoredSum > targetOperatingExpensesBn + tolerance && anchoredSum > 0) {
    const scaleFactor = targetOperatingExpensesBn / anchoredSum;
    anchoredItems.forEach((item) => {
      items.push(
        decorate({
          ...item,
          valueBn: safeNumber(item.valueBn) * scaleFactor,
        })
      );
    });
    return items;
  }
  anchoredItems.forEach((item) => items.push(decorate(item)));
  anchoredSum = items.reduce((sum, item) => sum + safeNumber(item.valueBn), 0);
  if (targetOperatingExpensesBn - anchoredSum > tolerance) {
    items.push(
      decorate({
        name: "Other OpEx",
        valueBn: targetOperatingExpensesBn - anchoredSum,
        color: "#FB7185",
      })
    );
  }
  return items;
}

function reconcileExpenseBreakdownToTarget(items, totalValueBn, options = {}) {
  const reconciledItems = reconcileBreakdownItemsToTarget(items, totalValueBn, {
    ...options,
    residualName: "Residual OpEx",
    residualNameZh: "其他营业费用",
  });
  const revenueBn = Math.max(safeNumber(options.revenueBn), 0);
  if (!(revenueBn > 0.05)) return reconciledItems;
  return reconciledItems.map((item) => {
    const existingNote = String(item?.note || "").trim();
    if (existingNote) return item;
    const itemValueBn = Math.max(safeNumber(item?.valueBn), 0);
    if (!(itemValueBn > 0.02)) return item;
    return {
      ...item,
      pctOfRevenue: (itemValueBn / revenueBn) * 100,
      note: formatShareMetricNote((itemValueBn / revenueBn) * 100, { basis: "of revenue" }),
    };
  });
}

function firstResolvedBreakdownNumber(...values) {
  for (const value of values) {
    if (value === null || value === undefined || value === "") continue;
    const normalized = Number(value);
    if (!Number.isNaN(normalized)) {
      return normalized;
    }
  }
  return null;
}

function financialBridgeMaterialityThreshold(entry = {}) {
  const revenueBn = Math.max(safeNumber(entry?.revenueBn), 0);
  const operatingOutcomeBn = Math.abs(
    safeNumber(
      entry?.operatingIncomeBn !== null && entry?.operatingIncomeBn !== undefined
        ? entry.operatingIncomeBn
        : entry?.operatingProfitBn
    )
  );
  const netOutcomeBn = Math.abs(
    safeNumber(
      entry?.netIncomeBn !== null && entry?.netIncomeBn !== undefined
        ? entry.netIncomeBn
        : entry?.netProfitBn
    )
  );
  return clamp(
    Math.max(revenueBn * 0.0015, Math.max(operatingOutcomeBn, netOutcomeBn) * 0.01),
    0.02,
    0.05
  );
}

function financialBridgeValueRoundsToDisplayedZero(value, entry = {}) {
  const rawScaleFactor = safeNumber(entry?.displayScaleFactor, 1);
  const displayScaleFactor = rawScaleFactor > 0 ? rawScaleFactor : 1;
  const displayedMagnitudeBn = Math.abs(safeNumber(value)) * displayScaleFactor;
  // Bridge labels use one decimal by default. A node must not survive the
  // materiality filter only to be presented as 0.0B after currency conversion.
  return Number(displayedMagnitudeBn.toFixed(1)) === 0;
}

function isMaterialFinancialBridgeValue(value, entry = {}) {
  const magnitudeBn = Math.abs(safeNumber(value));
  return (
    magnitudeBn > financialBridgeMaterialityThreshold(entry) &&
    !financialBridgeValueRoundsToDisplayedZero(magnitudeBn, entry)
  );
}

function isRenderableFinancialBridgeItem(item, entry = {}) {
  const valueBn = Math.max(safeNumber(item?.valueBn), 0);
  if (isMaterialFinancialBridgeValue(valueBn, entry)) return true;
  const usesPreciseValueLabel = String(item?.valueFormat || "").includes("precise");
  return item?.preserveForFlowConservation === true && usesPreciseValueLabel && valueBn > 0.0005;
}

function isRenderableCoreTaxValue(value) {
  return value !== null && value !== undefined && Math.abs(safeNumber(value)) > 0.0005;
}

function coreTaxDisplayOptions(value, entry = {}, positive = false) {
  const usesPreciseValue = financialBridgeValueRoundsToDisplayedZero(value, entry);
  return {
    preserveForFlowConservation: usesPreciseValue,
    valueFormat: usesPreciseValue
      ? positive
        ? "positive-plus-precise"
        : "negative-parentheses-precise"
      : positive
        ? "positive-plus"
        : "negative-parentheses",
  };
}

function applyOpexPresentationMode(items, company, entry) {
  const normalizedItems = Array.isArray(items) ? items.filter((item) => safeNumber(item?.valueBn) > 0.02) : [];
  const presentation = {
    ...(company?.sankeyPresentation || {}),
    ...(entry?.sankeyPresentation || {}),
  };
  if (presentation.opexBreakdownMode !== "largest-plus-other") return normalizedItems;
  const maxBranches = Math.max(Math.round(safeNumber(presentation.opexMaxBranches, 2)), 1);
  if (normalizedItems.length <= maxBranches) return normalizedItems;

  const retainedCount = Math.max(maxBranches - 1, 0);
  const retainedIndexes = new Set(
    normalizedItems
      .map((item, index) => ({ index, valueBn: safeNumber(item?.valueBn) }))
      .sort((left, right) => right.valueBn - left.valueBn)
      .slice(0, retainedCount)
      .map(({ index }) => index)
  );
  const retainedItems = normalizedItems.filter((_item, index) => retainedIndexes.has(index));
  const groupedItems = normalizedItems.filter((_item, index) => !retainedIndexes.has(index));
  const groupedValueBn = groupedItems.reduce((sum, item) => sum + Math.max(safeNumber(item?.valueBn), 0), 0);

  return [
    ...retainedItems,
    {
      name: presentation.opexOtherName || "Other operating expenses",
      nameZh: presentation.opexOtherNameZh || "其他经营费用",
      memberKey: "compactotheroperatingexpenses",
      valueBn: Number(groupedValueBn.toFixed(3)),
      valueFormat: "negative-parentheses",
      sourceUrl: groupedItems.find((item) => item?.sourceUrl)?.sourceUrl || null,
      groupedMemberKeys: groupedItems.map((item) => item?.memberKey).filter(Boolean),
    },
  ].filter((item) => safeNumber(item?.valueBn) > 0.02);
}

function resolveOperatingExpenseBreakdown(snapshot, company, entry) {
  if (String(company?.id || "").toLowerCase() === "visa") {
    return [];
  }
  if (snapshot?.opexBreakdown?.length && !isSuspiciousExpenseBreakdown(snapshot.opexBreakdown, snapshot?.operatingExpensesBn, snapshot)) {
    return applyOpexPresentationMode(
      reconcileExpenseBreakdownToTarget(snapshot.opexBreakdown, snapshot?.operatingExpensesBn, {
        fallbackSourceUrl: snapshot?.sourceUrl || null,
        revenueBn: snapshot?.revenueBn ?? entry?.revenueBn,
      }),
      company,
      entry
    );
  }
  const supplemental = supplementalComponentsFor(company, snapshot?.quarterKey || entry?.quarterKey);
  const entrySupplemental = entry?.supplementalComponents || {};
  const directBreakdownCandidates = [
    entry?.officialOpexBreakdown,
    entry?.opexBreakdown,
    entrySupplemental?.officialOpexBreakdown,
    entrySupplemental?.opexBreakdown,
    supplemental?.officialOpexBreakdown,
    supplemental?.opexBreakdown,
  ].filter((candidate) => Array.isArray(candidate) && candidate.length);
  const sourceUrl = supplemental?.sourceUrl || entrySupplemental?.sourceUrl || null;
  const targetOperatingExpensesBn = firstResolvedBreakdownNumber(
    snapshot?.operatingExpensesBn,
    entry?.operatingExpensesBn,
    entrySupplemental?.operatingExpensesBn,
    supplemental?.operatingExpensesBn
  );
  const directBreakdown = directBreakdownCandidates.find(
    (candidate) => !isSuspiciousExpenseBreakdown(candidate, targetOperatingExpensesBn, entry)
  );
  if (directBreakdown) {
    return applyOpexPresentationMode(
      reconcileExpenseBreakdownToTarget(directBreakdown, targetOperatingExpensesBn, {
        fallbackSourceUrl: sourceUrl,
        revenueBn: firstResolvedBreakdownNumber(snapshot?.revenueBn, entry?.revenueBn, entrySupplemental?.revenueBn, supplemental?.revenueBn),
      }),
      company,
      entry
    );
  }
  const resolvedEntry = {
    ...entry,
    rndBn: firstResolvedBreakdownNumber(entry?.rndBn, entrySupplemental?.rndBn, supplemental?.rndBn),
    sgnaBn: firstResolvedBreakdownNumber(entry?.sgnaBn, entrySupplemental?.sgnaBn, supplemental?.sgnaBn),
    otherOpexBn: firstResolvedBreakdownNumber(entry?.otherOpexBn, entrySupplemental?.otherOpexBn, supplemental?.otherOpexBn),
    operatingExpensesBn: firstResolvedBreakdownNumber(
      entry?.operatingExpensesBn,
      entrySupplemental?.operatingExpensesBn,
      supplemental?.operatingExpensesBn
    ),
  };
  return applyOpexPresentationMode(
    buildGenericBreakdown(resolvedEntry).map((item) => ({
      ...item,
      sourceUrl: item?.sourceUrl || sourceUrl || null,
    })),
    company,
    entry
  );
}

function resolveCollapsedSingleExpenseBreakdown(items, totalValueBn, options = {}) {
  const normalizedItems = Array.isArray(items) ? items.filter((item) => safeNumber(item?.valueBn) > 0.02) : [];
  if (normalizedItems.length !== 1) return null;
  const total = Math.max(safeNumber(totalValueBn), 0);
  const itemValue = Math.max(safeNumber(normalizedItems[0]?.valueBn), 0);
  const tolerance = Math.max(
    safeNumber(options.baseTolerance, 0.08),
    total * safeNumber(options.relativeToleranceFactor, 0.01)
  );
  if (Math.abs(itemValue - total) > tolerance) return null;
  return normalizedItems[0];
}

const UNIVERSAL_REVENUE_SEGMENT_PALETTE = [
  "#2499D5",
  "#F6C244",
  "#A8ABB4",
  "#8BCB9B",
  "#F28B52",
  "#8E6BBE",
  "#E58FA7",
  "#58B8C9",
  "#C9A66B",
  "#7A9CCF",
];

const REVENUE_STYLE_PALETTES = {
  "ad-funnel-bridge": UNIVERSAL_REVENUE_SEGMENT_PALETTE,
  "alibaba-commerce-staged": UNIVERSAL_REVENUE_SEGMENT_PALETTE,
  "asml-technology-bridge": UNIVERSAL_REVENUE_SEGMENT_PALETTE,
  "commerce-service-bridge": UNIVERSAL_REVENUE_SEGMENT_PALETTE,
  "micron-business-unit-bridge": UNIVERSAL_REVENUE_SEGMENT_PALETTE,
  "oracle-revenue-bridge": UNIVERSAL_REVENUE_SEGMENT_PALETTE,
  "mastercard-revenue-bridge": UNIVERSAL_REVENUE_SEGMENT_PALETTE,
  "netflix-regional-revenue": UNIVERSAL_REVENUE_SEGMENT_PALETTE,
  "tsmc-platform-mix": UNIVERSAL_REVENUE_SEGMENT_PALETTE,
  "xiaomi-revenue-bridge": UNIVERSAL_REVENUE_SEGMENT_PALETTE,
};

const ORACLE_SUPPORT_LINES = {
  cloud: ["Cloud services + support"],
  software: ["License + on-prem"],
  hardware: ["Hardware systems"],
  services: ["Consulting + support"],
};

const MASTERCARD_SUPPORT_LINES = {
  paymentnetwork: ["Core payment network"],
  valueaddedservicessolutions: ["Cyber + data + loyalty"],
  valueaddedservicesandsolutions: ["Cyber + data + loyalty"],
  domesticassessments: ["Domestic assessments"],
  crossbordervolumefees: ["Cross-border fees"],
  transactionprocessing: ["Processing fees"],
  otherrevenues: ["Other revenues"],
};

const NETFLIX_REGION_SUPPORT_LINES = {
  ucan: ["US + Canada"],
  emea: ["Europe + MEA"],
  latam: ["Latin America"],
  apac: ["Asia-Pacific"],
};

const ASML_DETAIL_ORDER = {
  euv: 0,
  arfi: 1,
  arfdry: 2,
  krf: 3,
  iline: 4,
  metrologyinspection: 5,
};

const ASML_DETAIL_PALETTE = ["#1D9FD8", "#4CA8E8", "#79C3F5", "#A5D4E4", "#E9B955", "#8CB68C"];

function supportLinesForOfficialRow(style, row) {
  if (row?.supportLines?.length) return row.supportLines;
  if (style === "oracle-revenue-bridge") {
    return ORACLE_SUPPORT_LINES[row.memberKey] || null;
  }
  if (style === "mastercard-revenue-bridge") {
    return MASTERCARD_SUPPORT_LINES[row.memberKey] || null;
  }
  if (style === "netflix-regional-revenue") {
    return NETFLIX_REGION_SUPPORT_LINES[row.memberKey] || null;
  }
  return null;
}

function revenuePaletteForStyle(company, style, count) {
  const palette = REVENUE_STYLE_PALETTES[style];
  if (palette?.length) return palette.slice(0, Math.max(count, palette.length));
  return segmentPaletteForCompany(company, count);
}

function segmentPaletteForCompany(company, count) {
  const base = UNIVERSAL_REVENUE_SEGMENT_PALETTE;
  if (count <= 3) return base.slice(0, count);
  return base.slice(0, Math.min(base.length, count));
}

const SEGMENT_TOKEN_STOPWORDS = new Set([
  "and",
  "before",
  "business",
  "businesses",
  "centers",
  "company",
  "corporate",
  "corporation",
  "group",
  "groups",
  "holding",
  "holdings",
  "inc",
  "limited",
  "llc",
  "ltd",
  "operating",
  "other",
  "reportable",
  "retailing",
  "segment",
  "segments",
  "services",
  "the",
]);

function segmentTokenSet(label, company) {
  const companyTokens = new Set(
    String(company?.nameEn || "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
  );
  return new Set(
    String(label || "")
      .toLowerCase()
      .replaceAll("&", " ")
      .split(/[^a-z0-9]+/)
      .filter((token) => token && !SEGMENT_TOKEN_STOPWORDS.has(token) && !companyTokens.has(token))
  );
}

function normalizeSegmentLabel(label) {
  return String(label || "")
    .toLowerCase()
    .replaceAll("&", " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isAggregateLikeSegmentLabel(label) {
  const normalized = normalizeSegmentLabel(label);
  if (!normalized) return false;
  if (["primary", "primary segment", "reportable", "reportable segment"].includes(normalized)) return true;
  return (
    normalized === "other segments" ||
    normalized === "all other segments" ||
    normalized === "corporate non" ||
    normalized.includes("aggregation before other operating") ||
    normalized.includes("reportable aggregation") ||
    normalized.includes("segment aggregation") ||
    normalized.includes("business segments") ||
    normalized.includes("operating segments") ||
    normalized.includes("consolidated") ||
    normalized.includes("total company") ||
    normalized.includes("total segment")
  );
}

function isCombinedSegmentLabel(label, labels = []) {
  const normalized = normalizeSegmentLabel(label);
  if (!normalized.includes(" and ")) return false;
  const tokens = new Set(
    normalized
      .split(" ")
      .filter((token) => token && !SEGMENT_TOKEN_STOPWORDS.has(token))
  );
  if (tokens.size < 2) return false;
  let overlaps = 0;
  labels.forEach((other) => {
    if (!other || other === label || isAggregateLikeSegmentLabel(other)) return;
    const otherTokens = new Set(
      normalizeSegmentLabel(other)
        .split(" ")
        .filter((token) => token && !SEGMENT_TOKEN_STOPWORDS.has(token))
    );
    if (!otherTokens.size || otherTokens.size === tokens.size) return;
    if ([...otherTokens].every((token) => tokens.has(token))) {
      overlaps += 1;
    }
  });
  return overlaps >= 2;
}

function hasOtherSiblingAggregateLabel(label, labels = []) {
  const normalized = normalizeSegmentLabel(label);
  if (!normalized || normalized.startsWith("other ")) return false;
  return labels.some((other) => normalizeSegmentLabel(other) === `other ${normalized}`);
}

function segmentLabelPenalty(label) {
  const normalized = normalizeSegmentLabel(label);
  let penalty = 0;
  if (/aggregation|reportable|consolidated/.test(normalized)) penalty += 220;
  if (/before other operating/.test(normalized)) penalty += 200;
  if (/all other segments/.test(normalized)) penalty += 32;
  if (/corporate .* other|other .* corporate/.test(normalized)) penalty += 18;
  if (isAggregateLikeSegmentLabel(normalized)) penalty += 110;
  return penalty;
}

function buildResidualRevenueSegment(valueBn, sourceRows = []) {
  const residualValueBn = Number(Math.max(safeNumber(valueBn), 0).toFixed(3));
  if (residualValueBn <= 0.02) return null;
  const sourceUrl = [...(sourceRows || [])].map((item) => item?.sourceUrl).find(Boolean) || null;
  return {
    name: "Unclassified revenue",
    nameZh: "未分类差额",
    memberKey: "unclassified",
    valueBn: residualValueBn,
    flowValueBn: residualValueBn,
    yoyPct: null,
    qoqPct: null,
    sourceUrl,
    syntheticResidual: true,
  };
}

function revenueRowCanonicalKey(company, item) {
  return canonicalBarSegmentKey(
    company?.id,
    normalizeLabelKey(item?.memberKey || item?.id || item?.name),
    item?.name || ""
  );
}

function revenueTargetCanonicalKey(company, item) {
  return canonicalBarSegmentKey(
    company?.id,
    normalizeLabelKey(item?.targetId || item?.targetName || item?.target || item?.groupName || ""),
    item?.targetName || item?.target || item?.groupName || ""
  );
}

function entryQuarterKey(company, entry) {
  if (!entry || !company?.financials) return null;
  if (parseQuarterKey(entry?.quarterKey)) return entry.quarterKey;
  const directMatch = Object.entries(company.financials).find(([, candidate]) => candidate === entry);
  if (directMatch) return directMatch[0];
  const periodEnd = String(entry?.periodEnd || "");
  const revenueBn = safeNumber(entry?.revenueBn, null);
  if (!periodEnd) return null;
  const looseMatch = Object.entries(company.financials).find(([, candidate]) => {
    if (!candidate) return false;
    if (String(candidate.periodEnd || "") !== periodEnd) return false;
    const candidateRevenueBn = safeNumber(candidate.revenueBn, null);
    return revenueBn === null || candidateRevenueBn === null ? true : Math.abs(candidateRevenueBn - revenueBn) < 0.002;
  });
  return looseMatch?.[0] || null;
}

function resolvedBarBridgeStyle(company, entry = null, structurePayload = null, candidateRows = null) {
  const explicitStyle = String(structurePayload?.style || entry?.officialRevenueStyle || "").trim().toLowerCase();
  if (explicitStyle) return explicitStyle;
  const rowsToInspect = Array.isArray(candidateRows) && candidateRows.length ? candidateRows : entry?.officialRevenueSegments || [];
  if (String(company?.id || "").toLowerCase() === "alibaba" && alibabaBarComparablePhase(rowsToInspect)) {
    return "alibaba-commerce-staged";
  }
  if (!entry) return "";
  const inferredStyle = inferredOfficialRevenueStyle(
    company,
    entry,
    rowsToInspect
  );
  return String(inferredStyle || "").trim().toLowerCase();
}

// Only period-specific disclosures can supply a business name or amount.
// An unidentified difference must never inherit another quarter's labels.
function disclosedRevenueRows(company, entry, rows) {
  if (entry?.revenueClassificationMetricMode === "annual-mix-proxy") return [];
  const source = sanitizeOfficialStructureRows(entry, Array.isArray(rows) ? rows : []);
  const merchandise = company?.id === "home-depot" && source.some(row => row.memberKey?.startsWith("majorproductline"));
  return source.filter(row => {
    if (row.syntheticInterpolated || row.metricMode === "annual-mix-proxy" || row.inferredFromQuarter ||
        row.inferredFromTemplateQuarter || row.validationNotes?.includes("capital-bucket-disclosure")) return false;
    // Services are included in merchandise categories, not an additional category.
    if (merchandise && row.memberKey === "services") return false;
    return safeNumber(row.valueBn) > 0;
  });
}

function resolveRenderableOfficialRevenueRows(company, entry) {
  return disclosedRevenueRows(company, entry, entry?.officialRevenueSegments)
    .sort((a, b) => b.valueBn - a.valueBn);
}

function finalizeCuratedOfficialSegments(selected, revenueBn, options = {}) {
  const preserveAllRows = options.preserveAllRows === true;
  const maxItems = preserveAllRows ? selected.length : 7;
  let curated = selected
    .slice()
    .sort((left, right) => safeNumber(right.valueBn) - safeNumber(left.valueBn))
    .map((item) => ({
      ...item,
      flowValueBn: safeNumber(item.valueBn),
    }));

  if (!curated.length || revenueBn <= 0.02) return curated;

  const ensureCoverage = (rows) => {
    const sortedRows = rows
      .slice()
      .sort((left, right) => safeNumber(right.valueBn) - safeNumber(left.valueBn))
      .map((item) => ({
        ...item,
        flowValueBn: safeNumber(item.flowValueBn ?? item.valueBn),
      }));
    if (preserveAllRows) {
      return sortedRows;
    }
    const rowsSum = sortedRows.reduce((total, item) => total + safeNumber(item.valueBn), 0);
    if (rowsSum < revenueBn - 0.08) {
      const residual = buildResidualRevenueSegment(revenueBn - rowsSum, sortedRows);
      return residual ? [...sortedRows, residual] : sortedRows;
    }
    return sortedRows;
  };

  if (curated.length > maxItems) {
    curated = ensureCoverage(curated.slice(0, maxItems - 1));
  } else {
    curated = ensureCoverage(curated);
  }

  const curatedSum = curated.reduce((total, item) => total + safeNumber(item.valueBn), 0);
  if (curatedSum > revenueBn + 0.08 && curated.length > 1) {
    if (preserveAllRows) {
      const scale = revenueBn > 0.02 && curatedSum > 0.02 ? revenueBn / curatedSum : 1;
      let runningTotal = 0;
      return curated.map((item, index) => {
        const nextFlowValue =
          index === curated.length - 1
            ? Number(Math.max(revenueBn - runningTotal, 0).toFixed(3))
            : Number((safeNumber(item.valueBn) * scale).toFixed(3));
        runningTotal += nextFlowValue;
        return {
          ...item,
          flowValueBn: nextFlowValue,
        };
      });
    }
    const kept = [];
    let runningTotal = 0;
    curated
      .filter((item) => !item.syntheticResidual)
      .forEach((item) => {
        if (kept.length >= maxItems - 1) return;
        const nextTotal = runningTotal + safeNumber(item.valueBn);
        if (nextTotal <= revenueBn + 0.04 || kept.length < 2) {
          kept.push({
            ...item,
            flowValueBn: safeNumber(item.valueBn),
          });
          runningTotal = nextTotal;
        }
      });
    const residual = buildResidualRevenueSegment(revenueBn - runningTotal, kept);
    curated = residual ? [...kept, residual] : kept;
  }
  if (preserveAllRows && curatedSum < revenueBn - 0.08 && curated.length > 1) {
    const scale = curatedSum > 0.02 ? revenueBn / curatedSum : 1;
    let runningTotal = 0;
    curated = curated.map((item, index) => {
      const nextFlowValue =
        index === curated.length - 1
          ? Number(Math.max(revenueBn - runningTotal, 0).toFixed(3))
          : Number((safeNumber(item.valueBn) * scale).toFixed(3));
      runningTotal += nextFlowValue;
      return {
        ...item,
        flowValueBn: nextFlowValue,
      };
    });
  }

  return curated;
}

function curatedOfficialSegments(company, entry, rows, detailGroups = []) {
  const revenueBn = safeNumber(entry?.revenueBn);
  // A reconciled, explicitly extracted partition is already disjoint. The
  // heuristic candidate search must not truncate its official categories.
  const keys = rows.map(row => row.memberKey || row.id || row.name);
  const total = rows.reduce((sum, row) => sum + safeNumber(row.valueBn), 0);
  const adjustment = safeNumber(entry?.officialRevenueReconciliation?.valueBn);
  const reconciled = revenueBn > 0 && rows.length <= 7 && keys.every(Boolean) &&
    new Set(keys).size === rows.length && Math.abs(total + adjustment - revenueBn) <= Math.max(.003, .001 * revenueBn);
  if (reconciled || entry?.revenueClassificationSource === 'official-complete-table') {
    return finalizeCuratedOfficialSegments(rows, revenueBn, {preserveAllRows:true});
  }
  const rawCandidates = [...rows].filter((item) => safeNumber(item.valueBn) > 0.02).slice(0, 12);
  const rawLabels = rawCandidates.map((item) => item.name);
  const candidates = rawCandidates.filter((item) => {
    if (rawCandidates.length < 3) return true;
    if (hasOtherSiblingAggregateLabel(item.name, rawLabels)) {
      return false;
    }
    if (isAggregateLikeSegmentLabel(item.name)) {
      return false;
    }
    if (isCombinedSegmentLabel(item.name, rawLabels)) {
      return false;
    }
    return true;
  });
  const workingCandidates = candidates.length ? candidates : rawCandidates;
  if (!workingCandidates.length || revenueBn <= 0) {
    return finalizeCuratedOfficialSegments(workingCandidates, revenueBn);
  }
  if (String(company?.id || "").toLowerCase() === "visa" && visaRowsUseAddableRevenueCategoryTaxonomy(workingCandidates)) {
    return finalizeCuratedOfficialSegments(workingCandidates, revenueBn, { preserveAllRows: true });
  }
  const requiredTargetKeys = new Set(
    [...(detailGroups || [])]
      .flatMap((item) => [
        normalizeLabelKey(item?.targetId || ""),
        normalizeLabelKey(item?.targetName || item?.target || item?.groupName || ""),
      ])
      .filter(Boolean)
  );
  const candidateKey = (item) => normalizeLabelKey(item?.memberKey || item?.id || item?.name);
  const requiredCandidates = workingCandidates.filter((item) => {
    const itemKeys = [candidateKey(item), normalizeLabelKey(item?.name)].filter(Boolean);
    return itemKeys.some((key) => requiredTargetKeys.has(key));
  });
  const candidateSum = workingCandidates.reduce((total, item) => total + safeNumber(item.valueBn), 0);
  const candidateRatio = candidateSum / revenueBn;
  const preserveDetailHierarchy =
    requiredCandidates.length > 0 &&
    requiredCandidates.length === requiredTargetKeys.size &&
    workingCandidates.length <= 7 &&
    candidateRatio >= 0.72 &&
    candidateRatio <= 1.18;
  const preserveFullBreakdown =
    preserveDetailHierarchy ||
    (entry?.officialRevenueStyle && candidateRatio >= 0.78 && candidateRatio <= 1.18) ||
    (workingCandidates.length >= 3 && workingCandidates.length <= 6 && candidateRatio >= 0.88 && candidateRatio <= 1.18);

  if (preserveFullBreakdown) {
    return finalizeCuratedOfficialSegments(workingCandidates, revenueBn, { preserveAllRows: true });
  }

  let best = null;
  const maxMask = 1 << workingCandidates.length;
  for (let mask = 1; mask < maxMask; mask += 1) {
    const selected = [];
    let sum = 0;
    let count = 0;
    for (let index = 0; index < workingCandidates.length; index += 1) {
      if (!(mask & (1 << index))) continue;
      selected.push(workingCandidates[index]);
      sum += safeNumber(workingCandidates[index].valueBn);
      count += 1;
    }
    if (count === 0 || count > 7 || (count === 1 && workingCandidates.length > 1)) continue;
    if (requiredCandidates.length) {
      const selectedKeys = new Set(selected.flatMap((item) => [candidateKey(item), normalizeLabelKey(item?.name)].filter(Boolean)));
      const missingRequired = [...requiredTargetKeys].some((key) => !selectedKeys.has(key));
      if (missingRequired) continue;
    }

    const ratio = sum / revenueBn;
    if (ratio < 0.45 || ratio > 1.35) continue;

    let overlapPenalty = 0;
    const tokenSets = selected.map((item) => segmentTokenSet(item.name, company));
    for (let leftIndex = 0; leftIndex < tokenSets.length; leftIndex += 1) {
      for (let rightIndex = leftIndex + 1; rightIndex < tokenSets.length; rightIndex += 1) {
        const sharedCount = [...tokenSets[leftIndex]].filter((token) => tokenSets[rightIndex].has(token)).length;
        overlapPenalty += sharedCount * 28;
      }
    }

    const genericPenalty = selected.reduce((total, item) => total + segmentLabelPenalty(item.name), 0);
    const distancePenalty = Math.abs(sum - revenueBn) * 110;
    const countPenalty = count > 5 ? (count - 5) * 18 : count < 3 && workingCandidates.length > 3 ? (3 - count) * 40 : 0;
    const coveragePenalty = ratio < 0.78 ? (0.78 - ratio) * 260 : ratio > 1.08 ? (ratio - 1.08) * 360 : 0;
    const reward = count >= 3 && count <= 6 ? 44 : 0;
    const score = reward - distancePenalty - countPenalty - coveragePenalty - genericPenalty - overlapPenalty;

    if (!best || score > best.score || (Math.abs(score - best.score) < 0.01 && count < best.selected.length)) {
      best = { score, selected, sum };
    }
  }

  if (!best) return finalizeCuratedOfficialSegments(workingCandidates.slice(0, Math.min(workingCandidates.length, 7)), revenueBn);

  return finalizeCuratedOfficialSegments(best.selected, revenueBn);
}

function shouldSuppressRevenueDetailGroups(company) {
  return String(company?.id || "").toLowerCase() === "broadcom";
}

function shouldSuppressRevenueSupportLines(company) {
  return String(company?.id || "").toLowerCase() === "sk-hynix";
}

function officialRowQoqPct(item) {
  const baseline = safeNumber(item.qoqComparisonValueBn, null);
  const current = safeNumber(item.valueBn, null);
  // Retain full precision until the one-decimal chart label is formatted.
  // Rounding the published two-decimal rate again can turn 7.947% into 8.0%.
  if (item.qoqComparisonBasis === "official-recast" && !item.suppressQoQGrowth && baseline > 0 && current !== null) {
    return (current / baseline - 1) * 100;
  }
  return item.qoqPct;
}

function buildOfficialBusinessGroups(company, entry, options = {}) {
  const revenueBn = safeNumber(entry?.revenueBn);
  const quarterKey = entryQuarterKey(company, entry);
  const official = resolveRenderableOfficialRevenueRows(company, entry, options);
  const detailGroups = shouldSuppressRevenueDetailGroups(company)
    ? []
    : sanitizeOfficialStructureRows(entry, entry.officialRevenueDetailGroups || [])
      .filter((item) => safeNumber(item.valueBn) > 0.02);
  if (!official.length) return null;
  const style = inferredOfficialRevenueStyle(company, entry, official);
  if (style === "alibaba-commerce-staged") {
    return buildAlibabaStagedBusinessGroups(company, entry);
  }
  const officialCoverageRatio = safeNumber(entry?.revenueBn) > 0 ? official.reduce((total, item) => total + safeNumber(item.valueBn), 0) / safeNumber(entry.revenueBn) : 0;
  if (!style && official.length <= 1 && officialCoverageRatio < 0.02) {
    return null;
  }
  const curated = curatedOfficialSegments(company, entry, official, detailGroups);
  if (!curated.length) {
    return null;
  }
  if ((!style && officialCoverageRatio < 0.18 && curated.length < 2) || curated.every((item) => isAggregateLikeSegmentLabel(item.name))) {
    return null;
  }
  const palette = revenuePaletteForStyle(company, style, curated.length);
  const compactMode = curated.length >= 5;
  const suppressSupportLines = shouldSuppressRevenueSupportLines(company);
  const groups = curated.map((item, index) => {
    const rawMemberKey = item.memberKey || item.name;
    const memberKey = canonicalBarSegmentKey(company?.id, rawMemberKey, item.name || "");
    const labelMeta = canonicalBarSegmentMeta(company?.id, memberKey, item.name || "Segment", item.nameZh || "");
    const color = palette[index % palette.length];
    const group = {
      id: memberKey,
      name: labelMeta.name || item.name,
      nameZh: labelMeta.nameZh || item.nameZh || translateBusinessLabelToZh(item.name),
      preserveOfficialLabel: !!entry.sankeyPreserveOfficialLabels,
      displayLines: wrapLines(labelMeta.name || item.name, compactMode ? 14 : 16),
      valueBn: item.valueBn,
      flowValueBn: item.flowValueBn ?? item.valueBn,
      yoyPct: resolvedDisplayAdjustedGrowthPct(company, quarterKey, item.yoyPct, "yoy"),
      qoqPct: resolvedDisplayAdjustedGrowthPct(company, quarterKey, officialRowQoqPct(item), "qoq"),
      mixPct: item.mixPct ?? null,
      mixYoyDeltaPp: item.mixYoyDeltaPp ?? null,
      metricMode: item.metricMode || null,
      operatingMarginPct: null,
      nodeColor: color,
      flowColor: rgba(color, compactMode ? 0.5 : 0.58),
      labelColor: "#55595F",
      valueColor: "#676C75",
      supportLines: suppressSupportLines ? null : supportLinesForOfficialRow(style, item),
      supportLinesZh: suppressSupportLines ? null : item.supportLinesZh || null,
      compactLabel: compactMode,
      sourceUrl: item.sourceUrl || null,
      inferredFromQuarter: item.inferredFromQuarter || null,
      syntheticResidual: !!item.syntheticResidual,
      filingDate: item.filingDate || null,
      periodEnd: item.periodEnd || entry?.periodEnd || null,
      memberKey,
    };
    if (style === "netflix-regional-revenue") {
      group.lockupKey = `region-${memberKey}`;
      group.compactLabel = true;
      group.layoutDensity = "compact";
      group.lockupScale = 0.58;
    }
    if (style === "tsmc-platform-mix") {
      group.compactLabel = true;
      group.layoutDensity = "compact";
    }
    return group;
  });
  return normalizeGroupFlowTotalsToRevenue(groups, revenueBn);
}

function buildOfficialDetailGroups(company, entry, businessGroups = null) {
  if (shouldSuppressRevenueDetailGroups(company)) return null;
  const quarterKey = entryQuarterKey(company, entry);
  const style = inferredOfficialRevenueStyle(company, entry, entry.officialRevenueSegments || []);
  const rawDetailGroups = sanitizeOfficialStructureRows(entry, entry.officialRevenueDetailGroups || [])
    .filter((item) => safeNumber(item.valueBn) > 0.02);
  if (!rawDetailGroups.length) return null;
  const resolvedBusinessGroups = businessGroups || buildOfficialBusinessGroups(company, entry) || [];
  const businessGroupMap = new Map();
  resolvedBusinessGroups.forEach((group) => {
    [
      revenueRowCanonicalKey(company, group),
      revenueRowCanonicalKey(company, { memberKey: group?.memberKey, id: group?.id, name: group?.name }),
      normalizeLabelKey(group?.name || ""),
    ]
      .filter(Boolean)
      .forEach((key) => {
        if (!businessGroupMap.has(key)) {
          businessGroupMap.set(key, group);
        }
      });
  });
  const detailRowsByTarget = new Map();
  rawDetailGroups.forEach((item) => {
    const targetKey = revenueTargetCanonicalKey(company, item);
    if (!targetKey) return;
    if (!detailRowsByTarget.has(targetKey)) {
      detailRowsByTarget.set(targetKey, []);
    }
    detailRowsByTarget.get(targetKey).push(item);
  });
  const suppressedTargetKeys = new Set();
  detailRowsByTarget.forEach((rows, targetKey) => {
    const targetGroup = businessGroupMap.get(targetKey) || null;
    const targetValueBn = safeNumber(targetGroup?.valueBn, null);
    if (!(targetValueBn > 0.02)) return;
    const detailValueBn = rows.reduce((sum, item) => sum + safeNumber(item?.valueBn), 0);
    const coverageRatio = detailValueBn / targetValueBn;
    if (rows.length === 1 && coverageRatio < 0.55) {
      suppressedTargetKeys.add(targetKey);
    }
  });
  const detailGroups = rawDetailGroups.filter((item) => !suppressedTargetKeys.has(revenueTargetCanonicalKey(company, item)));
  if (!detailGroups.length) return null;
  if (style === "alibaba-commerce-staged") {
    const taxonomyChangedFromPriorQuarter = officialRevenueTaxonomyChangedSincePreviousQuarter(
      company,
      entry,
      "officialRevenueDetailGroups"
    );
    const targetGroupMap = new Map();
    resolvedBusinessGroups.forEach((group, index) => {
      [
        normalizeLabelKey(group.id || group.memberKey || group.name),
        normalizeLabelKey(group.memberKey || ""),
        normalizeLabelKey(group.name || ""),
      ]
        .filter(Boolean)
        .forEach((key) => {
          if (!targetGroupMap.has(key)) {
            targetGroupMap.set(key, { group, index });
          }
        });
    });
    const detailGroupCounts = new Map();
    detailGroups.forEach((item) => {
      const targetKey = normalizeLabelKey(item.targetId || item.targetName || item.target || item.groupName);
      detailGroupCounts.set(targetKey, (detailGroupCounts.get(targetKey) || 0) + 1);
    });
    const detailGroupIndexes = new Map();
    return detailGroups
      .slice()
      .sort((left, right) => {
        const leftTargetKey = normalizeLabelKey(left.targetId || left.targetName || left.target || left.groupName);
        const rightTargetKey = normalizeLabelKey(right.targetId || right.targetName || right.target || right.groupName);
        const targetOrder = (targetGroupMap.get(leftTargetKey)?.index ?? 999) - (targetGroupMap.get(rightTargetKey)?.index ?? 999);
        if (targetOrder !== 0) return targetOrder;
        // The FY27 five-line table has its own official order.
        if (leftTargetKey === "alibabaecommercegroup") return 0;
        const leftOrder = ALIBABA_DETAIL_ORDER[normalizeLabelKey(left.memberKey || left.name)] ?? 99;
        const rightOrder = ALIBABA_DETAIL_ORDER[normalizeLabelKey(right.memberKey || right.name)] ?? 99;
        if (leftOrder !== rightOrder) return leftOrder - rightOrder;
        return safeNumber(right.valueBn) - safeNumber(left.valueBn);
      })
      .map((item) => {
        const targetKey = normalizeLabelKey(item.targetId || item.targetName || item.target || item.groupName);
        const targetInfo = targetGroupMap.get(targetKey);
        const targetGroup = targetInfo?.group || null;
        const targetId = targetGroup?.id || item.targetId || item.targetName || item.target || item.groupName;
        const groupIndex = detailGroupIndexes.get(targetId) || 0;
        const groupCount = detailGroupCounts.get(targetId) || 1;
        detailGroupIndexes.set(targetId, groupIndex + 1);
        const baseColor = targetGroup?.nodeColor || company?.brand?.primary || "#2499D5";
        const color = groupCount <= 1 ? baseColor : mixHex(baseColor, "#FFFFFF", clamp(groupIndex * 0.16, 0, 0.32));
        return {
          id: item.memberKey || item.name,
          name: item.name,
          nameZh: item.nameZh || translateBusinessLabelToZh(item.name),
          displayLines: wrapLines(item.name, 14),
          valueBn: item.valueBn,
          yoyPct: resolvedDisplayAdjustedGrowthPct(company, quarterKey, item.yoyPct, "yoy"),
          qoqPct: taxonomyChangedFromPriorQuarter ? null : resolvedDisplayAdjustedGrowthPct(company, quarterKey, item.qoqPct, "qoq"),
          nodeColor: color,
          flowColor: rgba(color, 0.72),
          labelColor: color,
          valueColor: color,
          supportLines: item.supportLines || null,
          supportLinesZh: item.supportLinesZh || null,
          targetName: targetGroup?.name || item.targetName || item.target || item.groupName,
          targetId,
        };
      });
  }
  if (style === "asml-technology-bridge") {
    return detailGroups
      .slice()
      .sort((left, right) => (ASML_DETAIL_ORDER[left.memberKey] ?? 99) - (ASML_DETAIL_ORDER[right.memberKey] ?? 99))
      .map((item, index) => {
        const color = ASML_DETAIL_PALETTE[index % ASML_DETAIL_PALETTE.length];
        return {
          id: item.memberKey || item.name,
          name: item.name,
          nameZh: item.nameZh || translateBusinessLabelToZh(item.name),
          displayLines: wrapLines(item.name, 14),
          valueBn: item.valueBn,
          yoyPct: resolvedDisplayAdjustedGrowthPct(company, quarterKey, item.yoyPct, "yoy"),
          qoqPct: resolvedDisplayAdjustedGrowthPct(company, quarterKey, item.qoqPct, "qoq"),
          nodeColor: color,
          flowColor: rgba(color, 0.72),
          labelColor: "#55595F",
          valueColor: "#676C75",
          supportLines: item.supportLines || null,
          supportLinesZh: item.supportLinesZh || null,
          targetName: item.targetName || "Net system sales",
          targetId: item.targetId || item.targetName || "Net system sales",
        };
      });
  }

  const targetGroupMap = new Map();
  resolvedBusinessGroups.forEach((group, index) => {
    [
      normalizeLabelKey(group.id || group.memberKey || group.name),
      normalizeLabelKey(group.memberKey || ""),
      normalizeLabelKey(group.name || ""),
    ]
      .filter(Boolean)
      .forEach((key) => {
        if (!targetGroupMap.has(key)) {
          targetGroupMap.set(key, { group, index });
        }
      });
  });
  const detailGroupCounts = new Map();
  detailGroups.forEach((item) => {
    const targetKey = normalizeLabelKey(item.targetId || item.targetName || item.target || item.groupName);
    detailGroupCounts.set(targetKey, (detailGroupCounts.get(targetKey) || 0) + 1);
  });
  const detailGroupIndexes = new Map();
  const sortedDetailGroups = detailGroups.slice().sort((left, right) => {
    const leftTargetKey = normalizeLabelKey(left.targetId || left.targetName || left.target || left.groupName);
    const rightTargetKey = normalizeLabelKey(right.targetId || right.targetName || right.target || right.groupName);
    const targetOrder = (targetGroupMap.get(leftTargetKey)?.index ?? 999) - (targetGroupMap.get(rightTargetKey)?.index ?? 999);
    if (targetOrder !== 0) return targetOrder;
    return safeNumber(right.valueBn) - safeNumber(left.valueBn);
  });

  return sortedDetailGroups.map((item) => {
    const targetKey = normalizeLabelKey(item.targetId || item.targetName || item.target || item.groupName);
    const targetInfo = targetGroupMap.get(targetKey);
    const targetGroup = targetInfo?.group || null;
    const groupIndex = detailGroupIndexes.get(targetKey) || 0;
    const groupCount = detailGroupCounts.get(targetKey) || 1;
    detailGroupIndexes.set(targetKey, groupIndex + 1);
    const baseColor = targetGroup?.nodeColor || company?.brand?.primary || "#2499D5";
    const color = groupCount <= 1 ? baseColor : mixHex(baseColor, "#FFFFFF", clamp(groupIndex * 0.16, 0, 0.32));
    return {
      id: item.memberKey || item.name,
      name: item.name,
      nameZh: item.nameZh || translateBusinessLabelToZh(item.name),
      displayLines: wrapLines(item.name, 14),
      valueBn: item.valueBn,
      yoyPct: resolvedDisplayAdjustedGrowthPct(company, quarterKey, item.yoyPct, "yoy"),
      qoqPct: resolvedDisplayAdjustedGrowthPct(company, quarterKey, officialRowQoqPct(item), "qoq"),
      nodeColor: color,
      flowColor: rgba(color, 0.72),
      labelColor: color,
      valueColor: color,
      supportLines: item.supportLines || null,
      supportLinesZh: item.supportLinesZh || null,
      targetName: targetGroup?.name || item.targetName || item.target || item.groupName,
      targetId: item.targetId || targetGroup?.id || targetGroup?.memberKey || item.targetName || item.target || item.groupName,
    };
  });
}

function shouldDeriveBerkshireHistoricalOperatingBridge(company, entry, quarterKey) {
  if (String(company?.id || "").toLowerCase() !== "berkshire") return false;
  const parsedQuarter = parseQuarterKey(quarterKey);
  if (!parsedQuarter || parsedQuarter.year > 2020) return false;
  if (entry?.grossProfitBn !== null && entry?.grossProfitBn !== undefined && entry?.costOfRevenueBn !== null && entry?.costOfRevenueBn !== undefined) {
    return false;
  }
  return (
    safeNumber(entry?.revenueBn, null) !== null &&
    safeNumber(entry?.operatingExpensesBn, null) !== null &&
    safeNumber(entry?.pretaxIncomeBn, null) !== null
  );
}

function deriveBerkshireHistoricalOperatingBridge(company, entry, quarterKey) {
  if (!shouldDeriveBerkshireHistoricalOperatingBridge(company, entry, quarterKey)) return entry;
  const revenueBn = safeNumber(entry.revenueBn);
  const operatingExpensesBn = safeNumber(entry.operatingExpensesBn);
  const operatingIncomeBn = Number((revenueBn - operatingExpensesBn).toFixed(3));
  const pretaxIncomeBn = safeNumber(entry.pretaxIncomeBn);
  return {
    ...entry,
    costOfRevenueBn: 0,
    grossProfitBn: Number(revenueBn.toFixed(3)),
    operatingIncomeBn,
    nonOperatingBn: Number((pretaxIncomeBn - operatingIncomeBn).toFixed(3)),
    grossMarginPct: 100,
    operatingMarginPct: revenueBn ? Number(((operatingIncomeBn / revenueBn) * 100).toFixed(3)) : null,
    qualityFlags: [...new Set([...(Array.isArray(entry.qualityFlags) ? entry.qualityFlags : []), "derived-berkshire-historical-operating-bridge"])],
  };
}

function buildGenericSnapshot(company, entry, quarterKey) {
  entry = deriveBerkshireHistoricalOperatingBridge(company, entry, quarterKey);
  const companyBrand = resolvedCompanyBrand(company);
  const displayConfig = resolveQuarterDisplayConfig(company, entry, null);
  const revenueYoyPct = resolvedRevenueGrowthPct(company, quarterKey, "yoy");
  const revenueQoqPct = resolvedRevenueGrowthPct(company, quarterKey, "qoq");
  const formatSnapshotBillions = (value, wrapNegative = false) =>
    formatBillionsInCurrency(safeNumber(value) * safeNumber(displayConfig.displayScaleFactor, 1), displayConfig.displayCurrency, wrapNegative);
  const grossProfitBnRaw =
    entry.grossProfitBn !== null && entry.grossProfitBn !== undefined
      ? entry.grossProfitBn
      : entry.revenueBn !== null && entry.costOfRevenueBn !== null
        ? entry.revenueBn - entry.costOfRevenueBn
        : entry.operatingIncomeBn !== null && entry.operatingExpensesBn !== null
          ? entry.operatingIncomeBn + entry.operatingExpensesBn
          : null;
  const grossProfitBn = grossProfitBnRaw !== null && grossProfitBnRaw !== undefined ? grossProfitBnRaw : null;
  const costOfRevenueBnRaw =
    entry.costOfRevenueBn !== null && entry.costOfRevenueBn !== undefined
      ? entry.costOfRevenueBn
      : entry.revenueBn !== null && grossProfitBn !== null
        ? Math.max(entry.revenueBn - grossProfitBn, 0)
        : null;
  const costOfRevenueBn = costOfRevenueBnRaw !== null && costOfRevenueBnRaw !== undefined ? costOfRevenueBnRaw : null;
  const hasRenderableGrossStage = grossProfitBn !== null && costOfRevenueBn !== null;
  const bridgeCoverageMode = hasRenderableGrossStage ? "full" : "revenue-only";
  const sourcePretaxIncomeBn =
    entry.pretaxIncomeBn !== null && entry.pretaxIncomeBn !== undefined
      ? safeNumber(entry.pretaxIncomeBn)
      : entry.netIncomeBn !== null && entry.netIncomeBn !== undefined && entry.taxBn !== null && entry.taxBn !== undefined
        ? safeNumber(entry.netIncomeBn) + safeNumber(entry.taxBn)
        : null;
  const inferredPretaxOperatingBn =
    sourcePretaxIncomeBn !== null && entry.nonOperatingBn !== null && entry.nonOperatingBn !== undefined
      ? sourcePretaxIncomeBn - safeNumber(entry.nonOperatingBn, 0)
      : entry.netIncomeBn !== null && entry.netIncomeBn !== undefined
        ? safeNumber(entry.netIncomeBn) + safeNumber(entry.taxBn, 0) - safeNumber(entry.nonOperatingBn, 0)
        : null;
  const operatingProfitBnBase =
    entry.operatingIncomeBn !== null && entry.operatingIncomeBn !== undefined
      ? entry.operatingIncomeBn
      : inferredPretaxOperatingBn;
  const operatingStageResolution = hasRenderableGrossStage
    ? resolveNormalizedOperatingStage(entry, grossProfitBn, costOfRevenueBn, operatingProfitBnBase)
    : {
        operatingProfitBn: null,
        operatingExpensesBn: null,
        sourceReliable: false,
        reconciled: null,
        source: entry?.operatingExpensesBn ?? null,
        includesCostOfRevenue: false,
      };
  const operatingProfitBn = hasRenderableGrossStage ? operatingStageResolution.operatingProfitBn : null;
  const operatingExpensesBn = hasRenderableGrossStage ? operatingStageResolution.operatingExpensesBn : null;
  const pretaxResolution = hasRenderableGrossStage
    ? resolveNormalizedPretaxIncome(entry, operatingProfitBn)
    : {
        value: sourcePretaxIncomeBn,
        sourceReliable: sourcePretaxIncomeBn !== null && sourcePretaxIncomeBn !== undefined,
        reconciled: sourcePretaxIncomeBn,
      };
  const normalizedPretaxIncomeBn = pretaxResolution.value;
  const nonOperatingResolution = hasRenderableGrossStage
    ? resolveNormalizedNonOperating(entry, operatingProfitBn, normalizedPretaxIncomeBn)
    : {
        value: entry.nonOperatingBn !== null && entry.nonOperatingBn !== undefined ? safeNumber(entry.nonOperatingBn) : null,
        sourceReliable: entry.nonOperatingBn !== null && entry.nonOperatingBn !== undefined,
        reconciled: entry.nonOperatingBn !== null && entry.nonOperatingBn !== undefined ? safeNumber(entry.nonOperatingBn) : null,
        usePretaxResidualLabel: false,
      };
  const inferredNonOperatingBnRaw = hasRenderableGrossStage ? nonOperatingResolution.value : null;
  const bridgeVisibilityEntry = {
    ...entry,
    displayScaleFactor: displayConfig.displayScaleFactor,
  };
  const bridgeMaterialityThresholdBn = financialBridgeMaterialityThreshold(bridgeVisibilityEntry);
  const inferredNonOperatingBn =
    inferredNonOperatingBnRaw !== null &&
    inferredNonOperatingBnRaw !== undefined &&
    isMaterialFinancialBridgeValue(inferredNonOperatingBnRaw, bridgeVisibilityEntry)
      ? Number(safeNumber(inferredNonOperatingBnRaw).toFixed(3))
      : null;
  const grossMarginPct =
    hasRenderableGrossStage && entry.grossMarginPct !== null && entry.grossMarginPct !== undefined
      ? entry.grossMarginPct
      : hasRenderableGrossStage && entry.revenueBn
        ? (safeNumber(grossProfitBn) / entry.revenueBn) * 100
        : null;
  const operatingMarginPct =
    hasRenderableGrossStage && entry.operatingMarginPct !== null && entry.operatingMarginPct !== undefined
      ? entry.operatingMarginPct
      : hasRenderableGrossStage && entry.revenueBn && operatingProfitBn !== null && operatingProfitBn !== undefined
        ? (operatingProfitBn / entry.revenueBn) * 100
        : null;
  const netMarginPct =
    entry.profitMarginPct !== null && entry.profitMarginPct !== undefined
      ? entry.profitMarginPct
      : entry.revenueBn && entry.netIncomeBn !== null && entry.netIncomeBn !== undefined
        ? (safeNumber(entry.netIncomeBn) / entry.revenueBn) * 100
        : null;
  const normalizedEntry = {
    ...entry,
    quarterKey: entry.quarterKey || quarterKey,
    grossProfitBn,
    grossProfitLabel: currentChartLanguage() === "zh" ? entry.grossProfitLabelZh || entry.grossProfitLabel : entry.grossProfitLabel,
    costLabel: currentChartLanguage() === "zh" ? entry.costLabelZh || entry.costLabel : entry.costLabel,
    costOfRevenueBn,
    operatingIncomeBn: operatingProfitBn,
    operatingExpensesBn,
    operatingExpensesSourceReliable: operatingStageResolution.sourceReliable,
    reconciledOperatingExpensesBn: operatingStageResolution.reconciled,
    operatingExpensesIncludesCostOfRevenue: operatingStageResolution.includesCostOfRevenue,
    nonOperatingBn: inferredNonOperatingBn,
    nonOperatingSourceReliable: nonOperatingResolution.sourceReliable,
    reconciledNonOperatingBn: nonOperatingResolution.reconciled,
    usePretaxResidualLabel: nonOperatingResolution.usePretaxResidualLabel,
    grossMarginPct,
    operatingMarginPct,
  };
  const usesFinancialFallback = String(entry.statementSource || "").includes("financial-fallback");
  const financialSourceLabel =
    entry.statementSource === "stockanalysis-financials"
      ? "Stock Analysis financials fallback"
      : usesFinancialFallback
        ? "Official-first financial pipeline"
        : "Official SEC filing financials";
  const financialSubtitle =
    entry.statementSource === "stockanalysis-financials"
      ? "Replica template data scaffold based on Stock Analysis financial statement tables."
      : usesFinancialFallback
        ? "Replica template data scaffold based on official filings with a normalized financial-table fallback for incomplete statement bridges."
      : "Replica template data scaffold based on quarterly financial statement fields.";
  const financialFootnote =
    entry.statementSource === "stockanalysis-financials"
      ? "当前桥图主干来自 Stock Analysis 财务表后备数据源，适用于验证非 SEC 公司扩展接入能力。"
      : usesFinancialFallback
      ? "当前桥图主干采用官方优先的数据流程；若官方主干字段不完整，会安全回退到标准化财务表数据，而不是凭空推断错误桥段。"
      : "模板底稿基于公开季度财务主干字段生成；若部分利润层级未直接披露，会按财报主干关系自动补齐桥图节点。";
  const operatingLossOverflowBn = hasRenderableGrossStage && operatingProfitBn < -0.02 ? Math.abs(operatingProfitBn) : 0;
  const shouldSimplifyOperatingLossPositiveBridge =
    String(company?.id || "").toLowerCase() === "amd" &&
    hasRenderableGrossStage &&
    operatingLossOverflowBn > 0.02 &&
    safeNumber(entry.netIncomeBn) > 0.02 &&
    operatingLossOverflowBn <= Math.max(0.18, safeNumber(entry.revenueBn) * 0.025);
  const displayOperatingExpensesBn =
    !hasRenderableGrossStage
      ? null
      : operatingLossOverflowBn > 0
      ? Math.min(Math.max(safeNumber(operatingExpensesBn), 0), Math.max(safeNumber(grossProfitBn), 0))
      : Math.max(safeNumber(operatingExpensesBn), 0);
  const resolvedFinancialFootnote =
    !hasRenderableGrossStage
      ? `${financialFootnote} 当前季度缺少可稳定还原毛利桥的财务主干字段，因此仅保留营收结构，不再伪造利润桥节点。`
      : shouldSimplifyOperatingLossPositiveBridge
      ? `${financialFootnote} 当前季度实际营业费用为 ${formatSnapshotBillions(operatingExpensesBn)}，营业亏损仅 ${formatSnapshotBillions(
          operatingLossOverflowBn
        )}；为避免小额亏损与税项收益交叉，桥图将其并入净利调整口径展示。`
      : operatingLossOverflowBn > 0
      ? `${financialFootnote} 当前季度实际营业费用为 ${formatSnapshotBillions(operatingExpensesBn)}；其中 ${formatSnapshotBillions(displayOperatingExpensesBn)} 由毛利覆盖，超出的 ${formatSnapshotBillions(operatingLossOverflowBn)} 会在净利桥中单列为营业亏损。`
      : financialFootnote;
  const explicitPositiveAdjustments = Array.isArray(entry.positiveAdjustments)
    ? entry.positiveAdjustments
        .filter((item) => isRenderableFinancialBridgeItem(item, bridgeVisibilityEntry))
        .map((item) => ({
          ...item,
          color: item?.color || "#16A34A",
        }))
    : null;
  const explicitBelowOperatingItems = Array.isArray(entry.belowOperatingItems)
    ? entry.belowOperatingItems
        .filter((item) => isRenderableFinancialBridgeItem(item, bridgeVisibilityEntry))
        .map((item) => ({
          ...item,
          color: item?.color || "#D92D20",
        }))
    : null;
  const hasExplicitNetBridge = explicitPositiveAdjustments !== null || explicitBelowOperatingItems !== null;
  const positiveAdjustments = explicitPositiveAdjustments || [];
  const belowOperatingItems = explicitBelowOperatingItems || [];
  if (hasRenderableGrossStage && operatingLossOverflowBn > 0.05 && !shouldSimplifyOperatingLossPositiveBridge) {
    belowOperatingItems.push({
      name: "Operating loss overflow",
      nameZh: "超出毛利的营业费用",
      valueBn: Math.abs(operatingLossOverflowBn),
      color: "#D92D20",
    });
  }
  const taxBn = entry.taxBn !== null && entry.taxBn !== undefined ? safeNumber(entry.taxBn) : null;
  const hasMaterialNonOperating =
    inferredNonOperatingBn !== null &&
    inferredNonOperatingBn !== undefined &&
    isMaterialFinancialBridgeValue(inferredNonOperatingBn, bridgeVisibilityEntry);
  const hasRenderableTax = isRenderableCoreTaxValue(taxBn);
  const netTaxWithNonOperating =
    hasRenderableGrossStage &&
    hasMaterialNonOperating &&
    hasRenderableTax &&
    String(company?.id || "").toLowerCase() === "jd";
  if (hasExplicitNetBridge) {
    // The source provides a complete, named operating-profit-to-net-profit bridge.
    // Preserve those official classifications instead of replacing them with an
    // inferred aggregate non-operating line.
  } else if (netTaxWithNonOperating) {
    const netNonOperatingAfterTaxBn = safeNumber(inferredNonOperatingBn) - taxBn;
    if (isMaterialFinancialBridgeValue(netNonOperatingAfterTaxBn, bridgeVisibilityEntry)) {
      const netPositiveLabel = normalizedEntry.usePretaxResidualLabel
        ? {
            name: "Net other pretax gain",
            nameZh: "税后其他税前收益",
          }
        : {
            name: "Net non-operating gain",
            nameZh: "税后营业外收益",
          };
      const netNegativeLabel = normalizedEntry.usePretaxResidualLabel
        ? {
            name: "Net other pretax expense",
            nameZh: "税后其他税前费用",
          }
        : {
            name: "Net non-operating expense",
            nameZh: "税后营业外费用",
          };
      if (netNonOperatingAfterTaxBn > 0) {
        positiveAdjustments.push({
          name: netPositiveLabel.name,
          nameZh: netPositiveLabel.nameZh,
          valueBn: Math.abs(netNonOperatingAfterTaxBn),
          color: "#16A34A",
        });
      } else {
        belowOperatingItems.push({
          name: netNegativeLabel.name,
          nameZh: netNegativeLabel.nameZh,
          valueBn: Math.abs(netNonOperatingAfterTaxBn),
          color: "#D92D20",
        });
      }
    }
  } else if (hasRenderableGrossStage && inferredNonOperatingBn) {
    const residualPositiveLabel = {
      name: "Other pretax gain",
      nameZh: "其他税前收益",
    };
    const residualNegativeLabel = {
      name: "Other pretax expense",
      nameZh: "其他税前费用",
    };
    const standardPositiveLabel = {
      name: "Non-operating gain",
      nameZh: "营业外收益",
    };
    const standardNegativeLabel = {
      name: "Non-operating",
      nameZh: "营业外费用",
    };
    const positiveLabel = normalizedEntry.usePretaxResidualLabel ? residualPositiveLabel : standardPositiveLabel;
    const negativeLabel = normalizedEntry.usePretaxResidualLabel ? residualNegativeLabel : standardNegativeLabel;
    if (inferredNonOperatingBn > 0 && isMaterialFinancialBridgeValue(inferredNonOperatingBn, bridgeVisibilityEntry)) {
      positiveAdjustments.push({
        name: positiveLabel.name,
        nameZh: positiveLabel.nameZh,
        valueBn: Math.abs(inferredNonOperatingBn),
        color: "#16A34A",
      });
    } else if (inferredNonOperatingBn < 0 && isMaterialFinancialBridgeValue(inferredNonOperatingBn, bridgeVisibilityEntry)) {
      belowOperatingItems.push({
        name: negativeLabel.name,
        nameZh: negativeLabel.nameZh,
        valueBn: Math.abs(inferredNonOperatingBn),
        color: "#D92D20",
      });
    }
  }
  if (
    !hasExplicitNetBridge &&
    !netTaxWithNonOperating &&
    hasRenderableGrossStage &&
    taxBn > 0 &&
    hasRenderableTax
  ) {
    belowOperatingItems.push({
      name: "Tax",
      nameZh: "税项",
      valueBn: Math.abs(taxBn),
      color: "#D92D20",
      ...coreTaxDisplayOptions(taxBn, bridgeVisibilityEntry, false),
    });
  } else if (
    !hasExplicitNetBridge &&
    !netTaxWithNonOperating &&
    hasRenderableGrossStage &&
    taxBn < 0 &&
    hasRenderableTax
  ) {
    positiveAdjustments.push({
      name: "Tax benefit",
      nameZh: "税项收益",
      valueBn: Math.abs(taxBn),
      color: "#16A34A",
      ...coreTaxDisplayOptions(taxBn, bridgeVisibilityEntry, true),
    });
  }
  const explicitPositiveBridgeBn = positiveAdjustments.reduce((sum, item) => sum + Math.max(safeNumber(item?.valueBn), 0), 0);
  const explicitNegativeBridgeBn = belowOperatingItems.reduce((sum, item) => sum + Math.max(safeNumber(item?.valueBn), 0), 0);
  const operatingBridgeBaseBn = operatingLossOverflowBn > 0 ? 0 : safeNumber(operatingProfitBn);
  const accountedNetBridgeBn = operatingBridgeBaseBn + explicitPositiveBridgeBn - explicitNegativeBridgeBn;
  const targetNetBridgeBn = safeNumber(entry.netIncomeBn, null);
  const netBridgeResidualBn =
    targetNetBridgeBn !== null && targetNetBridgeBn !== undefined ? Number((targetNetBridgeBn - accountedNetBridgeBn).toFixed(3)) : null;
  const requiresNetLossFlowConservation =
    targetNetBridgeBn !== null && targetNetBridgeBn !== undefined && targetNetBridgeBn < -0.02;
  const netBridgeResidualTolerance =
    targetNetBridgeBn !== null && targetNetBridgeBn !== undefined
      ? requiresNetLossFlowConservation
        ? Math.max(0.0005, Math.abs(targetNetBridgeBn) * 0.002)
        : Math.max(bridgeMaterialityThresholdBn, Math.abs(targetNetBridgeBn) * 0.005)
      : 0;
  if (
    hasRenderableGrossStage &&
    netBridgeResidualBn !== null &&
    Math.abs(netBridgeResidualBn) > netBridgeResidualTolerance &&
    (requiresNetLossFlowConservation || isMaterialFinancialBridgeValue(netBridgeResidualBn, bridgeVisibilityEntry))
  ) {
    if (netBridgeResidualBn > 0) {
      positiveAdjustments.push({
        name: "Other net gain",
        nameZh: "其他净收益",
        valueBn: Math.abs(netBridgeResidualBn),
        color: "#16A34A",
        preserveForFlowConservation: requiresNetLossFlowConservation,
        valueFormat: requiresNetLossFlowConservation ? "positive-plus-precise" : "positive-plus",
      });
    } else {
      belowOperatingItems.push({
        name: "Other net expense",
        nameZh: "其他净费用",
        valueBn: Math.abs(netBridgeResidualBn),
        color: "#D92D20",
        preserveForFlowConservation: requiresNetLossFlowConservation,
        valueFormat: requiresNetLossFlowConservation ? "negative-parentheses-precise" : "negative-parentheses",
      });
    }
  }
  if (shouldSimplifyOperatingLossPositiveBridge && positiveAdjustments.length > 1) {
    const collapsedPositiveBridgeBn =
      targetNetBridgeBn !== null && targetNetBridgeBn !== undefined && targetNetBridgeBn > 0
        ? safeNumber(targetNetBridgeBn)
        : positiveAdjustments.reduce((sum, item) => sum + Math.max(safeNumber(item?.valueBn), 0), 0);
    positiveAdjustments.splice(0, positiveAdjustments.length, {
      name: "Tax and other net benefits",
      nameZh: "税项及其他净收益",
      valueBn: Number(collapsedPositiveBridgeBn.toFixed(3)),
      color: "#16A34A",
      valueFormat: "plain",
    });
  }
  const defaultSankeyLayout = shouldSimplifyOperatingLossPositiveBridge
    ? {
        forcePositiveAbove: true,
        positiveBranchRunwayX: 250,
        positivePreferredRunwayX: 230,
        positiveNodeMinOffsetFromNetX: 210,
        positiveNodeMinOffsetFromOpX: 52,
        positiveAestheticNudgeStrength: 0,
        positiveForceTopY: 235,
        positiveAboveCorridorTopGapY: 0,
        positiveAboveHardCorridorTopGapY: -16,
        positiveAboveHardCorridorBottomGapY: 2,
      }
    : positiveAdjustments.length
      ? {
          forcePositiveAbove: true,
        }
      : {};
  const entrySankeyLayout =
    entry?.sankeyLayout && typeof entry.sankeyLayout === "object" && !Array.isArray(entry.sankeyLayout)
      ? entry.sankeyLayout
      : {};
  const resolvedSankeyLayout = {
    ...defaultSankeyLayout,
    ...entrySankeyLayout,
  };
  return {
    mode: "template-base",
    modeLabel: "高精复刻版",
    sourceLabel: financialSourceLabel,
    coverageLabel: "结构原型 + 高精模板",
    title: `${company.nameEn} ${compactFiscalLabel(entry.fiscalLabel) || entry.fiscalLabel || quarterKey} Income Statement`,
    subtitle: financialSubtitle,
    quarterSummary: compactFiscalLabel(entry.fiscalLabel) || quarterKey,
    periodEndLabel: formatPeriodEndLabel(entry.periodEnd) || entry.periodEnd || "",
    companyLogoKey: company.id,
    companyName: company.nameEn,
    companyDisplayName: companyDisplay(company),
    ticker: company.ticker,
    quarterKey,
    fiscalLabel: entry.fiscalLabel || quarterKey,
    displayCurrency: displayConfig.displayCurrency,
    sourceCurrency: displayConfig.sourceCurrency,
    displayScaleFactor: displayConfig.displayScaleFactor,
    usesFxConversion: displayConfig.usesFxConversion,
    bridgeCoverageMode,
    layout: Object.keys(resolvedSankeyLayout).length ? resolvedSankeyLayout : undefined,
    businessGroups: [
      {
        name: "Reported revenue",
        displayLines: [company.nameEn],
        lockupKey: company.id,
        valueBn: entry.revenueBn,
        yoyPct: revenueYoyPct,
        qoqPct: revenueQoqPct,
        operatingMarginPct,
        nodeColor: companyBrand.primary,
        flowColor: rgba(companyBrand.primary, 0.55),
      },
    ],
    revenueBn: entry.revenueBn,
    revenueYoyPct,
    revenueQoqPct,
    grossProfitBn,
    grossProfitLabel: normalizedEntry.grossProfitLabel,
    costLabel: normalizedEntry.costLabel,
    grossMarginPct,
    grossMarginYoyDeltaPp: entry.grossMarginYoyDeltaPp,
    costOfRevenueBn,
    operatingProfitBn,
    nonOperatingBn: inferredNonOperatingBn,
    operatingMarginPct,
    operatingMarginYoyDeltaPp: entry.operatingMarginYoyDeltaPp,
    operatingExpensesBn,
    displayOperatingExpensesBn,
    operatingLossOverflowBn,
    taxBn,
    netProfitBn: entry.netIncomeBn,
    pretaxIncomeBn: normalizedPretaxIncomeBn,
    netMarginPct,
    netMarginYoyDeltaPp: entry.profitMarginYoyDeltaPp,
    opexBreakdown: hasRenderableGrossStage
      ? resolveOperatingExpenseBreakdown(null, company, {
          ...normalizedEntry,
          operatingExpensesBn: displayOperatingExpensesBn,
        })
      : [],
    operatingExpensesLabel:
      currentChartLanguage() === "zh"
        ? entry.operatingExpensesLabelZh || entry.operatingExpensesLabel
        : entry.operatingExpensesLabel,
    positiveAdjustments,
    belowOperatingItems,
    footnote: resolvedFinancialFootnote,
  };
}

function buildHistoryHarmonizedBusinessGroups(company, quarterKey) {
  if (!company || !quarterKey) return null;
  const maxQuarters = Math.max((Array.isArray(company?.quarters) ? company.quarters.length : 0) + 8, 40);
  const history = buildRevenueSegmentBarHistory(company, quarterKey, maxQuarters, { includeAllQuarters: true });
  const quarter = history?.quarters?.find((item) => item.quarterKey === quarterKey);
  const rawRows = Array.isArray(quarter?.sourceSegmentRows) ? quarter.sourceSegmentRows : [];
  const candidateRows = rawRows.filter((item) => item?.key !== "reportedrevenue" && safeNumber(item?.valueBn) > 0.02);
  if (candidateRows.length < 2) return null;
  const compactMode = candidateRows.length >= 5;
  return candidateRows.map((item, index) => {
    const key = canonicalBarSegmentKey(company?.id, item?.key || item?.id || item?.name, item?.name || "");
    const canonicalMeta = canonicalBarSegmentMeta(company?.id, key, item?.name || "Segment", item?.nameZh || "");
    const isTsmcHistory = String(company?.id || "").toLowerCase() === "tsmc";
    const tsmcColorKey = canonicalBarSegmentKey("tsmc", key, canonicalMeta.name || item?.name || "");
    const fallbackStableColor = stableBarColorMap(company?.id, candidateRows.map((row) => row.key || row.id || row.name))[key];
    const color = isTsmcHistory
      ? TSMC_HISTORY_SANKEY_COLOR_BY_SEGMENT[tsmcColorKey] ||
        TSMC_HISTORY_SANKEY_COLOR_BY_SEGMENT[key] ||
        UNIVERSAL_REVENUE_SEGMENT_PALETTE[index % UNIVERSAL_REVENUE_SEGMENT_PALETTE.length]
      : history?.colorBySegment?.[key] || fallbackStableColor;
    return {
      id: key,
      memberKey: key,
      name: canonicalMeta.name || item?.name || "Segment",
      nameZh: canonicalMeta.nameZh || item?.nameZh || translateBusinessLabelToZh(item?.name || "Segment"),
      displayLines: wrapLines(canonicalMeta.name || item?.name || "Segment", compactMode ? 14 : 16),
      valueBn: safeNumber(item?.valueBn),
      yoyPct: null,
      qoqPct: null,
      mixPct: null,
      operatingMarginPct: null,
      nodeColor: color,
      flowColor: rgba(color, compactMode ? 0.5 : 0.58),
      labelColor: "#55595F",
      valueColor: "#676C75",
      compactLabel: compactMode,
      sourceUrl: null,
      filingDate: quarter?.entry?.statementFilingDate || null,
      periodEnd: quarter?.entry?.periodEnd || null,
    };
  });
}

function officialRevenueTaxonomyChangeNote(company, entry) {
  if (String(company?.id || "").toLowerCase() !== "alibaba") return "";
  if (!officialRevenueTaxonomyChangedSincePreviousQuarter(company, entry)) return "";
  return currentChartLanguage() === "zh"
    ? "本季度官方调整了分部报告口径；左侧保留当期官方结构，跨口径环比不展示。"
    : "Alibaba changed its official segment reporting taxonomy this quarter; the chart preserves the current official structure and suppresses non-comparable quarter-over-quarter segment growth.";
}

function appendFootnoteOnce(baseText, extraText) {
  const base = String(baseText || "").trim();
  const extra = String(extraText || "").trim();
  if (!extra || base.includes(extra)) return base;
  return `${base}${base ? " " : ""}${extra}`;
}

function buildReplicaTemplateSnapshot(company, entry, quarterKey) {
  const companyBrand = resolvedCompanyBrand(company);
  const snapshot = buildGenericSnapshot(company, entry, quarterKey);
  const officialBusinessGroups = buildOfficialBusinessGroups(company, entry);
  const officialDetailGroups = buildOfficialDetailGroups(company, entry, officialBusinessGroups);
  const taxonomyChangeNote = officialBusinessGroups ? officialRevenueTaxonomyChangeNote(company, entry) : "";
  const historyHarmonizedBusinessGroups = !officialBusinessGroups ? buildHistoryHarmonizedBusinessGroups(company, quarterKey) : null;
  const resolvedBusinessGroups = officialBusinessGroups || historyHarmonizedBusinessGroups;
  const fallbackSourceLabel = entry.statementSource === "stockanalysis-financials" ? "Stock Analysis financials fallback" : "Replica-style auto template";
  const fallbackSubtitle =
    entry.statementSource === "stockanalysis-financials"
      ? "Replica-style layout auto-generated from Stock Analysis financial statement tables."
      : "Replica-style layout auto-generated from quarterly statement data.";
  const fallbackFootnote =
    entry.statementSource === "stockanalysis-financials"
      ? "统一模板会复用模板集的版式语言，并以 Stock Analysis 财务表后备数据生成非 SEC 公司的利润桥。"
      : "统一模板会复用模板集的版式语言，并按当前公司的真实季度财务数据自动排版。";
  const baseStructureFootnote = officialBusinessGroups
    ? "统一模板会复用模板集的版式语言，并优先使用官方财报披露的营收结构数据自动排版。"
    : historyHarmonizedBusinessGroups
      ? `${fallbackFootnote} 左侧营收分类采用本期披露数据，与历史图使用相同的归类规则。`
      : fallbackFootnote;
  const structureFootnote = appendFootnoteOnce(baseStructureFootnote, taxonomyChangeNote);
  return {
    ...snapshot,
    businessGroups: resolvedBusinessGroups || snapshot.businessGroups.map((item) => ({
      ...item,
      displayLines: item.displayLines?.length ? item.displayLines : wrapLines(company.nameEn, 14),
      flowColor: item.flowColor || rgba(companyBrand.primary, 0.28),
    })),
    leftDetailGroups: officialDetailGroups || null,
    officialRevenueStyle: inferredOfficialRevenueStyle(company, entry, officialBusinessGroups || historyHarmonizedBusinessGroups || entry.officialRevenueSegments || []) || null,
    displayCurrency: snapshot.displayCurrency,
    sourceCurrency: snapshot.sourceCurrency,
    displayScaleFactor: snapshot.displayScaleFactor || 1,
    usesFxConversion: snapshot.usesFxConversion,
    compactSourceLabels: entry.officialRevenueStyle === "netflix-regional-revenue" ? true : snapshot.compactSourceLabels,
    mode: "replica-template",
    modeLabel: "高精复刻版",
    sourceLabel: officialBusinessGroups ? "Official filings segment data" : historyHarmonizedBusinessGroups ? "History-harmonized revenue structure" : fallbackSourceLabel,
    coverageLabel: "结构原型 + 高精模板",
    subtitle: officialBusinessGroups
      ? "Replica-style layout auto-generated from quarterly statement data and official filing segment disclosures."
      : historyHarmonizedBusinessGroups
        ? "Replica-style layout auto-generated from quarterly statement data and history-harmonized segment taxonomy."
      : fallbackSubtitle,
    footnote: snapshot.bridgeCoverageMode === "revenue-only" ? `${snapshot.footnote} ${structureFootnote}` : structureFootnote,
  };
}

function mergeOfficialRevenueStructureIntoSnapshot(snapshot, company, entry) {
  if (!entry) return snapshot;
  const officialBusinessGroups = buildOfficialBusinessGroups(company, entry);
  const officialDetailGroups = buildOfficialDetailGroups(company, entry, officialBusinessGroups);
  const structureKey = rows => [...new Set((rows || []).map(row => revenueRowCanonicalKey(company, row)))].sort().join("|");
  const obsoletePresetLayout = !!entry.officialRevenueRestatement && snapshot.mode === "pixel-replica" &&
    !!officialBusinessGroups?.length && !!snapshot.businessGroups?.length &&
    structureKey(snapshot.businessGroups) !== structureKey(officialBusinessGroups);
  const taxonomyChangeNote = officialBusinessGroups ? officialRevenueTaxonomyChangeNote(company, entry) : "";
  const historyHarmonizedBusinessGroups = !officialBusinessGroups ? buildHistoryHarmonizedBusinessGroups(company, snapshot?.quarterKey || entryQuarterKey(company, entry)) : null;
  if (!officialBusinessGroups && !officialDetailGroups && !historyHarmonizedBusinessGroups) return snapshot;
  return {
    ...snapshot,
    // A restatement can replace the topology that a calibrated preset was
    // drawn for. Reuse its financial content, then let the current prototype
    // rebuild geometry instead of pinning stages to obsolete coordinates.
    layout: obsoletePresetLayout ? { ...(entry.sankeyLayout || {}) } : snapshot.layout,
    layoutRebuiltForRevenueRestatement: obsoletePresetLayout,
    businessGroups: officialBusinessGroups || historyHarmonizedBusinessGroups || snapshot.businessGroups,
    leftDetailGroups: officialDetailGroups || snapshot.leftDetailGroups || null,
    officialRevenueStyle:
      inferredOfficialRevenueStyle(company, entry, officialBusinessGroups || historyHarmonizedBusinessGroups || entry.officialRevenueSegments || []) ||
      snapshot.officialRevenueStyle ||
      null,
    displayCurrency: snapshot.displayCurrency,
    sourceCurrency: snapshot.sourceCurrency,
    displayScaleFactor: snapshot.displayScaleFactor || 1,
    usesFxConversion: snapshot.usesFxConversion,
    sourceLabel: officialBusinessGroups ? "Official filings segment data" : "History-harmonized revenue structure",
    coverageLabel: "结构原型 + 高精模板",
    footnote: appendFootnoteOnce(snapshot.bridgeCoverageMode === "revenue-only"
      ? officialBusinessGroups
        ? `${snapshot.footnote} 该季度左侧营收结构直接取自官方财报分部披露。`
        : snapshot.footnote?.includes("左侧营收分类采用本期披露数据")
          ? snapshot.footnote
          : `${snapshot.footnote} 左侧营收分类采用本期披露数据，与历史图使用相同的归类规则。`
      : officialBusinessGroups || snapshot.footnote?.includes("左侧营收分类采用本期披露数据")
        ? snapshot.footnote
        : `${snapshot.footnote} 左侧营收分类采用本期披露数据，与历史图使用相同的归类规则。`, taxonomyChangeNote),
  };
}

function resolveSankeyFinancialEntry(entry) {
  const restatement = entry?.officialRevenueRestatement;
  if (!restatement) return entry;
  // Apply only the revenue presentation. Keep the original statement and bar
  // histories intact so the reported view remains available.
  return {
    ...entry,
    officialRevenueSegments: restatement.officialRevenueSegments,
    officialRevenueDetailGroups: restatement.officialRevenueDetailGroups,
    officialRevenueStyle: restatement.officialRevenueStyle,
  };
}

function chartPublicationIssue(company, quarterKey) {
  const entry = company?.financials?.[quarterKey];
  if (!entry) return null;
  // Legacy historical snapshots are revalidated by the server export path;
  // every newly built quarter carries a contract, including latest-only data.
  const latest = company.quarters?.at(-1) ?? Object.keys(company.financials ?? {}).sort().at(-1);
  if (!entry.chartQuality && !entry.automaticEarnings && quarterKey !== latest) return null;
  const message = currentChartLanguage() === "en"
    ? "Revenue classifications are incomplete or inconsistent. Please choose another reporting period."
    : "本期营收分类尚未齐全或金额不一致，请先查看其他报告期或营收趋势。";
  if (entry.chartQuality?.status === "pending" || entry.chartQuality?.quarter && entry.chartQuality.quarter !== quarterKey) return message;
  if ((entry.chartQuality?.requiredMarginComparisons ?? []).some(field => !Number.isFinite(entry[field]))) {
    return currentChartLanguage() === "en" ? "Margin comparisons are incomplete." : "利润率同比数据不完整。";
  }
  if (!Number.isFinite(entry.revenueBn) || !Number.isFinite(entry.netIncomeBn)) return message;
  if (['costOfRevenueBn','grossProfitBn','operatingExpensesBn','operatingIncomeBn','nonOperatingBn','pretaxIncomeBn','taxBn','sgnaBn','rndBn','otherOpexBn']
    .some(field => entry[field] != null && !Number.isFinite(entry[field]))) return message;
  if (entry.calendarQuarter && entry.calendarQuarter !== quarterKey) return message;
  if (entry.periodEnd && entry.statementFilingDate && entry.periodEnd > entry.statementFilingDate) return message;
  const fields = ['officialRevenueSegments','officialRevenueDetailGroups','officialCostBreakdown','officialOpexBreakdown'];
  for (const field of fields) {
    const rows = entry[field] ?? [];
    if (!Array.isArray(rows)) return message;
    for (const row of rows) {
      if (!row || !Number.isFinite(row.valueBn) || row.syntheticInterpolated || row.inferredFromQuarter) return message;
      if (entry.automaticEarnings && (!row.sourceUrl || entry.periodEnd && (row.filingDate ?? '') < entry.periodEnd
        && !(row.filingDate == null && row.sourceUrl === entry.statementSourceUrl))) return message;
    }
  }
  const segments = entry.officialRevenueSegments ?? [];
  if (!segments.length) return message;
  const total = rows => rows.reduce((sum,row) => sum + row.valueBn, 0);
  const matches = (amount,expected) => Number.isFinite(expected) && Math.abs(amount-expected) <= Math.max(Math.min(.02,.01*Math.abs(expected)),.005*Math.abs(expected));
  let adjustment = entry.officialRevenueStyle === 'visa-revenue-components' ? entry.clientIncentivesBn ?? 0 : 0;
  if ((['alibaba-commerce-staged','samsung-business-unit-bridge'].includes(entry.officialRevenueStyle) || entry.officialRevenueReconciliation?.kind === 'reported-basis-reconciliation') && entry.officialRevenueReconciliation) {
    const bridge = entry.officialRevenueReconciliation;
    if (!bridge || !Number.isFinite(bridge.valueBn) || bridge.valueBn > 0 || !bridge.sourceUrl) return message;
    adjustment = -bridge.valueBn;
  }
  if (!matches(total(segments), entry.revenueBn + adjustment)) return message;
  const normalize = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g,'').replaceAll('and','');
  const identity = row => normalize(row.memberKey || row.name);
  const keys = new Set(segments.map(identity));
  if (keys.size !== segments.length || keys.has('')) return message;
  for (const key of entry.chartQuality?.requiredSegmentKeys ?? []) if (!keys.has(key)) return message;
  const parents = new Map(segments.flatMap(row => [[normalize(row.name),row],[normalize(row.memberKey),row]]));
  const groups = new Map();
  for (const row of entry.officialRevenueDetailGroups ?? []) {
    const parent = normalize(row.targetName || row.targetId);
    if (!parent || !parents.has(parent)) return message;
    groups.set(parent,[...(groups.get(parent) ?? []),row]);
  }
  for (const parent of entry.chartQuality?.requiredDetailParents ?? []) {
    if ((groups.get(parent)?.length ?? 0) < 2) return message;
  }
  for (const [parent,members] of Object.entries(entry.chartQuality?.requiredDetailMembers ?? {})) {
    const current = new Set((groups.get(parent) ?? []).map(identity));
    for (const member of members) if (!current.has(member)) return message;
  }
  for (const [parent,rows] of groups) if (!matches(total(rows),parents.get(parent).valueBn)) return message;
  return null;
}

function buildSnapshot(company, quarterKey) {
  const entry = resolveSankeyFinancialEntry(company.financials?.[quarterKey]);
  const snapshot = buildSnapshotFromEntry(company, quarterKey, entry);
  const restatement = entry?.officialRevenueRestatement;
  if (!snapshot || !restatement) return snapshot;
  const note = currentChartLanguage() === "en" ? restatement.basisNoteEn : restatement.basisNoteZh;
  return { ...snapshot, revenueBasis: "official-recast", revenueRestatementSourceUrl: restatement.sourceUrl,
    revenueRestatementNote: note, footnote: appendFootnoteOnce(snapshot.footnote, note) };
}

function buildSnapshotFromEntry(company, quarterKey, entry) {
  const preset = company.statementPresets?.[quarterKey];
  const resolvedRevenueYoyPct = resolvedRevenueGrowthPct(company, quarterKey, "yoy");
  const resolvedRevenueQoqPct = resolvedRevenueGrowthPct(company, quarterKey, "qoq");
  if (!entry && !preset) return null;
  if (preset) {
    return applyTemplateTokensToSnapshot(
      applyPrototypeLanguage(
        mergeOfficialRevenueStructureIntoSnapshot(
          {
            ...preset,
            mode: "pixel-replica",
            modeLabel: "高精复刻版",
            sourceLabel: "Calibrated prototype + quarterly statement",
            coverageLabel: "结构原型 + 高精模板",
            companyName: company.nameEn,
            companyDisplayName: companyDisplay(company),
            ticker: company.ticker,
            quarterKey,
            fiscalLabel: entry?.fiscalLabel || preset.quarterSummary || quarterKey,
            revenueYoyPct: resolvedRevenueYoyPct ?? preset.revenueYoyPct ?? entry?.revenueYoyPct ?? null,
            revenueQoqPct: resolvedRevenueQoqPct ?? preset.revenueQoqPct ?? entry?.revenueQoqPct ?? null,
          },
          company,
          entry
        ),
        company,
        entry
      ),
      company
    );
  }
  if (entry) {
    return applyTemplateTokensToSnapshot(applyPrototypeLanguage(buildReplicaTemplateSnapshot(company, entry, quarterKey), company, entry), company);
  }
  return null;
}

function entryHasSuspiciousOperatingStageMismatch(primaryEntry, fallbackEntry = null) {
  if (!fallbackEntry) return false;
  const compareWithinTolerance = (leftValue, rightValue, baseTolerance = 0.12, relativeFactor = 0.012) => {
    if (leftValue === null || leftValue === undefined || rightValue === null || rightValue === undefined) return true;
    const left = safeNumber(leftValue);
    const right = safeNumber(rightValue);
    return Math.abs(left - right) <= Math.max(baseTolerance, Math.max(Math.abs(left), Math.abs(right)) * relativeFactor);
  };
  const revenueAligned = compareWithinTolerance(primaryEntry?.revenueBn, fallbackEntry?.revenueBn, 0.12, 0.006);
  const grossAligned = compareWithinTolerance(primaryEntry?.grossProfitBn, fallbackEntry?.grossProfitBn, 0.12, 0.008);
  const pretaxAligned = compareWithinTolerance(primaryEntry?.pretaxIncomeBn, fallbackEntry?.pretaxIncomeBn, 0.18, 0.012);
  const taxAligned = compareWithinTolerance(primaryEntry?.taxBn, fallbackEntry?.taxBn, 0.18, 0.02);
  const netAligned = compareWithinTolerance(primaryEntry?.netIncomeBn, fallbackEntry?.netIncomeBn, 0.18, 0.012);
  if (!(revenueAligned && grossAligned && pretaxAligned && taxAligned && netAligned)) {
    return false;
  }
  const fallbackGrossProfitBn = safeNumber(fallbackEntry?.grossProfitBn, null);
  const fallbackOperatingExpensesBn = safeNumber(fallbackEntry?.operatingExpensesBn, null);
  const fallbackOperatingIncomeBn = safeNumber(fallbackEntry?.operatingIncomeBn, null);
  if (
    fallbackGrossProfitBn === null ||
    fallbackOperatingExpensesBn === null ||
    fallbackOperatingIncomeBn === null
  ) {
    return false;
  }
  const fallbackExpectedOperatingExpensesBn = Math.max(fallbackGrossProfitBn - fallbackOperatingIncomeBn, 0);
  const fallbackBridgeSane =
    Math.abs(fallbackOperatingExpensesBn - fallbackExpectedOperatingExpensesBn) <=
    Math.max(0.35, fallbackGrossProfitBn * 0.03);
  if (!fallbackBridgeSane) {
    return false;
  }
  const primaryOperatingExpensesBn = safeNumber(primaryEntry?.operatingExpensesBn, null);
  const primaryOperatingIncomeBn = safeNumber(primaryEntry?.operatingIncomeBn, null);
  const primaryNonOperatingBn = safeNumber(primaryEntry?.nonOperatingBn, null);
  const fallbackNonOperatingBn = safeNumber(fallbackEntry?.nonOperatingBn, null);
  const operatingExpensesGap =
    primaryOperatingExpensesBn === null
      ? 0
      : Math.abs(primaryOperatingExpensesBn - fallbackOperatingExpensesBn);
  const operatingIncomeGap =
    primaryOperatingIncomeBn === null
      ? 0
      : Math.abs(primaryOperatingIncomeBn - fallbackOperatingIncomeBn);
  const nonOperatingGap =
    primaryNonOperatingBn === null || fallbackNonOperatingBn === null
      ? 0
      : Math.abs(primaryNonOperatingBn - fallbackNonOperatingBn);
  const operatingExpensesMismatch =
    primaryOperatingExpensesBn !== null &&
    operatingExpensesGap > Math.max(1.2, Math.abs(fallbackOperatingExpensesBn) * 0.24);
  const operatingIncomeMismatch =
    primaryOperatingIncomeBn !== null &&
    operatingIncomeGap > Math.max(1.2, Math.abs(fallbackOperatingIncomeBn) * 0.24 + 0.4);
  const nonOperatingMismatch =
    primaryNonOperatingBn !== null &&
    fallbackNonOperatingBn !== null &&
    nonOperatingGap > Math.max(1.2, Math.abs(fallbackNonOperatingBn) * 0.4 + 0.4);
  return operatingExpensesMismatch || operatingIncomeMismatch || nonOperatingMismatch;
}

function mergeFinancialEntryFallback(primaryEntry, fallbackEntry) {
  if (!primaryEntry) return fallbackEntry ? { ...fallbackEntry } : primaryEntry;
  if (!fallbackEntry) return primaryEntry;
  const mergedEntry = { ...fallbackEntry, ...primaryEntry };
  Object.entries(fallbackEntry).forEach(([key, value]) => {
    const primaryValue = primaryEntry[key];
    if ((primaryValue === null || primaryValue === undefined || Number.isNaN(primaryValue)) && value !== null && value !== undefined) {
      mergedEntry[key] = value;
    }
  });
  const primaryMissingGrossStage =
    (primaryEntry.costOfRevenueBn === null || primaryEntry.costOfRevenueBn === undefined) &&
    (primaryEntry.grossProfitBn === null || primaryEntry.grossProfitBn === undefined);
  const fallbackHasCompleteBridge =
    fallbackEntry.revenueBn !== null &&
    fallbackEntry.revenueBn !== undefined &&
    fallbackEntry.costOfRevenueBn !== null &&
    fallbackEntry.costOfRevenueBn !== undefined &&
    fallbackEntry.grossProfitBn !== null &&
    fallbackEntry.grossProfitBn !== undefined;
  const primaryRevenueBn = safeNumber(primaryEntry.revenueBn, null);
  const primaryOpexBn = safeNumber(primaryEntry.operatingExpensesBn, null);
  const officialSegmentTotalBn = Array.isArray(primaryEntry.officialRevenueSegments)
    ? primaryEntry.officialRevenueSegments.reduce((sum, item) => sum + Math.max(safeNumber(item?.valueBn), 0), 0)
    : 0;
  const primaryBridgeLooksBroken =
    (primaryRevenueBn !== null && primaryOpexBn !== null && primaryOpexBn > primaryRevenueBn + 0.25) ||
    (primaryRevenueBn !== null && officialSegmentTotalBn > primaryRevenueBn + Math.max(0.25, primaryRevenueBn * 0.08));
  const primaryOperatingStageMismatch = entryHasSuspiciousOperatingStageMismatch(primaryEntry, fallbackEntry);
  if (primaryMissingGrossStage && fallbackHasCompleteBridge && primaryBridgeLooksBroken) {
    [
      "revenueBn",
      "revenueYoyPct",
      "revenueQoqPct",
      "costOfRevenueBn",
      "grossProfitBn",
      "grossMarginPct",
      "grossMarginYoyDeltaPp",
      "sgnaBn",
      "rndBn",
      "otherOpexBn",
      "operatingExpensesBn",
      "operatingIncomeBn",
      "operatingMarginPct",
      "operatingMarginYoyDeltaPp",
      "nonOperatingBn",
      "pretaxIncomeBn",
      "taxBn",
      "netIncomeBn",
      "netIncomeYoyPct",
      "profitMarginPct",
      "profitMarginYoyDeltaPp",
      "effectiveTaxRatePct",
    ].forEach((key) => {
      const fallbackValue = fallbackEntry[key];
      if (fallbackValue !== null && fallbackValue !== undefined && !Number.isNaN(Number(fallbackValue))) {
        mergedEntry[key] = fallbackValue;
      }
    });
    mergedEntry.statementSource = `${primaryEntry.statementSource || "official"}+financial-fallback`;
  }
  if (primaryOperatingStageMismatch) {
    [
      "sgnaBn",
      "rndBn",
      "otherOpexBn",
      "operatingExpensesBn",
      "operatingIncomeBn",
      "operatingMarginPct",
      "operatingMarginYoyDeltaPp",
      "nonOperatingBn",
      "pretaxIncomeBn",
      "taxBn",
      "netIncomeBn",
      "netIncomeYoyPct",
      "profitMarginPct",
      "profitMarginYoyDeltaPp",
      "effectiveTaxRatePct",
    ].forEach((key) => {
      const fallbackValue = fallbackEntry[key];
      if (fallbackValue !== null && fallbackValue !== undefined && !Number.isNaN(Number(fallbackValue))) {
        mergedEntry[key] = fallbackValue;
      }
    });
    mergedEntry.statementSource = `${primaryEntry.statementSource || "official"}+operating-stage-fallback`;
  }
  return mergedEntry;
}

function mergeCompanyFinancialFallback(company, fallbackCompany) {
  if (!fallbackCompany?.financials) return company;
  const quarterKeys = [...new Set([...(company.quarters || []), ...(fallbackCompany.quarters || [])])].sort();
  const mergedFinancials = {};
  quarterKeys.forEach((quarterKey) => {
    const primaryEntry = company.financials?.[quarterKey];
    const fallbackEntry = fallbackCompany.financials?.[quarterKey];
    const mergedEntry = mergeFinancialEntryFallback(primaryEntry, fallbackEntry);
    if (mergedEntry) {
      mergedFinancials[quarterKey] = mergedEntry;
    }
  });
  return {
    ...company,
    quarters: quarterKeys,
    financials: mergedFinancials,
  };
}

function sortCompaniesByMarketCap(companiesPayload) {
  return [...companiesPayload]
    .sort((left, right) => {
      const leftCap = Math.max(safeNumber(left.marketCapUsd), 0);
      const rightCap = Math.max(safeNumber(right.marketCapUsd), 0);
      return rightCap - leftCap || left.rank - right.rank || String(left.id).localeCompare(String(right.id));
    })
    .map((company, index) => ({ ...company, rank: index + 1 }));
}

function replaceCompanyInState(nextCompany) {
  if (!nextCompany?.id) return null;
  const normalizedCompany = normalizeLoadedCompany(nextCompany, 0);
  state.sortedCompanies = sortCompaniesByMarketCap(state.sortedCompanies
    .map((company) => (company?.id === normalizedCompany.id ? normalizedCompany : company))
    .map((company, index) => normalizeLoadedCompany(company, index)));
  state.companyById = Object.fromEntries(state.sortedCompanies.map((company) => [company.id, company]));
  if (state.dataset) {
    state.dataset.companies = state.sortedCompanies;
    state.dataset.companyCount = state.sortedCompanies.length;
  }
  return state.companyById[normalizedCompany.id] || normalizedCompany;
}

function applyLoadedCompaniesToState(companiesPayload = [], dataLoadMode = null) {
  const preparedCompanies = sortCompaniesByMarketCap([...(companiesPayload || [])]
    .filter((company) => company && typeof company === "object")
    .map((company, index) => normalizeLoadedCompany({
      ...company,
      dataLoadMode: company?.dataLoadMode || dataLoadMode || "full",
    }, index)));
  state.sortedCompanies = preparedCompanies;
  state.companyById = Object.fromEntries(preparedCompanies.map((company) => [company.id, company]));
  if (state.dataset) {
    state.dataset.companies = preparedCompanies;
    state.dataset.companyCount = preparedCompanies.length;
  }
}

function mergeCompanyHistoricalPayload(company, fallbackCompany) {
  const mergedFinancialCompany = mergeCompanyFinancialFallback(company, fallbackCompany);
  const mergeQuarterHistory = (primaryHistory, fallbackHistory) => ({
    ...(fallbackHistory || {}),
    ...(primaryHistory || {}),
    quarters: {
      ...(fallbackHistory?.quarters || {}),
      ...(primaryHistory?.quarters || {}),
    },
  });
  return {
    ...fallbackCompany,
    ...company,
    quarters: mergedFinancialCompany.quarters || fallbackCompany?.quarters || company?.quarters || [],
    financials: {
      ...(mergedFinancialCompany.financials || fallbackCompany?.financials || {}),
      ...(company?.financials || {}),
    },
    statementPresets: {
      ...(fallbackCompany?.statementPresets || {}),
      ...(company?.statementPresets || {}),
    },
    officialRevenueStructureHistory: mergeQuarterHistory(
      company?.officialRevenueStructureHistory,
      fallbackCompany?.officialRevenueStructureHistory
    ),
    officialSegmentHistory: mergeQuarterHistory(
      company?.officialSegmentHistory,
      fallbackCompany?.officialSegmentHistory
    ),
    dataLoadMode: "full",
  };
}

const auxiliaryFinancialCacheLoaders = {
  officialFinancials: new Map(),
  genericIrPdf: new Map(),
};

async function loadAuxiliaryFinancialCache(cacheKey, companyId) {
  const cacheStore = auxiliaryFinancialCacheLoaders[cacheKey];
  if (!cacheStore) return null;
  if (!cacheStore.has(companyId)) {
    const cachePath = cacheKey === "officialFinancials" ? "official-financials" : "generic-ir-pdf";
    const request = fetchJson(`./data/cache/${cachePath}/${companyId}.json?v=${BUILD_ASSET_VERSION}`)
      .then(async (response) => (response.ok ? response.json() : null))
      .catch(() => null);
    cacheStore.set(companyId, request);
  }
  return cacheStore.get(companyId);
}

function selectPreferredOfficialExpenseBreakdown(entry, candidateEntries = []) {
  const targetOperatingExpensesBn = firstResolvedBreakdownNumber(entry?.operatingExpensesBn);
  let bestCandidate = null;
  candidateEntries.forEach((candidateEntry) => {
    const candidateItems = expenseBreakdownItems(candidateEntry);
    if (!candidateItems.length || isSuspiciousExpenseBreakdown(candidateItems, targetOperatingExpensesBn, candidateEntry || entry)) {
      return;
    }
    const normalizedItems = normalizeBreakdownItems(candidateItems);
    if (!normalizedItems.length) return;
    const coveredTotalBn = normalizedItems.reduce((sum, item) => sum + Math.max(safeNumber(item?.valueBn), 0), 0);
    const candidateScore =
      normalizedItems.length * 100 +
      Math.min(coveredTotalBn, Math.max(safeNumber(targetOperatingExpensesBn), 0)) -
      Math.max(Math.abs(coveredTotalBn - Math.max(safeNumber(targetOperatingExpensesBn), 0)) - 0.2, 0) * 10;
    if (!bestCandidate || candidateScore > bestCandidate.score) {
      bestCandidate = {
        score: candidateScore,
        items: normalizedItems.map((item) => ({ ...item })),
        sourceUrl: candidateEntry?.statementSourceUrl || candidateEntry?.sourceUrl || null,
        statementSource: candidateEntry?.statementSource || null,
      };
    }
  });
  return bestCandidate;
}

function repairQuarterOfficialExpenseBreakdown(entry, candidateEntries = []) {
  if (!entry) return entry;
  const currentItems = expenseBreakdownItems(entry);
  if (currentItems.length && !isSuspiciousExpenseBreakdown(currentItems, entry?.operatingExpensesBn, entry)) {
    return entry;
  }
  const bestCandidate = selectPreferredOfficialExpenseBreakdown(entry, candidateEntries);
  if (bestCandidate) {
    return {
      ...entry,
      officialOpexBreakdown: bestCandidate.items,
      opexBreakdown: bestCandidate.items,
      statementSourceUrl: entry?.statementSourceUrl || bestCandidate.sourceUrl || null,
      fieldSources: {
        ...(entry?.fieldSources || {}),
        opexBreakdown: [
          {
            adapterId: bestCandidate.statementSource === "generic-ir-pdf" ? "generic_ir_pdf" : "official_financials",
            label: bestCandidate.statementSource === "generic-ir-pdf" ? "Generic IR PDF parser" : "SEC companyfacts / filings",
            score: bestCandidate.statementSource === "generic-ir-pdf" ? 80 : 124,
            itemCount: bestCandidate.items.length,
          },
        ],
      },
      extractionDiagnostics: {
        ...(entry?.extractionDiagnostics || {}),
        opexBreakdownMode: "explicit",
      },
    };
  }
  const nextEntry = { ...entry };
  delete nextEntry.officialOpexBreakdown;
  delete nextEntry.opexBreakdown;
  if (nextEntry.fieldSources?.opexBreakdown) {
    nextEntry.fieldSources = { ...nextEntry.fieldSources };
    delete nextEntry.fieldSources.opexBreakdown;
  }
  if (nextEntry.extractionDiagnostics) {
    nextEntry.extractionDiagnostics = {
      ...nextEntry.extractionDiagnostics,
      opexBreakdownMode: "none",
      opexBreakdownCoveragePct: 0,
      opexBreakdownResidualBn: null,
    };
  }
  return nextEntry;
}

async function enrichCompanyWithOfficialExpenseBreakdowns(company) {
  const suspectQuarterKeys = (company?.quarters || []).filter((quarterKey) => {
    const entry = company?.financials?.[quarterKey];
    if (!entry) return false;
    return isSuspiciousExpenseBreakdown(expenseBreakdownItems(entry), entry?.operatingExpensesBn, entry);
  });
  if (!suspectQuarterKeys.length) return company;
  const [officialFinancialsPayload, genericIrPdfPayload] = await Promise.all([
    loadAuxiliaryFinancialCache("officialFinancials", company.id),
    loadAuxiliaryFinancialCache("genericIrPdf", company.id),
  ]);
  const nextFinancials = { ...(company?.financials || {}) };
  suspectQuarterKeys.forEach((quarterKey) => {
    const currentEntry = nextFinancials[quarterKey];
    if (!currentEntry) return;
    const candidateEntries = [
      genericIrPdfPayload?.financials?.[quarterKey],
      officialFinancialsPayload?.financials?.[quarterKey],
    ].filter(Boolean);
    nextFinancials[quarterKey] = repairQuarterOfficialExpenseBreakdown(currentEntry, candidateEntries);
  });
  return {
    ...company,
    financials: nextFinancials,
  };
}

async function enrichDatasetWithFinancialFallbacks() {
  if (!state.sortedCompanies.length) return;
  const enrichedCompanies = await Promise.all(
    state.sortedCompanies.map(async (company) => {
      try {
        const response = await fetchJson(`./data/cache/${company.id}.json?v=${BUILD_ASSET_VERSION}`);
        if (!response.ok) return company;
        const fallbackCompany = await response.json();
        const mergedCompany = mergeCompanyFinancialFallback(company, fallbackCompany);
        return enrichCompanyWithOfficialExpenseBreakdowns(mergedCompany);
      } catch (_error) {
        return company;
      }
    })
  );
  state.sortedCompanies = sortCompaniesByMarketCap(enrichedCompanies.map((company, index) => normalizeLoadedCompany(company, index)));
  state.companyById = Object.fromEntries(state.sortedCompanies.map((company) => [company.id, company]));
  if (state.dataset) {
    state.dataset.companies = state.sortedCompanies;
  }
}

function companyNeedsHistoricalData(company, quarterKey, viewMode = currentChartViewMode()) {
  if (!company || company?.dataLoadMode !== "latest-only") return false;
  const latestQuarter =
    company?.latestQuarter || (Array.isArray(company?.quarters) ? company.quarters[company.quarters.length - 1] : null);
  if (viewMode === "bars") return true;
  return !!quarterKey && !!latestQuarter && quarterKey !== latestQuarter;
}

async function ensureCompanyHistoricalDataLoaded(companyId, options = {}) {
  const company = getCompany(companyId);
  if (!company || company?.dataLoadMode !== "latest-only") return company;
  if (state.companyHistoryLoadJobs.has(companyId)) {
    return state.companyHistoryLoadJobs.get(companyId);
  }
  const loadJob = (async () => {
    const response = await fetchJson(`./data/cache/${companyId}.json?v=${BUILD_ASSET_VERSION}`);
    if (!response.ok) {
      throw new Error(`${company.nameEn || company.ticker || companyId} 历史数据读取失败。`);
    }
    const fallbackCompany = await response.json();
    const mergedCompany = mergeCompanyHistoricalPayload(company, fallbackCompany);
    const enrichedCompany = await enrichCompanyWithOfficialExpenseBreakdowns(mergedCompany);
    const nextCompany = replaceCompanyInState({
      ...enrichedCompany,
      dataLoadMode: "full",
    });
    if (state.selectedCompanyId === companyId && typeof syncQuarterOptions === "function") {
      syncQuarterOptions({ preferReplica: !!options.preferReplica });
    }
    return nextCompany;
  })();
  state.companyHistoryLoadJobs.set(companyId, loadJob);
  try {
    return await loadJob;
  } finally {
    state.companyHistoryLoadJobs.delete(companyId);
  }
}

function renderCoverage() {
  return;
}

const BAR_SEGMENT_COLOR_POOL = [
  "#2B8AE8",
  "#F6B400",
  "#17B890",
  "#F05D5E",
  "#8A63D2",
  "#2D9CDB",
  "#F2994A",
  "#27AE60",
  "#6D5BD0",
  "#5B6472",
];

const BAR_COMPANY_PALETTE_OVERRIDES = Object.freeze({
  microsoft: Object.freeze([
    "#00A4EF",
    "#7FBA00",
    "#FFB900",
    "#F25022",
    "#6B7280",
    "#2F6E5A",
    "#2E5CB8",
    "#B15B3E",
  ]),
  apple: Object.freeze([
    "#616975",
    "#2F6BD8",
    "#E5A52C",
    "#5A9D7D",
    "#7A69B2",
    "#A3ADBA",
    "#3A4E7A",
    "#9C6F3C",
  ]),
  amazon: Object.freeze([
    "#146EB4",
    "#FF9900",
    "#1FA8A2",
    "#5B6472",
    "#7B57D1",
    "#2E7D32",
    "#F6A23B",
    "#2B8AE8",
  ]),
  broadcom: Object.freeze([
    "#D62828",
    "#1F4DBD",
    "#20A39E",
    "#F4A259",
    "#7358D8",
    "#5B6472",
    "#2E8F63",
    "#F05D5E",
  ]),
  tencent: Object.freeze([
    "#1D9BF0",
    "#13A9B8",
    "#F4B400",
    "#6B7280",
    "#34A853",
    "#7A5AF5",
    "#FF7A59",
    "#2F6BD8",
  ]),
  visa: Object.freeze([
    "#1434CB",
    "#F7B600",
    "#2D9CDB",
    "#5B6472",
    "#3E63DD",
    "#F2994A",
    "#17B890",
    "#6D5BD0",
  ]),
});

const BAR_SEGMENT_CANONICAL_BY_COMPANY = Object.freeze({
  "procter-gamble": Object.freeze({ fabrichomecare: "fabriccarehomecare" }),
  tencent: Object.freeze({ vas: "valueaddedservices" }),
  alphabet: Object.freeze({
    googleinc: "googleservices",
    googleservices: "googleservices",
    allothersegments: "othersegments",
    othersegments: "othersegments",
    otherrevenue: "otherrevenue",
    other: "otherrevenue",
  }),
  jnj: Object.freeze({
    pharmaceutical: "innovativemedicine",
    medicaldevices: "medtech",
    medicaldevicesdiagnostics: "medtech",
  }),
  berkshire: Object.freeze({
    serviceandretailingbusinesses: "serviceretailbusinesses",
    serviceandretailbusinesses: "serviceretailbusinesses",
    serviceretailingbusinesses: "serviceretailbusinesses",
    serviceretailbusinesses: "serviceretailbusinesses",
    pilottravelcenterslimitedliabilitycompany: "pilottravelcentersllc",
    pilottravelcenters: "pilottravelcentersllc",
  }),
  tesla: Object.freeze({
    automotive: "auto",
    automotivebusiness: "auto",
    automobile: "auto",
  }),
  costco: Object.freeze({
    foodsundries: "foodssundries",
    freshfood: "freshfoods",
  }),
  palantir: Object.freeze({
    government: "governmentoperating",
    governmentoperating: "governmentoperating",
    governmental: "governmentoperating",
    commercial: "commercial",
    commercialoperating: "commercial",
  }),
  walmart: Object.freeze({
    samsclubus: "samsclub",
  }),
  micron: Object.freeze({
    cnbu: "microncomputenetworking",
    cdbu: "microncoredatacenter",
    mbu: "micronmobile",
    mcbu: "micronmobileclient",
    sbu: "micronstorage",
    cmbu: "microncloudmemory",
    ebu: "micronembedded",
    aebu: "micronautoembedded",
    allothersegments: "othersegments",
  }),
  tsmc: Object.freeze({
    highperformancecomputing: "hpc",
    internetofthings: "iot",
    digitalconsumerelectronics: "dce",
    smartphones: "smartphones",
    smartphone: "smartphones",
    others: "others",
    otherplatforms: "others",
  }),
  amd: Object.freeze({
    computingandgraphics: "computinggraphics",
    computinggraphics: "computinggraphics",
    enterpriseembeddedandsemicustom: "enterpriseembeddedsemicustom",
    enterpriseembeddedsemicustom: "enterpriseembeddedsemicustom",
  }),
  visa: Object.freeze({
    servicerevenue: "servicerevenues",
    servicerevenues: "servicerevenues",
    dataprocessingrevenue: "dataprocessingrevenues",
    dataprocessingrevenues: "dataprocessingrevenues",
    internationaltransactionrevenue: "internationaltransactionrevenues",
    internationaltransactionrevenues: "internationaltransactionrevenues",
    otherrevenue: "otherrevenues",
    otherrevenues: "otherrevenues",
  }),
});

const BAR_SEGMENT_ROLLUPS_BY_COMPANY = Object.freeze({
  costco: Object.freeze({
    nonfoods: Object.freeze(["hardlines", "softlines"]),
  }),
});

const NVIDIA_EDGE_COMPUTING_LEGACY_BAR_KEYS = Object.freeze(new Set([
  "edgecomputing",
  "gaming",
  "professionalvisualization",
  "automotive",
  "oemip",
  "oemother",
  "oemandother",
  "oemothers",
  "graphics",
]));

const BAR_SEGMENT_LABEL_OVERRIDES = Object.freeze({
  majorproductlinebuildingmaterials: Object.freeze({ name: "Building materials", nameZh: "建筑材料" }),
  majorproductlinehardlines: Object.freeze({ name: "Hardlines", nameZh: "五金及耐用品" }),
  majorproductlinedcor: Object.freeze({ name: "Décor", nameZh: "装饰用品" }),
  unclassified: Object.freeze({ name: "Unclassified revenue", nameZh: "未分类差额" }),
  reportedrevenue: Object.freeze({ name: "Revenue total only", nameZh: "仅有营收总额" }),
  datacenter: Object.freeze({ name: "Data Center", nameZh: "数据中心" }),
  edgecomputing: Object.freeze({ name: "Edge Computing", nameZh: "边缘计算" }),
  googleservices: Object.freeze({ name: "Google Services", nameZh: "Google 服务" }),
  othersegments: Object.freeze({ name: "Other segments", nameZh: "其他分部" }),
  otherrevenue: Object.freeze({ name: "Other revenue", nameZh: "其他营收" }),
  nonfoods: Object.freeze({ name: "Non Foods", nameZh: "非食品" }),
  microncomputedatacenter: Object.freeze({ name: "Compute & Data Center", nameZh: "计算与数据中心" }),
  microncomputenetworking: Object.freeze({ name: "Compute & Networking", nameZh: "计算与网络" }),
  microncoredatacenter: Object.freeze({ name: "Core Data Center", nameZh: "核心数据中心" }),
  microncloudmemory: Object.freeze({ name: "Cloud Memory", nameZh: "云内存" }),
  micronstorage: Object.freeze({ name: "Storage", nameZh: "存储" }),
  micronmobile: Object.freeze({ name: "Mobile", nameZh: "移动" }),
  micronmobileclient: Object.freeze({ name: "Mobile & Client", nameZh: "移动与客户端" }),
  micronstoragecloudmemory: Object.freeze({ name: "Storage & Cloud Memory", nameZh: "存储与云内存" }),
  micronembedded: Object.freeze({ name: "Embedded", nameZh: "嵌入式" }),
  micronautoembedded: Object.freeze({ name: "Auto & Embedded", nameZh: "汽车与嵌入式" }),
  alibabacommerce: Object.freeze({ name: "Commerce", nameZh: "商业" }),
  alibabacloud: Object.freeze({ name: "Cloud", nameZh: "云业务" }),
  alibabaothers: Object.freeze({ name: "All others", nameZh: "其他业务" }),
  innovativemedicine: Object.freeze({ name: "Innovative Medicine", nameZh: "创新药" }),
  medtech: Object.freeze({ name: "Med Tech", nameZh: "医疗科技" }),
  serviceretailbusinesses: Object.freeze({ name: "Service & Retail businesses", nameZh: "服务与零售业务" }),
  insurancecorporateother: Object.freeze({ name: "Insurance, Corporate & Other", nameZh: "保险、企业及其他" }),
  pilottravelcentersllc: Object.freeze({ name: "Pilot Travel Centers", nameZh: "Pilot 旅行中心" }),
  mclanecompany: Object.freeze({ name: "McLane Company", nameZh: "麦克莱恩公司" }),
  manufacturingbusinesses: Object.freeze({ name: "Manufacturing businesses", nameZh: "制造业务" }),
  burlingtonnorthernsantafecorporation: Object.freeze({ name: "BNSF Railway", nameZh: "伯灵顿北方圣太菲铁路" }),
  berkshirehathawayenergycompany: Object.freeze({ name: "Berkshire Hathaway Energy", nameZh: "伯克希尔哈撒韦能源" }),
  iphone: Object.freeze({ name: "iPhone", nameZh: "iPhone" }),
  mac: Object.freeze({ name: "Mac", nameZh: "Mac" }),
  ipad: Object.freeze({ name: "iPad", nameZh: "iPad" }),
  wearables: Object.freeze({ name: "Wearables", nameZh: "可穿戴设备" }),
  samsclub: Object.freeze({ name: "Sam's Club", nameZh: "山姆会员店" }),
  governmentoperating: Object.freeze({ name: "Government Operating", nameZh: "政府业务" }),
  commercial: Object.freeze({ name: "Commercial", nameZh: "商业" }),
  auto: Object.freeze({ name: "Automotive", nameZh: "汽车业务" }),
  energygenerationstorage: Object.freeze({ name: "Energy generation & storage", nameZh: "能源发电与储能" }),
  computinggraphics: Object.freeze({ name: "Computing & Graphics", nameZh: "计算与图形" }),
  enterpriseembeddedsemicustom: Object.freeze({ name: "Enterprise, Embedded & Semi-Custom", nameZh: "企业、嵌入式与半定制" }),
  servicerevenues: Object.freeze({ name: "Service Revenues", nameZh: "服务收入" }),
  dataprocessingrevenues: Object.freeze({ name: "Data Processing Revenues", nameZh: "数据处理收入" }),
  internationaltransactionrevenues: Object.freeze({ name: "International Transaction Revenues", nameZh: "国际交易收入" }),
  otherrevenues: Object.freeze({ name: "Other Revenues", nameZh: "其他收入" }),
  valueaddedservices: Object.freeze({ name: "Value Added Services", nameZh: "增值服务" }),
});

const TSMC_HISTORY_SANKEY_COLOR_BY_SEGMENT = Object.freeze({
  smartphones: "#2499D5",
  hpc: "#F6C244",
  highperformancecomputing: "#F6C244",
  iot: "#A8ABB4",
  internetofthings: "#A8ABB4",
  automotive: "#8BCB9B",
  dce: "#F28B52",
  digitalconsumerelectronics: "#F28B52",
  others: "#8E6BBE",
  otherplatforms: "#8E6BBE",
});

const BAR_SEGMENT_COLOR_SLOT_OVERRIDES = Object.freeze({
  microncomputedatacenter: 0,
  microncomputenetworking: 0,
  microncoredatacenter: 0,
  micronmobileclient: 1,
  micronmobile: 1,
  micronstoragecloudmemory: 2,
  microncloudmemory: 2,
  micronstorage: 2,
  micronautoembedded: 3,
  micronembedded: 3,
  alibabacommerce: 0,
  alibabacloud: 1,
  alibabaothers: 2,
  intelligentcloud: 0,
  productivitybusinessprocesses: 1,
  productivityandbusinessprocesses: 1,
  morepersonalcomputing: 2,
  products: 0,
  services: 1,
  googleservices: 1,
  adrevenue: 0,
  googlecloud: 3,
  googleplay: 2,
  othersegments: 3,
  __other_segments__: 3,
  otherrevenue: 6,
  reportedrevenue: 2,
  iphone: 0,
  mac: 2,
  ipad: 3,
  wearables: 4,
  familyofapps: 0,
  realitylabs: 5,
  onlineadvertisingservices: 0,
  cloudservices: 3,
  networkservices: 2,
  energyproducts: 1,
  onlinestores: 0,
  thirdpartysellerservices: 2,
  amazonwebservices: 1,
  subscriptionservices: 4,
  advertisingservices: 5,
  physicalstores: 6,
  otherservices: 7,
  semiconductorsolutions: 0,
  infrastructuresoftware: 1,
  iplicensing: 2,
  valueaddedservices: 0,
  fintechandbusinessservices: 1,
  marketingservices: 2,
  others: 3,
});

const BAR_SEGMENT_COLOR_SLOT_OVERRIDES_BY_COMPANY = Object.freeze({
  nvidia: Object.freeze({
    edgecomputing: 9,
  }),
  visa: Object.freeze({
    servicerevenues: 0,
    dataprocessingrevenues: 1,
    internationaltransactionrevenues: 2,
    otherrevenues: 3,
  }),
});

const BAR_SEGMENT_COLOR_OVERRIDES_BY_COMPANY = Object.freeze({
  alphabet: Object.freeze({
    googlecloud: "#34A853",
  }),
  microsoft: Object.freeze({
    // Pin the existing brand slots so new, similar hues cannot displace them.
    intelligentcloud: "#00A4EF",
    productivitybusinessprocesses: "#7FBA00",
    productivityandbusinessprocesses: "#7FBA00",
    morepersonalcomputing: "#FFB900",
    agentsandinfra: "#00A4EF",
    devicesandconsumer: "#F3A25A",
  }),
  micron: Object.freeze({
    microncloudmemory: "#0B63B6",
    microncoredatacenter: "#3454A4",
    micronmobileclient: "#009A9A",
    micronautoembedded: "#D9911B",
    micronstorage: "#6AADE8",
    microncomputenetworking: "#6F83C2",
    micronmobile: "#58BFB7",
    micronembedded: "#E5B356",
    micronstoragecloudmemory: "#6AADE8",
    microncomputedatacenter: "#6F83C2",
  }),
  nvidia: Object.freeze({
    datacenter: "#73AE0B",
    edgecomputing: "#2D9CDB",
  }),
  oracle: Object.freeze({
    cloud: "#2563EB",
    software: "#7C3AED",
    services: "#059669",
    hardware: "#F97316",
    cloudlicensebusiness: "#E11D48",
    hardwarebusiness: "#92400E",
    servicesbusiness: "#64748B",
  }),
});

function canonicalBarSegmentKey(companyId, rawKey, rawName = "") {
  const normalizedCompanyId = String(companyId || "").trim().toLowerCase();
  const normalizedKey = normalizeLabelKey(rawKey || rawName) || String(rawKey || rawName || "").trim().toLowerCase();
  if (!normalizedKey) return normalizedKey;
  const companyAliases = BAR_SEGMENT_CANONICAL_BY_COMPANY[normalizedCompanyId] || null;
  if (companyAliases && companyAliases[normalizedKey]) {
    return companyAliases[normalizedKey];
  }
  return normalizedKey;
}

function canonicalBarSegmentMeta(companyId, canonicalKey, fallbackName, fallbackNameZh = "") {
  const normalizedCompanyId = String(companyId || "").trim().toLowerCase();
  const key = canonicalBarSegmentKey(normalizedCompanyId, canonicalKey, fallbackName);
  const override = BAR_SEGMENT_LABEL_OVERRIDES[key];
  if (override) return override;
  return {
    name: fallbackName || "Segment",
    nameZh: fallbackNameZh || translateBusinessLabelToZh(fallbackName || "Segment"),
  };
}

const VISA_ADDABLE_REVENUE_CATEGORY_KEYS = Object.freeze([
  "servicerevenues",
  "dataprocessingrevenues",
  "internationaltransactionrevenues",
  "otherrevenues",
]);

function visaRowsUseAddableRevenueCategoryTaxonomy(rows = []) {
  if (!Array.isArray(rows) || !rows.length) return false;
  const keys = new Set(
    rows
      .filter((item) => safeNumber(item?.valueBn) > 0.02)
      .map((item) => canonicalBarSegmentKey("visa", item?.memberKey || item?.key || item?.id || item?.name, item?.name || ""))
      .filter(Boolean)
  );
  return VISA_ADDABLE_REVENUE_CATEGORY_KEYS.every((key) => keys.has(key)) && !keys.has("valueaddedservices");
}

function visaQuarterHasAddableRevenueCategoryTaxonomy(entry, structurePayload = null) {
  return (
    visaRowsUseAddableRevenueCategoryTaxonomy(entry?.officialRevenueSegments || []) ||
    visaRowsUseAddableRevenueCategoryTaxonomy(structurePayload?.segments || [])
  );
}

function hashStringDeterministic(text) {
  const value = String(text || "");
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash >>> 0;
}

function normalizeBarPaletteColor(hexColor) {
  const raw = String(hexColor || "").trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(raw)) return null;
  const rgb = parseHexColor(raw);
  if (!rgb) return null;
  const channelSpread = Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b);
  const isNearNeutral = channelSpread < 14;
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  let toned = raw;
  if (hsl) {
    if (isNearNeutral) {
      toned = hslToHex(hsl.h, clamp(hsl.s, 0, 0.12), clamp(hsl.l, 0.24, 0.64));
    } else {
      toned = hslToHex(hsl.h, clamp(Math.max(hsl.s, 0.42), 0.42, 0.88), clamp(hsl.l, 0.28, 0.72));
    }
  }
  const lum = relativeLuminance(toned);
  if (lum > 0.74) return mixHex(toned, "#1F2937", 0.2);
  if (lum < 0.09) return mixHex(toned, "#FFFFFF", 0.22);
  return toned;
}

function uniqueBarPalette(colors = []) {
  const unique = [];
  const used = new Set();
  (colors || []).forEach((color) => {
    const normalized = normalizeBarPaletteColor(color);
    if (!normalized || used.has(normalized)) return;
    used.add(normalized);
    unique.push(normalized);
  });
  return unique;
}

function rgbToHsl(r, g, b) {
  const rn = clamp(r / 255, 0, 1);
  const gn = clamp(g / 255, 0, 1);
  const bn = clamp(b / 255, 0, 1);
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (delta > 0.000001) {
    s = delta / (1 - Math.abs(2 * l - 1));
    if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
    else h = 60 * ((rn - gn) / delta + 4);
  }
  if (h < 0) h += 360;
  return { h, s, l };
}

function hslToHex(h, s, l) {
  const hue = ((safeNumber(h) % 360) + 360) % 360;
  const sat = clamp(safeNumber(s), 0, 1);
  const lig = clamp(safeNumber(l), 0, 1);
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hue < 60) [rp, gp, bp] = [c, x, 0];
  else if (hue < 120) [rp, gp, bp] = [x, c, 0];
  else if (hue < 180) [rp, gp, bp] = [0, c, x];
  else if (hue < 240) [rp, gp, bp] = [0, x, c];
  else if (hue < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  const toHex = (unit) => Math.round((unit + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(rp)}${toHex(gp)}${toHex(bp)}`;
}

function colorToHsl(hexColor) {
  const rgb = parseHexColor(hexColor);
  if (!rgb) return null;
  return rgbToHsl(rgb.r, rgb.g, rgb.b);
}

function rotateColorHue(hexColor, deltaHue = 180) {
  const hsl = colorToHsl(hexColor);
  if (!hsl) return hexColor;
  return hslToHex(hsl.h + deltaHue, hsl.s, hsl.l);
}

function hueDistanceDegrees(leftHue, rightHue) {
  const raw = Math.abs(safeNumber(leftHue) - safeNumber(rightHue));
  return Math.min(raw, 360 - raw);
}

function barColorsAreTooSimilar(leftColor, rightColor, options = {}) {
  const leftHsl = colorToHsl(leftColor);
  const rightHsl = colorToHsl(rightColor);
  if (!leftHsl || !rightHsl) return false;
  const hueGap = hueDistanceDegrees(leftHsl.h, rightHsl.h);
  const satGap = Math.abs(leftHsl.s - rightHsl.s);
  const lumGap = Math.abs(leftHsl.l - rightHsl.l);
  const minHueDistance = safeNumber(options.minHueDistance, 20);
  const minSatDistance = safeNumber(options.minSatDistance, 0.16);
  const minLightnessDistance = safeNumber(options.minLightnessDistance, 0.16);
  if (hueGap < Math.max(10, minHueDistance * 0.65) && satGap < Math.max(0.1, minSatDistance * 0.9) && lumGap < Math.max(0.22, minLightnessDistance * 1.5)) {
    return true;
  }
  return hueGap < minHueDistance && satGap < minSatDistance && lumGap < minLightnessDistance;
}

function pushPaletteColorWithContrast(palette, color, minHueDistance = 16, minLumaDistance = 0.05) {
  const normalized = normalizeBarPaletteColor(color);
  if (!normalized || palette.includes(normalized)) return;
  const candidateHsl = colorToHsl(normalized);
  const candidateLum = relativeLuminance(normalized);
  if (!candidateHsl) {
    palette.push(normalized);
    return;
  }
  const tooClose = palette.some((existing) => {
    const existingHsl = colorToHsl(existing);
    if (!existingHsl) return false;
    const hueGap = hueDistanceDegrees(candidateHsl.h, existingHsl.h);
    const satGap = Math.abs(candidateHsl.s - existingHsl.s);
    const lumGap = Math.abs(candidateLum - relativeLuminance(existing));
    return (
      (hueGap < minHueDistance && satGap < 0.12 && lumGap < minLumaDistance) ||
      barColorsAreTooSimilar(normalized, existing, {
        minHueDistance: Math.max(minHueDistance, 18),
        minSatDistance: 0.16,
        minLightnessDistance: Math.max(minLumaDistance * 2.2, 0.14),
      })
    );
  });
  if (!tooClose) {
    palette.push(normalized);
  }
}

function companyBrandBarPalette(companyId, minCount = 8) {
  const companyKey = String(companyId || "").trim().toLowerCase();
  const overridePalette = BAR_COMPANY_PALETTE_OVERRIDES[companyKey];
  if (Array.isArray(overridePalette) && overridePalette.length) {
    const mergedOverride = uniqueBarPalette([...overridePalette, ...BAR_SEGMENT_COLOR_POOL]);
    let attempts = 0;
    while (mergedOverride.length < minCount && attempts < minCount * BAR_SEGMENT_COLOR_POOL.length * 2) {
      const idx = attempts % BAR_SEGMENT_COLOR_POOL.length;
      const before = mergedOverride.length;
      pushPaletteColorWithContrast(mergedOverride, BAR_SEGMENT_COLOR_POOL[idx], 10, 0.03);
      if (mergedOverride.length === before) {
        pushPaletteColorWithContrast(mergedOverride, rotateColorHue(BAR_SEGMENT_COLOR_POOL[idx], attempts * 17), 6, 0.015);
      }
      attempts += 1;
    }
    for (let index = 0; mergedOverride.length < minCount; index += 1) {
      mergedOverride.push(rotateColorHue(BAR_SEGMENT_COLOR_POOL[index % BAR_SEGMENT_COLOR_POOL.length], index * 23));
    }
    return mergedOverride;
  }

  const company = getCompany(companyId) || null;
  const primary = normalizeBarPaletteColor(company?.brand?.primary || "#1CA1E2") || "#1CA1E2";
  const secondary = normalizeBarPaletteColor(company?.brand?.secondary || mixHex(primary, "#F6B800", 0.38)) || "#F6B800";
  const accentBase = normalizeBarPaletteColor(company?.brand?.accent || mixHex(primary, "#FFFFFF", 0.55)) || "#7D7D80";
  const accent = relativeLuminance(accentBase) > 0.72 ? mixHex(accentBase, "#374151", 0.34) : accentBase;
  const seed = hashStringDeterministic(String(companyId || "global"));
  const complementary = rotateColorHue(primary, 180);
  const splitA = rotateColorHue(primary, 145);
  const splitB = rotateColorHue(primary, -145);
  const warmCompanion = mixHex(complementary, "#F59E0B", 0.55);
  const coolCompanion = mixHex(primary, "#14B8A6", 0.5);
  const neutralCompanion = mixHex(secondary, "#94A3B8", 0.35);
  const punchCompanion = mixHex(primary, "#EF4444", 0.36);
  const bridgeCompanion = mixHex(primary, secondary, 0.52);
  const rotatingPool = BAR_SEGMENT_COLOR_POOL.map((_, index) => BAR_SEGMENT_COLOR_POOL[(seed + index * 3) % BAR_SEGMENT_COLOR_POOL.length]);
  const palette = [];
  [primary, secondary, accent, complementary, splitA, splitB, warmCompanion, coolCompanion, neutralCompanion, punchCompanion, bridgeCompanion, ...rotatingPool].forEach(
    (color) => pushPaletteColorWithContrast(palette, color, 18, 0.06)
  );
  let attempts = 0;
  while (palette.length < minCount && attempts < minCount * BAR_SEGMENT_COLOR_POOL.length * 2) {
    const idx = attempts % BAR_SEGMENT_COLOR_POOL.length;
    const before = palette.length;
    pushPaletteColorWithContrast(palette, BAR_SEGMENT_COLOR_POOL[idx], 10, 0.03);
    if (palette.length < minCount) {
      pushPaletteColorWithContrast(palette, mixHex(BAR_SEGMENT_COLOR_POOL[idx], "#FFFFFF", 0.12), 10, 0.03);
    }
    if (palette.length === before) {
      pushPaletteColorWithContrast(palette, rotateColorHue(BAR_SEGMENT_COLOR_POOL[idx], attempts * 17), 6, 0.015);
    }
    attempts += 1;
  }
  for (let index = 0; palette.length < minCount; index += 1) {
    palette.push(rotateColorHue(BAR_SEGMENT_COLOR_POOL[index % BAR_SEGMENT_COLOR_POOL.length], index * 23));
  }
  return palette;
}

function stableBarColorMap(companyId, segmentKeys = []) {
  const normalizedCompanyId = String(companyId || "").trim().toLowerCase();
  const usedColors = [];
  const colorMap = {};
  const orderedKeys = [...new Set(segmentKeys.filter(Boolean))];
  const brandPalette = companyBrandBarPalette(normalizedCompanyId, Math.max(orderedKeys.length + 2, 8));
  const companyColorOverrides = BAR_SEGMENT_COLOR_OVERRIDES_BY_COMPANY[normalizedCompanyId] || null;
  const companySlotOverrides = BAR_SEGMENT_COLOR_SLOT_OVERRIDES_BY_COMPANY[normalizedCompanyId] || null;
  const canUseCandidateColor = (candidateColor) =>
    !!candidateColor &&
    !usedColors.includes(candidateColor) &&
    !usedColors.some((existingColor) => barColorsAreTooSimilar(candidateColor, existingColor));
  orderedKeys.forEach((segmentKey) => {
    const overrideColor = normalizeBarPaletteColor(companyColorOverrides?.[segmentKey] || "");
    if (!overrideColor) return;
    colorMap[segmentKey] = overrideColor;
    usedColors.push(overrideColor);
  });
  orderedKeys.forEach((segmentKey) => {
    const preferredSlot = companySlotOverrides?.[segmentKey] ?? BAR_SEGMENT_COLOR_SLOT_OVERRIDES[segmentKey];
    if (colorMap[segmentKey]) return;
    if (preferredSlot === null || preferredSlot === undefined) return;
    const candidate = brandPalette[preferredSlot % brandPalette.length];
    if (!canUseCandidateColor(candidate)) return;
    colorMap[segmentKey] = candidate;
    usedColors.push(candidate);
  });
  const primaryKey = orderedKeys[0];
  if (primaryKey && !colorMap[primaryKey]) {
    for (let index = 0; index < brandPalette.length; index += 1) {
      const candidate = brandPalette[index];
      if (!canUseCandidateColor(candidate)) continue;
      colorMap[primaryKey] = candidate;
      usedColors.push(candidate);
      break;
    }
    if (!colorMap[primaryKey]) {
      for (let index = 0; index < brandPalette.length; index += 1) {
        const candidate = brandPalette[index];
        if (!candidate || usedColors.includes(candidate)) continue;
        colorMap[primaryKey] = candidate;
        usedColors.push(candidate);
        break;
      }
    }
    if (!colorMap[primaryKey]) {
      colorMap[primaryKey] = brandPalette[0];
      usedColors.push(brandPalette[0]);
    }
  }
  orderedKeys.forEach((segmentKey) => {
    if (colorMap[segmentKey]) return;
    const seed = hashStringDeterministic(`${normalizedCompanyId || "global"}:${segmentKey}`);
    for (let offset = 0; offset < brandPalette.length; offset += 1) {
      const color = brandPalette[(seed + offset) % brandPalette.length];
      if (canUseCandidateColor(color)) {
        colorMap[segmentKey] = color;
        usedColors.push(color);
        return;
      }
    }
    for (let offset = 0; offset < brandPalette.length; offset += 1) {
      const color = brandPalette[(seed + offset) % brandPalette.length];
      if (!usedColors.includes(color)) {
        colorMap[segmentKey] = color;
        usedColors.push(color);
        return;
      }
    }
    colorMap[segmentKey] = brandPalette[seed % brandPalette.length];
  });
  return colorMap;
}

function parseHexColor(value) {
  const normalized = String(value || "").trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
}

function srgbToLinear(value) {
  const unit = value / 255;
  return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hexColor) {
  const rgb = parseHexColor(hexColor);
  if (!rgb) return 0;
  return 0.2126 * srgbToLinear(rgb.r) + 0.7152 * srgbToLinear(rgb.g) + 0.0722 * srgbToLinear(rgb.b);
}

function barSegmentTextColor(fillColor, companyId = null) {
  // Keep Microsoft in-bar annotations white across both reporting structures.
  if (companyId === "microsoft") return "#FFFFFF";
  return relativeLuminance(fillColor) > 0.52 ? "#0F3552" : "#FFFFFF";
}

function formatBarQuarterLabel(entry, quarterKey) {
  const compactLabel = compactFiscalLabel(entry?.fiscalLabel || "");
  if (compactLabel) return compactLabel;
  const match = /^(\d{4})Q([1-4])$/.exec(quarterKey || "");
  if (!match) return quarterKey || "";
  return `Q${match[2]} FY${match[1].slice(-2)}`;
}

function localizedBarSegmentName(item) {
  if (!item) return "";
  if (currentChartLanguage() === "zh") {
    return item.nameZh || translateBusinessLabelToZh(item.name || "");
  }
  return String(item.name || "");
}

function roundedTopRectPath(x, y, width, height, radius) {
  const r = clamp(radius, 0, Math.min(width / 2, height));
  return [
    `M ${x} ${y + height}`,
    `L ${x} ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    `L ${x + width - r} ${y}`,
    `Q ${x + width} ${y} ${x + width} ${y + r}`,
    `L ${x + width} ${y + height}`,
    "Z",
  ].join(" ");
}

function roundedBottomRectPath(x, y, width, height, radius) {
  const r = clamp(radius, 0, Math.min(width / 2, height));
  return [
    `M ${x} ${y}`,
    `L ${x} ${y + height - r}`,
    `Q ${x} ${y + height} ${x + r} ${y + height}`,
    `L ${x + width - r} ${y + height}`,
    `Q ${x + width} ${y + height} ${x + width} ${y + height - r}`,
    `L ${x + width} ${y}`,
    "Z",
  ].join(" ");
}

function stackedBarSegmentElement(x, y, width, height, radius, isTop, isBottom, fillColor) {
  if (isTop && isBottom) {
    const r = clamp(radius, 0, Math.min(width / 2, height / 2));
    return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" rx="${r.toFixed(2)}" fill="${fillColor}"></rect>`;
  }
  if (isTop) {
    return `<path d="${roundedTopRectPath(x, y, width, height, radius)}" fill="${fillColor}"></path>`;
  }
  if (isBottom) {
    return `<path d="${roundedBottomRectPath(x, y, width, height, radius)}" fill="${fillColor}"></path>`;
  }
  return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" fill="${fillColor}"></rect>`;
}

const companyFxFallbackScaleCache = new WeakMap();

function companyFxFallbackByCurrency(company) {
  if (!company || typeof company !== "object") return {};
  const cached = companyFxFallbackScaleCache.get(company);
  if (cached) return cached;
  const samplesByCurrency = new Map();
  Object.values(company?.financials || {}).forEach((quarterEntry) => {
    const sourceCurrency = String(quarterEntry?.statementCurrency || "").toUpperCase();
    const displayCurrency = String(quarterEntry?.displayCurrency || "").toUpperCase();
    const scale = safeNumber(quarterEntry?.displayScaleFactor, null);
    if (!sourceCurrency || sourceCurrency === "USD" || displayCurrency !== "USD" || !(scale > 0.000001) || Math.abs(scale - 1) < 0.000001) return;
    if (!samplesByCurrency.has(sourceCurrency)) {
      samplesByCurrency.set(sourceCurrency, []);
    }
    samplesByCurrency.get(sourceCurrency).push(scale);
  });
  const fallbackByCurrency = {};
  samplesByCurrency.forEach((samples, currency) => {
    const median = medianNumber(samples);
    if (median > 0.000001) {
      fallbackByCurrency[currency] = Number(median.toFixed(6));
    }
  });
  companyFxFallbackScaleCache.set(company, fallbackByCurrency);
  return fallbackByCurrency;
}

function resolveQuarterDisplayConfig(company, entry = null, structurePayload = null) {
  const fromEntryScale = safeNumber(entry?.displayScaleFactor, null);
  const fromStructureScale = safeNumber(structurePayload?.displayScaleFactor, null);
  let scaleFactor = fromEntryScale > 0 ? fromEntryScale : fromStructureScale > 0 ? fromStructureScale : 1;
  let displayCurrency =
    String(entry?.displayCurrency || structurePayload?.displayCurrency || entry?.statementCurrency || company?.reportingCurrency || "USD").toUpperCase() || "USD";
  const sourceCurrency = String(entry?.statementCurrency || company?.reportingCurrency || displayCurrency || "USD").toUpperCase() || displayCurrency || "USD";
  const fallbackScale = companyFxFallbackByCurrency(company)?.[sourceCurrency];
  if (
    sourceCurrency !== "USD" &&
    fallbackScale > 0.000001 &&
    (displayCurrency !== "USD" || Math.abs(scaleFactor - 1) < 0.000001)
  ) {
    displayCurrency = "USD";
    scaleFactor = fallbackScale;
  }
  return {
    displayScaleFactor: scaleFactor,
    displayCurrency,
    sourceCurrency,
    usesFxConversion: sourceCurrency !== "USD" && displayCurrency === "USD" && Math.abs(scaleFactor - 1) > 0.000001,
  };
}

function priorQuarterKeyForGrowth(quarterKey, period = "yoy") {
  const parsed = parseQuarterKey(quarterKey);
  if (!parsed) return null;
  if (period === "yoy") {
    return `${parsed.year - 1}Q${parsed.quarter}`;
  }
  if (period === "qoq") {
    if (parsed.quarter === 1) {
      return `${parsed.year - 1}Q4`;
    }
    return `${parsed.year}Q${parsed.quarter - 1}`;
  }
  return null;
}

function displayAdjustedScalarValueBn(company, quarterKey, fieldName) {
  const entry = company?.financials?.[quarterKey];
  if (!entry) return null;
  const rawValueBn = safeNumber(entry?.[fieldName], null);
  if (rawValueBn === null) return null;
  const displayConfig = resolveQuarterDisplayConfig(company, entry, null);
  const displayScaleFactor = safeNumber(displayConfig?.displayScaleFactor, 1);
  return rawValueBn * displayScaleFactor;
}

function resolvedRevenueGrowthPct(company, quarterKey, period = "yoy") {
  const entry = company?.financials?.[quarterKey];
  if (!entry) return null;
  const fallbackPct = period === "qoq" ? safeNumber(entry?.revenueQoqPct, null) : safeNumber(entry?.revenueYoyPct, null);
  const displayConfig = resolveQuarterDisplayConfig(company, entry, null);
  if (!displayConfig?.usesFxConversion) {
    return fallbackPct;
  }
  const priorQuarterKey = priorQuarterKeyForGrowth(quarterKey, period);
  if (!priorQuarterKey) return fallbackPct;
  const currentRevenueBn = displayAdjustedScalarValueBn(company, quarterKey, "revenueBn");
  const priorRevenueBn = displayAdjustedScalarValueBn(company, priorQuarterKey, "revenueBn");
  if (!(currentRevenueBn > 0.000001) || !(priorRevenueBn > 0.000001)) {
    return fallbackPct;
  }
  return Number((((currentRevenueBn / priorRevenueBn) - 1) * 100).toFixed(3));
}

function resolvedDisplayAdjustedGrowthPct(company, quarterKey, rawPct, period = "yoy") {
  if (rawPct === null || rawPct === undefined || rawPct === "") return null;
  const fallbackPct = safeNumber(rawPct, null);
  if (fallbackPct === null) return null;
  const entry = company?.financials?.[quarterKey];
  if (!entry) return fallbackPct;
  const displayConfig = resolveQuarterDisplayConfig(company, entry, null);
  if (!displayConfig?.usesFxConversion) {
    return fallbackPct;
  }
  const priorQuarterKey = priorQuarterKeyForGrowth(quarterKey, period);
  if (!priorQuarterKey) return fallbackPct;
  const priorEntry = company?.financials?.[priorQuarterKey];
  if (!priorEntry) return fallbackPct;
  const currentScale = safeNumber(displayConfig?.displayScaleFactor, null);
  const priorScale = safeNumber(resolveQuarterDisplayConfig(company, priorEntry, null)?.displayScaleFactor, null);
  if (!(currentScale > 0.000001) || !(priorScale > 0.000001)) {
    return fallbackPct;
  }
  return Number(((((fallbackPct / 100) + 1) * (currentScale / priorScale) - 1) * 100).toFixed(3));
}

function resolveBarQuarterDisplayConfig(company, entry = null, structurePayload = null) {
  return resolveQuarterDisplayConfig(company, entry, structurePayload);
}

function scaleBarSegmentRows(rows = [], scaleFactor = 1) {
  const scale = safeNumber(scaleFactor, 1);
  return (rows || []).map((item) => ({
    ...item,
    valueBn: Number((safeNumber(item.valueBn) * scale).toFixed(9)),
  }));
}

function applyIncrementalHalfYearBarPeriods(company, quarters = []) {
  const policy = company?.classificationPolicy || {};
  if (String(policy.displayPeriodValueMode || "").trim().toLowerCase() !== "incremental-half-year") {
    return quarters;
  }
  const halfYearByYear = new Map();
  quarters.forEach((quarter) => {
    const parsed = parseQuarterKey(quarter?.quarterKey);
    if (!parsed || parsed.quarter !== 2) return;
    halfYearByYear.set(parsed.year, quarter);
  });
  quarters.forEach((quarter) => {
    const parsed = parseQuarterKey(quarter?.quarterKey);
    if (!parsed || parsed.quarter !== 4) return;
    const firstHalf = halfYearByYear.get(parsed.year);
    if (!firstHalf) return;
    // Subtract the two statements in their common source currency first.
    // Using converted H1 and FY bars would turn FX movements into revenue.
    if (quarter.sourceCurrency !== firstHalf.sourceCurrency) return;
    const fy = safeNumber(quarter.entry?.revenueBn, null);
    const h1 = safeNumber(firstHalf.entry?.revenueBn, null);
    if (!(fy > h1 && h1 > 0)) return;
    const half = new Map(firstHalf.sourceSegmentRows.map(row => [row.key, row.valueBn]));
    const annual = quarter.sourceSegmentRows;
    const comparable = annual.length === half.size &&
      annual.every(row => half.has(row.key) && row.valueBn >= half.get(row.key));
    const nativeRows = comparable
      ? annual.map(row => ({ ...row, valueBn: row.valueBn - half.get(row.key) }))
      : [{ key: "reportedrevenue", ...BAR_SEGMENT_LABEL_OVERRIDES.reportedrevenue, valueBn: fy - h1 }];
    const total = Number(((fy - h1) * quarter.displayScaleFactor).toFixed(3));
    const scaled = scaleBarSegmentRows(nativeRows, quarter.displayScaleFactor);
    const result = reconcileBarSegmentRowsToRevenue(scaled, total);
    quarter.segmentRows = result.rows;
    quarter.segmentMap = Object.fromEntries(result.rows.map(row => [row.key, row.valueBn]));
    quarter.rawSegmentRows = scaled;
    quarter.wasReportedOnlyRaw = scaled.length === 1 && scaled[0].key === "reportedrevenue";
    quarter.rawCoverageRatio = result.coverageRatio;
    quarter.insufficientSegments = result.insufficientCoverage;
    quarter.reconciliationMode = result.reconciliationMode;
    quarter.totalRevenueBn = total;
    quarter.label = `${parsed.year} H2`;
    quarter.isDerivedIncrementalPeriod = true;
    quarter.incrementalPeriodSource = "annual-minus-half-year";
    if (quarter.reconciliationMode === "none") {
      quarter.reconciliationMode = "cumulative-to-incremental-period";
    } else if (!String(quarter.reconciliationMode || "").includes("cumulative-to-incremental-period")) {
      quarter.reconciliationMode = `${quarter.reconciliationMode}+cumulative-to-incremental-period`;
    }
  });
  return quarters;
}

function parseIsoDateToUtcMs(value) {
  const text = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const utcMs = Date.parse(`${text}T00:00:00Z`);
  return Number.isFinite(utcMs) ? utcMs : null;
}

function medianNumber(values = []) {
  const numeric = [...(values || [])].map((item) => safeNumber(item, null)).filter((item) => item !== null).sort((left, right) => left - right);
  if (!numeric.length) return null;
  const middle = Math.floor(numeric.length / 2);
  if (numeric.length % 2) return numeric[middle];
  return (numeric[middle - 1] + numeric[middle]) / 2;
}

function compareIsoDateStrings(leftValue, rightValue) {
  const leftMs = parseIsoDateToUtcMs(leftValue);
  const rightMs = parseIsoDateToUtcMs(rightValue);
  if (leftMs !== null && rightMs !== null) return leftMs - rightMs;
  if (leftMs !== null) return 1;
  if (rightMs !== null) return -1;
  const leftText = String(leftValue || "");
  const rightText = String(rightValue || "");
  if (leftText === rightText) return 0;
  return leftText > rightText ? 1 : -1;
}

function preferCanonicalBarSegmentRow(currentRow, candidateRow) {
  const filingComparison = compareIsoDateStrings(currentRow?.filingDate, candidateRow?.filingDate);
  if (filingComparison !== 0) return filingComparison < 0;
  const candidateValue = safeNumber(candidateRow?.valueBn);
  const currentValue = safeNumber(currentRow?.valueBn);
  if (Math.abs(candidateValue - currentValue) > 0.002) return candidateValue > currentValue;
  const currentNameLength = String(currentRow?.name || "").trim().length;
  const candidateNameLength = String(candidateRow?.name || "").trim().length;
  return candidateNameLength > currentNameLength;
}

function barSourceRowKey(item) {
  return normalizeLabelKey(item?.id || item?.memberKey || item?.name);
}

function applyNvidiaCurrentMarketPlatformRollup(entry, rows = []) {
  if (!Array.isArray(rows) || rows.length < 2) return rows;
  const dataCenterRows = [];
  const edgeRows = [];
  const retainedRows = [];

  rows.forEach((item) => {
    const key = canonicalBarSegmentKey("nvidia", barSourceRowKey(item), item?.name || "");
    if (key === "datacenter") {
      dataCenterRows.push(item);
      return;
    }
    if (NVIDIA_EDGE_COMPUTING_LEGACY_BAR_KEYS.has(key)) {
      edgeRows.push(item);
      return;
    }
    retainedRows.push(item);
  });

  if (!dataCenterRows.length || !edgeRows.length) return rows;

  const aggregateRows = (items, key, fallbackName, fallbackNameZh = "") => {
    const valueBn = items.reduce((sum, item) => sum + safeNumber(item?.valueBn), 0);
    if (!(valueBn > 0.02)) return null;
    const preferredSourceRow = items.reduce(
      (selected, item) => (selected && !preferCanonicalBarSegmentRow(selected, item) ? selected : item),
      null
    );
    const labelMeta = canonicalBarSegmentMeta("nvidia", key, fallbackName, fallbackNameZh);
    return {
      id: key,
      name: labelMeta.name,
      nameZh: labelMeta.nameZh,
      valueBn: Number(valueBn.toFixed(3)),
      filingDate: preferredSourceRow?.filingDate || null,
      periodEnd: preferredSourceRow?.periodEnd || entry?.periodEnd || null,
    };
  };

  return [
    aggregateRows(dataCenterRows, "datacenter", "Data Center", "数据中心"),
    aggregateRows(edgeRows, "edgecomputing", "Edge Computing", "边缘计算"),
    ...retainedRows,
  ].filter(Boolean);
}

function applyCompanyBarSegmentRollups(entry, rows = []) {
  const companyId = String(entry?.companyId || "").trim().toLowerCase();
  if (companyId === "nvidia") {
    rows = applyNvidiaCurrentMarketPlatformRollup(entry, rows);
  }
  const rollups = BAR_SEGMENT_ROLLUPS_BY_COMPANY[companyId];
  if (!rollups || !Array.isArray(rows) || !rows.length) return rows;

  let nextRows = rows.map((item) => ({ ...item }));
  Object.entries(rollups).forEach(([targetRawKey, childRawKeys]) => {
    const targetKey = normalizeLabelKey(targetRawKey);
    const childKeys = new Set((childRawKeys || []).map((key) => normalizeLabelKey(key)).filter(Boolean));
    if (!targetKey || childKeys.size < 2) return;

    const rowMap = new Map(nextRows.map((item) => [barSourceRowKey(item), item]));
    const childRows = [...childKeys].map((key) => rowMap.get(key)).filter(Boolean);
    if (childRows.length !== childKeys.size) return;

    const explicitTargetRow = rowMap.get(targetKey) || null;
    const childValueBn = childRows.reduce((sum, item) => sum + safeNumber(item?.valueBn), 0);
    if (!(childValueBn > 0.02)) return;

    const explicitTargetValueBn = safeNumber(explicitTargetRow?.valueBn, 0);
    const useExplicitTargetValue =
      explicitTargetValueBn > 0.02 &&
      explicitTargetValueBn / Math.max(childValueBn, 0.001) >= 0.82 &&
      explicitTargetValueBn / Math.max(childValueBn, 0.001) <= 1.18;
    const resolvedValueBn = useExplicitTargetValue ? explicitTargetValueBn : childValueBn;
    const labelMeta = canonicalBarSegmentMeta(companyId, targetKey, explicitTargetRow?.name || targetRawKey, explicitTargetRow?.nameZh || "");
    const preferredSourceRow = childRows.reduce(
      (selected, item) => (selected && !preferCanonicalBarSegmentRow(selected, item) ? selected : item),
      explicitTargetRow
    );

    nextRows = nextRows.filter((item) => {
      const key = barSourceRowKey(item);
      return key !== targetKey && !childKeys.has(key);
    });
    nextRows.push({
      id: targetKey,
      name: labelMeta.name || explicitTargetRow?.name || targetRawKey,
      nameZh: labelMeta.nameZh || explicitTargetRow?.nameZh || translateBusinessLabelToZh(targetRawKey),
      valueBn: Number(resolvedValueBn.toFixed(3)),
      filingDate: preferredSourceRow?.filingDate || null,
      periodEnd: preferredSourceRow?.periodEnd || entry?.periodEnd || null,
    });
  });

  return nextRows;
}

function normalizeBarSourceRows(entry, rows = []) {
  const sourceRows = disclosedRevenueRows({ id: entry?.companyId }, entry, rows);
  if (!sourceRows.length) return [];
  const revenueBn = safeNumber(entry?.revenueBn, null);
  const normalizedRows = sourceRows
    .map((item) => {
      const metricMode = normalizeLabelKey(item?.metricMode || "");
      const mixPct = safeNumber(item?.mixPct, null);
      const rawValue = safeNumber(item?.valueBn);
      // Flow widths may be reconciled for the Sankey. Bars show the disclosed amount.
      const shareLikeRow =
        revenueBn > 0.02 &&
        (metricMode === "share" || metricMode === "mix" || metricMode === "percentage");
      const resolvedSharePct = mixPct !== null && mixPct >= 0 && mixPct <= 100.5 ? mixPct : rawValue;
      const resolvedValueBn = shareLikeRow ? (revenueBn * resolvedSharePct) / 100 : rawValue;
      return {
        id: item.memberKey || item.id || item.key || item.name,
        name: item.name,
        nameZh: item.nameZh || translateBusinessLabelToZh(item.name || ""),
        valueBn: resolvedValueBn,
        filingDate: item.filingDate || null,
        periodEnd: item.periodEnd || entry?.periodEnd || null,
      };
    })
    .filter((item) => safeNumber(item.valueBn) > 0);
  // Resolve amended observations before scoring or summing child categories.
  const latest = new Map();
  for (const row of normalizedRows) {
    const key = canonicalBarSegmentKey(entry?.companyId, row.id, row.name);
    if (key && (!latest.has(key) || preferCanonicalBarSegmentRow(latest.get(key), row))) latest.set(key, row);
  }
  const rolledUpRows = applyCompanyBarSegmentRollups(entry, [...latest.values()]);
  if (String(entry?.companyId || "").toLowerCase() === "micron") {
    return normalizeMicronBarRows(entry, rolledUpRows);
  }
  return rolledUpRows;
}

function barSourceLagDaysMedian(entry, rows = []) {
  const fallbackPeriodEndMs = parseIsoDateToUtcMs(entry?.periodEnd);
  const lagDays = [...(rows || [])]
    .map((item) => {
      const filingMs = parseIsoDateToUtcMs(item?.filingDate);
      const periodEndMs = parseIsoDateToUtcMs(item?.periodEnd) || fallbackPeriodEndMs;
      if (!(filingMs && periodEndMs)) return null;
      return (filingMs - periodEndMs) / 86400000;
    })
    .filter((value) => value !== null && Number.isFinite(value));
  return medianNumber(lagDays);
}

function scoreBarSourceCandidate(entry, rows = []) {
  if (!rows.length) {
    return {
      score: -999,
      coverageRatio: null,
      topShare: null,
      lagMedianDays: null,
    };
  }
  const revenueBn = safeNumber(entry?.revenueBn, null);
  const segmentSum = rows.reduce((sum, item) => sum + safeNumber(item?.valueBn), 0);
  const count = rows.length;
  const aggregateLikeCount = rows.filter((item) => isAggregateLikeSegmentLabel(item?.name || "")).length;
  const topShare = segmentSum > 0.02 ? safeNumber(rows[0]?.valueBn) / segmentSum : 1;
  const coverageRatio = revenueBn > 0.02 ? segmentSum / revenueBn : null;
  const lagMedianDays = barSourceLagDaysMedian(entry, rows);
  let score = 0;
  score += count >= 2 ? 22 : -14;
  if (count >= 3) score += 5;
  if (count > 7) score -= (count - 7) * 4;
  if (count > 10) score -= (count - 10) * 5;
  if (coverageRatio !== null) {
    const coverageDelta = Math.abs(coverageRatio - 1);
    if (coverageDelta <= 0.08) score += 18;
    else if (coverageDelta <= 0.25) score += 10;
    else if (coverageRatio < 0.36 || coverageRatio > 1.4) score -= 18;
    else score += 2;
  }
  if (topShare > 0.84 && count >= 3) score -= 8;
  if (aggregateLikeCount >= 2 && count >= 4) score -= aggregateLikeCount * 4;
  if (lagMedianDays !== null) {
    if (lagMedianDays > 900) score -= 16;
    else if (lagMedianDays > 540) score -= 10;
    else if (lagMedianDays < -2) score -= 6;
    else if (lagMedianDays <= 260) score += 3;
  }
  return {
    score,
    coverageRatio,
    topShare,
    lagMedianDays,
  };
}

function expandBarDetailRows(company, entry, baseRows = []) {
  const detailRows = sanitizeOfficialStructureRows(entry, entry?.officialRevenueDetailGroups || [])
    .filter((item) => safeNumber(item?.valueBn) > 0.02);
  if (detailRows.length < 2 || !baseRows.length) return baseRows;
  const bridgeStyle = resolvedBarBridgeStyle(company, entry, null, baseRows);
  const totalBaseValue = baseRows.reduce((sum, item) => sum + safeNumber(item?.valueBn), 0);
  const detailRowsByTarget = new Map();
  detailRows.forEach((item) => {
    const targetLabel = item.targetId || item.targetName || item.target || item.groupName || "";
    const targetRawKey = normalizeLabelKey(targetLabel);
    const targetKey = canonicalBarSegmentKey(company?.id, targetRawKey, targetLabel);
    if (!targetKey) return;
    if (!detailRowsByTarget.has(targetKey)) {
      detailRowsByTarget.set(targetKey, []);
    }
    detailRowsByTarget.get(targetKey).push(item);
  });

  let nextRows = [...baseRows];
  detailRowsByTarget.forEach((rows, targetKey) => {
    const targetIndex = nextRows.findIndex((item) => {
      const itemKey = item.key || canonicalBarSegmentKey(company?.id, normalizeLabelKey(item.id || item.name || ""), item.name || "");
      return itemKey === targetKey;
    });
    if (targetIndex < 0) return;
    const targetRow = nextRows[targetIndex];
    const targetValueBn = safeNumber(targetRow?.valueBn);
    if (!(targetValueBn > 0.02)) return;
    const cleanedRows = rows
      .filter((item) => !isAggregateLikeSegmentLabel(item?.name || ""))
      .map((item) => ({
        id: item.memberKey || item.id || item.key || item.name,
        name: item.name,
        nameZh: item.nameZh || translateBusinessLabelToZh(item.name || ""),
        valueBn: safeNumber(item.valueBn),
        filingDate: item.filingDate || null,
        periodEnd: item.periodEnd || entry?.periodEnd || null,
      }))
      .filter((item) => safeNumber(item?.valueBn) > 0)
      .sort((left, right) => safeNumber(right?.valueBn) - safeNumber(left?.valueBn));
    if (cleanedRows.length < 2) return;
    const keyFor = row => canonicalBarSegmentKey(company?.id, row.key || row.id, row.name);
    const otherKeys = new Set(nextRows.map(keyFor));
    const childKeys = cleanedRows.map(keyFor);
    if (childKeys.some(key => !key || otherKeys.has(key)) || new Set(childKeys).size !== childKeys.length) return;
    const detailValueBn = cleanedRows.reduce((sum, item) => sum + safeNumber(item?.valueBn), 0);
    const projectedRowCount = nextRows.length - 1 + cleanedRows.length;
    const targetShare = targetValueBn / Math.max(totalBaseValue, 0.001);
    const priorityTargetKeys = new Set(["products", "product", "adrevenue"]);
    if (bridgeStyle === "xiaomi-revenue-bridge") {
      priorityTargetKeys.add("smartphonexaiot");
    }
    const targetIsAggregateLike = isAggregateLikeSegmentLabel(targetRow?.name || "");
    const shouldExpand =
      projectedRowCount <= 7 &&
      Math.abs(detailValueBn - targetValueBn) <= Math.max(0.003, 0.001 * targetValueBn) &&
      (priorityTargetKeys.has(normalizeLabelKey(targetKey)) ||
        (targetIsAggregateLike && cleanedRows.length >= 3 && targetShare >= 0.28));
    if (!shouldExpand) return;
    nextRows.splice(targetIndex, 1, ...cleanedRows);
  });

  return nextRows.sort((left, right) => safeNumber(right?.valueBn) - safeNumber(left?.valueBn));
}

function reconcileBarSegmentRowsToRevenue(rows, revenueBn) {
  const sum = rows.reduce((total, row) => total + row.valueBn, 0);
  const coverageRatio = revenueBn > 0 ? sum / revenueBn : null;
  const result = { rows, coverageRatio, insufficientCoverage: false, reconciliationMode: "none" };
  if (!(revenueBn > 0) || !rows.length) return result;
  const gap = Number((revenueBn - sum).toFixed(3));
  const tolerance = (rows.length + 1) * 0.0005;
  if (gap > tolerance) {
    return {
      ...result,
      rows: [...rows, { key: "unclassified", ...BAR_SEGMENT_LABEL_OVERRIDES.unclassified, valueBn: gap, syntheticResidual: true }],
      insufficientCoverage: true,
      reconciliationMode: "unclassified-difference",
    };
  }
  // Segment totals can include internal sales or exclude corporate adjustments.
  // Keep these values intact. Tables reconcile them against consolidated revenue.
  if (gap < -tolerance) result.reconciliationMode = "segment-total-exceeds-revenue";
  return result;
}

function selectQuarterBarSource(company, entry, structurePayload = null) {
  let rows = [];
  const candidates = [];
  const entryForNormalization =
    entry ||
    {
      revenueBn: safeNumber(structurePayload?.displayRevenueBn, null),
      periodEnd: null,
    };
  const addCandidate = (source, sourceRows = []) => {
    if (!Array.isArray(sourceRows) || !sourceRows.length) return;
    const entryWithCompanyId = entryForNormalization
      ? {
          ...entryForNormalization,
          companyId: company?.id || entryForNormalization.companyId,
          quarterKey: entryQuarterKey(company, entry) || structurePayload?.quarterKey || entryForNormalization.quarterKey || null,
        }
      : entryForNormalization;
    let normalizedRows = normalizeBarSourceRows(entryWithCompanyId, sourceRows);
    if (!normalizedRows.length) return;
    if (String(company?.id || "").toLowerCase() === "alibaba") {
      const comparableRows = buildAlibabaComparableBarRows(entryWithCompanyId, normalizedRows);
      if (comparableRows.length >= 2) {
        normalizedRows = comparableRows.map((item) => ({
          id: item.id || item.memberKey,
          memberKey: item.id || item.memberKey,
          name: item.name,
          nameZh: item.nameZh,
          valueBn: item.valueBn,
          filingDate: item.filingDate || null,
          periodEnd: item.periodEnd || entry?.periodEnd || null,
        }));
      }
    } else if (entry) {
      normalizedRows = expandBarDetailRows(company, entry, normalizedRows);
    }
    if (!normalizedRows.length) return;
    normalizedRows = normalizedRows.sort((left, right) => safeNumber(right.valueBn) - safeNumber(left.valueBn));
    const quality = scoreBarSourceCandidate(entryForNormalization, normalizedRows);
    candidates.push({
      source,
      rows: normalizedRows,
      ...quality,
    });
  };

  addCandidate("structure-history", Array.isArray(structurePayload?.segments) ? structurePayload.segments : []);
  addCandidate("official-segments", Array.isArray(entry?.officialRevenueSegments) ? entry.officialRevenueSegments : []);
  let selectedCandidate = null;
  if (candidates.length) {
    candidates.sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      const leftCoverageDelta = left.coverageRatio === null ? Number.POSITIVE_INFINITY : Math.abs(left.coverageRatio - 1);
      const rightCoverageDelta = right.coverageRatio === null ? Number.POSITIVE_INFINITY : Math.abs(right.coverageRatio - 1);
      if (leftCoverageDelta !== rightCoverageDelta) return leftCoverageDelta - rightCoverageDelta;
      if (right.rows.length !== left.rows.length) return right.rows.length - left.rows.length;
      const sourcePriority = {
        "official-segments": 3,
        "official-groups": 2,
        "structure-history": 1,
      };
      return (sourcePriority[right.source] || 0) - (sourcePriority[left.source] || 0);
    });
    selectedCandidate = candidates[0];
    rows = selectedCandidate.rows;
  }

  if (!rows.length) {
    const fallbackRevenue = safeNumber(entry?.revenueBn, safeNumber(structurePayload?.displayRevenueBn, null));
    if (fallbackRevenue > 0.02) {
      rows = [
        {
          id: "reportedrevenue",
          name: "Reported revenue",
          nameZh: "报告营收",
          valueBn: fallbackRevenue,
        },
      ];
    }
  }

  const mergedByKey = new Map();
  rows.forEach((item) => {
    const rawKey = item.id || item.name;
    const key = canonicalBarSegmentKey(company?.id, rawKey, item.name || "");
    const valueBn = safeNumber(item.valueBn);
    if (!key || valueBn <= 0) return;
    const canonicalMeta = canonicalBarSegmentMeta(company?.id, key, item.name || "Segment", item.nameZh || "");
    const candidateRow = {
      key,
      name: canonicalMeta.name || item.name || "Segment",
      nameZh: canonicalMeta.nameZh || item.nameZh || translateBusinessLabelToZh(item.name || "Segment"),
      valueBn,
      filingDate: item.filingDate || null,
      periodEnd: item.periodEnd || null,
    };
    if (!mergedByKey.has(key)) {
      mergedByKey.set(key, candidateRow);
      return;
    }
    const existingRow = mergedByKey.get(key);
    const preferredRow = preferCanonicalBarSegmentRow(existingRow, candidateRow) ? candidateRow : existingRow;
    mergedByKey.set(key, preferredRow);
  });

  const normalizedMergedRows = [...mergedByKey.values()]
    .sort((left, right) => safeNumber(right.valueBn) - safeNumber(left.valueBn));
  if (String(company?.id || "").toLowerCase() === "alibaba") {
    const comparableRows = buildAlibabaComparableBarRows(entryForNormalization, normalizedMergedRows);
    if (comparableRows.length >= 2) {
      return {
        rows: comparableRows
          .map((item) => ({
            key: item.id || item.memberKey,
            name: item.name,
            nameZh: item.nameZh,
            valueBn: item.valueBn,
            filingDate: item.filingDate || null,
            periodEnd: item.periodEnd || null,
          }))
          .filter((item) => item.key && safeNumber(item.valueBn) > 0),
        source: selectedCandidate?.source || "alibaba-comparable-groups",
        score: selectedCandidate?.score ?? null,
        coverageRatio: selectedCandidate?.coverageRatio ?? null,
        topShare: selectedCandidate?.topShare ?? null,
        lagMedianDays: selectedCandidate?.lagMedianDays ?? null,
      };
    }
  }
  return {
    rows: normalizedMergedRows,
    source: selectedCandidate?.source || (normalizedMergedRows.length === 1 && normalizedMergedRows[0]?.key === "reportedrevenue" ? "fallback-reported" : "none"),
    score: selectedCandidate?.score ?? null,
    coverageRatio: selectedCandidate?.coverageRatio ?? null,
    topShare: selectedCandidate?.topShare ?? null,
    lagMedianDays: selectedCandidate?.lagMedianDays ?? null,
  };
}

function normalizeQuarterSegmentsForBar(company, entry, structurePayload = null) {
  return selectQuarterBarSource(company, entry, structurePayload).rows;
}

const BAR_TAXONOMY_BREAK_OVERRIDES = Object.freeze({
  // Historical rollups may keep the same chart key across a change of scope.
  // List the affected display keys, including aliases used by later windows.
  alibaba: Object.freeze([
    Object.freeze({
      quarterKey: "2023Q2",
      labelZh: "Q1 FY24 起分部口径调整",
      labelEn: "Segment taxonomy changed from Q1 FY24",
      id: "alibaba-fy24",
      affectedKeys: ["alibabachinaecommercegroup", "alidcg", "cloudintelligencegroup", "allothers",
        "alibabaecommercegroup", "aicloudandcomputeservices"],
    }),
    Object.freeze({
      quarterKey: "2026Q2",
      labelZh: "Q1 FY27 起分部口径调整",
      labelEn: "Segment taxonomy changed from Q1 FY27",
      id: "alibaba-fy27",
      affectedKeys: ["alibabaecommercegroup", "aicloudandcomputeservices", "ailabsandapplications"],
    }),
  ]),
  amazon: Object.freeze([
    Object.freeze({
      quarterKey: "2020Q3",
      labelZh: "Q3 FY20 起按官方重列拆分广告收入",
      labelEn: "Advertising restated from Q3 FY20",
      id: "amazon-fy20-q3",
      affectedKeys: ["advertisingservices", "otherservices"],
    }),
  ]),
  oracle: Object.freeze([
    Object.freeze({
      quarterKey: "2025Q3",
      labelZh: "Q1 FY26 起分部口径调整",
      labelEn: "Segment taxonomy changed from Q1 FY26",
      id: "oracle-fy26",
      affectedKeys: ["cloud", "software"],
    }),
  ]),
});

function barTaxonomyBreakSignature(quarter) {
  return [...new Set((quarter?.segmentRows || [])
    .map((item) => normalizeLabelKey(item?.key || item?.memberKey || item?.id || item?.name))
    .filter((key) => key && key !== "reportedrevenue" && key !== "otherrevenue" && key !== "othersegmentscombined" && key !== "unclassified"))]
    .sort();
}

function barTaxonomyBreakRowMap(quarter) {
  const totalRevenueBn = Math.max(safeNumber(quarter?.totalRevenueBn, 0), 0.001);
  return new Map((quarter?.segmentRows || [])
    .map((item) => {
      const key = normalizeLabelKey(item?.key || item?.memberKey || item?.id || item?.name);
      if (!key || key === "reportedrevenue" || key === "otherrevenue" || key === "othersegmentscombined" || key === "unclassified") return null;
      return [key, {
        key,
        name: item?.name || item?.nameZh || key,
        share: safeNumber(item?.valueBn) / totalRevenueBn,
      }];
    })
    .filter(Boolean));
}

function taxonomySignatureDistance(leftKeys = [], rightKeys = []) {
  const leftSet = new Set(leftKeys);
  const rightSet = new Set(rightKeys);
  const union = new Set([...leftSet, ...rightSet]);
  const commonCount = [...leftSet].filter((key) => rightSet.has(key)).length;
  return {
    commonCount,
    unionCount: union.size,
    jaccard: union.size ? commonCount / union.size : 1,
    diffCount: [...union].filter((key) => leftSet.has(key) !== rightSet.has(key)).length,
  };
}

function buildBarTaxonomyBreaks(company, visibleQuarters = []) {
  const normalizedCompanyId = String(company?.id || "").trim().toLowerCase();
  const breaks = [];
  const seenQuarterKeys = new Set();
  (BAR_TAXONOMY_BREAK_OVERRIDES[normalizedCompanyId] || []).forEach((item) => {
    const quarterIndex = visibleQuarters.findIndex((quarter) => quarter?.quarterKey === item.quarterKey);
    if (quarterIndex < 0) return;
    const quarter = visibleQuarters[quarterIndex];
    breaks.push({
      id: item.id || `${normalizedCompanyId}-${item.quarterKey}`,
      quarterKey: item.quarterKey,
      quarterIndex,
      label: quarter?.label || item.quarterKey,
      labelZh: item.labelZh || `${quarter?.label || item.quarterKey} 起分部口径调整`,
      labelEn: item.labelEn || `${quarter?.label || item.quarterKey} taxonomy change`,
      affectedKeys: item.affectedKeys,
      manual: true,
    });
    seenQuarterKeys.add(item.quarterKey);
  });
  if (normalizedCompanyId === "alibaba") {
    return breaks;
  }
  const maxAutomaticBreaks = new Set(["netease"]).has(normalizedCompanyId) ? 1 : 4;

  for (let index = 1; index < visibleQuarters.length; index += 1) {
    const previousQuarter = visibleQuarters[index - 1];
    const quarter = visibleQuarters[index];
    if (!quarter?.quarterKey || seenQuarterKeys.has(quarter.quarterKey)) continue;
    if (previousQuarter.insufficientSegments || quarter.insufficientSegments) continue;
    const source = String(quarter?.rawSegmentSource || "");
    const usesTopLevelOfficialSource =
      source === "official-segments" ||
      source === "structure-history";
    if (!usesTopLevelOfficialSource) continue;

    const previousKeys = barTaxonomyBreakSignature(previousQuarter);
    const currentKeys = barTaxonomyBreakSignature(quarter);
    if (previousKeys.length < 2 || currentKeys.length < 2) continue;
    if (previousKeys.join("|") === currentKeys.join("|")) continue;

    const nextQuarter = visibleQuarters[index + 1] || null;
    const nextKeys = barTaxonomyBreakSignature(nextQuarter);
    if (nextKeys.length && nextKeys.join("|") === previousKeys.join("|")) {
      continue;
    }

    const distance = taxonomySignatureDistance(previousKeys, currentKeys);
    const previousMap = barTaxonomyBreakRowMap(previousQuarter);
    const currentMap = barTaxonomyBreakRowMap(quarter);
    const changedKeys = [...new Set([...previousKeys, ...currentKeys])]
      .filter((key) => previousMap.has(key) !== currentMap.has(key));
    const largestChangedShare = changedKeys.reduce(
      (maxShare, key) => Math.max(maxShare, safeNumber(previousMap.get(key)?.share), safeNumber(currentMap.get(key)?.share)),
      0
    );
    const looksLikeOtherBucketRename =
      changedKeys.length === 2 &&
      previousKeys.length === currentKeys.length &&
      changedKeys.every((key) => {
        const label = normalizeSegmentLabel(previousMap.get(key)?.name || currentMap.get(key)?.name || key);
        return label.includes("other") || label.includes("others") || label.includes("innovative");
      });
    if (looksLikeOtherBucketRename) continue;
    if (largestChangedShare < 0.12) continue;

    const styleChanged =
      String(previousQuarter?.bridgeStyle || "") &&
      String(quarter?.bridgeStyle || "") &&
      String(previousQuarter.bridgeStyle) !== String(quarter.bridgeStyle);
    const schemaTagChanged = String(previousQuarter?.segmentSchemaTag || "") !== String(quarter?.segmentSchemaTag || "");
    const significantBreak =
      styleChanged ||
      (schemaTagChanged && distance.jaccard <= 0.86) ||
      distance.jaccard <= 0.82;
    if (!significantBreak) continue;

    breaks.push({
      id: `${normalizedCompanyId}-${quarter.quarterKey}`,
      quarterKey: quarter.quarterKey,
      quarterIndex: index,
      label: quarter.label || quarter.quarterKey,
      labelZh: `${quarter.label || quarter.quarterKey} 起分部口径调整`,
      labelEn: `${quarter.label || quarter.quarterKey} taxonomy change`,
      affectedKeys: changedKeys,
      manual: false,
    });
    seenQuarterKeys.add(quarter.quarterKey);
    if (breaks.length >= maxAutomaticBreaks) break;
  }
  return breaks;
}

const BAR_RECAST_HISTORIES = {
  microsoft: {
    sourceUrl: "https://www.sec.gov/Archives/edgar/data/789019/000119312526380280/d291965dex991.htm",
    firstQuarter: "2024Q3",
    segments: [
      { memberKey: "agentsandinfra", name: "Agents and Infra", nameZh: "智能体与基础设施" },
      { memberKey: "devicesandconsumer", name: "Devices and Consumer", nameZh: "设备与消费者" },
    ],
    quarters: {
      "2024Q3": [50.476, 15.109], "2024Q4": [52.766, 16.866],
      "2025Q1": [54.763, 15.303], "2025Q2": [60.778, 15.663],
      "2025Q3": [61.672, 16.001], "2025Q4": [64.441, 16.832],
      "2026Q1": [67.438, 15.448], "2026Q2": [74.576, 15.431],
    },
  },
};

function canUseRecastBarHistory(company, quarterKey) {
  const config = BAR_RECAST_HISTORIES[company?.id];
  return !!config && !!parseQuarterKey(quarterKey) && quarterSortValue(quarterKey) >= quarterSortValue(config.firstQuarter);
}

function buildRecastBarCompany(company) {
  const config = BAR_RECAST_HISTORIES[company.id];
  // Overlay the official restatement on the existing history. Earlier periods
  // retain their reported categories and must not disappear from the window.
  const financials = { ...company.financials };
  const quarters = { ...company.officialRevenueStructureHistory?.quarters };
  Object.entries(config.quarters).forEach(([key, values]) => {
    const [year, quarter] = [Number(key.slice(0, 4)), Number(key.slice(-1))];
    const fiscalYear = quarter >= 3 ? year + 1 : year;
    const fiscalQuarter = (quarter + 1) % 4 + 1;
    const rows = config.segments.map((segment, index) => ({ ...segment, valueBn: values[index],
      sourceUrl: config.sourceUrl, sourceForm: "FY27 segment history as restated, slide 15", filingDate: "2026-09-02" }));
    financials[key] = { ...company.financials?.[key], calendarQuarter: key,
      fiscalLabel: `FY${fiscalYear} Q${fiscalQuarter}`, fiscalYear: String(fiscalYear), fiscalQuarter: `Q${fiscalQuarter}`,
      periodEnd: `${year}-${String(quarter * 3).padStart(2, "0")}-${quarter === 1 || quarter === 4 ? 31 : 30}`,
      statementCurrency: "USD", displayCurrency: "USD", displayScaleFactor: 1,
      revenueBn: Number((values[0] + values[1]).toFixed(3)), officialRevenueSegments: rows,
      officialRevenueStyle: "segment-bridge" };
    quarters[key] = { style: "segment-bridge", segments: rows };
  });
  return { ...company, quarters: [...new Set([...(company.quarters || []), ...Object.keys(financials)])], financials,
    officialRevenueStructureHistory: { quarters } };
}

function buildRevenueSegmentBarHistory(company, anchorQuarterKey, maxQuarters = 30, options = {}) {
  if (options.basis === "recast" && BAR_RECAST_HISTORIES[company?.id]) {
    if (!canUseRecastBarHistory(company, anchorQuarterKey)) return null;
    const history = buildRevenueSegmentBarHistory(buildRecastBarCompany(company), anchorQuarterKey, maxQuarters, { ...options, basis: "reported" });
    if (!history) return history;
    const firstQuarter = BAR_RECAST_HISTORIES[company.id].firstQuarter;
    const taxonomyBreaks = history.taxonomyBreaks.filter(item => {
      const index = history.quarters.findIndex(q => q.quarterKey === item.quarterKey);
      return index > 0 && barTaxonomyBreakSignature(history.quarters[index - 1]).join("|") !== barTaxonomyBreakSignature(history.quarters[index]).join("|");
    }).map(item => item.quarterKey === firstQuarter ? { ...item,
      labelZh: "Q1 FY25 起采用官方重列", labelEn: "Official restatement from Q1 FY25" } : item);
    return { ...history, basis: "recast", recastFirstQuarter: firstQuarter, taxonomyBreaks,
      recastSourceUrl: BAR_RECAST_HISTORIES[company.id].sourceUrl,
      basisNoteZh: "Q1 FY25 起按 FY2027 两分部口径重列 · 更早季度保留原分类",
      basisNoteEn: "FY2027 segments from Q1 FY25 · Earlier quarters retain their original categories" };
  }
  const structureQuarterMap =
    company?.officialRevenueStructureHistory?.quarters && typeof company.officialRevenueStructureHistory.quarters === "object"
      ? company.officialRevenueStructureHistory.quarters
      : {};
  const financialQuarterKeys = Array.isArray(company?.quarters) ? company.quarters : [];
  const structureQuarterKeys = Object.keys(structureQuarterMap || {});
  const candidateQuarterKeys =
    [...new Set([...financialQuarterKeys, ...structureQuarterKeys])]
      .filter((quarterKey) => /^\d{4}Q[1-4]$/.test(quarterKey))
      .sort((left, right) => quarterSortValue(left) - quarterSortValue(right));
  const quarterKeys = filterQuarterKeysByClassificationPolicy(company, candidateQuarterKeys);
  if (!quarterKeys.length) return null;
  const allValidQuarterKeys = quarterKeys.filter((quarterKey) => {
    const entry = company?.financials?.[quarterKey];
    const structurePayload = structureQuarterMap?.[quarterKey];
    if (String(company?.id || "").toLowerCase() === "visa" && !visaQuarterHasAddableRevenueCategoryTaxonomy(entry, structurePayload)) {
      return false;
    }
    const structureSegments = Array.isArray(structurePayload?.segments) ? structurePayload.segments : [];
    const structureSum = structureSegments.reduce((sum, item) => sum + safeNumber(item?.valueBn), 0);
    const hasRevenue = safeNumber(entry?.revenueBn, null) > 0.02 || safeNumber(structurePayload?.displayRevenueBn, null) > 0.02 || structureSum > 0.02;
    const hasSegments =
      (Array.isArray(entry?.officialRevenueSegments) && entry.officialRevenueSegments.some((item) => safeNumber(item?.valueBn) > 0.02)) ||
      structureSegments.some((item) => safeNumber(item?.valueBn) > 0.02);
    return hasRevenue || hasSegments;
  });
  if (!allValidQuarterKeys.length) return null;

  const windowSize = Math.max(1, Math.floor(safeNumber(maxQuarters, 30)));
  const resolvedAnchorQuarterKey =
    (anchorQuarterKey && parseQuarterKey(anchorQuarterKey) && anchorQuarterKey) || allValidQuarterKeys[allValidQuarterKeys.length - 1] || null;
  if (!resolvedAnchorQuarterKey) return null;
  const anchorSort = quarterSortValue(resolvedAnchorQuarterKey);
  const anchorBoundKeys = allValidQuarterKeys.filter((quarterKey) => quarterSortValue(quarterKey) <= anchorSort);
  const selectedQuarterKeys = anchorBoundKeys.slice(-windowSize);
  if (!selectedQuarterKeys.length) return null;
  const displayPeriodTypes = Array.isArray(company?.classificationPolicy?.displayPeriodTypes)
    ? company.classificationPolicy.displayPeriodTypes.map((item) => String(item || "").trim().toLowerCase()).filter(Boolean)
    : [];
  const usesNonQuarterDisplayWindow =
    !!company?.classificationPolicy?.displayOfficiallyClassifiedPeriodsOnly &&
    displayPeriodTypes.some((item) => item === "half-year" || item === "annual");
  const requestedWindowCount =
    usesNonQuarterDisplayWindow || selectedQuarterKeys.length < windowSize ? selectedQuarterKeys.length : windowSize;
  const windowUnitLabel = usesNonQuarterDisplayWindow ? "periods" : "quarters";
  const windowUnitLabelZh = usesNonQuarterDisplayWindow ? "个披露期" : "个季度";
  const includeAllQuarters = options?.includeAllQuarters === true;
  const historyQuarterKeys = allValidQuarterKeys;

  const quarters = historyQuarterKeys.map((quarterKey) => {
    const entry = company.financials?.[quarterKey] || null;
    const structurePayload = structureQuarterMap?.[quarterKey] || null;
    const sourceSelection = selectQuarterBarSource(company, entry, structurePayload);
    const rawSegments = sourceSelection.rows;
    const displayConfig = resolveBarQuarterDisplayConfig(company, entry, structurePayload);
    const scaledSegments = scaleBarSegmentRows(rawSegments, displayConfig.displayScaleFactor);
    const scaledSegmentSum = scaledSegments.reduce((sum, item) => sum + safeNumber(item.valueBn), 0);
    const revenueBnRaw = safeNumber(entry?.revenueBn, null);
    const revenueBnDisplay = revenueBnRaw > 0.02 ? revenueBnRaw * safeNumber(displayConfig.displayScaleFactor, 1) : null;
    const structureDisplayRevenueBn = safeNumber(structurePayload?.displayRevenueBn, null);
    const isVisaAddableRevenueCategoryQuarter =
      String(company?.id || "").toLowerCase() === "visa" && visaRowsUseAddableRevenueCategoryTaxonomy(scaledSegments);
    const resolvedRevenueBn =
      isVisaAddableRevenueCategoryQuarter && scaledSegmentSum > 0.02
        ? scaledSegmentSum
        : revenueBnDisplay > 0.02
        ? revenueBnDisplay
        : structureDisplayRevenueBn > 0.02
          ? structureDisplayRevenueBn
          : scaledSegmentSum;
    const wasReportedOnlyRaw = scaledSegments.length === 1 && scaledSegments[0].key === "reportedrevenue";
    const rawSegmentKeys = [...new Set(scaledSegments.map((item) => item.key).filter(Boolean))].sort();
    const methodTag = resolvedBarBridgeStyle(company, entry, structurePayload, scaledSegments);
    const segmentSchemaTag = methodTag ? `style:${methodTag}` : rawSegmentKeys.length ? `keys:${rawSegmentKeys.join("|")}` : "schema:unknown";
    const segmentSchemaFamily =
      methodTag ||
      (rawSegmentKeys.length >= 2 ? `legacy:${rawSegmentKeys.slice(0, 3).join("|")}` : rawSegmentKeys.length === 1 ? `single:${rawSegmentKeys[0]}` : "unknown");
    const reconciled = isVisaAddableRevenueCategoryQuarter
      ? {
          rows: scaledSegments,
          coverageRatio: 1,
          insufficientCoverage: false,
          reconciliationMode: "official-gross-components",
        }
      : reconcileBarSegmentRowsToRevenue(scaledSegments, resolvedRevenueBn);
    const segmentRows = reconciled.rows;
    const segmentMap = Object.fromEntries(segmentRows.map((item) => [item.key, safeNumber(item.valueBn)]));
    return {
      quarterKey,
      entry,
      structurePayload,
      label: formatBarQuarterLabel(entry, quarterKey),
      segmentMap,
      segmentRows,
      totalRevenueBn: Number(safeNumber(resolvedRevenueBn).toFixed(3)),
      displayCurrency: displayConfig.displayCurrency,
      sourceCurrency: displayConfig.sourceCurrency,
      displayScaleFactor: Number(safeNumber(displayConfig.displayScaleFactor, 1).toFixed(6)),
      hasRevenueValue: safeNumber(resolvedRevenueBn, null) > 0.02,
      hasRawSegments: scaledSegments.length > 0,
      wasReportedOnlyRaw,
      rawCoverageRatio: reconciled.coverageRatio,
      insufficientSegments: !!reconciled.insufficientCoverage,
      reconciliationMode: reconciled.reconciliationMode,
      segmentSchemaTag,
      segmentSchemaFamily,
      isImputedSegments: false,
      isBackfilledSegments: false,
      isSmoothedSegments: false,
      isMissingQuarterData: false,
      bridgeStyle: methodTag || null,
      hasDerivedComponents: (entry?.officialRevenueSegments || []).some(row => row.valueMethod === "consolidated-less-disclosed-components"),
      sourceSegmentRows: rawSegments,
      rawSegmentRows: scaledSegments,
      rawSegmentSource: sourceSelection.source,
      rawSegmentSourceScore: sourceSelection.score,
    };
  });

  applyIncrementalHalfYearBarPeriods(company, quarters);

  const visibleKeys = new Set(includeAllQuarters ? anchorBoundKeys : selectedQuarterKeys);
  let visibleQuarters = quarters.filter(quarter => visibleKeys.has(quarter.quarterKey));
  let preferredOrder = [];
  if (String(company?.id || "").toLowerCase() === "alibaba") {
    const usesFy27Taxonomy = usesAlibabaFy27BarTaxonomy(visibleQuarters.at(-1)?.segmentRows || []);
    preferredOrder = (usesFy27Taxonomy ? ALIBABA_BAR_FY27_SEGMENTS : ALIBABA_BAR_COMPARABLE_SEGMENTS).map(row => row.key);
    if (usesFy27Taxonomy) {
      const fy27HistoryKeys = {
        alibabaecommercegroup: ["alibabaecommercegroup", "alibabachinaecommercegroup", "alidcg"],
        aicloudandcomputeservices: ["aicloudandcomputeservices", "cloudintelligencegroup"],
        ailabsandapplications: ["ailabsandapplications"],
        allothers: ["allothers"],
      };
      visibleQuarters = visibleQuarters.map((quarter) => {
        const rowMap = new Map((quarter.segmentRows || []).map((item) => [normalizeLabelKey(item?.key), item]));
        const segmentRows = ALIBABA_BAR_FY27_SEGMENTS
          .map((segment) => {
            const matchedRows = (fy27HistoryKeys[segment.key] || [])
              .map((key) => rowMap.get(key))
              .filter(Boolean);
            const valueBn = matchedRows.reduce((sum, item) => sum + safeNumber(item?.valueBn), 0);
            if (!(valueBn > 0)) return null;
            return {
              key: segment.key,
              name: segment.name,
              nameZh: segment.nameZh,
              valueBn: Number(valueBn.toFixed(3)),
              filingDate: matchedRows.map((item) => item?.filingDate).filter(Boolean).sort(compareIsoDateStrings).pop() || null,
              periodEnd: matchedRows.map((item) => item?.periodEnd).find(Boolean) || quarter?.entry?.periodEnd || null,
              historicalTaxonomyBridge: !usesAlibabaFy27BarTaxonomy(quarter.segmentRows || []),
            };
          })
          .filter(Boolean);
        // Keep any new or unclassified fields outside the explicit rollup.
        const mapped = new Set(Object.values(fy27HistoryKeys).flat());
        segmentRows.push(...quarter.segmentRows.filter(row => !mapped.has(row.key)));
        return {
          ...quarter,
          segmentRows,
          segmentMap: Object.fromEntries(segmentRows.map((item) => [item.key, safeNumber(item.valueBn)])),
        };
      });
    }
  }

  const fullHistoryTotals = new Map();
  quarters.forEach((quarter) => {
    quarter.segmentRows.forEach((item) => {
      if (!item?.key) return;
      fullHistoryTotals.set(item.key, (fullHistoryTotals.get(item.key) || 0) + safeNumber(item.valueBn));
    });
  });
  const fullHistorySegmentKeys = [...fullHistoryTotals.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([key]) => key);

  // Pick the same product group across windows. Never fold an unexplained
  // difference, a whole-company total, or an explicitly disclosed "Other" into it.
  const protectedKeys = new Set(["unclassified", "reportedrevenue", "otherrevenue", "othersegments", "otherproducts"]);
  const groupProducts = fullHistorySegmentKeys.length > 10 && quarters.some(q => q.segmentRows.length > 9);
  if (groupProducts) {
    const retained = new Set(fullHistorySegmentKeys.filter(key => protectedKeys.has(key)));
    for (const key of fullHistorySegmentKeys) {
      if (retained.size >= 8) break;
      retained.add(key);
    }
    visibleQuarters = visibleQuarters.map(quarter => {
      const grouped = quarter.segmentRows.filter(row => !retained.has(row.key));
      if (!grouped.length) return quarter;
      const valueBn = Number(grouped.reduce((sum, row) => sum + row.valueBn, 0).toFixed(9));
      const segmentRows = quarter.segmentRows.filter(row => retained.has(row.key));
      segmentRows.push({ key: "othersegmentscombined", name: "Remaining categories", nameZh: "其余类别合计", valueBn });
      return { ...quarter, segmentRows, segmentMap: Object.fromEntries(segmentRows.map(row => [row.key, row.valueBn])) };
    });
  }
  const totals = new Map();
  const nameRegistry = new Map();
  for (const quarter of visibleQuarters) {
    for (const row of quarter.segmentRows) {
      totals.set(row.key, (totals.get(row.key) || 0) + row.valueBn);
      nameRegistry.set(row.key, row);
    }
  }
  const order = [...preferredOrder, ...fullHistorySegmentKeys];
  const sortedSegmentKeys = [...new Set([...order, ...totals.keys()])].filter(key => totals.has(key));
  if (!sortedSegmentKeys.length) return null;

  const stableColorSegmentKeys = [
    ...fullHistorySegmentKeys,
    ...sortedSegmentKeys.filter((segmentKey) => !fullHistoryTotals.has(segmentKey)),
  ];
  const colorBySegment = stableBarColorMap(company?.id, stableColorSegmentKeys);

  const segmentStats = sortedSegmentKeys.map((segmentKey) => ({
    key: segmentKey,
    totalValueBn: Number(safeNumber(totals.get(segmentKey)).toFixed(3)),
    name: nameRegistry.get(segmentKey)?.name || "Segment",
    nameZh: nameRegistry.get(segmentKey)?.nameZh || translateBusinessLabelToZh(nameRegistry.get(segmentKey)?.name || "Segment"),
    color: colorBySegment[segmentKey],
  }));

  const displayCurrencySet = [...new Set(visibleQuarters.map((item) => item.displayCurrency).filter(Boolean))];
  const sourceCurrencySet = [...new Set(visibleQuarters.map((item) => item.sourceCurrency).filter(Boolean))];
  const convertedQuarterCount = visibleQuarters.filter((item) => Math.abs(safeNumber(item.displayScaleFactor, 1) - 1) > 0.000001).length;
  const availableQuarterCount = visibleQuarters.filter((item) => item.hasRevenueValue).length;
  const missingQuarterCount = Math.max(0, visibleQuarters.length - availableQuarterCount);
  const imputedQuarterCount = visibleQuarters.filter((item) => item.isImputedSegments).length;
  const smoothedQuarterCount = visibleQuarters.filter((item) => item.isSmoothedSegments).length;
  const reportedSegmentQuarterCount = visibleQuarters.filter((item) => item.hasRawSegments && !item.wasReportedOnlyRaw && !item.insufficientSegments).length;
  const primaryDisplayCurrency = displayCurrencySet.length === 1 ? displayCurrencySet[0] : "MIXED";
  const maxStackRevenueBn = Math.max(
    ...visibleQuarters.map((item) =>
      Object.values(item.segmentMap || {}).reduce((sum, value) => sum + safeNumber(value), 0)
    ),
    1
  );

  return {
    quarters: visibleQuarters,
    segmentStats,
    colorBySegment,
    stackOrder: sortedSegmentKeys.slice().reverse(),
    maxRevenueBn: Math.max(
      ...visibleQuarters.map((item) => safeNumber(item.totalRevenueBn)),
      maxStackRevenueBn,
      1
    ),
    maxStackRevenueBn,
    anchorQuarterKey: selectedQuarterKeys[selectedQuarterKeys.length - 1] || null,
    requestedQuarterCount: requestedWindowCount,
    availableQuarterCount,
    missingQuarterCount,
    reportedSegmentQuarterCount,
    imputedQuarterCount,
    smoothedQuarterCount,
    convertedQuarterCount,
    taxonomyBreaks: buildBarTaxonomyBreaks(company, visibleQuarters),
    windowUnitLabel,
    windowUnitLabelZh,
    displayCurrencySet,
    sourceCurrencySet,
    displayCurrency: primaryDisplayCurrency,
    primaryDisplayCurrency,
  };
}

function barChartUnitSpec(history) {
  const currency = String(history?.primaryDisplayCurrency || "USD").toUpperCase();
  const maxRevenueBn = safeNumber(history?.maxRevenueBn, 0);
  const unitValueBn = maxRevenueBn > 0 && maxRevenueBn < 3 ? 0.1 : 1;
  const displayValue = (valueBn) => safeNumber(valueBn) / unitValueBn;

  if (currentChartLanguage() === "en") {
    if (currency === "MIXED") {
      return {
        currency,
        unitValueBn,
        displayValue,
        line1: "Mixed",
        line2: "currencies",
      };
    }
    return {
      currency,
      unitValueBn,
      displayValue,
      line1: currency === "USD" ? "In $" : `In ${currency}`,
      line2: unitValueBn >= 1 ? "billion" : "100 million",
    };
  }
  if (currency === "MIXED") {
    return {
      currency,
      unitValueBn,
      displayValue,
      line1: "单位",
      line2: "混合币种",
    };
  }
  if (currency === "USD") {
    return {
      currency,
      unitValueBn,
      displayValue,
      line1: "单位",
      line2: unitValueBn >= 1 ? "十亿美元" : "亿美元",
    };
  }
  return {
    currency,
    unitValueBn,
    displayValue,
    line1: "单位",
    line2: unitValueBn >= 1 ? `${currency} 十亿` : `${currency} 亿`,
  };
}

function barSegmentTreatment(company, quarter, focusKey) {
  const bridge = quarter.segmentRows?.some(row => row.historicalTaxonomyBridge && (!focusKey || focusKey === row.key));
  const derived = quarter.hasDerivedComponents && (!focusKey || quarter.entry?.officialRevenueSegments?.some(row =>
    row.valueMethod === "consolidated-less-disclosed-components" &&
    canonicalBarSegmentKey(company?.id, row.memberKey, row.name) === focusKey
  ));
  return { bridge, derived };
}

function formatBarSegmentValue(valueBn, history) {
  const unitSpec = barChartUnitSpec(history);
  const numeric = unitSpec.displayValue(valueBn);
  if (numeric > 0 && numeric < .05) return String(Number(numeric.toPrecision(2)));
  if (numeric >= 100) return `${Math.round(numeric)}`;
  if (Math.abs(numeric - Math.round(numeric)) < 0.05) return `${Math.round(numeric)}`;
  return numeric.toFixed(numeric >= 10 ? 0 : 1).replace(/\.0$/, "");
}

function barAxisUnitLines(history) {
  const unitSpec = barChartUnitSpec(history);
  return {
    line1: unitSpec.line1,
    line2: unitSpec.line2,
  };
}
