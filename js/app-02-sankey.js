function renderPixelReplicaSvg(snapshot, geometryOptions = {}) {
  if (snapshot?.bridgeCoverageMode === "revenue-only") {
    return renderRevenueOnlyReplicaSvg(snapshot);
  }
  // Resolve the financial skeleton in the primary design language, then lay
  // out translated text around it. Text wrapping must not move profit stages
  // or change the scale used for monetary thickness when switching language.
  let sharedCore = null;
  if (!geometryOptions.captureCore && currentChartLanguage() !== "zh") {
    const displayLanguage = state.uiLanguage;
    try {
      state.uiLanguage = "zh";
      sharedCore = renderPixelReplicaSvg(snapshot, { captureCore: true });
    } finally {
      state.uiLanguage = displayLanguage;
    }
  }
  const canvas = sharedCore?.canvas || snapshotCanvasSize(snapshot);
  const width = canvas.width;
  const height = canvas.height;
  const leftShiftX = safeNumber(canvas.leftShiftX, 0);
  const topCanvasPaddingY = safeNumber(canvas.topCanvasPaddingY, 0);
  const verticalScale = Math.max(height - topCanvasPaddingY, 1) / canvas.designHeight;
  const scaleY = (value) => value * verticalScale;
  const layoutY = (value, fallback) => scaleY(safeNumber(value, fallback));
  const shiftCanvasX = (value, fallback) => safeNumber(value, fallback) + leftShiftX;
  const ribbonCurve = Math.max(safeNumber(snapshot.ribbon?.curveFactor, 0.5), 0.48);
  const ribbonSource = snapshot.ribbon || {};
  const ribbonOptions = {
    curveFactor: ribbonCurve,
    topStartBias: safeNumber(ribbonSource.topStartBias, 0.18),
    topEndBias: safeNumber(ribbonSource.topEndBias, 0.82),
    bottomStartBias: safeNumber(ribbonSource.bottomStartBias, 0.18),
    bottomEndBias: safeNumber(ribbonSource.bottomEndBias, 0.82),
    startCurveFactor: Math.max(safeNumber(ribbonSource.startCurveFactor, ribbonCurve * 0.72), 0.3),
    endCurveFactor: Math.max(safeNumber(ribbonSource.endCurveFactor, ribbonCurve * 0.7), 0.28),
    minStartCurveFactor: Math.max(safeNumber(ribbonSource.minStartCurveFactor, 0.16), 0.16),
    maxStartCurveFactor: Math.max(safeNumber(ribbonSource.maxStartCurveFactor, 0.38), 0.38),
    minEndCurveFactor: Math.max(safeNumber(ribbonSource.minEndCurveFactor, 0.15), 0.15),
    maxEndCurveFactor: Math.max(safeNumber(ribbonSource.maxEndCurveFactor, 0.36), 0.36),
    deltaScale: Math.max(safeNumber(ribbonSource.deltaScale, 0.9), 0.9),
    deltaInfluence: Math.min(safeNumber(ribbonSource.deltaInfluence, 0.06), 0.06),
    thicknessInfluence: Math.max(safeNumber(ribbonSource.thicknessInfluence, 0.06), 0.06),
  };
  const sourceHornSource = ribbonSource.sourceHorn || {};
  const sourceHornOptions = {
    ...sourceHornSource,
    curveFactor: Math.max(safeNumber(sourceHornSource.curveFactor, 0.36), 0.34),
    startCurveFactor: Math.max(safeNumber(sourceHornSource.startCurveFactor, 0.32), 0.3),
    endCurveFactor: Math.max(safeNumber(sourceHornSource.endCurveFactor, 0.36), 0.34),
    minStartCurveFactor: Math.max(safeNumber(sourceHornSource.minStartCurveFactor, 0.14), 0.14),
    maxStartCurveFactor: Math.max(safeNumber(sourceHornSource.maxStartCurveFactor, 0.36), 0.36),
    minEndCurveFactor: Math.max(safeNumber(sourceHornSource.minEndCurveFactor, 0.16), 0.16),
    maxEndCurveFactor: Math.max(safeNumber(sourceHornSource.maxEndCurveFactor, 0.38), 0.38),
    deltaScale: Math.max(safeNumber(sourceHornSource.deltaScale, 0.92), 0.92),
    deltaInfluence: Math.min(safeNumber(sourceHornSource.deltaInfluence, 0.065), 0.065),
    thicknessInfluence: Math.max(safeNumber(sourceHornSource.thicknessInfluence, 0.055), 0.055),
  };
  const detailSourceHornOptions = {
    ...sourceHornOptions,
    curveFactor: Math.max(safeNumber(sourceHornSource.detailCurveFactor, sourceHornOptions.curveFactor + 0.05), 0.38),
    startCurveFactor: Math.max(safeNumber(sourceHornSource.detailStartCurveFactor, sourceHornOptions.startCurveFactor + 0.04), 0.34),
    endCurveFactor: Math.max(safeNumber(sourceHornSource.detailEndCurveFactor, sourceHornOptions.endCurveFactor + 0.05), 0.38),
    minStartCurveFactor: Math.max(safeNumber(sourceHornSource.detailMinStartCurveFactor, 0.16), sourceHornOptions.minStartCurveFactor),
    maxStartCurveFactor: Math.max(safeNumber(sourceHornSource.detailMaxStartCurveFactor, 0.42), sourceHornOptions.maxStartCurveFactor),
    minEndCurveFactor: Math.max(safeNumber(sourceHornSource.detailMinEndCurveFactor, 0.18), sourceHornOptions.minEndCurveFactor),
    maxEndCurveFactor: Math.max(safeNumber(sourceHornSource.detailMaxEndCurveFactor, 0.44), sourceHornOptions.maxEndCurveFactor),
    deltaScale: Math.max(safeNumber(sourceHornSource.detailDeltaScale, 0.96), sourceHornOptions.deltaScale),
    deltaInfluence: Math.min(safeNumber(sourceHornSource.detailDeltaInfluence, 0.058), sourceHornOptions.deltaInfluence),
    sourceHoldFactor: clamp(safeNumber(sourceHornSource.detailSourceHoldFactor, 0.03), 0.012, 0.05),
    minSourceHoldLength: Math.max(safeNumber(sourceHornSource.detailMinSourceHoldLength, 2), 1),
    maxSourceHoldLength: Math.max(safeNumber(sourceHornSource.detailMaxSourceHoldLength, 10), 6),
    targetHoldFactor: clamp(safeNumber(sourceHornSource.detailTargetHoldFactor, 0.024), 0.01, 0.045),
    minTargetHoldLength: Math.max(safeNumber(sourceHornSource.detailMinTargetHoldLength, 2), 1),
    maxTargetHoldLength: Math.max(safeNumber(sourceHornSource.detailMaxTargetHoldLength, 8), 4),
  };
  const replicaFlowPath = (x0, y0Top, y0Bottom, x1, y1Top, y1Bottom) =>
    flowPath(
      x0,
      y0Top,
      y0Bottom,
      x1 + safeNumber(snapshot.layout?.targetCoverInsetX, 20),
      y1Top,
      y1Bottom,
      ribbonOptions
    );
  const outflowRibbonOptions = {
    ...ribbonOptions,
    curveFactor: clamp(ribbonCurve + 0.03, 0.52, 0.58),
    startCurveFactor: clamp(Math.min(safeNumber(ribbonOptions.startCurveFactor, 0.34), 0.32) - 0.04, 0.18, 0.26),
    endCurveFactor: clamp(Math.min(safeNumber(ribbonOptions.endCurveFactor, 0.32), 0.34) - 0.01, 0.22, 0.32),
    minStartCurveFactor: clamp(Math.min(safeNumber(ribbonOptions.minStartCurveFactor, 0.17), 0.18) - 0.01, 0.14, 0.18),
    maxStartCurveFactor: clamp(Math.min(safeNumber(ribbonOptions.maxStartCurveFactor, 0.4), 0.36) - 0.02, 0.22, 0.32),
    minEndCurveFactor: clamp(Math.min(safeNumber(ribbonOptions.minEndCurveFactor, 0.16), 0.2) + 0.02, 0.18, 0.24),
    maxEndCurveFactor: clamp(Math.min(safeNumber(ribbonOptions.maxEndCurveFactor, 0.38), 0.36), 0.28, 0.36),
    deltaScale: Math.max(safeNumber(ribbonSource.outflowDeltaScale, 0.98), 0.92),
    deltaInfluence: Math.min(safeNumber(ribbonSource.outflowDeltaInfluence, 0.045), 0.05),
    thicknessInfluence: Math.max(safeNumber(ribbonSource.outflowThicknessInfluence, 0.075), 0.06),
    sourceHoldFactor: clamp(safeNumber(ribbonSource.outflowSourceHoldFactor, 0.05), 0.03, 0.08),
    minSourceHoldLength: Math.max(safeNumber(ribbonSource.outflowMinSourceHoldLength, 6), 4),
    maxSourceHoldLength: Math.max(safeNumber(ribbonSource.outflowMaxSourceHoldLength, 18), 10),
    targetHoldFactor: clamp(safeNumber(ribbonSource.outflowTargetHoldFactor, 0.066), 0.04, 0.1),
    minTargetHoldLength: Math.max(safeNumber(ribbonSource.outflowMinTargetHoldLength, 8), 4),
    maxTargetHoldLength: Math.max(safeNumber(ribbonSource.outflowMaxTargetHoldLength, 24), 12),
    sourceHoldDeltaReduction: clamp(safeNumber(ribbonSource.outflowSourceHoldDeltaReduction, 0.56), 0, 0.88),
    targetHoldDeltaReduction: clamp(safeNumber(ribbonSource.outflowTargetHoldDeltaReduction, 0.68), 0, 0.9),
    minAdaptiveSourceHoldLength: Math.max(safeNumber(ribbonSource.outflowMinAdaptiveSourceHoldLength, 2), 1),
    minAdaptiveTargetHoldLength: Math.max(safeNumber(ribbonSource.outflowMinAdaptiveTargetHoldLength, 3), 1),
    holdDeltaScale: clamp(safeNumber(ribbonSource.outflowHoldDeltaScale, 0.52), 0.24, 1.2),
  };
  const mergeOutflowRibbonOptions = (overrides = {}) => ({
    ...outflowRibbonOptions,
    ...overrides,
  });
  const replicaOutflowPath = (x0, y0Top, y0Bottom, x1, y1Top, y1Bottom, overrides = {}) =>
    flowPath(
      x0,
      y0Top,
      y0Bottom,
      x1 + safeNumber(snapshot.layout?.targetCoverInsetX, 20),
      y1Top,
      y1Bottom,
      mergeOutflowRibbonOptions(overrides)
    );
  const sourceFlowPath = (x0, y0Top, y0Bottom, x1, y1Top, y1Bottom) =>
    hornFlowPath(x0, y0Top, y0Bottom, x1, y1Top, y1Bottom, sourceHornOptions);
  const detailSourceFlowPath = (x0, y0Top, y0Bottom, x1, y1Top, y1Bottom) =>
    hornFlowPath(x0, y0Top, y0Bottom, x1, y1Top, y1Bottom, detailSourceHornOptions);
  const titleColor = "#175C8E";
  const muted = "#676C75";
  const dark = "#55595F";
  const greenText = "#009B5F";
  const greenNode = "#2BAB2B";
  const greenFlow = "#ACDBA3";
  const redText = "#9D1F07";
  const redNode = "#E50000";
  const redFlow = "#E58A92";
  const revenueNode = "#707070";
  const background = "#F6F5F2";
  const nodeWidth = 58;
  const sourceNodeWidth = safeNumber(snapshot.layout?.sourceNodeWidth, Math.max(nodeWidth - 6, 48));
  const prototypeFlags = snapshot.prototypeFlags || {};
  const templateTokens = snapshot.templateTokens || {};
  const usesHeroLockups = !!prototypeFlags.heroLockups;
  const usesLeftAnchoredRevenueLabel = !!prototypeFlags.leftAnchoredRevenueLabel;
  const usesCompactQuarterLabel = !!prototypeFlags.compactQuarterLabel;
  const usesLargeTitle = !!prototypeFlags.largeTitle;
  const showQoq = hasSnapshotQoqMetrics(snapshot);
  const usesPreDetailRevenueLayout = Array.isArray(snapshot.leftDetailGroups)
    ? snapshot.leftDetailGroups.some((item) => safeNumber(item?.valueBn) > 0.02)
    : false;
  const stageLayout = resolveUniformStageLayout(snapshot, {
    nodeWidth,
    sourceNodeWidth,
    usesHeroLockups,
  });
  const baseLeftX = stageLayout.leftX;
  const baseLeftDetailX = stageLayout.leftDetailX;
  const baseRightX = stageLayout.rightX;
  const sourceTemplateLabelGapX = safeNumber(
    snapshot.layout?.sourceTemplateLabelGapX,
    safeNumber(snapshot.layout?.sourceLabelGapX, 18)
  );
  const detailSourceLabelGapX = safeNumber(snapshot.layout?.detailSourceLabelGapX, sourceTemplateLabelGapX);
  const layoutBaseRightX = safeNumber(snapshot.layout?.rightX, usesHeroLockups ? 1790 : 1688);
  const leftX = shiftCanvasX(baseLeftX, 368);
  const sourceLabelX = shiftCanvasX(snapshot.layout?.sourceLabelX, Math.max(baseLeftX - 224, 112));
  const sourceTemplateLabelX = shiftCanvasX(
    snapshot.layout?.sourceTemplateLabelX,
    usesPreDetailRevenueLayout
      ? safeNumber(snapshot.layout?.sourceLabelX, baseLeftX - sourceTemplateLabelGapX)
      : baseLeftX - sourceTemplateLabelGapX
  );
  const sourceMetricX = shiftCanvasX(snapshot.layout?.sourceMetricX, baseLeftX + sourceNodeWidth / 2 + safeNumber(snapshot.layout?.sourceMetricOffsetX, 0));
  const sourceTemplateMetricX = shiftCanvasX(snapshot.layout?.sourceTemplateMetricX, safeNumber(snapshot.layout?.sourceMetricX, baseLeftX + 4));
  const detailSourceLabelX = shiftCanvasX(snapshot.layout?.detailSourceLabelX, baseLeftDetailX - detailSourceLabelGapX);
  const detailSourceMetricX = shiftCanvasX(snapshot.layout?.detailSourceMetricX, baseLeftDetailX + 4);
  const revenueX = shiftCanvasX(stageLayout.revenueX, 742);
  const grossX = shiftCanvasX(stageLayout.grossX, 1122);
  const opX = shiftCanvasX(stageLayout.opX, 1480);
  const rightBaseX = shiftCanvasX(baseRightX, usesHeroLockups ? 1790 : 1688);
  const opexTargetX = shiftCanvasX(
    snapshot.layout?.opexTargetX,
    baseRightX + (safeNumber(snapshot.layout?.opexTargetX, layoutBaseRightX - 24) - layoutBaseRightX)
  );
  const rawCostBreakdown = [...(snapshot.costBreakdown || [])].filter((item) => safeNumber(item.valueBn) > 0.02);
  const rawOpexTerminalCount = [...(snapshot.opexBreakdown || [])].filter((item) => safeNumber(item?.valueBn) > 0.02).length;
  const rawBelowTerminalCount = [...(snapshot.belowOperatingItems || [])].filter(
    (item) => isRenderableFinancialBridgeItem(item, snapshot)
  ).length;
  const alignCostBreakdownWithOperatingStage =
    rawCostBreakdown.length > 0 &&
    safeNumber(
      snapshot.layout?.alignCostBreakdownWithOperatingStage,
      rawCostBreakdown.length >= 2 || rawOpexTerminalCount + rawBelowTerminalCount > 0 ? 1 : 0
    ) > 0;
  const rawCostBreakdownX = shiftCanvasX(
    snapshot.layout?.costBreakdownX,
    stageLayout.grossX + (safeNumber(snapshot.layout?.costBreakdownX, 1294) - safeNumber(snapshot.layout?.grossX, 1122))
  );
  const templateCostBreakdownBaseX = shiftCanvasX(
    templateTokens.layout?.costBreakdownX,
    stageLayout.grossX + (safeNumber(templateTokens.layout?.costBreakdownX, 1294) - safeNumber(templateTokens.layout?.grossX, 1122))
  );
  const costBreakdownRunwayAvailable = Math.max(opX - (grossX + nodeWidth), 0);
  const costBreakdownRunwayMinX = safeNumber(
    snapshot.layout?.costBreakdownRunwayMinX,
    clamp(costBreakdownRunwayAvailable * 0.66, 188, 248)
  );
  const costBreakdownAutoPullbackX = safeNumber(
    snapshot.layout?.costBreakdownTargetPullbackX,
    rawCostBreakdown.length <= 2
      ? 0
      : rawCostBreakdown.length === 3
        ? 24
        : Math.min(84, (rawCostBreakdown.length - 2) * 24)
  );
  const costBreakdownAlignmentFactor = clamp(
    safeNumber(
      snapshot.layout?.costBreakdownAlignmentFactor,
      rawCostBreakdown.length <= 1
        ? 0.72
        : rawCostBreakdown.length === 2
          ? 1
          : rawCostBreakdown.length === 3
            ? 0.78
            : 0.7
    ),
    0,
    1
  );
  const costBreakdownAlignmentTargetX = opX - costBreakdownAutoPullbackX;
  const costBreakdownAutoX = Math.max(
    grossX + costBreakdownRunwayMinX,
    templateCostBreakdownBaseX + (costBreakdownAlignmentTargetX - templateCostBreakdownBaseX) * costBreakdownAlignmentFactor
  );
  const costBreakdownRunwayMaxX = Math.max(
    grossX +
      safeNumber(
        snapshot.layout?.costBreakdownRunwayMaxX,
        opX - grossX + safeNumber(snapshot.layout?.costBreakdownMaxOffsetFromOpX, 0)
      ),
    grossX + costBreakdownRunwayMinX
  );
  const costBreakdownX =
    alignCostBreakdownWithOperatingStage
      ? opX
      : snapshot.layout?.costBreakdownX !== null && snapshot.layout?.costBreakdownX !== undefined
      ? clamp(rawCostBreakdownX, grossX + costBreakdownRunwayMinX, costBreakdownRunwayMaxX)
      : clamp(costBreakdownAutoX, grossX + costBreakdownRunwayMinX, costBreakdownRunwayMaxX);
  const costBreakdownOpexCollisionTriggerX = safeNumber(snapshot.layout?.costBreakdownOpexCollisionTriggerX, 92);
  const costBreakdownNearOpexColumn =
    rawCostBreakdown.length > 0 && (alignCostBreakdownWithOperatingStage || costBreakdownX >= opX - costBreakdownOpexCollisionTriggerX);
  const costBreakdownExpandedFanout = rawCostBreakdown.length >= 2 && (alignCostBreakdownWithOperatingStage || costBreakdownNearOpexColumn);
  const costBreakdownLabelX = shiftCanvasX(
    snapshot.layout?.costBreakdownLabelX,
    stageLayout.grossX + (safeNumber(snapshot.layout?.costBreakdownLabelX, 1362) - safeNumber(snapshot.layout?.grossX, 1122))
  );
  const rightBranchLabelGapX = safeNumber(snapshot.layout?.rightBranchLabelGapX, safeNumber(snapshot.layout?.sourceTemplateLabelGapX, 18));
  const rightLabelXBase = shiftCanvasX(
    snapshot.layout?.rightLabelX,
    baseRightX + (safeNumber(snapshot.layout?.rightLabelX, layoutBaseRightX + 62) - layoutBaseRightX)
  );
  const opexLabelXBase = shiftCanvasX(
    snapshot.layout?.opexLabelX,
    baseRightX + (safeNumber(snapshot.layout?.opexLabelX, safeNumber(snapshot.layout?.opexTargetX, layoutBaseRightX - 24) + 62) - layoutBaseRightX)
  );
  const belowLabelXBase = shiftCanvasX(
    snapshot.layout?.belowLabelX,
    baseRightX + (safeNumber(snapshot.layout?.belowLabelX, safeNumber(snapshot.layout?.rightLabelX, layoutBaseRightX + 62)) - layoutBaseRightX)
  );
  const negativeTerminalLabelX = Math.max(
    rightBaseX + nodeWidth + rightBranchLabelGapX,
    rightLabelXBase,
    opexLabelXBase,
    belowLabelXBase,
    costBreakdownLabelX
  );
  const opexLabelX = negativeTerminalLabelX;
  const belowLabelX = negativeTerminalLabelX;
  const rightLabelPaddingRight = safeNumber(snapshot.layout?.rightLabelPaddingRight, 44);
  const rightTerminalTitleMaxWidth = Math.max(width - (rightBaseX + nodeWidth + rightBranchLabelGapX) - rightLabelPaddingRight, 120);
  const costTerminalTitleMaxWidth = Math.max(
    width -
      (costBreakdownX +
        nodeWidth +
        rightBranchLabelGapX +
        safeNumber(snapshot.layout?.terminalNodeExtraMaxX, 68)) -
      rightLabelPaddingRight,
    120
  );
  const baseRevenueTop = safeNumber(snapshot.layout?.revenueTop, 330);
  const baseRevenueHeight = safeNumber(snapshot.layout?.revenueHeight, 452);
  const revenueHeight = scaleY(baseRevenueHeight);
  // Keep the stage scale anchored to actual revenue so sub-$1B charts do not leave
  // phantom slack inside the revenue node that later makes cost ribbons appear to taper.
  const revenueBn = Math.max(safeNumber(snapshot.revenueBn), safeNumber(snapshot.layout?.revenueScaleFloorBn, 0.05));
  const grossProfitBn = Math.max(safeNumber(snapshot.grossProfitBn), 0);
  const sourceCostOfRevenueBn =
    snapshot.costOfRevenueBn !== null && snapshot.costOfRevenueBn !== undefined
      ? Math.max(safeNumber(snapshot.costOfRevenueBn), 0)
      : Math.max(revenueBn - grossProfitBn, 0);
  const grossStageResidualCostBn = Math.max(revenueBn - grossProfitBn, 0);
  const costOfRevenueBn =
    grossProfitBn > 0.02 && grossStageResidualCostBn > 0.02
      ? grossStageResidualCostBn
      : sourceCostOfRevenueBn;
  const rawOperatingProfitBn = safeNumber(snapshot.operatingProfitBn);
  const hasOperatingLoss = rawOperatingProfitBn < -0.02;
  const operatingOutcomeLoss = isLossMakingOperatingOutcome(snapshot);
  const operatingProfitBn = hasOperatingLoss ? 0 : Math.max(rawOperatingProfitBn, 0);
  const operatingExpensesBn =
    snapshot.displayOperatingExpensesBn !== null && snapshot.displayOperatingExpensesBn !== undefined
      ? Math.max(safeNumber(snapshot.displayOperatingExpensesBn), 0)
      : snapshot.operatingExpensesBn !== null && snapshot.operatingExpensesBn !== undefined
      ? hasOperatingLoss
        ? Math.min(Math.max(safeNumber(snapshot.operatingExpensesBn), 0), grossProfitBn)
        : Math.max(safeNumber(snapshot.operatingExpensesBn), 0)
      : Math.max(grossProfitBn - operatingProfitBn, 0);
  const netOutcomeBn = resolvedNetOutcomeValue(snapshot);
  const netLoss = isLossMakingNetOutcome(snapshot);
  const nearZeroNet = isNearZeroNetOutcome(snapshot);
  const netProfitBn = netLoss ? Math.abs(netOutcomeBn) : Math.max(netOutcomeBn, 0);
  const scale = revenueHeight / revenueBn;
  const grossHeight = Math.max(grossProfitBn * scale, 4);
  const costHeight = costOfRevenueBn > 0.05 ? Math.max(costOfRevenueBn * scale, 4) : 0;
  const opHeight = hasOperatingLoss ? 0 : Math.max(operatingProfitBn * scale, 4);
  const opexHeight = Math.max(operatingExpensesBn * scale, 4);
  const netHeight = netProfitBn * scale;
  const showCostBridge = costHeight > 0;
  const baseChartBottomLimit = layoutY(snapshot.layout?.chartBottomLimit, 1004);
  const rawSources = sortBusinessGroupsByValue(snapshot.businessGroups || []).filter((item) => safeNumber(item.valueBn) > 0.02);
  const rawLeftDetailGroups = [...(snapshot.leftDetailGroups || [])].filter((item) => safeNumber(item.valueBn) > 0.02);
  const rawOpexItemsSource = [...(snapshot.opexBreakdown || [])].filter((item) => safeNumber(item.valueBn) > 0.02);
  const collapsedOpexItem = resolveCollapsedSingleExpenseBreakdown(rawOpexItemsSource, operatingExpensesBn, {
    baseTolerance: 0.08,
    relativeToleranceFactor: 0.01,
  });
  const rawOpexItems = collapsedOpexItem ? [] : rawOpexItemsSource;
  const rawBelowOperatingItems = [...(snapshot.belowOperatingItems || [])].filter(
    (item) => isRenderableFinancialBridgeItem(item, snapshot)
  );
  const rawPositiveAdjustments = [...(snapshot.positiveAdjustments || [])].filter(
    (item) => isRenderableFinancialBridgeItem(item, snapshot)
  );
  const positiveBridgeStrength = resolvePositiveAdjustmentBridgeStrengths(snapshot, {
    positiveAdjustments: rawPositiveAdjustments,
    operatingProfitBn,
    netProfitBn,
    netLoss,
    revenueBn,
  });
  const positiveAdjustmentTotalBn = positiveBridgeStrength.totalBn;
  const positiveAdjustmentOpRatio = positiveBridgeStrength.opRatio;
  const positiveAdjustmentScaleStrength = positiveBridgeStrength.scaleStrength;
  const positiveAdjustmentExtremeStrength = positiveBridgeStrength.extremeStrength;
  // A dominant one-off gain plus a dense expense tree reads best as two lanes:
  // profit and the gain bridge above, cost and operating expenses below.
  const dominantPositiveBridgeLaneStrength =
    snapshot.layout?.useExtremePositiveLayout !== true &&
    rawPositiveAdjustments.length === 1 &&
    rawOpexItems.length + rawBelowOperatingItems.length >= 4 &&
    operatingProfitBn > 0.02 &&
    netProfitBn > 0.02
      ? clamp(
          ((positiveAdjustmentOpRatio - 0.95) / 1.25) *
            clamp(
              (rawOpexItems.length + rawBelowOperatingItems.length - 1) / 4,
              0.35,
              1
            ) *
            (0.55 + positiveAdjustmentScaleStrength * 0.45),
          0,
          1
        )
      : 0;
  const leftBranchCount = rawSources.length + rawLeftDetailGroups.length * 0.92;
  const rightBranchCount =
    rawOpexItems.length +
    rawBelowOperatingItems.length +
    rawCostBreakdown.length * 0.85 +
    rawPositiveAdjustments.length * 0.7;
  const leftComplexity =
    Math.max(leftBranchCount - 4.5, 0) * 7.4 +
    Math.max(rawLeftDetailGroups.length - 1, 0) * 6.6;
  const rightComplexity =
    Math.max(rightBranchCount - 2.15, 0) * 10.8 +
    Math.max(rawCostBreakdown.length - 1, 0) * 6.2 +
    Math.max(rawPositiveAdjustments.length - 1, 0) * 4.2;
  const lowerRightPressureY = scaleY(
    clamp(
      safeNumber(
        snapshot.layout?.lowerRightPressureY,
        Math.max(rightComplexity - 9, 0) * 1.85 +
          (costBreakdownNearOpexColumn ? 18 : 0) +
          (rawCostBreakdown.length === 2 ? 16 : Math.max(rawCostBreakdown.length - 2, 0) * 10) +
          Math.max(rawOpexItems.length - 2, 0) * 8 +
          Math.max(rawBelowOperatingItems.length - 1, 0) * 10
      ),
      0,
      usesHeroLockups ? 88 : 74
    )
  );
  const rightStageCrowdingStrength = clamp(
    safeNumber(
      snapshot.layout?.rightStageCrowdingStrength,
      clamp(lowerRightPressureY / scaleY(88), 0, 1) * 0.54 +
        Math.max(rawCostBreakdown.length - 1, 0) * 0.18 +
        Math.max(rawOpexItems.length + rawBelowOperatingItems.length - 3, 0) * 0.08 +
        (costBreakdownNearOpexColumn ? 0.26 : 0)
    ),
    0,
    0.94
  );
  const hasDenseLeftStage = rawSources.length >= 6 || rawLeftDetailGroups.length >= 2;
  const hasDenseRightStage =
    rightBranchCount >= 3 ||
    rawOpexItems.length + rawBelowOperatingItems.length >= 3 ||
    rawCostBreakdown.length >= 2 ||
    rawPositiveAdjustments.length >= 2;
  const stageBottomClearanceY = scaleY(safeNumber(snapshot.layout?.stageBottomClearanceY, usesHeroLockups ? 118 : 108));
  const unilateralStageSlackY = Math.max(height - baseChartBottomLimit - stageBottomClearanceY, 0);
  const unilateralStageSlackEligible =
    (hasDenseLeftStage || hasDenseRightStage) &&
    unilateralStageSlackY >= scaleY(safeNumber(snapshot.layout?.minUnilateralStageSlackY, 42));
  const stageRecenteringEligibility = hasDenseLeftStage && hasDenseRightStage || unilateralStageSlackEligible;
  const chartBottomLimit = stageRecenteringEligibility
    ? Math.max(
        baseChartBottomLimit,
        height - stageBottomClearanceY
      )
    : baseChartBottomLimit;
  const bilateralDensity =
    Math.max(Math.min(leftComplexity, rightComplexity), 0) * 0.56 +
    Math.max(leftComplexity + rightComplexity - 32, 0) * 0.44;
  const bilateralStageComplexity =
    hasDenseLeftStage && hasDenseRightStage
      ? bilateralDensity
      : hasDenseLeftStage
        ? bilateralDensity * 0.38
        : bilateralDensity * 0.16;
  const stageCenteringShiftY = scaleY(
    clamp(
      safeNumber(
        snapshot.layout?.stageCenteringShiftY,
        bilateralStageComplexity +
          (hasDenseLeftStage && hasDenseRightStage ? 22 : 0) +
          (rawLeftDetailGroups.length && hasDenseRightStage ? 12 : 0) +
          (rawSources.length >= 7 && hasDenseRightStage ? 8 : 0) +
          (rightBranchCount >= 4 && hasDenseLeftStage ? 10 : 0)
      ),
      0,
      usesHeroLockups ? 124 : 108
    )
  );
  const hasExplicitGrossNodeTop = snapshot.layout?.grossNodeTop !== null && snapshot.layout?.grossNodeTop !== undefined;
  const hasExplicitCostNodeTop = snapshot.layout?.costNodeTop !== null && snapshot.layout?.costNodeTop !== undefined;
  const hasExpandedPreDetailRevenueStack =
    usesPreDetailRevenueLayout &&
    rawSources.length >= 4 &&
    rawLeftDetailGroups.length >= 2;
  const preDetailProfitContinuityStrength = clamp(
    safeNumber(
      snapshot.layout?.preDetailProfitContinuityStrength,
      hasExpandedPreDetailRevenueStack && hasDenseRightStage
        ? 0.42 +
          positiveAdjustmentScaleStrength * 0.34 +
          rightStageCrowdingStrength * 0.18 +
          Math.max(rawCostBreakdown.length - 1, 0) * 0.05
        : 0
    ),
    0,
    1
  );
  const preDetailRevenueLiftUnits =
    preDetailProfitContinuityStrength > 0
      ? clamp(
          safeNumber(
            snapshot.layout?.preDetailRevenueLiftY,
            30 + preDetailProfitContinuityStrength * 42
          ),
          0,
          safeNumber(snapshot.layout?.preDetailRevenueLiftMaxY, usesHeroLockups ? 68 : 60)
        )
      : 0;
  const preDetailRevenueLiftY =
    preDetailProfitContinuityStrength > 0
      ? scaleY(preDetailRevenueLiftUnits)
      : 0;
  const preDetailGrossLiftY =
    preDetailProfitContinuityStrength > 0
      ? scaleY(
          clamp(
            safeNumber(
              snapshot.layout?.preDetailGrossLiftY,
              preDetailRevenueLiftUnits + 42 + positiveAdjustmentScaleStrength * 22
            ),
            0,
            safeNumber(snapshot.layout?.preDetailGrossLiftMaxY, usesHeroLockups ? 112 : 98)
          )
        )
      : 0;
  const preDetailNetLiftY =
    preDetailProfitContinuityStrength > 0
      ? scaleY(
          clamp(
            safeNumber(
              snapshot.layout?.preDetailNetLiftY,
              30 + preDetailProfitContinuityStrength * 26 + positiveAdjustmentScaleStrength * 10
            ),
            0,
            safeNumber(snapshot.layout?.preDetailNetLiftMaxY, usesHeroLockups ? 72 : 64)
          )
        )
      : 0;
  const preDetailOperatingRelaxY =
    preDetailProfitContinuityStrength > 0
      ? scaleY(
          clamp(
            safeNumber(
              snapshot.layout?.preDetailOperatingRelaxY,
              16 + preDetailProfitContinuityStrength * 26
            ),
            0,
            safeNumber(snapshot.layout?.preDetailOperatingRelaxMaxY, usesHeroLockups ? 48 : 40)
          )
        )
      : 0;
  const revenueTopBase = clamp(
    scaleY(baseRevenueTop) + stageCenteringShiftY * safeNumber(snapshot.layout?.revenueStageShiftFactor, 0.82) - preDetailRevenueLiftY,
    scaleY(244),
    chartBottomLimit - revenueHeight
  );
  const grossTopBase = clamp(
    layoutY(snapshot.layout?.grossNodeTop, baseRevenueTop + (usesHeroLockups ? 74 : 46)) +
      stageCenteringShiftY * safeNumber(snapshot.layout?.grossStageShiftFactor, 0.98) -
      preDetailGrossLiftY,
    scaleY(236),
    chartBottomLimit - grossHeight
  );
  const hasExplicitOpNodeTop = snapshot.layout?.opNodeTop !== null && snapshot.layout?.opNodeTop !== undefined;
  const hasExplicitOpexNodeTop = snapshot.layout?.opexNodeTop !== null && snapshot.layout?.opexNodeTop !== undefined;
  const hasExplicitNetNodeTop = snapshot.layout?.netNodeTop !== null && snapshot.layout?.netNodeTop !== undefined;
  const positiveFlowRiseBoostY = rawPositiveAdjustments.length
    ? scaleY(
        clamp(
          safeNumber(
            snapshot.layout?.positiveFlowRiseBoostY,
            22 +
              Math.max(rawPositiveAdjustments.length - 1, 0) * 8 +
              Math.max(rawOpexItems.length + rawBelowOperatingItems.length - 2, 0) * 4 +
              positiveAdjustmentScaleStrength * 42
          ),
          usesHeroLockups ? 18 : 16,
          usesHeroLockups ? 104 : 92
        )
      )
    : 0;
  const profitRiseRatio = safeNumber(snapshot.layout?.profitRiseRatio, usesHeroLockups ? 0.62 : 0.64);
  const profitRiseBaseY = scaleY(safeNumber(snapshot.layout?.profitRiseBaseY, usesHeroLockups ? 16 : 12));
  const profitRiseMinY = scaleY(safeNumber(snapshot.layout?.profitRiseMinY, usesHeroLockups ? 40 : 34));
  const profitRiseMaxY = scaleY(safeNumber(snapshot.layout?.profitRiseMaxY, usesHeroLockups ? 106 : 92));
  const operatingRetentionRatio = grossHeight > 0.5 ? opHeight / grossHeight : 0;
  const positiveOperatingLiftY =
    rawPositiveAdjustments.length && rawBelowOperatingItems.length && operatingProfitBn > 0.02 && netProfitBn > 0.02
      ? clamp(
          (positiveAdjustmentTotalBn * scale + Math.max(netHeight - opHeight, 0) * 0.32) *
            safeNumber(
              snapshot.layout?.positiveOperatingLiftFactor,
              0.72 + positiveAdjustmentExtremeStrength * 0.08
            ),
          0,
          scaleY(
            safeNumber(
              snapshot.layout?.positiveOperatingLiftMaxY,
              (usesHeroLockups ? 104 : 94) + positiveAdjustmentScaleStrength * 52
            )
          )
        )
      : 0;
  const profitRiseDamping = clamp(
    safeNumber(
      snapshot.layout?.profitRiseDamping,
      1 - clamp(
        (operatingRetentionRatio - safeNumber(snapshot.layout?.profitRiseDampingStartRatio, 0.38)) *
          safeNumber(snapshot.layout?.profitRiseDampingSlope, 1.28),
        0,
        safeNumber(snapshot.layout?.profitRiseDampingMax, 0.34)
      )
    ),
    0.56,
    1
  );
  const profitRiseRawY =
    Math.max(grossHeight - opHeight, 0) * profitRiseRatio +
    profitRiseBaseY +
    positiveOperatingLiftY +
    positiveFlowRiseBoostY * 0.7 +
    lowerRightPressureY *
      safeNumber(
        snapshot.layout?.profitRiseLowerRightPressureFactor,
        costBreakdownNearOpexColumn ? 0.82 : rawCostBreakdown.length >= 2 ? 0.7 : 0.54
      );
  const profitRiseCeilingY =
    profitRiseMaxY +
    positiveOperatingLiftY +
    positiveFlowRiseBoostY +
    lowerRightPressureY * safeNumber(snapshot.layout?.profitRiseLowerRightPressureMaxFactor, 0.94);
  const profitRiseY = clamp(
    profitRiseRawY * profitRiseDamping,
    profitRiseMinY,
    Math.max(profitRiseMinY, profitRiseCeilingY * profitRiseDamping)
  );
  const profitFlowContinuityLiftY =
    !hasExplicitOpNodeTop &&
    !hasOperatingLoss &&
    operatingProfitBn > 0.02 &&
    grossProfitBn > 0.02 &&
    rawCostBreakdown.length >= 2 &&
    rawOpexItems.length >= 2
      ? scaleY(
          clamp(
            safeNumber(
              snapshot.layout?.profitFlowContinuityLiftY,
              18 +
                rightStageCrowdingStrength * 20 +
                Math.max(operatingRetentionRatio - 0.42, 0) * 54 +
                Math.max(rawBelowOperatingItems.length - 1, 0) * 4
            ),
            0,
            safeNumber(snapshot.layout?.profitFlowContinuityLiftMaxY, usesHeroLockups ? 58 : 50)
          )
        )
      : 0;
  const costMinGapFromGross = scaleY(safeNumber(snapshot.layout?.costMinGapFromGross, usesHeroLockups ? 20 : 18));
  const costGapRatio = safeNumber(snapshot.layout?.costGapRatio, 0.018);
  const costGapBaseY = scaleY(safeNumber(snapshot.layout?.costGapBaseY, usesHeroLockups ? 14 : 12));
  const costGapMinY = scaleY(safeNumber(snapshot.layout?.costGapMinY, usesHeroLockups ? 22 : 20));
  const costGapMaxY = scaleY(safeNumber(snapshot.layout?.costGapMaxY, usesHeroLockups ? 36 : 30));
  const costGapY = clamp(
    costHeight * costGapRatio +
      costGapBaseY +
      lowerRightPressureY * safeNumber(snapshot.layout?.costGapLowerRightPressureFactor, rawCostBreakdown.length >= 2 ? 0.14 : 0.08),
    costGapMinY,
    costGapMaxY + lowerRightPressureY * safeNumber(snapshot.layout?.costGapLowerRightPressureMaxFactor, 0.24)
  );
  const templateCostTopBaseline = layoutY(
    templateTokens.layout?.costNodeTop,
    baseRevenueTop + baseRevenueHeight + (usesHeroLockups ? 56 : 36)
  );
  const costOutflowBiasYBase = scaleY(
    clamp(
      safeNumber(
        snapshot.layout?.costOutflowBiasY,
        14 +
          (rawCostBreakdown.length <= 1 ? 0 : rawCostBreakdown.length === 2 ? 18 : 24 + (rawCostBreakdown.length - 3) * 8)
      ),
      usesHeroLockups ? 18 : 14,
      usesHeroLockups ? 66 : 56
    )
  );
  const costOutflowBiasY =
    costOutflowBiasYBase +
    lowerRightPressureY *
      safeNumber(
        snapshot.layout?.costOutflowLowerRightPressureFactor,
        costBreakdownNearOpexColumn ? 0.58 : rawCostBreakdown.length >= 2 ? 0.46 : 0.24
      );
  const costTemplateAnchorWeight = clamp(
    safeNumber(
      snapshot.layout?.costTemplateAnchorWeight,
      rawCostBreakdown.length <= 1
        ? 0.64
        : rawCostBreakdown.length === 2
          ? 0.72
          : rawCostBreakdown.length === 3
            ? 0.68
            : 0.6
    ),
    0,
    1
  );
  const costAutoTopTarget =
    templateCostTopBaseline * costTemplateAnchorWeight +
    (grossTopBase + grossHeight + costGapY + costOutflowBiasY) * (1 - costTemplateAnchorWeight);
  const costBaseTopCandidate = showCostBridge
    ? clamp(
        hasExplicitCostNodeTop ? layoutY(snapshot.layout?.costNodeTop) : costAutoTopTarget,
        grossTopBase + grossHeight + costMinGapFromGross,
        chartBottomLimit - costHeight
      )
    : chartBottomLimit - scaleY(8);
  const profitOpTopBase = clamp(
    (hasExplicitOpNodeTop
      ? layoutY(snapshot.layout?.opNodeTop)
      : grossTopBase - profitRiseY - profitFlowContinuityLiftY + preDetailOperatingRelaxY) +
      stageCenteringShiftY * safeNumber(snapshot.layout?.operatingStageShiftFactor, 1),
    scaleY(220),
    chartBottomLimit - opHeight
  );
  const opTopBase = hasOperatingLoss
    ? clamp(
        Math.max(profitOpTopBase, grossTopBase - scaleY(safeNumber(snapshot.layout?.operatingLossMaxRiseAboveGrossY, 108))),
        scaleY(220),
        chartBottomLimit - opHeight
      )
    : profitOpTopBase;
  const opexMinGapFromOperating = scaleY(safeNumber(snapshot.layout?.opexMinGapFromOperating, usesHeroLockups ? 46 : 40));
  const grossExpenseGapRatio = safeNumber(snapshot.layout?.grossExpenseGapRatio, 0.44);
  const grossExpenseGapBaseY = scaleY(safeNumber(snapshot.layout?.grossExpenseGapBaseY, 0));
  const grossExpenseGapMinY = scaleY(safeNumber(snapshot.layout?.grossExpenseGapMinY, usesHeroLockups ? 34 : 28));
  const grossExpenseGapMaxY = scaleY(safeNumber(snapshot.layout?.grossExpenseGapMaxY, usesHeroLockups ? 72 : 60));
  const grossExpenseGapY = clamp(opexHeight * grossExpenseGapRatio + grossExpenseGapBaseY, grossExpenseGapMinY, grossExpenseGapMaxY);
  const opexMinTop = Math.min(
    Math.max(scaleY(360), opTopBase + opHeight + opexMinGapFromOperating),
    chartBottomLimit - opexHeight
  );
  const opexBaseCandidate =
    (hasExplicitOpexNodeTop ? layoutY(snapshot.layout?.opexNodeTop) : grossTopBase + opHeight + grossExpenseGapY) +
    stageCenteringShiftY * safeNumber(snapshot.layout?.opexStageShiftFactor, 1.12);
  const opexAdaptiveLiftHeadroom = Math.max(opexBaseCandidate - opexMinTop, 0);
  const opexAdaptiveLiftY =
    snapshot.layout?.disableAdaptiveRightStageLift === true
      ? 0
      : Math.min(
          scaleY(safeNumber(snapshot.layout?.opexAdaptiveLiftMaxY, 126)),
          opexAdaptiveLiftHeadroom * safeNumber(snapshot.layout?.opexAdaptiveLiftHeadroomFactor, 0.82),
          scaleY(safeNumber(snapshot.layout?.opexAdaptiveLiftBaseY, 34)) +
            lowerRightPressureY * safeNumber(snapshot.layout?.opexAdaptiveLiftPressureFactor, 1.42) +
            scaleY(safeNumber(snapshot.layout?.opexAdaptiveLiftCrowdingY, 46)) * rightStageCrowdingStrength
        );
  const revenueUpperSplitOpeningDeltaY = Math.max(grossTopBase - revenueTopBase, 0);
  const revenueLowerSplitOpeningDeltaYBase = showCostBridge
    ? Math.max(costBaseTopCandidate - (revenueTopBase + grossHeight), 0)
    : revenueUpperSplitOpeningDeltaY;
  const grossUpperSplitOpeningDeltaY = Math.max(grossTopBase - opTopBase, 0);
  const grossLowerSplitOpeningDeltaYBase = Math.max(opexBaseCandidate - opexAdaptiveLiftY - (grossTopBase + opHeight), 0);
  const costGapFromGrossBaseY = showCostBridge
    ? Math.max(costBaseTopCandidate - (grossTopBase + grossHeight), 0)
    : 0;
  const costSplitOpeningReferenceY = clamp(
    revenueUpperSplitOpeningDeltaY * safeNumber(snapshot.layout?.costStageRevenueUpperWeight, 0.28) +
      revenueLowerSplitOpeningDeltaYBase * safeNumber(snapshot.layout?.costStageRevenueLowerWeight, 0.18) +
      grossUpperSplitOpeningDeltaY * safeNumber(snapshot.layout?.costStageGrossUpperWeight, 0.34) +
      grossLowerSplitOpeningDeltaYBase * safeNumber(snapshot.layout?.costStageGrossLowerWeight, 0.2),
    scaleY(safeNumber(snapshot.layout?.costStageOpeningReferenceMinY, 30)),
    scaleY(safeNumber(snapshot.layout?.costStageOpeningReferenceMaxY, usesHeroLockups ? 128 : 114))
  );
  const desiredCostGapFromGrossY = clamp(
    Math.max(
      costGapFromGrossBaseY,
      costSplitOpeningReferenceY * safeNumber(snapshot.layout?.costStageReferenceMatchFactor, rawCostBreakdown.length >= 2 ? 0.42 : rawCostBreakdown.length === 1 ? 0.5 : 0.58),
      scaleY(safeNumber(snapshot.layout?.costStageGapBaseY, rawCostBreakdown.length ? 36 : 42))
    ),
    costMinGapFromGross,
    scaleY(safeNumber(snapshot.layout?.costStageGapTargetMaxY, usesHeroLockups ? 122 : 108)) +
      lowerRightPressureY * safeNumber(snapshot.layout?.costStageGapTargetPressureFactor, 0.24)
  );
  const costStageBalanceAvailableDropY = showCostBridge
    ? Math.max(chartBottomLimit - costHeight - costBaseTopCandidate, 0)
    : 0;
  const enableCostStageGapBalance =
    showCostBridge &&
    !hasExplicitCostNodeTop &&
    snapshot.layout?.disableCostStageGapBalance !== true;
  const costStageGapBalanceDropY =
    !enableCostStageGapBalance
      ? 0
      : Math.min(
          Math.max(desiredCostGapFromGrossY - costGapFromGrossBaseY, 0) *
            safeNumber(snapshot.layout?.costStageGapBalanceFactor, rawCostBreakdown.length >= 2 ? 0.46 : rawCostBreakdown.length === 1 ? 0.62 : 0.9),
          costStageBalanceAvailableDropY,
          scaleY(safeNumber(snapshot.layout?.costStageGapBalanceMaxY, rawCostBreakdown.length ? 56 : 82))
        );
  const costTopBase = showCostBridge
    ? clamp(
        costBaseTopCandidate + costStageGapBalanceDropY,
        grossTopBase + grossHeight + costMinGapFromGross,
        chartBottomLimit - costHeight
      )
    : chartBottomLimit - scaleY(8);
  const revenueLowerSplitOpeningDeltaY = showCostBridge ? Math.max(costTopBase - (revenueTopBase + grossHeight), 0) : revenueUpperSplitOpeningDeltaY;
  const grossSplitOpeningReferenceY = clamp(
    revenueUpperSplitOpeningDeltaY * safeNumber(snapshot.layout?.stageSplitRevenueUpperWeight, 0.34) +
      revenueLowerSplitOpeningDeltaY * safeNumber(snapshot.layout?.stageSplitRevenueLowerWeight, 0.32) +
      grossUpperSplitOpeningDeltaY * safeNumber(snapshot.layout?.stageSplitGrossUpperWeight, 0.34),
    scaleY(safeNumber(snapshot.layout?.stageSplitOpeningReferenceMinY, 24)),
    scaleY(safeNumber(snapshot.layout?.stageSplitOpeningReferenceMaxY, usesHeroLockups ? 118 : 102))
  );
  const desiredGrossLowerSplitOpeningDeltaY = clamp(
    Math.max(
      grossUpperSplitOpeningDeltaY * safeNumber(snapshot.layout?.stageSplitSiblingMatchFactor, 0.94),
      grossSplitOpeningReferenceY * safeNumber(snapshot.layout?.stageSplitReferenceMatchFactor, 0.98)
    ),
    grossExpenseGapMinY,
    scaleY(safeNumber(snapshot.layout?.stageSplitOpeningTargetMaxY, usesHeroLockups ? 112 : 96)) +
      lowerRightPressureY * safeNumber(snapshot.layout?.stageSplitOpeningTargetPressureFactor, 0.28)
  );
  const opexAngleBalancedBaseTop = clamp(
    opexBaseCandidate - opexAdaptiveLiftY,
    opexMinTop,
    chartBottomLimit - opexHeight
  );
  const opexAngleBalanceAvailableDropY = Math.max(chartBottomLimit - opexHeight - opexAngleBalancedBaseTop, 0);
  const stageSplitAngleBalanceCountFactor =
    rawOpexItems.length <= 2 ? 1 : rawOpexItems.length === 3 ? safeNumber(snapshot.layout?.stageSplitAngleBalanceThreeWayFactor, 0.92) : 0;
  const enableStageSplitAngleBalance =
    !hasExplicitOpexNodeTop &&
    snapshot.layout?.disableStageSplitAngleBalance !== true &&
    rawOpexItems.length <= 3 &&
    stageSplitAngleBalanceCountFactor > 0 &&
    rawCostBreakdown.length === 0;
  const opexAngleBalanceDropY =
    !enableStageSplitAngleBalance
      ? 0
      : Math.min(
          Math.max(desiredGrossLowerSplitOpeningDeltaY - grossLowerSplitOpeningDeltaYBase, 0) * stageSplitAngleBalanceCountFactor,
          opexAngleBalanceAvailableDropY,
          scaleY(safeNumber(snapshot.layout?.stageSplitAngleBalanceMaxY, 78)) * stageSplitAngleBalanceCountFactor
        );
  const opexTopBase = clamp(
    opexBaseCandidate - opexAdaptiveLiftY + opexAngleBalanceDropY,
    opexMinTop,
    chartBottomLimit - opexHeight
  );
  const netRiseBaseY = scaleY(safeNumber(snapshot.layout?.netRiseBaseY, usesHeroLockups ? 26 : 22));
  const netRiseRatio = safeNumber(snapshot.layout?.netRiseRatio, 1.12);
  const netRiseMinY = scaleY(safeNumber(snapshot.layout?.netRiseMinY, usesHeroLockups ? 46 : 40));
  const netRiseMaxY = scaleY(safeNumber(snapshot.layout?.netRiseMaxY, usesHeroLockups ? 86 : 74));
  const netRiseSeedHeight = Math.max(opHeight - Math.min(netHeight, opHeight), 0);
  const positiveBridgeCoreTargetLiftY =
    rawPositiveAdjustments.length && operatingProfitBn > 0.02 && netProfitBn > 0.02
      ? clamp(
          (positiveAdjustmentTotalBn * scale + Math.max(netHeight - opHeight, 0) * 0.42) *
            safeNumber(snapshot.layout?.positiveBridgeCoreTargetLiftFactor, 0.58),
          0,
          scaleY(safeNumber(snapshot.layout?.positiveBridgeCoreTargetLiftMaxY, (usesHeroLockups ? 136 : 120) + positiveAdjustmentExtremeStrength * 44))
        )
      : 0;
  const netRiseY = clamp(
    netRiseBaseY + netRiseSeedHeight * netRiseRatio + positiveFlowRiseBoostY * 1.18 + positiveBridgeCoreTargetLiftY * 0.68,
    netRiseMinY,
    netRiseMaxY + positiveFlowRiseBoostY * 1.2 + positiveBridgeCoreTargetLiftY
  );
  const netLossPositiveOffsetY =
    netLoss && rawPositiveAdjustments.length
      ? Math.max(
          scaleY(safeNumber(snapshot.layout?.netLossPositiveOffsetY, 34)),
          Math.min(rawPositiveAdjustments.reduce((sum, item) => sum + Math.max(safeNumber(item?.valueBn), 0), 0) * scale * 0.28, scaleY(76))
        )
      : 0;
  const netOperatingRetentionRatio = opHeight > 0.5 ? Math.min(netHeight / opHeight, 1) : 0;
  const highRetentionNetFinishStrength = clamp(
    (netOperatingRetentionRatio - safeNumber(snapshot.layout?.highRetentionNetFinishStartRatio, 0.72)) /
      Math.max(
        safeNumber(snapshot.layout?.highRetentionNetFinishFullRatio, 0.9) -
          safeNumber(snapshot.layout?.highRetentionNetFinishStartRatio, 0.72),
        0.01
      ),
    0,
    1
  );
  const highRetentionNetFinishDensityStrength = clamp(
    (rawOpexItems.length + rawBelowOperatingItems.length - 2) / 3,
    0,
    1
  );
  const highRetentionNetFinishLiftY =
    !hasExplicitNetNodeTop &&
    !netLoss &&
    !rawPositiveAdjustments.length &&
    rawBelowOperatingItems.length &&
    operatingProfitBn > 0.02 &&
    netProfitBn > 0.02 &&
    netProfitBn < operatingProfitBn
      ? scaleY(
          clamp(
            safeNumber(
              snapshot.layout?.highRetentionNetFinishLiftY,
              highRetentionNetFinishStrength *
                (34 + highRetentionNetFinishDensityStrength * 11)
            ),
            0,
            safeNumber(snapshot.layout?.highRetentionNetFinishLiftMaxY, usesHeroLockups ? 40 : 36)
          )
        )
      : 0;
  const netBaseCandidate =
    (hasExplicitNetNodeTop
      ? layoutY(snapshot.layout?.netNodeTop)
      : netLoss && rawPositiveAdjustments.length
      ? opTopBase + opHeight + netLossPositiveOffsetY
      : opTopBase - netRiseY - preDetailNetLiftY) +
    stageCenteringShiftY * safeNumber(snapshot.layout?.netStageShiftFactor, netLoss && rawPositiveAdjustments.length ? 0.62 : 0.36);
  const netTopMinY = scaleY(
    safeNumber(
      snapshot.layout?.netTopMinY,
      220 -
        positiveAdjustmentScaleStrength * safeNumber(snapshot.layout?.positiveBridgeNetTopReleaseY, usesHeroLockups ? 84 : 72) -
        positiveAdjustmentExtremeStrength * safeNumber(snapshot.layout?.positiveBridgeExtremeNetTopReleaseY, usesHeroLockups ? 72 : 64)
    )
  );
  const netAdaptiveLiftHeadroom = Math.max(netBaseCandidate - netTopMinY, 0);
  const netAdaptiveLiftY =
    snapshot.layout?.disableAdaptiveRightStageLift === true
      ? 0
      : Math.min(
          scaleY(safeNumber(snapshot.layout?.netAdaptiveLiftMaxY, 58 + positiveAdjustmentScaleStrength * 62)),
          netAdaptiveLiftHeadroom * safeNumber(snapshot.layout?.netAdaptiveLiftHeadroomFactor, 0.72),
          scaleY(safeNumber(snapshot.layout?.netAdaptiveLiftBaseY, 12)) +
            scaleY(safeNumber(snapshot.layout?.netAdaptiveLiftCrowdingY, 26)) * rightStageCrowdingStrength +
            positiveBridgeCoreTargetLiftY * 0.28
        );
  const preDetailNetPostLiftY =
    preDetailProfitContinuityStrength > 0
      ? scaleY(
          clamp(
            safeNumber(
              snapshot.layout?.preDetailNetPostLiftY,
              12 + preDetailProfitContinuityStrength * 14
            ),
            0,
            safeNumber(snapshot.layout?.preDetailNetPostLiftMaxY, usesHeroLockups ? 34 : 28)
          )
        )
      : 0;
  const netTopBase = clamp(
    netBaseCandidate - netAdaptiveLiftY - preDetailNetPostLiftY,
    netTopMinY,
    chartBottomLimit - netHeight
  );
  const preliminaryStageTop = Math.min(revenueTopBase, grossTopBase, costTopBase, opTopBase, opexTopBase);
  const preliminaryStageBottom = Math.max(
    revenueTopBase + revenueHeight,
    grossTopBase + grossHeight,
    costTopBase + costHeight,
    opTopBase + opHeight,
    opexTopBase + opexHeight
  );
  const stageCenterTargetY = layoutY(snapshot.layout?.stageCenterTargetY, usesHeroLockups ? 748 : 740);
  const stageRecenteringDownYDesired = stageRecenteringEligibility
    ? Math.max(stageCenterTargetY - (preliminaryStageTop + preliminaryStageBottom) / 2, 0)
    : 0;
  const netRecenteringFactorBase = safeNumber(snapshot.layout?.netRecenteringShiftFactor, 0.44);
  const netRecenteringContinuityRelease = clamp(
    safeNumber(
      snapshot.layout?.netRecenteringContinuityRelease,
      preDetailProfitContinuityStrength * 0.36
    ),
    0,
    0.42
  );
  const netRecenteringFactor = netRecenteringFactorBase * (1 - netRecenteringContinuityRelease);
  const positiveBridgeStageLiftY = scaleY(
    clamp(
      safeNumber(
        snapshot.layout?.positiveBridgeStageLiftY,
        positiveAdjustmentExtremeStrength * safeNumber(snapshot.layout?.positiveBridgeStageLiftMaxY, usesHeroLockups ? 86 : 78)
      ),
      0,
      usesHeroLockups ? 96 : 86
    )
  );
  const stageRecenteringDownY = clamp(
    Math.max(stageRecenteringDownYDesired - positiveBridgeStageLiftY, 0),
    0,
    Math.max(
      0,
      Math.min(
        chartBottomLimit - revenueHeight - revenueTopBase,
        chartBottomLimit - grossHeight - grossTopBase,
        chartBottomLimit - costHeight - costTopBase,
        chartBottomLimit - opHeight - opTopBase,
        chartBottomLimit - opexHeight - opexTopBase,
        netRecenteringFactor > 0 ? (chartBottomLimit - netHeight - netTopBase) / netRecenteringFactor : chartBottomLimit
      )
    )
  );
  let revenueTop = revenueTopBase + stageRecenteringDownY;
  let revenueBottom = revenueTop + revenueHeight;
  let revenueGrossBottom = revenueTop + grossHeight;
  let revenueCostTop = revenueGrossBottom;
  let grossTop = grossTopBase + stageRecenteringDownY;
  let grossBottom = grossTop + grossHeight;
  let costTop = costTopBase + stageRecenteringDownY;
  let costBottom = costTop + costHeight;
  let opTop = opTopBase + stageRecenteringDownY;
  let opBottom = opTop + opHeight;
  let opexTop = opexTopBase + stageRecenteringDownY;
  let opexBottom = opexTop + opexHeight;
  let netTop = netTopBase + stageRecenteringDownY * netRecenteringFactor;
  let netBottom = netTop + netHeight;
  const sourceDensity = rawSources.length >= 11 ? "ultra" : rawSources.length >= 8 ? "dense" : rawSources.length >= 6 ? "compact" : "regular";
  const sources = rawSources.map((item) => ({
    ...item,
    layoutDensity: item.layoutDensity || sourceDensity,
  }));
  const compactSources = snapshot.compactSourceLabels || sourceDensity !== "regular";
  const denseSources = sourceDensity === "dense" || sourceDensity === "ultra";
  const ultraDenseSources = sourceDensity === "ultra";
  const sourceHasMetrics = sources.some(
    (item) => item.yoyPct !== null && item.yoyPct !== undefined || (showQoq && item.qoqPct !== null && item.qoqPct !== undefined)
  );
  const sourceMetricGapBoost = sourceHasMetrics
    ? scaleY(ultraDenseSources ? (showQoq ? 10 : 8) : denseSources ? (showQoq ? 18 : 14) : compactSources ? (showQoq ? 30 : 22) : showQoq ? 42 : 34)
    : 0;
  const leftDetailGroups = rawLeftDetailGroups;
  const costBreakdown = rawCostBreakdown;
  const opexItems = rawOpexItems
    .filter((item) => safeNumber(item.valueBn) > 0.02)
    .sort((left, right) => safeNumber(right.valueBn) - safeNumber(left.valueBn) || String(left.name || "").localeCompare(String(right.name || "")));
  const operatingProfitBreakdown = [...(snapshot.operatingProfitBreakdown || [])].filter((item) => safeNumber(item.valueBn) > 0.02);
  const belowOperatingItems = rawBelowOperatingItems;
  const positiveAdjustments = rawPositiveAdjustments;
  const useExtremePositiveLayout = Boolean(snapshot.layout?.useExtremePositiveLayout);
  const usesExtremePositiveTopLane =
    positiveAdjustments.length === 1 &&
    positiveAdjustmentExtremeStrength >= safeNumber(snapshot.layout?.extremePositiveTopLaneThreshold, 0.72);
  const positiveMinVisibleHeight = scaleY(safeNumber(snapshot.layout?.positiveMinVisibleHeight, 6.5));
  const positiveCollapsedMinHeight = scaleY(safeNumber(snapshot.layout?.positiveCollapsedMinHeight, 4.5));
  const positiveVisibilityLiftTarget = scaleY(safeNumber(snapshot.layout?.positiveVisibilityLiftTarget, 14));
  const positiveVisibilityLiftFactor = clamp(safeNumber(snapshot.layout?.positiveVisibilityLiftFactor, 0.55), 0, 1);
  const positiveRawHeights = positiveAdjustments.map((item) => {
    const proportionalHeight = safeNumber(item.valueBn) * scale;
    const liftedHeight =
      proportionalHeight < positiveVisibilityLiftTarget
        ? proportionalHeight + (positiveVisibilityLiftTarget - proportionalHeight) * positiveVisibilityLiftFactor
        : proportionalHeight;
    return Math.max(liftedHeight, positiveMinVisibleHeight);
  });
  const positiveMergeHeights = positiveAdjustments.map((item) => Math.max(safeNumber(item.valueBn) * scale, 0));
  const positiveHeightBudget = Math.max(netHeight - 4, 0);
  const positiveRawHeightTotal = positiveRawHeights.reduce((sum, height) => sum + height, 0);
  const positiveHeightScale =
    positiveRawHeights.length && positiveRawHeightTotal > positiveHeightBudget && positiveHeightBudget > 0
      ? positiveHeightBudget / positiveRawHeightTotal
      : 1;
  let positiveHeights = positiveRawHeights.map((height) =>
    Math.max(height * positiveHeightScale, positiveHeightScale < 0.999 ? positiveCollapsedMinHeight : positiveMinVisibleHeight)
  );
  const positiveDisplayHeightTotal = positiveHeights.reduce((sum, height) => sum + height, 0);
  if (positiveDisplayHeightTotal > positiveHeightBudget && positiveHeightBudget > 0) {
    const overflowScale = positiveHeightBudget / positiveDisplayHeightTotal;
    positiveHeights = positiveHeights.map((height) => height * overflowScale);
  }
  const totalPositiveHeight = positiveHeights.reduce((sum, height) => sum + height, 0);
  const totalPositiveMergeHeight = positiveMergeHeights.reduce((sum, height) => sum + height, 0);
  const positiveExtremeTopReleaseY = safeNumber(
    snapshot.layout?.positiveExtremeSourceTopReleaseY,
    usesExtremePositiveTopLane ? 74 : 68
  );
  const positiveExtremeTopFloorY = scaleY(160 - positiveAdjustmentExtremeStrength * positiveExtremeTopReleaseY);
  const positiveSourceTopFloorY = usesExtremePositiveTopLane
    ? positiveExtremeTopFloorY
    : scaleY(safeNumber(snapshot.layout?.positiveSourceTopFloorY, 112));
  const extremePositiveTopLaneBottomGapY = scaleY(
    safeNumber(
      snapshot.layout?.extremePositiveTopLaneBottomGapY,
      24
    )
  );
  const preDetailOperatingLanePushdownY =
    preDetailProfitContinuityStrength > 0
      ? scaleY(
          clamp(
            safeNumber(
              snapshot.layout?.preDetailOperatingLanePushdownY,
              14 + preDetailProfitContinuityStrength * 14
            ),
            0,
            safeNumber(snapshot.layout?.preDetailOperatingLanePushdownMaxY, usesHeroLockups ? 34 : 28)
          )
        )
      : 0;
  const dominantPositiveOperatingLanePushdownY = scaleY(
    clamp(
      safeNumber(
        snapshot.layout?.dominantPositiveOperatingLanePushdownY,
        dominantPositiveBridgeLaneStrength * 62
      ),
      0,
      76
    )
  );
  const opLanePushdownY =
    (usesExtremePositiveTopLane
      ? Math.max(
          scaleY(safeNumber(snapshot.layout?.extremePositiveOperatingLanePushdownY, 0)),
          Math.max(
            positiveExtremeTopFloorY +
              totalPositiveHeight +
              extremePositiveTopLaneBottomGapY -
              opTop,
            0
          ) +
            scaleY(safeNumber(snapshot.layout?.extremePositiveOperatingLaneExtraGapY, 16))
        )
      : 0) +
    preDetailOperatingLanePushdownY +
    dominantPositiveOperatingLanePushdownY;
  let operatingLaneTop = opTop + opLanePushdownY;
  let operatingLaneBottom = opBottom + opLanePushdownY;
  const extremePositiveCoreStagePushdownY = useExtremePositiveLayout
    ? Math.max(
        operatingLaneTop + scaleY(safeNumber(snapshot.layout?.extremePositiveGrossRiseY, 42)) - grossTop,
        0
      )
    : 0;
  revenueTop += extremePositiveCoreStagePushdownY;
  revenueBottom += extremePositiveCoreStagePushdownY;
  revenueGrossBottom += extremePositiveCoreStagePushdownY;
  revenueCostTop += extremePositiveCoreStagePushdownY;
  grossTop += extremePositiveCoreStagePushdownY;
  grossBottom += extremePositiveCoreStagePushdownY;
  costTop += extremePositiveCoreStagePushdownY;
  costBottom += extremePositiveCoreStagePushdownY;
  const dominantPositiveLowerLanePushdownY = scaleY(
    clamp(
      safeNumber(
        snapshot.layout?.dominantPositiveLowerLanePushdownY,
        dominantPositiveBridgeLaneStrength *
          (104 + Math.max(rawOpexItems.length - 4, 0) * 4)
      ),
      0,
      128
    )
  );
  const dominantPositiveCostLanePushdownY = Math.min(
    dominantPositiveLowerLanePushdownY,
    Math.max(chartBottomLimit - costBottom, 0)
  );
  costTop += dominantPositiveCostLanePushdownY;
  costBottom += dominantPositiveCostLanePushdownY;
  const extremePositiveGrossBranchGapY = useExtremePositiveLayout
    ? scaleY(safeNumber(snapshot.layout?.extremePositiveGrossBranchGapY, 30))
    : 0;
  const extremePositiveExpenseLanePushdownY = useExtremePositiveLayout
    ? Math.max(operatingLaneBottom + extremePositiveGrossBranchGapY - opexTop, 0)
    : 0;
  const dominantPositiveExpenseLanePushdownY = Math.min(
    dominantPositiveLowerLanePushdownY,
    Math.max(chartBottomLimit - opexBottom, 0)
  );
  opexTop += extremePositiveExpenseLanePushdownY + dominantPositiveExpenseLanePushdownY;
  opexBottom += extremePositiveExpenseLanePushdownY + dominantPositiveExpenseLanePushdownY;
  const explicitBelowOperatingBn = belowOperatingItems.reduce((sum, item) => sum + Math.max(safeNumber(item.valueBn), 0), 0);
  const hasGainDrivenProfitSplit =
    !hasOperatingLoss && !netLoss && !useExtremePositiveLayout && opHeight > 0.5 && netHeight > 0.5 &&
    positiveAdjustments.length === 2 && totalPositiveMergeHeight >= netHeight && explicitBelowOperatingBn >= operatingProfitBn;
  const hasOrdinaryProfitSpine =
    snapshot.layout?.disableAutomaticProfitSpine !== true &&
    !hasOperatingLoss && !netLoss && !useExtremePositiveLayout &&
    opHeight > 0.5 && netHeight > 0.5 &&
    totalPositiveMergeHeight <= opHeight * 0.85 &&
    totalPositiveMergeHeight <= netHeight * 0.72;
  if (hasOrdinaryProfitSpine || hasGainDrivenProfitSplit) {
    const structuralY = (id) => scaleY(safeNumber(snapshot.layout?.structuralNodeOffsets?.[id]?.dy, 0));
    const operatingStructuralY = structuralY("operating");
    const netStructuralY = structuralY("net");
    const spine = resolveProfitSpinePositions({
      grossTop: grossTop + structuralY("gross"),
      operatingTop: operatingLaneTop + operatingStructuralY, netTop: netTop + netStructuralY,
      operatingRunway: opX - grossX - nodeWidth,
      netRunway: rightBaseX - opX - nodeWidth,
      positiveMergeHeight: hasGainDrivenProfitSplit ? netHeight : totalPositiveMergeHeight, unit: verticalScale,
      operatingMin: scaleY(220),
      operatingMax: Math.min(opexTop + structuralY("operating-expenses") - opHeight - opexMinGapFromOperating, chartBottomLimit - opHeight),
      netMin: Math.max(netTopMinY, scaleY(220)), netMax: chartBottomLimit - netHeight,
      pinOperating: hasExplicitOpNodeTop, pinNet: hasExplicitNetNodeTop,
    });
    const operatingShift = spine.operatingTop - operatingStructuralY - operatingLaneTop;
    opTop += operatingShift; opBottom += operatingShift;
    operatingLaneTop += operatingShift; operatingLaneBottom += operatingShift;
    netTop = spine.netTop - netStructuralY; netBottom = netTop + netHeight;
  }
  const explicitCoreNetHeight = Math.max((operatingProfitBn - explicitBelowOperatingBn) * scale, 0);
  const zeroNetRibbonHeight =
    nearZeroNet && !netLoss && operatingProfitBn > 0
      ? Math.min(scaleY(safeNumber(snapshot.layout?.zeroNetRibbonHeight, 4.5)), opHeight)
      : 0;
  const sourceCoreNetHeightBase = belowOperatingItems.length ? clamp(explicitCoreNetHeight, 0, opHeight) : opHeight;
  const sourceCoreNetHeight = nearZeroNet && !netLoss ? Math.max(sourceCoreNetHeightBase, zeroNetRibbonHeight) : sourceCoreNetHeightBase;
  const minCoreNetHeight = positiveAdjustments.length || belowOperatingItems.length ? 0 : Math.min(4, opHeight);
  const coreNetHeight = clamp(sourceCoreNetHeight, minCoreNetHeight, opHeight);
  const residualNetTargetHeight = positiveAdjustments.length ? Math.max(netHeight - totalPositiveMergeHeight, 0) : netHeight;
  const explicitNetSourceBn = Math.max(operatingProfitBn - explicitBelowOperatingBn, 0);
  const implicitPositiveNetBridgeBn =
    !netLoss && !positiveAdjustments.length
      ? Math.max(netProfitBn - explicitNetSourceBn, 0)
      : 0;
  const implicitPositiveNetBridgeMaxBn =
    snapshot.layout?.implicitPositiveNetBridgeMaxBn !== null && snapshot.layout?.implicitPositiveNetBridgeMaxBn !== undefined
      ? Math.max(safeNumber(snapshot.layout?.implicitPositiveNetBridgeMaxBn), 0)
      : 0.045;
  const useImplicitPositiveNetExpansion =
    implicitPositiveNetBridgeBn > 0.002 && implicitPositiveNetBridgeBn <= implicitPositiveNetBridgeMaxBn;
  const coreNetTargetHeight = useImplicitPositiveNetExpansion
    ? netHeight
    : clamp(Math.min(coreNetHeight, residualNetTargetHeight), 0, netHeight);
  const deductionTop = operatingLaneTop + coreNetHeight;
  const deductionBottom = operatingLaneBottom;
  const revenueNodeFill = revenueNode;
  const revenueTextColor = "#111111";
  const revenueLabelCenterX = revenueX + nodeWidth / 2 + safeNumber(snapshot.layout?.revenueLabelOffsetX, 0);
  const revenueLabelCenterY = revenueTop + revenueHeight / 2 + layoutY(snapshot.layout?.revenueLabelOffsetY, -8);
  const revenueLabelTitleSize = safeNumber(snapshot.layout?.revenueLabelTitleSize, 32);
  const revenueLabelValueSize = safeNumber(snapshot.layout?.revenueLabelValueSize, 58);
  const revenueLabelNoteSize = safeNumber(snapshot.layout?.revenueLabelNoteSize, 22);
  const revenueLabelQoqSize = safeNumber(snapshot.layout?.revenueLabelQoqSize, 20);
  const expenseSummaryTitleSize = 41;
  const costLabelLines = snapshot.costLabelLines?.length
    ? localizeChartLines(snapshot.costLabelLines)
    : wrapLabelWithMaxWidth(localizeChartPhrase(snapshot.costLabel || "Cost of revenue"), expenseSummaryTitleSize, currentChartLanguage() === "zh" ? 280 : 212, {
        maxLines: 2,
      });
  const operatingOutcomeLabel = resolvedOperatingOutcomeLabel(snapshot);
  const operatingOutcomeValueText = formatOperatingOutcomeBillions(snapshot);
  const operatingOutcomeTextColor = operatingOutcomeLoss ? redText : greenText;
  const operatingOutcomeNodeFill = operatingOutcomeLoss ? redNode : greenNode;
  const showOperatingOutcomeBridge = !hasOperatingLoss && opHeight > 0.5;
  const resolvedOperatingExpensesLabel =
    collapsedOpexItem
      ? currentChartLanguage() === "zh"
        ? collapsedOpexItem.nameZh || translateBusinessLabelToZh(collapsedOpexItem.name || "")
        : collapsedOpexItem.name || snapshot.operatingExpensesLabel || "Operating Expenses"
      : snapshot.operatingExpensesLabel || "Operating Expenses";
  const operatingExpenseLabelLines = !collapsedOpexItem && snapshot.operatingExpensesLabelLines?.length
    ? localizeChartLines(snapshot.operatingExpensesLabelLines)
    : wrapLabelWithMaxWidth(localizeChartPhrase(resolvedOperatingExpensesLabel), expenseSummaryTitleSize, currentChartLanguage() === "zh" ? 296 : 392, {
        maxLines: 2,
      });
  const revenueSourceSlices = stackValueSlices(sources, revenueTop, scale, { targetBottom: revenueBottom, valueKey: "flowValueBn" });
  const sourceMetricRequirementUnits = revenueSourceSlices.map((slice) =>
    sourceMetricBlockHeight(slice.item, {
      density: slice.item.layoutDensity || sourceDensity,
      compactMode: compactSources || slice.item.compactLabel,
      showQoq,
    })
  );
  const maxSourceMetricRequirementUnits = sourceMetricRequirementUnits.length ? Math.max(...sourceMetricRequirementUnits) : 0;
  const avgSourceMetricRequirementUnits = sourceMetricRequirementUnits.length
    ? sourceMetricRequirementUnits.reduce((sum, value) => sum + value, 0) / sourceMetricRequirementUnits.length
    : 0;
  const metricDrivenSpreadUnits = sourceHasMetrics
    ? clamp(
        Math.max(avgSourceMetricRequirementUnits - (compactSources ? 38 : 34), 0) * 0.8 +
          Math.max(maxSourceMetricRequirementUnits - (compactSources ? 52 : 48), 0) * 0.44 +
          Math.max(sources.length - 4, 0) * 3.4 +
          (showQoq ? 8 : 3),
        0,
        compactSources ? 48 : 68
      )
    : 0;
  const sourceNodeGap = layoutY(
    snapshot.layout?.sourceNodeGap,
    ultraDenseSources ? 4 : denseSources ? 8 : compactSources ? 14 : usesHeroLockups ? 50 : 28
  ) + sourceMetricGapBoost + scaleY(metricDrivenSpreadUnits * 0.2);
  const sourceFanEntries = revenueSourceSlices.map((slice, index) => ({
    center: slice.center + layoutY(snapshot.layout?.sourceNodeOffsets?.[index], 0),
    height: slice.height,
    top: slice.top,
    bottom: slice.bottom,
  }));
  const sourceFanBaseOptions = snapshot.layout?.sourceFan || {};
  const sourceFanOptions = resolveAdaptiveSourceFan(sourceFanEntries, {
    spread: safeNumber(sourceFanBaseOptions.spread, compactSources ? 1.1 : 1.12) + (sourceHasMetrics ? clamp(metricDrivenSpreadUnits / 260, 0, 0.18) : 0),
    exponent: safeNumber(sourceFanBaseOptions.exponent, 1.22),
    edgeBoost: safeNumber(sourceFanBaseOptions.edgeBoost, compactSources ? 18 : 24) + metricDrivenSpreadUnits * 0.62,
    edgeExponent: safeNumber(sourceFanBaseOptions.edgeExponent, 1.15),
    bandBias: safeNumber(sourceFanBaseOptions.bandBias, compactSources ? 0.06 : 0.08),
    sideBoost: safeNumber(sourceFanBaseOptions.sideBoost, compactSources ? 14 : 18) + metricDrivenSpreadUnits * 0.42,
    sideExponent: safeNumber(sourceFanBaseOptions.sideExponent, 1.08),
    rangeBoost: safeNumber(sourceFanBaseOptions.rangeBoost, compactSources ? 10 : 12) + metricDrivenSpreadUnits + (sourceHasMetrics ? (showQoq ? 24 : 14) : 0),
    anchorOffset: layoutY(sourceFanBaseOptions.anchorOffset, 0),
  });
  const sourceRangeBoost = scaleY(sourceFanOptions.rangeBoost);
  const sourceMetricHeadroomBoost = scaleY(
    sourceHasMetrics
      ? clamp(metricDrivenSpreadUnits * 0.82 + (showQoq ? 14 : 8), 0, compactSources ? 52 : 72)
      : 0
  );
  const sourceMetricFootroomBoost = scaleY(
    sourceHasMetrics
      ? clamp(metricDrivenSpreadUnits * 0.52 + (sources.length >= 6 ? 10 : 4), 0, compactSources ? 34 : 48)
      : 0
  );
  const sourceNodeMinY = clamp(
    layoutY(snapshot.layout?.sourceNodeMinY, baseRevenueTop - 8) - sourceRangeBoost - sourceMetricHeadroomBoost,
    scaleY(160),
    scaleY(520)
  );
  const sourceNodeMaxY = clamp(
    layoutY(snapshot.layout?.sourceNodeMaxY, ultraDenseSources ? 1136 : denseSources ? 1108 : 1058) + sourceRangeBoost + sourceMetricFootroomBoost,
    scaleY(820),
    scaleY(1128)
  );
  const sourceFanAnchor = (revenueTop + revenueBottom) / 2 + sourceFanOptions.anchorOffset;
  const sourcePreferredCenters = spreadSourceCenters(sourceFanEntries, sourceFanAnchor, {
    spread: sourceFanOptions.spread,
    exponent: sourceFanOptions.exponent,
    edgeBoost: scaleY(sourceFanOptions.edgeBoost),
    edgeExponent: sourceFanOptions.edgeExponent,
    bandBias: sourceFanOptions.bandBias,
    sideBoost: scaleY(sourceFanOptions.sideBoost),
    sideExponent: sourceFanOptions.sideExponent,
  });
  const sourceMetricRequirements = sourceMetricRequirementUnits.map((value) => scaleY(value));
  const sourceNodeBoxes = resolveVerticalBoxesVariableGap(
    revenueSourceSlices.map((slice, index) => ({
      center: sourcePreferredCenters[index],
      height: slice.height,
      gapAbove: sourceMetricRequirements[index],
    })),
    sourceNodeMinY,
    sourceNodeMaxY,
    sourceNodeGap
  );
  const sourceSlices = revenueSourceSlices.map((slice, index) => {
    const box = sourceNodeBoxes[index];
    return {
      ...slice,
      revenueTop: slice.top,
      revenueBottom: slice.bottom,
      top: box.top,
      bottom: box.top + slice.height,
      center: box.top + slice.height / 2,
    };
  });
  const sourceSliceMap = new Map(sourceSlices.map((slice) => [slice.item.id || slice.item.name, slice]));
  const leftDetailSlices = [];
  const isAdFunnelDetailLayout = snapshot.prototypeKey === "ad-funnel-bridge";
  const resolvedPreLayoutNodeOffsetY = (nodeId) => {
    const structuralOffset = snapshot.layout?.structuralNodeOffsets?.[nodeId] || {};
    const manualOffset = snapshot.editorNodeOverrides?.[nodeId] || {};
    return scaleY(safeNumber(structuralOffset.dy, 0)) + safeNumber(manualOffset.dy, 0);
  };
  const leftDetailTargetKeys = new Set(
    leftDetailGroups
      .map((item) => normalizeLabelKey(item.targetId || item.targetName || item.target || item.groupName))
      .filter(Boolean)
  );
  const autoStackRegularSourcesBelowDetails = shouldStackRegularSourcesBelowDetails(
    snapshot,
    leftDetailTargetKeys,
    sourceSlices.map((slice) => slice.item)
  );
  const leftDetailX = shiftCanvasX(snapshot.layout?.leftDetailX, 156);
  const leftDetailWidth = safeNumber(snapshot.layout?.leftDetailWidth, sourceNodeWidth);
  if (leftDetailGroups.length) {
    const targetGroups = new Map();
    leftDetailGroups.forEach((item) => {
      const key = item.targetId || item.targetName || item.target || item.groupName;
      if (!key) return;
      const list = targetGroups.get(key) || [];
      list.push(item);
      targetGroups.set(key, list);
    });
    const orderedTargetGroups = [...targetGroups.entries()]
      .map(([key, items], originalIndex) => {
        const normalizedKey = normalizeLabelKey(key);
        const targetSlice =
          sourceSliceMap.get(key) ||
          sourceSlices.find((slice) =>
            [slice.item?.id, slice.item?.memberKey, slice.item?.name]
              .map((value) => normalizeLabelKey(value))
              .includes(normalizedKey)
          );
        return {
          items,
          originalIndex,
          targetSlice,
          targetIndex: sourceSlices.indexOf(targetSlice),
        };
      })
      .filter((group) => group.targetIndex >= 0)
      .sort((left, right) => left.targetIndex - right.targetIndex || left.originalIndex - right.originalIndex);
    orderedTargetGroups.forEach(({ items, targetSlice }) => {
      if (!targetSlice) return;
      const totalValue = items.reduce((sum, item) => sum + safeNumber(item.valueBn), 0);
      const detailScale = totalValue > 0 ? targetSlice.height / totalValue : 0;
      let cursor = targetSlice.top;
      const groupSlices = [];
      items.forEach((item, index) => {
        const top = cursor;
        const height = Math.max(safeNumber(item.valueBn) * detailScale, 3);
        const rawBottom = index === items.length - 1 ? targetSlice.bottom : top + height;
        const bottom = Math.max(rawBottom, top + 1);
        const groupCenterIndex = (items.length - 1) / 2;
        const groupPosition = index - groupCenterIndex;
        const groupNorm = items.length <= 1 ? 0 : Math.abs(groupPosition) / Math.max(groupCenterIndex, 1);
        groupSlices.push({
          item,
          targetSlice,
          top,
          bottom,
          height: bottom - top,
          center: top + (bottom - top) / 2,
          groupIndex: index,
          groupCount: items.length,
          groupPosition,
          groupNorm,
        });
        cursor = bottom;
      });
      const groupCenterIndex = (groupSlices.length - 1) / 2;
      const groupStackHeight = groupSlices.reduce((sum, slice) => sum + slice.height, 0);
      const groupLaunchGapY = scaleY(safeNumber(snapshot.layout?.leftDetailLaunchGapY, 14));
      const targetSourceIndex = sourceSlices.indexOf(targetSlice);
      const targetSourceOffsetY = targetSourceIndex >= 0 ? resolvedPreLayoutNodeOffsetY(`source-${targetSourceIndex}`) : 0;
      const middleHorizontalEntryStrength = clamp(
        safeNumber(snapshot.layout?.leftDetailMiddleHorizontalEntryStrength, 0),
        0,
        1
      );
      const middleHorizontalEntryMaxPosition = Math.max(
        safeNumber(snapshot.layout?.leftDetailMiddleHorizontalEntryMaxPosition, 0.01),
        0
      );
      const groupLaunchSpan = Math.max(
        targetSlice.height * safeNumber(snapshot.layout?.leftDetailLaunchTargetHeightRatio, 0.36),
        groupStackHeight * safeNumber(snapshot.layout?.leftDetailLaunchStackHeightRatio, 0.62),
        scaleY(safeNumber(snapshot.layout?.leftDetailLaunchMinSpanY, 54))
      );
      const launchStepY = groupSlices.length <= 1 ? 0 : groupLaunchSpan / Math.max(groupCenterIndex, 1);
      groupSlices.forEach((slice, index) => {
        const groupPosition = index - groupCenterIndex;
        const groupNorm = groupSlices.length <= 1 ? 0 : Math.abs(groupPosition) / Math.max(groupCenterIndex, 1);
        const launchOffsetY =
          groupPosition * launchStepY +
          Math.sign(groupPosition || 0) * groupNorm * groupLaunchGapY +
          Math.sign(groupPosition || 0) * slice.height * safeNumber(snapshot.layout?.leftDetailLaunchThicknessRatio, 0.14);
        const launchCenter = targetSlice.center + launchOffsetY;
        const shouldAlignMiddleEntry =
          middleHorizontalEntryStrength > 0 &&
          groupSlices.length >= 3 &&
          Math.abs(groupPosition) <= middleHorizontalEntryMaxPosition;
        slice.groupIndex = index;
        slice.groupCount = groupSlices.length;
        slice.groupPosition = groupPosition;
        slice.groupNorm = groupNorm;
        slice.launchCenter = shouldAlignMiddleEntry
          ? launchCenter * (1 - middleHorizontalEntryStrength) + (slice.center + targetSourceOffsetY) * middleHorizontalEntryStrength
          : launchCenter;
      });
      groupSlices.forEach((groupSlice) => leftDetailSlices.push(groupSlice));
    });
  }
  const leftDetailMetricRequirementUnits = leftDetailSlices.map((slice) =>
    sourceMetricBlockHeight(slice.item, {
      density: slice.item.layoutDensity || sourceDensity,
      compactMode: compactSources || slice.item.compactLabel,
      showQoq,
    })
  );
  const leftDetailHasMetrics = leftDetailSlices.some(
    (slice) => slice.item?.yoyPct !== null && slice.item?.yoyPct !== undefined || (showQoq && slice.item?.qoqPct !== null && slice.item?.qoqPct !== undefined)
  );
  const maxLeftDetailMetricRequirementUnits = leftDetailMetricRequirementUnits.length ? Math.max(...leftDetailMetricRequirementUnits) : 0;
  const avgLeftDetailMetricRequirementUnits = leftDetailMetricRequirementUnits.length
    ? leftDetailMetricRequirementUnits.reduce((sum, value) => sum + value, 0) / leftDetailMetricRequirementUnits.length
    : 0;
  const leftDetailMetricDrivenSpreadUnits = leftDetailHasMetrics
    ? clamp(
        Math.max(avgLeftDetailMetricRequirementUnits - (compactSources ? 38 : 34), 0) * 0.8 +
          Math.max(maxLeftDetailMetricRequirementUnits - (compactSources ? 52 : 48), 0) * 0.44 +
          Math.max(leftDetailSlices.length - 4, 0) * 3.4 +
          (showQoq ? 8 : 3),
        0,
        compactSources ? 48 : 68
      )
    : 0;
  const leftDetailFanBaseOptions = snapshot.layout?.leftDetailFan || snapshot.layout?.sourceFan || {};
  const leftDetailFanEntries = leftDetailSlices.map((slice, index) => ({
    center:
      safeNumber(slice.launchCenter, slice.center) +
      layoutY(snapshot.layout?.leftDetailNodeOffsets?.[index], 0) +
      (slice.groupCount > 1
        ? Math.sign(safeNumber(slice.groupPosition, 0)) *
          scaleY(
            clamp(
              safeNumber(snapshot.layout?.leftDetailConvergeBaseY, 12) +
                slice.groupNorm * safeNumber(snapshot.layout?.leftDetailConvergeSpreadY, 26) +
                clamp(slice.targetSlice.height * safeNumber(snapshot.layout?.leftDetailConvergeHeightRatio, 0.08), 0, 18),
              safeNumber(snapshot.layout?.leftDetailConvergeMinY, 8),
              safeNumber(snapshot.layout?.leftDetailConvergeMaxY, 42)
            )
          )
        : 0),
    height: slice.height,
    top: slice.top,
    bottom: slice.bottom,
  }));
  const leftDetailFanOptions = resolveAdaptiveSourceFan(leftDetailFanEntries, {
    spread: safeNumber(leftDetailFanBaseOptions.spread, compactSources ? 1.1 : 1.12) + (leftDetailHasMetrics ? clamp(leftDetailMetricDrivenSpreadUnits / 260, 0, 0.18) : 0),
    exponent: safeNumber(leftDetailFanBaseOptions.exponent, 1.22),
    edgeBoost: safeNumber(leftDetailFanBaseOptions.edgeBoost, compactSources ? 18 : 24) + leftDetailMetricDrivenSpreadUnits * 0.62,
    edgeExponent: safeNumber(leftDetailFanBaseOptions.edgeExponent, 1.15),
    bandBias: safeNumber(leftDetailFanBaseOptions.bandBias, compactSources ? 0.06 : 0.08),
    sideBoost: safeNumber(leftDetailFanBaseOptions.sideBoost, compactSources ? 14 : 18) + leftDetailMetricDrivenSpreadUnits * 0.42,
    sideExponent: safeNumber(leftDetailFanBaseOptions.sideExponent, 1.08),
    rangeBoost: safeNumber(leftDetailFanBaseOptions.rangeBoost, compactSources ? 10 : 12) + leftDetailMetricDrivenSpreadUnits + (leftDetailHasMetrics ? (showQoq ? 24 : 14) : 0),
    anchorOffset: layoutY(leftDetailFanBaseOptions.anchorOffset, 0),
  });
  const leftDetailRangeBoost = scaleY(leftDetailFanOptions.rangeBoost);
  const leftDetailMetricHeadroomBoost = scaleY(
    leftDetailHasMetrics
      ? clamp(leftDetailMetricDrivenSpreadUnits * 0.82 + (showQoq ? 14 : 8), 0, compactSources ? 52 : 72)
      : 0
  );
  const leftDetailMetricFootroomBoost = scaleY(
    leftDetailHasMetrics
      ? clamp(leftDetailMetricDrivenSpreadUnits * 0.52 + (leftDetailSlices.length >= 6 ? 10 : 4), 0, compactSources ? 34 : 48)
      : 0
  );
  const leftDetailDesiredTop = leftDetailFanEntries.length
    ? Math.min(...leftDetailFanEntries.map((entry) => entry.center - entry.height / 2))
    : layoutY(snapshot.layout?.leftDetailMinY, isAdFunnelDetailLayout ? 224 : 246);
  const leftDetailDesiredBottom = leftDetailFanEntries.length
    ? Math.max(...leftDetailFanEntries.map((entry) => entry.center + entry.height / 2))
    : layoutY(snapshot.layout?.leftDetailMaxY, isAdFunnelDetailLayout ? 1042 : 1026);
  const leftDetailNodeMinY = clamp(
    Math.min(
      layoutY(snapshot.layout?.leftDetailMinY, isAdFunnelDetailLayout ? 224 : 246) - leftDetailRangeBoost - leftDetailMetricHeadroomBoost,
      leftDetailDesiredTop - scaleY(safeNumber(snapshot.layout?.leftDetailLaunchTopPaddingY, 20))
    ),
    scaleY(safeNumber(snapshot.layout?.leftDetailAbsoluteMinY, 96)),
    scaleY(520)
  );
  const leftDetailNodeMaxY = clamp(
    Math.max(
      layoutY(snapshot.layout?.leftDetailMaxY, isAdFunnelDetailLayout ? 1042 : 1026) + leftDetailRangeBoost + leftDetailMetricFootroomBoost,
      leftDetailDesiredBottom + scaleY(safeNumber(snapshot.layout?.leftDetailLaunchBottomPaddingY, 24))
    ),
    scaleY(820),
    scaleY(1160)
  );
  const leftDetailAnchor = leftDetailSlices.length
    ? leftDetailSlices.reduce((sum, slice) => sum + safeNumber(slice.launchCenter, slice.targetSlice.center), 0) / leftDetailSlices.length +
      leftDetailFanOptions.anchorOffset
    : scaleY(520);
  const leftDetailPreferredCenters = leftDetailFanEntries.map((entry, index) => {
    const baseCenter = safeNumber(entry.center, leftDetailAnchor);
    const slice = leftDetailSlices[index];
    if (!slice || slice.groupCount <= 1) return baseCenter;
    const direction = Math.sign(safeNumber(slice.groupPosition, 0));
    const groupBiasY = scaleY(
      clamp(
        safeNumber(snapshot.layout?.leftDetailGroupBiasY, 10) +
          safeNumber(slice.groupNorm, 0) * safeNumber(snapshot.layout?.leftDetailGroupBiasSpreadY, 12),
        safeNumber(snapshot.layout?.leftDetailGroupBiasMinY, 6),
        safeNumber(snapshot.layout?.leftDetailGroupBiasMaxY, 22)
      )
    );
    return baseCenter + direction * groupBiasY;
  });
  const leftDetailMetricRequirements = leftDetailMetricRequirementUnits.map((value) => scaleY(value));
  const leftDetailNodeGap = layoutY(snapshot.layout?.leftDetailNodeGap, sourceNodeGap) + scaleY(leftDetailMetricDrivenSpreadUnits * 0.2);
  const leftDetailNodeBoxes = resolveVerticalBoxesVariableGap(
    leftDetailSlices.map((slice, index) => ({
      center: leftDetailPreferredCenters[index],
      height: slice.height,
      gapAbove: leftDetailMetricRequirements[index],
    })),
    leftDetailNodeMinY,
    leftDetailNodeMaxY,
    leftDetailNodeGap
  );
  const leftDetailRenderSlices = leftDetailSlices.map((slice, index) => {
    const nodeBox = leftDetailNodeBoxes[index];
    return {
      ...slice,
      targetTop: slice.top,
      targetBottom: slice.bottom,
      targetHeight: slice.height,
      targetCenter: slice.center,
      top: nodeBox.top,
      bottom: nodeBox.bottom,
      height: slice.height,
      center: nodeBox.center,
    };
  });
  const leftDetailLabelBoxes = resolveVerticalBoxes(
    leftDetailRenderSlices.map((slice) => ({
      center: slice.center,
      height: estimateReplicaSourceBoxHeight(slice.item, showQoq, compactSources || slice.item.compactLabel),
    })),
    leftDetailNodeMinY,
    leftDetailNodeMaxY,
    scaleY(safeNumber(snapshot.layout?.leftDetailGap, sourceNodeGap))
  );
  const leftBoxGap = scaleY(ultraDenseSources ? 4 : denseSources ? 8 : compactSources ? 12 : 24) + sourceMetricGapBoost * 0.45;
  const sourceLayoutIndexes = [];
  const microSourceIndexes = [];
  sourceSlices.forEach((slice, index) => {
    if (slice.item.microSource) {
      microSourceIndexes.push(index);
      return;
    }
    sourceLayoutIndexes.push(index);
  });
  const layoutSourceSlices = sourceLayoutIndexes.map((index) => sourceSlices[index]);
  const sourceBoxEntries = layoutSourceSlices.map((slice) => ({
    center: slice.center,
    height: estimateReplicaSourceBoxHeight(slice.item, showQoq, compactSources || slice.item.compactLabel),
  }));
  let layoutBoxes;
  if (autoStackRegularSourcesBelowDetails && leftDetailTargetKeys.size && layoutSourceSlices.length) {
    layoutBoxes = new Array(layoutSourceSlices.length);
    const summaryIndexes = [];
    const regularIndexes = [];
    layoutSourceSlices.forEach((slice, index) => {
      const sourceKey = normalizeLabelKey(slice.item.id || slice.item.memberKey || slice.item.name);
      if (leftDetailTargetKeys.has(sourceKey)) {
        summaryIndexes.push(index);
      } else {
        regularIndexes.push(index);
      }
    });
    if (summaryIndexes.length) {
      const detailRegionBottom = leftDetailLabelBoxes.length ? Math.max(...leftDetailLabelBoxes.map((box) => box.bottom)) : scaleY(520);
      const summaryMaxY = Math.min(
        sourceNodeMaxY,
        Math.max(
          sourceNodeMinY + scaleY(safeNumber(snapshot.layout?.summarySourceMinSpan, 160)),
          detailRegionBottom - scaleY(safeNumber(snapshot.layout?.summarySourceMaxOffsetFromDetails, 20))
        )
      );
      const summaryBoxes = resolveVerticalBoxes(
        summaryIndexes.map((index) => sourceBoxEntries[index]),
        sourceNodeMinY,
        summaryMaxY,
        leftBoxGap
      );
      summaryIndexes.forEach((index, position) => {
        layoutBoxes[index] = summaryBoxes[position];
      });
      if (regularIndexes.length) {
        const regularMinY = Math.max(
          detailRegionBottom + scaleY(safeNumber(snapshot.layout?.regularSourceStartAfterDetails, 28)),
          scaleY(safeNumber(snapshot.layout?.regularSourceFloorY, 620))
        );
        const regularBoxes = resolveVerticalBoxes(
          regularIndexes.map((index) => sourceBoxEntries[index]),
          regularMinY,
          sourceNodeMaxY,
          leftBoxGap
        );
        regularIndexes.forEach((index, position) => {
          layoutBoxes[index] = regularBoxes[position];
        });
      }
    }
    if (layoutBoxes.filter(Boolean).length !== layoutSourceSlices.length) {
      layoutBoxes = resolveVerticalBoxes(sourceBoxEntries, sourceNodeMinY, sourceNodeMaxY, leftBoxGap);
    }
  } else {
    layoutBoxes = resolveVerticalBoxes(sourceBoxEntries, sourceNodeMinY, sourceNodeMaxY, leftBoxGap);
  }
  const leftBoxes = new Array(sourceSlices.length);
  sourceLayoutIndexes.forEach((sourceIndex, position) => {
    leftBoxes[sourceIndex] = layoutBoxes[position];
  });
  const microSourceBaseY = layoutY(snapshot.layout?.microSourceY, 1014);
  const microSourceStepY = scaleY(safeNumber(snapshot.layout?.microSourceStepY, 44));
  const microSourceHeight = scaleY(safeNumber(snapshot.layout?.microSourceHeight, 48));
  microSourceIndexes.forEach((sourceIndex, position) => {
    const top = microSourceBaseY + position * microSourceStepY;
    leftBoxes[sourceIndex] = {
      top,
      bottom: top + microSourceHeight,
      height: microSourceHeight,
      center: top + microSourceHeight / 2,
    };
  });
  const sourceSummaryLabelGapX = safeNumber(snapshot.layout?.sourceSummaryLabelGapX, sourceTemplateLabelGapX);
  sourceSlices.forEach((slice) => {
    slice.nodeX = leftX;
    slice.labelX = usesPreDetailRevenueLayout ? leftX - sourceSummaryLabelGapX : sourceTemplateLabelX;
    slice.metricX = sourceTemplateMetricX;
  });
  if (autoStackRegularSourcesBelowDetails && leftDetailTargetKeys.size && layoutSourceSlices.length) {
    const leadEligibleSourceIndexes = new Set(
      collectPreDetailLeadEligibleSourceIndexes(
        leftDetailTargetKeys,
        sourceSlices.map((slice) => slice.item)
      )
    );
    const regularLeadIndexes = sourceLayoutIndexes
      .filter((sourceIndex) => leadEligibleSourceIndexes.has(sourceIndex))
      .sort((leftIndex, rightIndex) => {
        const leftCenter = safeNumber(leftBoxes[leftIndex]?.center, sourceSlices[leftIndex]?.center);
        const rightCenter = safeNumber(leftBoxes[rightIndex]?.center, sourceSlices[rightIndex]?.center);
        return leftCenter - rightCenter;
      });
    const detailRightX = leftDetailX + leftDetailWidth;
    const alignRegularLeadColumn = shouldAlignPreDetailRegularSourceColumn(snapshot, regularLeadIndexes.length);
    const sharedRegularLeadDistance = alignRegularLeadColumn
      ? resolvePreDetailRegularSourceLeadDistance(snapshot, {
          regularCount: regularLeadIndexes.length,
          orderIndex: 0,
          leftX,
          detailRightX,
        })
      : null;
    const shiftRegularSourceEntryDown = (sourceIndex, deltaY) => {
      if (!(deltaY > 0.5)) return;
      const slice = sourceSlices[sourceIndex];
      const box = leftBoxes[sourceIndex];
      if (!slice || !box) return;
      slice.top += deltaY;
      slice.bottom += deltaY;
      slice.center += deltaY;
      box.top += deltaY;
      box.bottom += deltaY;
      box.center += deltaY;
    };
    const sharedRegularLabelAdjustment = alignRegularLeadColumn
      ? Math.max(0, ...regularLeadIndexes.map(index => resolvePreDetailRegularSourceLabelLeadAdjustment(snapshot, sourceSlices[index].item, {
          compactMode: compactSources || sourceSlices[index].item.compactLabel,
          fontSize: safeNumber(snapshot.layout?.sourceTemplateTitleSize, 28),
        })))
      : null;
    regularLeadIndexes.forEach((sourceIndex, orderIndex) => {
      const slice = sourceSlices[sourceIndex];
      const leadDistanceX =
        sharedRegularLeadDistance !== null
          ? sharedRegularLeadDistance
          : resolvePreDetailRegularSourceLeadDistance(snapshot, {
              regularCount: regularLeadIndexes.length,
              orderIndex,
              leftX,
              detailRightX,
            });
      const labelLeadAdjustmentX = sharedRegularLabelAdjustment ?? resolvePreDetailRegularSourceLabelLeadAdjustment(snapshot, slice.item, {
        compactMode: compactSources || slice.item.compactLabel,
        fontSize: safeNumber(snapshot.layout?.sourceTemplateTitleSize, 28),
      });
      const nodeX = leftX - Math.max(leadDistanceX - labelLeadAdjustmentX, 0);
      slice.nodeX = nodeX;
      slice.labelX = nodeX - sourceSummaryLabelGapX;
      slice.metricX = sourceTemplateMetricX + (nodeX - leftX);
      if (alignRegularLeadColumn && regularLeadIndexes.length >= 3 && orderIndex === 0 && snapshot.layout?.balanceFirstPreDetailRegularSourceEntry !== false) {
        const targetCenterY = (safeNumber(slice.revenueTop, slice.center) + safeNumber(slice.revenueBottom, slice.center)) / 2;
        const entryToleranceY = scaleY(safeNumber(snapshot.layout?.firstPreDetailRegularSourceEntryToleranceY, 6));
        const requestedShiftY = targetCenterY - entryToleranceY - slice.center;
        const nextSourceIndex = regularLeadIndexes[orderIndex + 1];
        const nextBox = nextSourceIndex !== undefined ? leftBoxes[nextSourceIndex] : null;
        const minGapToNextY = scaleY(safeNumber(snapshot.layout?.firstPreDetailRegularSourceMinGapToNextY, 40));
        const availableShiftY = nextBox
          ? Math.max(nextBox.top - (slice.bottom + minGapToNextY), 0)
          : Math.max(sourceNodeMaxY - slice.bottom, 0);
        const maxShiftY = scaleY(safeNumber(snapshot.layout?.firstPreDetailRegularSourceEntryBalanceMaxY, 46));
        shiftRegularSourceEntryDown(sourceIndex, Math.min(Math.max(requestedShiftY, 0), availableShiftY, maxShiftY));
      }
    });
  }
  // Deduction ribbons must retain their monetary thickness; label readability is handled by separate packing boxes.
  const deductionSlices = stackValueSlices(belowOperatingItems, deductionTop, scale, { minHeight: 0, targetBottom: deductionBottom });
  const deductionBand = prototypeBandConfig(templateTokens, "deductions");
  const deductionDensity = deductionSlices.length >= 3 ? "dense" : "regular";
  const deductionEntries = deductionSlices.map((slice, index) => {
    const layout = replicaTreeBlockLayout(slice.item, {
      density: deductionDensity,
      titleMaxWidth: rightTerminalTitleMaxWidth,
      noteMaxWidth: rightTerminalTitleMaxWidth,
    });
    return {
      center: slice.center + index * scaleY(safeNumber(deductionBand.centerStep, 18)),
      height: Math.max(layout.totalHeight + safeNumber(deductionBand.heightOffset, -8), 24),
      minHeight: layout.minHeight,
      layout,
    };
  });
  const deductionMinYBase = Math.max(
    netBottom + scaleY(safeNumber(deductionBand.minOffsetFromNet, 28)),
    scaleY(safeNumber(deductionBand.minClamp, 420))
  );
  const rawDeductionMaxYBase = Math.max(
    opexTop - scaleY(safeNumber(deductionBand.maxOffsetAboveOpex, 44)),
    scaleY(safeNumber(deductionBand.maxClamp, 680))
  );
  const deductionBoxOptions = {
    gap: scaleY(safeNumber(deductionBand.gap, 24)),
    minGap: scaleY(safeNumber(deductionBand.minGap, 10)),
    fallbackMinHeight: 34,
  };
  const opexSlices = stackValueSlices(opexItems, opexTop, scale, { minHeight: 12, targetBottom: opexBottom });
  const opexBand = prototypeBandConfig(templateTokens, "opex", opexItems.length);
  const opexDensity = opexBand.densityKey === "dense" ? "dense" : "regular";
  const positiveBridgeTerminalLiftYBase =
    rawPositiveAdjustments.length && opexItems.length
      ? scaleY(
          clamp(
            safeNumber(
              snapshot.layout?.positiveBridgeTerminalLiftY,
              positiveAdjustmentScaleStrength * 34 + Math.max(positiveAdjustmentOpRatio - 0.35, 0) * 18
            ),
            0,
            usesHeroLockups ? 46 : 38
          )
        )
      : 0;
  const positiveBridgeTerminalLiftY =
    positiveBridgeTerminalLiftYBase *
    (1 - dominantPositiveBridgeLaneStrength * 0.86);
  const dominantPositiveOpexFanTopFloorY =
    dominantPositiveBridgeLaneStrength > 0
      ? opexTop -
        scaleY(
          clamp(
            safeNumber(
              snapshot.layout?.dominantPositiveOpexFanLeadY,
              74 - dominantPositiveBridgeLaneStrength * 24
            ),
            42,
            78
          )
        )
      : 0;
  const opexMinY = Math.max(
    scaleY(safeNumber(snapshot.layout?.opexPositiveBridgeMinClampY, opexItems.length >= 5 ? 642 : 662)),
    scaleY(safeNumber(opexBand.minY, opexItems.length >= 5 ? 680 : 700)) - positiveBridgeTerminalLiftY,
    dominantPositiveOpexFanTopFloorY
  );
  const rightBandBottomPaddingBase = scaleY(safeNumber(snapshot.layout?.rightBandBottomPadding, 122));
  const rightBandBottomReleaseY =
    lowerRightPressureY *
    safeNumber(
      snapshot.layout?.rightBandBottomReleaseFactor,
      costBreakdownNearOpexColumn ? 1.08 : rawCostBreakdown.length >= 2 ? 0.72 : 0.34
    );
  const rightBandBottomPadding = Math.max(
    rightBandBottomPaddingBase - rightBandBottomReleaseY,
    scaleY(safeNumber(snapshot.layout?.rightBandMinBottomPadding, 34))
  );
  const opexBoxOptions = {
    gap: scaleY(safeNumber(opexBand.gap, opexItems.length >= 5 ? 18 : 28)),
    minGap: scaleY(safeNumber(opexBand.minGap, opexItems.length >= 5 ? 4 : 10)),
    fallbackMinHeight: opexDensity === "dense" ? 30 : 36,
  };
  const opexEntries = opexSlices.map((slice, index) => {
    const layout = replicaTreeBlockLayout(slice.item, {
      density: opexDensity,
      titleMaxWidth: rightTerminalTitleMaxWidth,
      noteMaxWidth: rightTerminalTitleMaxWidth,
    });
    return {
      center:
        scaleY(safeNumber(opexBand.centerStart, opexItems.length >= 5 ? 710 : 736)) +
        index * scaleY(safeNumber(opexBand.centerStep, opexItems.length >= 5 ? 102 : 126)) -
        positiveBridgeTerminalLiftY,
      height: Math.max(layout.totalHeight + safeNumber(opexBand.heightOffset, 0), 24),
      minHeight: layout.minHeight,
      layout,
    };
  });
  const opexRequiredSpanY = estimatedStackSpan(
    opexEntries.map((entry) => entry.height),
    opexBoxOptions.gap
  );
  const opexMaxY = clamp(
    Math.max(
      scaleY(safeNumber(opexBand.maxY, opexItems.length >= 5 ? 982 : 1028)),
      opexMinY + opexRequiredSpanY + scaleY(safeNumber(snapshot.layout?.opexSelfBottomBufferY, 68)),
      opexBottom + scaleY(safeNumber(snapshot.layout?.rightBandMinExtensionFromSourceY, 112))
    ),
    opexMinY + scaleY(120),
    height - rightBandBottomPadding
  );
  const opexBottomAnchorCenter = opexEntries.length
    ? clamp(
        scaleY(
          safeNumber(
            snapshot.layout?.opexBottomAnchorCenter,
            safeNumber(
              opexBand.bottomAnchorCenter,
              safeNumber(opexBand.centerStart, opexItems.length >= 5 ? 710 : 736) +
                Math.max(opexEntries.length - 1, 0) * safeNumber(opexBand.centerStep, opexItems.length >= 5 ? 102 : 126)
            )
          )
        ),
        opexMinY + opexEntries[opexEntries.length - 1].height / 2,
        opexMaxY - opexEntries[opexEntries.length - 1].height / 2
      )
    : opexMaxY;
  let opexBoxes =
    opexEntries.length >= 2
      ? resolveAnchoredBandBoxes(opexEntries, opexMinY, opexMaxY, {
          ...opexBoxOptions,
          spreadExponent: safeNumber(snapshot.layout?.opexSpreadExponent, opexEntries.length >= 4 ? 1.16 : 1.12),
          topAnchorCenter: opexEntries[0]?.center,
          bottomAnchorCenter: opexBottomAnchorCenter,
        })
      : resolveReplicaBandBoxes(opexEntries, opexMinY, opexMaxY, opexBoxOptions);
  let opexObstacleTop = opexBoxes.length ? Math.min(...opexBoxes.map((box) => box.top)) : Infinity;
  const deductionToOpexClearance = scaleY(safeNumber(snapshot.layout?.deductionToOpexClearance, 54));
  let deductionMaxYBase = Math.max(
    deductionMinYBase,
    Math.min(rawDeductionMaxYBase, opexObstacleTop - deductionToOpexClearance)
  );
  const costBreakdownSlices = stackValueSlices(costBreakdown, costTop, scale, { minHeight: 8, targetBottom: costBottom });
  const costBreakdownBand = prototypeBandConfig(templateTokens, "costBreakdown");
  const costBreakdownSourceAnchored = costBreakdownSlices.length > 0 && costBreakdownSlices.length <= 3;
  const costBreakdownCenterBaseShiftY = scaleY(
    safeNumber(
      snapshot.layout?.costBreakdownCenterBaseShiftY,
      costBreakdownSlices.length <= 1
        ? 18
        : costBreakdownExpandedFanout
          ? costBreakdownSlices.length === 2
            ? 42
            : 34
          : 26
    )
  );
  const costBreakdownCenterStepY = scaleY(
    safeNumber(
      snapshot.layout?.costBreakdownCenterStepY,
      costBreakdownSlices.length === 2
        ? costBreakdownExpandedFanout
          ? 138
          : 72
        : costBreakdownExpandedFanout
          ? 102
          : 68
    )
  );
  const costBreakdownHeightBias = safeNumber(snapshot.layout?.costBreakdownHeightBias, 0.09);
  const costBreakdownBottomReleaseY =
    lowerRightPressureY *
    safeNumber(
      snapshot.layout?.costBreakdownLowerRightBottomReleaseFactor,
      costBreakdownNearOpexColumn ? 1.18 : rawCostBreakdown.length >= 2 ? 0.62 : 0.24
    );
  const costBreakdownBottomPadY = Math.max(
    rightBandBottomPadding - costBreakdownBottomReleaseY,
    scaleY(safeNumber(snapshot.layout?.costBreakdownMinBottomPadY, costBreakdownNearOpexColumn ? 26 : 34))
  );
  const costBreakdownBandGapY = scaleY(
    safeNumber(
      snapshot.layout?.costBreakdownBandGapY,
      costBreakdownExpandedFanout
        ? costBreakdownSlices.length === 2
          ? 44
          : 34
        : safeNumber(costBreakdownBand.gap, 24)
    )
  );
  const costBreakdownBandMinGapY = scaleY(
    safeNumber(
      snapshot.layout?.costBreakdownBandMinGapY,
      costBreakdownExpandedFanout
        ? costBreakdownSlices.length === 2
          ? 18
          : 14
        : safeNumber(costBreakdownBand.minGap, 10)
    )
  );
  const costBreakdownEntries = costBreakdownSlices.map((slice, index) => {
    const layout = replicaTreeBlockLayout(slice.item, {
      density: costBreakdownSlices.length >= 3 ? "dense" : "regular",
      titleMaxWidth: costTerminalTitleMaxWidth,
      noteMaxWidth: costTerminalTitleMaxWidth,
    });
    const fixedCenter =
      scaleY(safeNumber(costBreakdownBand.centerStart, 816)) +
      index * scaleY(safeNumber(costBreakdownBand.centerStep, 118));
    const sourceAnchoredCenter =
      slice.center +
      costBreakdownCenterBaseShiftY +
      index * costBreakdownCenterStepY +
      Math.min(slice.height * costBreakdownHeightBias, scaleY(26));
    return {
      center: costBreakdownSourceAnchored ? sourceAnchoredCenter : fixedCenter,
      height: Math.max(layout.totalHeight + safeNumber(costBreakdownBand.heightOffset, 0), 24),
      minHeight: layout.minHeight,
      layout,
    };
  });
  const costBreakdownRequiredSpanY = estimatedStackSpan(
    costBreakdownEntries.map((entry) => entry.height),
    costBreakdownBandGapY
  );
  let costBreakdownMaxY = clamp(
    Math.max(
      scaleY(safeNumber(costBreakdownBand.maxY, 1002)),
      scaleY(safeNumber(costBreakdownBand.minY, 744)) +
        costBreakdownRequiredSpanY +
        scaleY(
          safeNumber(
            snapshot.layout?.costBreakdownSelfBottomBufferY,
            costBreakdownExpandedFanout ? (costBreakdownSlices.length === 2 ? 158 : 118) : 94
          )
        )
    ),
    scaleY(safeNumber(costBreakdownBand.minY, 744)) + scaleY(90),
    height - costBreakdownBottomPadY
  );
  const costBreakdownBoxes = resolveReplicaBandBoxes(
    costBreakdownEntries,
    scaleY(safeNumber(costBreakdownBand.minY, 744)),
    costBreakdownMaxY,
    {
      gap: costBreakdownBandGapY,
      minGap: costBreakdownBandMinGapY,
      fallbackMinHeight: 34,
    }
  );
  const positiveGap = scaleY(safeNumber(snapshot.layout?.positiveGapY, 18));
  const positiveLabelMinBlockHeight = scaleY(safeNumber(snapshot.layout?.positiveLabelBlockHeight, 82));
  const positiveNodeGap = scaleY(safeNumber(snapshot.layout?.positiveNodeGap, 26));
  const positiveFloatPadding = scaleY(safeNumber(snapshot.layout?.positiveFloatPadding, 18));
  const positiveDeductionClearance = scaleY(safeNumber(snapshot.layout?.positiveDeductionClearance, 20));
  const positiveTaxDropY = scaleY(safeNumber(snapshot.layout?.positiveTaxDropY, 38));
  const positiveTaxSourceDropY = scaleY(safeNumber(snapshot.layout?.positiveTaxSourceDropY, 24));
  const positiveTaxCorridorExtraY = scaleY(safeNumber(snapshot.layout?.positiveTaxCorridorExtraY, 24));
  const positivePlacementMetricNoteSize = safeNumber(snapshot.layout?.profitMetricNoteSize, 18);
  const positivePlacementMetricNoteLineHeight = Math.max(
    safeNumber(snapshot.layout?.profitMetricNoteLineHeight, currentChartLanguage() === "zh" ? 22 : 23),
    positivePlacementMetricNoteSize + (currentChartLanguage() === "zh" ? 4 : 5)
  );
  const metricClusterObstacleRectEstimate = (centerX, y, title, value, subline, deltaLine, layout, padding = scaleY(10)) => {
    const localizedTitle = localizeChartPhrase(title);
    const localizedSubline = subline ? localizeChartPhrase(subline) : "";
    const widths = [
      approximateTextWidth(localizedTitle, layout.titleSize),
      approximateTextWidth(value, layout.valueSize),
      localizedSubline ? approximateTextWidth(localizedSubline, layout.subSize) : 0,
      deltaLine ? approximateTextWidth(deltaLine, layout.subSize) : 0,
    ];
    const blockWidth = Math.max(...widths, 1);
    const blockBottomBaseline = y + (deltaLine ? layout.deltaOffset : subline ? layout.subOffset : layout.valueOffset);
    const blockBottomSize = deltaLine || subline ? layout.subSize : layout.valueSize;
    return {
      left: centerX - blockWidth / 2 - padding,
      right: centerX + blockWidth / 2 + padding,
      top: y - layout.titleSize - padding,
      bottom: blockBottomBaseline + blockBottomSize * 0.42 + padding,
    };
  };
  const grossMetricPlacementLayout = resolveReplicaMetricClusterLayout(
    grossTop,
    snapshot.grossMarginYoyDeltaPp !== null && snapshot.grossMarginYoyDeltaPp !== undefined,
    {
      compactThreshold: scaleY(352),
      noteLineHeight: positivePlacementMetricNoteLineHeight,
    }
  );
  const operatingMetricPlacementLayout = resolveReplicaMetricClusterLayout(
    opTop,
    snapshot.operatingMarginYoyDeltaPp !== null && snapshot.operatingMarginYoyDeltaPp !== undefined,
    {
      compactThreshold: scaleY(352),
      noteLineHeight: positivePlacementMetricNoteLineHeight,
    }
  );
  const grossMetricPlacementY = clamp(
    layoutY(
      snapshot.layout?.grossMetricY,
      (grossTop - scaleY(grossMetricPlacementLayout.preferredClearance)) / Math.max(verticalScale, 0.0001)
    ),
    scaleY(grossMetricPlacementLayout.minTop),
    grossTop - scaleY(grossMetricPlacementLayout.bottomClearance)
  );
  const operatingMetricPlacementY = clamp(
    layoutY(
      snapshot.layout?.operatingMetricY,
      (opTop - scaleY(operatingMetricPlacementLayout.preferredClearance)) / Math.max(verticalScale, 0.0001)
    ),
    scaleY(operatingMetricPlacementLayout.minTop),
    opTop - scaleY(operatingMetricPlacementLayout.bottomClearance)
  );
  const grossMetricPlacementObstacle = metricClusterObstacleRectEstimate(
    grossX + nodeWidth / 2,
    grossMetricPlacementY,
    snapshot.grossProfitLabel || "Gross profit",
    formatBillions(grossProfitBn),
    snapshot.grossMarginPct !== null && snapshot.grossMarginPct !== undefined ? `${formatPct(snapshot.grossMarginPct)} ${marginLabel()}` : "",
    snapshot.grossMarginYoyDeltaPp !== null && snapshot.grossMarginYoyDeltaPp !== undefined ? formatPp(snapshot.grossMarginYoyDeltaPp) : "",
    grossMetricPlacementLayout
  );
  const operatingMetricPlacementObstacle = metricClusterObstacleRectEstimate(
    opX + nodeWidth / 2,
    operatingMetricPlacementY,
    resolvedOperatingOutcomeLabel(snapshot),
    formatOperatingOutcomeBillions(snapshot),
    snapshot.operatingMarginPct !== null && snapshot.operatingMarginPct !== undefined ? `${formatPct(snapshot.operatingMarginPct)} ${marginLabel()}` : "",
    snapshot.operatingMarginYoyDeltaPp !== null && snapshot.operatingMarginYoyDeltaPp !== undefined ? formatPp(snapshot.operatingMarginYoyDeltaPp) : "",
    operatingMetricPlacementLayout
  );
  const positiveDecisionCorridorMinX = positiveAdjustments.length
    ? clamp(
        rightBaseX -
          Math.max(
            safeNumber(snapshot.layout?.positiveDecisionCorridorReachX, 236),
            (rightBaseX - (opX + nodeWidth)) * safeNumber(snapshot.layout?.positiveDecisionCorridorReachFactor, 0.52)
          ),
        opX + nodeWidth + scaleY(safeNumber(snapshot.layout?.positiveDecisionCorridorMinOffsetFromOpX, 44)),
        rightBaseX - scaleY(safeNumber(snapshot.layout?.positiveDecisionCorridorMinOffsetFromNetX, 48))
      )
    : rightBaseX;
  const positiveDecisionCorridorMaxX = positiveAdjustments.length
    ? Math.max(
        positiveDecisionCorridorMinX + scaleY(safeNumber(snapshot.layout?.positiveDecisionCorridorMinWidthX, 36)),
        rightBaseX - scaleY(safeNumber(snapshot.layout?.positiveDecisionCorridorTargetInsetX, 18))
      )
    : rightBaseX;
  const positiveDecisionRunwayAvailable = Math.max(rightBaseX - (opX + nodeWidth), 1);
  const positiveDecisionReferenceHeight = positiveHeights.length ? Math.max(...positiveHeights) : scaleY(10);
  const estimatePositiveDecisionNodePlacement = (placePositiveAbove) => {
    const candidateNodeWidth = clamp(
      safeNumber(
        snapshot.layout?.positiveNodeWidth,
        Math.max(
          positiveDecisionReferenceHeight * safeNumber(snapshot.layout?.positiveSourceCapWidthFactor, 3.4),
          positiveDecisionRunwayAvailable * safeNumber(snapshot.layout?.positiveSourceCapWidthRunwayFactor, 0.065) +
            safeNumber(snapshot.layout?.positiveSourceCapBaseWidth, 52)
        )
      ),
      safeNumber(snapshot.layout?.positiveNodeMinWidth, 56),
      Math.max(
        safeNumber(snapshot.layout?.positiveNodeMaxWidth, clamp(positiveDecisionRunwayAvailable * 0.22, 84, 112)),
        safeNumber(snapshot.layout?.positiveNodeMinWidth, 56)
      )
    );
    const candidateNodeMinX = opX + nodeWidth + clamp(
      safeNumber(
        snapshot.layout?.positiveNodeMinOffsetFromOpX,
        positiveDecisionRunwayAvailable * (placePositiveAbove ? 0.08 : 0.1)
      ),
      24,
      56
    );
    const candidateNodeMaxX = rightBaseX - candidateNodeWidth - clamp(
      safeNumber(
        snapshot.layout?.positiveNodeMinOffsetFromNetX,
        positiveDecisionRunwayAvailable * (placePositiveAbove ? 0.055 : 0.07)
      ),
      18,
      56
    );
    const candidateBranchRunwayX = clamp(
      safeNumber(
        snapshot.layout?.positiveBranchRunwayX,
          Math.max(
            positiveDecisionReferenceHeight *
            safeNumber(
              snapshot.layout?.positiveBranchRunwayHeightFactor,
              placePositiveAbove
                ? Math.max(0.58, 0.98 - positiveAdjustmentScaleStrength * 0.24 - positiveAdjustmentExtremeStrength * 0.18)
                : 0.94
            ),
          positiveDecisionRunwayAvailable *
            safeNumber(snapshot.layout?.positiveBranchRunwayFactor, placePositiveAbove ? 0.074 : 0.068),
          placePositiveAbove ? 42 : 38
        )
      ),
      placePositiveAbove ? 30 : 28,
      Math.max(positiveDecisionRunwayAvailable - candidateNodeWidth - 20, placePositiveAbove ? 30 : 28)
    );
    const candidateNodeX = clamp(
      rightBaseX - candidateNodeWidth - candidateBranchRunwayX,
      candidateNodeMinX,
      Math.max(candidateNodeMaxX, candidateNodeMinX)
    );
    const runwayDx = Math.max(rightBaseX - (candidateNodeX + candidateNodeWidth), 1);
    const nodeSampleXs = [0.16, 0.5, 0.84].map((t) => candidateNodeX + candidateNodeWidth * t);
    const corridorSampleXs = [0.14, 0.32, 0.52, 0.74].map((t) =>
      clamp(
        candidateNodeX + candidateNodeWidth + runwayDx * t,
        candidateNodeX + candidateNodeWidth + 1,
        Math.max(rightBaseX - 2, candidateNodeX + candidateNodeWidth + 1)
      )
    );
    return {
      nodeWidth: candidateNodeWidth,
      nodeX: candidateNodeX,
      corridorSampleXs,
      sampleXs: [...nodeSampleXs, ...corridorSampleXs],
    };
  };
  const positiveDecisionSampleXs = positiveAdjustments.length
    ? [0, 0.25, 0.5, 0.75, 1].map((t) =>
        clamp(
          positiveDecisionCorridorMinX + (positiveDecisionCorridorMaxX - positiveDecisionCorridorMinX) * t,
          positiveDecisionCorridorMinX,
          positiveDecisionCorridorMaxX
        )
      )
    : [];
  const positiveUpperObstacleFloorEstimateAtX = (sampleX) => {
    let floor = 0;
    [grossMetricPlacementObstacle, operatingMetricPlacementObstacle].forEach((obstacle) => {
      if (!obstacle) return;
      if (sampleX >= obstacle.left && sampleX <= obstacle.right) {
        floor = Math.max(floor, obstacle.bottom);
      }
    });
    return floor;
  };
  const positiveAboveDecisionNodePlacement = positiveAdjustments.length
    ? estimatePositiveDecisionNodePlacement(true)
    : null;
  const positiveUpperObstacleFloorEstimate = positiveDecisionSampleXs.length
    ? Math.max(
        ...(
          positiveAboveDecisionNodePlacement?.sampleXs?.length
            ? positiveAboveDecisionNodePlacement.sampleXs
            : positiveDecisionSampleXs
        ).map((sampleX) => positiveUpperObstacleFloorEstimateAtX(sampleX)),
        0
      )
    : Math.max(grossMetricPlacementObstacle.bottom, operatingMetricPlacementObstacle.bottom);
  const deductionEntriesForPositiveState = (placePositiveAbove) =>
    deductionEntries.map((entry, index) =>
      index === 0 && positiveAdjustments.length && !placePositiveAbove
        ? {
            ...entry,
            center: entry.center + positiveTaxDropY,
          }
        : entry
    );
  const totalPositiveStackHeight = totalPositiveHeight + Math.max(0, positiveAdjustments.length - 1) * positiveGap;
  const positiveLabelDecisionLineGapY = scaleY(safeNumber(snapshot.layout?.positiveLabelLineGapY, 8));
  const positiveLabelDecisionValueOffsetY = scaleY(safeNumber(snapshot.layout?.positiveLabelValueOffsetY, 16));
  const positiveLabelDecisionObstaclePadding = scaleY(
    safeNumber(snapshot.layout?.positiveDecisionLabelObstaclePaddingY, safeNumber(snapshot.layout?.positiveLabelObstaclePadding, 6))
  );
  const positiveLabelDecisionWidthPadding = Math.max(
    positiveLabelDecisionObstaclePadding,
    scaleY(safeNumber(snapshot.layout?.positiveLabelWidthPaddingX, 10))
  );
  const positiveLabelDecisionMetrics = positiveAdjustments.map((item) => {
    const localizedPositiveName = localizeChartItemName(item);
    const positiveNameSize = localizedPositiveName.length > 14 ? 18 : 22;
    const positiveValueSize = localizedPositiveName.length > 14 ? 18 : 20;
    const labelWidth = Math.max(
      approximateTextWidth(localizedPositiveName, positiveNameSize),
      approximateTextWidth(formatItemBillions(item, "positive-plus"), positiveValueSize),
      1
    );
    const labelNameAscent = positiveNameSize * 0.9;
    const labelNameDescent = positiveNameSize * 0.34;
    const labelValueAscent = positiveValueSize * 0.9;
    const labelValueDescent = positiveValueSize * 0.36;
    const labelTopOffset =
      Math.min(-positiveLabelDecisionLineGapY - labelNameAscent, positiveLabelDecisionValueOffsetY - labelValueAscent) -
      positiveLabelDecisionObstaclePadding;
    const labelBottomOffset =
      Math.max(-positiveLabelDecisionLineGapY + labelNameDescent, positiveLabelDecisionValueOffsetY + labelValueDescent) +
      positiveLabelDecisionObstaclePadding;
    return {
      width: labelWidth + positiveLabelDecisionWidthPadding * 2,
      height: labelBottomOffset - labelTopOffset,
    };
  });
  const maxPositiveLabelBlockWidth = positiveLabelDecisionMetrics.reduce(
    (maxWidth, metric) => Math.max(maxWidth, safeNumber(metric?.width)),
    0
  );
  const positiveLabelBlockHeight = positiveLabelDecisionMetrics.reduce(
    (maxHeight, metric) => Math.max(maxHeight, safeNumber(metric?.height)),
    positiveLabelMinBlockHeight
  );
  const positiveDecisionCorridorWidth = Math.max(positiveDecisionCorridorMaxX - positiveDecisionCorridorMinX, 1);
  const positiveDecisionLabelMinLeftX = opX + nodeWidth + scaleY(safeNumber(snapshot.layout?.positiveLabelMinLeftPadX, 10));
  const positiveDecisionLabelPreferredMaxRightX = Math.max(
    positiveDecisionLabelMinLeftX + scaleY(safeNumber(snapshot.layout?.positiveDecisionLabelMinWidthX, 72)),
    rightLabelXBase - scaleY(safeNumber(snapshot.layout?.positiveDecisionLabelNetSummaryGapX, 26))
  );
  const positiveDecisionLabelHardMaxRightX = Math.max(
    positiveDecisionLabelPreferredMaxRightX,
    width - 56 - positiveLabelDecisionWidthPadding
  );
  const evaluatePositiveDecisionLabelPlacement = (options = {}) => {
    const minLeft = Math.max(safeNumber(options.minLeft, positiveDecisionLabelMinLeftX), positiveDecisionLabelMinLeftX);
    const preferredMaxRight = Math.min(
      Math.max(safeNumber(options.preferredMaxRight, positiveDecisionLabelPreferredMaxRightX), minLeft),
      positiveDecisionLabelHardMaxRightX
    );
    const maxRight = Math.min(
      Math.max(safeNumber(options.maxRight, positiveDecisionLabelHardMaxRightX), preferredMaxRight),
      positiveDecisionLabelHardMaxRightX
    );
    const usableWidth = Math.max(maxRight - minLeft, 0);
    const preferredUsableWidth = Math.max(preferredMaxRight - minLeft, 0);
    const hardWidthShortfall = Math.max(maxPositiveLabelBlockWidth - usableWidth, 0);
    const widthShortfall = Math.max(maxPositiveLabelBlockWidth - preferredUsableWidth, 0);
    const widthSlack = preferredUsableWidth - maxPositiveLabelBlockWidth;
    const preferredCenterX = clamp(
      safeNumber(options.preferredCenterX, positiveDecisionCorridorMaxX - maxPositiveLabelBlockWidth / 2),
      minLeft + maxPositiveLabelBlockWidth / 2,
      maxRight - maxPositiveLabelBlockWidth / 2
    );
    if (hardWidthShortfall > 0.5) {
      return {
        feasible: false,
        minLeft,
        maxRight,
        usableWidth,
        usableHeight: 0,
        widthShortfall,
        hardWidthShortfall,
        heightShortfall: positiveLabelBlockHeight,
        widthSlack,
        heightSlack: -positiveLabelBlockHeight,
        penalty: hardWidthShortfall * safeNumber(snapshot.layout?.positiveDecisionLabelWidthShortfallPenaltyFactor, 1.35),
        score: hardWidthShortfall * safeNumber(snapshot.layout?.positiveDecisionLabelWidthShortfallPenaltyFactor, 1.35),
      };
    }
    const minCenterX = minLeft + maxPositiveLabelBlockWidth / 2;
    const maxCenterX = maxRight - maxPositiveLabelBlockWidth / 2;
    const centerCandidates = [0, 0.18, 0.36, 0.54, 0.72, 1]
      .map((t) => clamp(minCenterX + (maxCenterX - minCenterX) * t, minCenterX, maxCenterX))
      .concat([preferredCenterX, minCenterX, maxCenterX])
      .filter((value, index, values) => values.findIndex((candidate) => Math.abs(candidate - value) < 1) === index);
    let bestPlacement = null;
    centerCandidates.forEach((centerX) => {
      const rect = {
        left: centerX - maxPositiveLabelBlockWidth / 2,
        right: centerX + maxPositiveLabelBlockWidth / 2,
      };
      const bandTop = typeof options.topResolver === "function" ? safeNumber(options.topResolver(rect), 0) : safeNumber(options.bandTop, 0);
      const bandBottom =
        typeof options.bottomResolver === "function"
          ? safeNumber(options.bottomResolver(rect), chartBottomLimit)
          : safeNumber(options.bandBottom, chartBottomLimit);
      const usableHeight = Math.max(bandBottom - bandTop, 0);
      const heightShortfall = Math.max(positiveLabelBlockHeight - usableHeight, 0);
      const heightSlack = usableHeight - positiveLabelBlockHeight;
      const sideSlack = Math.min(rect.left - minLeft, maxRight - rect.right);
      const centerDeviation = Math.abs(centerX - preferredCenterX);
      const preferredOverflow =
        Math.max(minLeft - rect.left, 0) + Math.max(rect.right - preferredMaxRight, 0);
      const penalty =
        heightShortfall * safeNumber(snapshot.layout?.positiveDecisionLabelHeightPenaltyFactor, 0.82) +
        Math.max(-heightSlack, 0) * safeNumber(snapshot.layout?.positiveDecisionLabelHeightShortfallPenaltyFactor, 1.8) +
        preferredOverflow * safeNumber(snapshot.layout?.positiveDecisionLabelReservedZonePenaltyFactor, 0.18);
      const score =
        penalty +
        centerDeviation * safeNumber(snapshot.layout?.positiveDecisionLabelCenterDeviationPenaltyFactor, 0.08) -
        Math.max(sideSlack, 0) * safeNumber(snapshot.layout?.positiveDecisionLabelSideSlackScoreFactor, 0.04);
      const candidate = {
        feasible: heightShortfall <= 0.5,
        minLeft,
        maxRight,
        usableWidth,
        usableHeight,
        widthShortfall,
        hardWidthShortfall,
        heightShortfall,
        widthSlack,
        heightSlack,
        preferredOverflow,
        penalty,
        score,
      };
      if (!bestPlacement) {
        bestPlacement = candidate;
        return;
      }
      if (candidate.feasible !== bestPlacement.feasible) {
        if (candidate.feasible) bestPlacement = candidate;
        return;
      }
      if (Math.abs(candidate.penalty - bestPlacement.penalty) > 0.001) {
        if (candidate.penalty < bestPlacement.penalty) bestPlacement = candidate;
        return;
      }
      if (candidate.score < bestPlacement.score) bestPlacement = candidate;
    });
    return (
      bestPlacement || {
        feasible: false,
        minLeft,
        maxRight,
        usableWidth,
        usableHeight: 0,
        widthShortfall,
        hardWidthShortfall,
        heightShortfall: positiveLabelBlockHeight,
        widthSlack,
        heightSlack: -positiveLabelBlockHeight,
        penalty: positiveLabelBlockHeight * safeNumber(snapshot.layout?.positiveDecisionLabelHeightShortfallPenaltyFactor, 1.8),
        score: positiveLabelBlockHeight * safeNumber(snapshot.layout?.positiveDecisionLabelHeightShortfallPenaltyFactor, 1.8),
      }
    );
  };
  const comparePositiveDecisionLabelBand = (candidate, baseline) => {
    if (!baseline) return true;
    if (candidate.feasible !== baseline.feasible) return candidate.feasible;
    if (Math.abs(candidate.penalty - baseline.penalty) > 0.001) return candidate.penalty < baseline.penalty;
    return candidate.score < baseline.score;
  };
  const positiveDecisionMetricObstacleBottomForRect = (rect) => {
    let bottom = 0;
    [grossMetricPlacementObstacle, operatingMetricPlacementObstacle].forEach((obstacle) => {
      if (!obstacle) return;
      if (rect.right >= obstacle.left && rect.left <= obstacle.right) {
        bottom = Math.max(bottom, obstacle.bottom);
      }
    });
    return bottom;
  };
  const positiveBelowTopMin = Math.max(netBottom + positiveNodeGap, scaleY(308));
  const positiveBelowTopMax = chartBottomLimit - totalPositiveStackHeight - positiveLabelBlockHeight - scaleY(12);
  const positiveDecisionRectSampleXs = (rect, count = 7) => {
    if (!rect) return [];
    const left = clamp(rect.left + 1, opX + nodeWidth + 1, rightBaseX - 2);
    const right = clamp(rect.right - 1, opX + nodeWidth + 1, rightBaseX - 2);
    if (right <= left) return [left];
    return Array.from({ length: count }, (_unused, index) =>
      clamp(left + ((right - left) * index) / Math.max(count - 1, 1), opX + nodeWidth + 1, rightBaseX - 2)
    ).filter((value, index, values) => Number.isFinite(value) && (index === 0 || Math.abs(value - values[index - 1]) > 0.8));
  };
  const positiveDecisionBelowNodePlacement = positiveAdjustments.length
    ? estimatePositiveDecisionNodePlacement(false)
    : null;
  const positiveDecisionBelowBranchPathOptions = {
    curveFactor: 0.7,
    startCurveFactor: 0.26,
    endCurveFactor: 0.46,
    minStartCurveFactor: 0.22,
    maxStartCurveFactor: 0.36,
    minEndCurveFactor: 0.34,
    maxEndCurveFactor: 0.54,
    deltaScale: 0.78,
    deltaInfluence: 0.036,
    thicknessInfluence: 0.038,
    sourceHoldFactor: 0,
    minSourceHoldLength: 0,
    maxSourceHoldLength: 1,
    targetHoldFactor: 0,
    minTargetHoldLength: 0,
    maxTargetHoldLength: 2,
    sourceHoldDeltaReduction: 0.08,
    targetHoldDeltaReduction: 0.14,
    minAdaptiveSourceHoldLength: 0,
    minAdaptiveTargetHoldLength: 0,
  };
  const positiveDecisionBelowBranchTopForRect = (rect) => {
    if (!positiveAdjustments.length || !positiveDecisionBelowNodePlacement) return Infinity;
    const sampleXs = positiveDecisionRectSampleXs(rect, 9);
    const sourceTop = positiveBelowTopMin;
    const sourceBottom = sourceTop + totalPositiveStackHeight;
    const targetTop = netTop + coreNetTargetHeight;
    const targetBottom = targetTop + totalPositiveHeight;
    let top = Infinity;
    sampleXs.forEach((sampleX) => {
      if (sampleX <= positiveDecisionBelowNodePlacement.nodeX + positiveDecisionBelowNodePlacement.nodeWidth) {
        top = Math.min(top, sourceTop);
        return;
      }
      const envelope = flowEnvelopeAtX(
        sampleX,
        positiveDecisionBelowNodePlacement.nodeX + positiveDecisionBelowNodePlacement.nodeWidth,
        sourceTop,
        sourceBottom,
        rightBaseX + safeNumber(snapshot.layout?.positiveTargetInsetX, 0),
        targetTop,
        targetBottom,
        positiveDecisionBelowBranchPathOptions
      );
      if (envelope) {
        top = Math.min(top, envelope.top);
      }
    });
    return top;
  };
  const positiveBelowReservedHeight =
    totalPositiveStackHeight + positiveLabelBlockHeight + positiveFloatPadding + positiveDeductionClearance + positiveTaxCorridorExtraY;
  if (positiveAdjustments.length && opexBoxes.length) {
    const desiredOpexTop = positiveBelowTopMin + positiveBelowReservedHeight;
    const currentOpexTop = Math.min(...opexBoxes.map((box) => box.top));
    const opexBottomEdge = Math.max(...opexBoxes.map((box) => box.bottom));
    const shiftRoom = Math.max(opexMaxY - opexBottomEdge, 0);
    const shift = clamp(desiredOpexTop - currentOpexTop, 0, shiftRoom);
    if (shift > 0.5) {
      opexBoxes = opexBoxes.map((box) => ({
        ...box,
        top: box.top + shift,
        bottom: box.bottom + shift,
        center: box.center + shift,
      }));
      opexObstacleTop = Math.min(...opexBoxes.map((box) => box.top));
      deductionMaxYBase = Math.max(
        deductionMinYBase,
        Math.min(rawDeductionMaxYBase, opexObstacleTop - deductionToOpexClearance)
      );
    }
  }
  const deductionBelowMinY = Math.max(deductionMinYBase, positiveBelowTopMin + positiveBelowReservedHeight);
  const deductionBoxesBelowCandidate =
    deductionEntries.length >= 2
      ? resolveAnchoredBandBoxes(
          deductionEntriesForPositiveState(false),
          Math.min(deductionBelowMinY, Math.max(deductionMaxYBase - 1, deductionMinYBase)),
          deductionMaxYBase,
          {
            ...deductionBoxOptions,
            spreadExponent: safeNumber(snapshot.layout?.deductionSpreadExponent, deductionEntries.length >= 3 ? 1.14 : 1.1),
            topAnchorCenter: deductionEntries[0]?.center,
            bottomAnchorCenter: Math.min(
              deductionMaxYBase - (deductionEntries[deductionEntries.length - 1]?.height || 0) / 2,
              opexObstacleTop - deductionToOpexClearance - (deductionEntries[deductionEntries.length - 1]?.height || 0) / 2
            ),
          }
        )
      : resolveReplicaBandBoxes(
          deductionEntriesForPositiveState(false),
          Math.min(deductionBelowMinY, Math.max(deductionMaxYBase - 1, deductionMinYBase)),
          deductionMaxYBase,
          deductionBoxOptions
        );
  const highestDeductionBoxTopBelow = deductionBoxesBelowCandidate.length
    ? Math.min(...deductionBoxesBelowCandidate.map((box) => box.top))
    : Infinity;
  const highestRightObstacleTopBelow = Math.min(highestDeductionBoxTopBelow, opexObstacleTop);
  const belowPositiveClearance = highestRightObstacleTopBelow - (positiveBelowTopMin + totalPositiveStackHeight + positiveLabelBlockHeight);
  const positiveDecisionLabelToNodeGapY = scaleY(safeNumber(snapshot.layout?.positiveDecisionLabelToNodeGapY, 10));
  const abovePositiveLabelDecision = positiveAdjustments.length
    ? evaluatePositiveDecisionLabelPlacement({
        preferredCenterX: positiveDecisionCorridorMaxX - maxPositiveLabelBlockWidth / 2,
        topResolver: (rect) =>
          positiveDecisionMetricObstacleBottomForRect(rect) +
          scaleY(safeNumber(snapshot.layout?.positiveAboveCorridorTopGapY, 10)),
        bottomResolver: () => netTop - totalPositiveStackHeight - positiveNodeGap - positiveDecisionLabelToNodeGapY,
      })
    : null;
  let belowPositiveLabelDecision = null;
  if (positiveAdjustments.length) {
    const positiveDecisionBelowUpperRibbonGapY = scaleY(
      safeNumber(snapshot.layout?.positiveDecisionBelowUpperRibbonGapY, safeNumber(snapshot.layout?.positiveLabelRibbonClearanceY, 12))
    );
    const belowPositiveUpperLabelDecision = evaluatePositiveDecisionLabelPlacement({
      preferredCenterX: positiveDecisionCorridorMaxX - maxPositiveLabelBlockWidth / 2,
      bandTop: netBottom + scaleY(safeNumber(snapshot.layout?.positiveDecisionBelowUpperBandTopGapY, 8)),
      bottomResolver: (rect) =>
        Math.min(
          positiveBelowTopMin - positiveDecisionLabelToNodeGapY,
          positiveDecisionBelowBranchTopForRect(rect) - positiveDecisionBelowUpperRibbonGapY
        ),
    });
    const belowPositiveLowerLabelDecision = evaluatePositiveDecisionLabelPlacement({
      preferredCenterX: positiveDecisionCorridorMaxX - maxPositiveLabelBlockWidth / 2,
      bandTop: positiveBelowTopMin + totalPositiveStackHeight + positiveDecisionLabelToNodeGapY,
      bandBottom: highestRightObstacleTopBelow - scaleY(safeNumber(snapshot.layout?.positiveDecisionBelowLowerBandBottomGapY, 8)),
    });
    belowPositiveLabelDecision = comparePositiveDecisionLabelBand(
      belowPositiveUpperLabelDecision,
      belowPositiveLowerLabelDecision
    )
      ? belowPositiveUpperLabelDecision
      : belowPositiveLowerLabelDecision;
  }
  const belowPositiveFeasible = positiveAdjustments.length
    ? positiveBelowTopMax >= positiveBelowTopMin &&
      belowPositiveClearance >= positiveFloatPadding * 0.8 &&
      !!belowPositiveLabelDecision?.feasible
    : false;
  const abovePositiveCorridorHeight =
    netTop +
    totalPositiveHeight -
    (positiveUpperObstacleFloorEstimate +
      scaleY(safeNumber(snapshot.layout?.positiveAboveCorridorTopGapY, 10)) +
      scaleY(safeNumber(snapshot.layout?.positiveAboveCorridorBottomGapY, 14)));
  const abovePositiveRequiredHeight =
    totalPositiveStackHeight +
    positiveLabelBlockHeight +
    Math.max(
      scaleY(safeNumber(snapshot.layout?.positiveAboveLabelGapY, 8)),
      positiveFloatPadding * safeNumber(snapshot.layout?.positiveAboveLabelGapFactor, 0.72)
    );
  const abovePositiveFeasible = positiveAdjustments.length
    ? abovePositiveCorridorHeight >= abovePositiveRequiredHeight && !!abovePositiveLabelDecision?.feasible
    : false;
  const belowPositiveSlack = positiveAdjustments.length
    ? belowPositiveClearance -
      positiveFloatPadding * 0.8 -
      safeNumber(belowPositiveLabelDecision?.penalty) * safeNumber(snapshot.layout?.positiveDecisionLabelPenaltyWeight, 1)
    : -Infinity;
  const abovePositiveWidthShortfall = positiveAdjustments.length
    ? safeNumber(abovePositiveLabelDecision?.hardWidthShortfall) +
      Math.max(
        safeNumber(abovePositiveLabelDecision?.widthShortfall) -
          safeNumber(abovePositiveLabelDecision?.hardWidthShortfall),
        0
      ) *
        safeNumber(snapshot.layout?.positiveAboveSoftWidthPenaltyFactor, 0.08)
    : 0;
  const abovePositiveSlack = positiveAdjustments.length
    ? abovePositiveCorridorHeight -
      abovePositiveRequiredHeight -
      abovePositiveWidthShortfall * safeNumber(snapshot.layout?.positiveAboveWidthPenaltyFactor, 0.36) -
      safeNumber(abovePositiveLabelDecision?.penalty) * safeNumber(snapshot.layout?.positiveDecisionLabelPenaltyWeight, 1)
    : -Infinity;
  const belowPositiveComfortable = positiveAdjustments.length
    ? belowPositiveClearance >= Math.max(scaleY(36), positiveFloatPadding * 1.35, totalPositiveStackHeight * 1.2)
    : false;
  const positivePreferredMergeDeltaY = positiveAdjustments.length
    ? Math.max(
        scaleY(safeNumber(snapshot.layout?.positivePreferredMergeDeltaY, 38)),
        positiveFloatPadding * safeNumber(snapshot.layout?.positivePreferredMergeDeltaPaddingFactor, 2.1),
        totalPositiveHeight * safeNumber(snapshot.layout?.positivePreferredMergeDeltaHeightFactor, 1.75)
      )
    : 0;
  const belowPositiveVisibleDelta = positiveAdjustments.length
    ? positiveBelowTopMax + totalPositiveStackHeight / 2 - (netBottom - totalPositiveHeight / 2)
    : -Infinity;
  const belowPositiveVisuallyClear = positiveAdjustments.length
    ? positiveBelowTopMax >= positiveBelowTopMin && belowPositiveVisibleDelta >= positivePreferredMergeDeltaY
    : false;
  const forcePositiveAbove = snapshot.layout?.forcePositiveAbove === true;
  const positiveAbove = sharedCore ? sharedCore.positiveAbove : positiveAdjustments.length
    ? hasGainDrivenProfitSplit || forcePositiveAbove ||
      (abovePositiveFeasible &&
      (!belowPositiveFeasible ||
        !belowPositiveComfortable ||
        !belowPositiveVisuallyClear ||
        abovePositiveSlack + scaleY(8) >= belowPositiveSlack))
    : false;
  const positiveBelowLabelAbove =
    positiveAdjustments.length && !positiveAbove && belowPositiveClearance < positiveFloatPadding * 1.45;
  const resolveDeductionBoxes = (entries, minY, maxY) =>
    entries.length >= 2
      ? resolveAnchoredBandBoxes(entries, minY, maxY, {
          ...deductionBoxOptions,
          spreadExponent: safeNumber(snapshot.layout?.deductionSpreadExponent, entries.length >= 3 ? 1.14 : 1.1),
          topAnchorCenter: entries[0]?.center,
          bottomAnchorCenter: Math.min(
            maxY - (entries[entries.length - 1]?.height || 0) / 2,
            opexObstacleTop - deductionToOpexClearance - (entries[entries.length - 1]?.height || 0) / 2
          ),
        })
      : resolveReplicaBandBoxes(entries, minY, maxY, deductionBoxOptions);
  let deductionBoxes =
    positiveAdjustments.length && !positiveAbove
      ? deductionBoxesBelowCandidate
      : resolveDeductionBoxes(deductionEntriesForPositiveState(true), deductionMinYBase, deductionMaxYBase);
  const positiveNetTextAllowanceX = safeNumber(snapshot.layout?.positiveNetTextAllowanceX, 170);
  const positiveNetExtensionMaxX = Math.max(
    Math.min(safeNumber(snapshot.layout?.positiveNetExtensionMaxX, 56), width - rightLabelXBase - positiveNetTextAllowanceX),
    0
  );
  const positiveNetExtensionX = positiveAdjustments.length
    ? clamp(safeNumber(snapshot.layout?.positiveNetExtensionX, positiveAbove ? 28 : 34), 0, positiveNetExtensionMaxX)
    : 0;
  const netX = rightBaseX;
  const rightTerminalNodeX = netX;
  const rightLabelX = rightLabelXBase;
  const rightPrimaryLabelGapX = safeNumber(snapshot.layout?.rightPrimaryLabelGapX, rightBranchLabelGapX);
  const netSummaryLines = [
    {
      text: localizeChartPhrase(resolvedNetOutcomeLabel(snapshot)),
      size: 37,
      weight: 700,
      color: netLoss ? redText : greenText,
      strokeWidth: 8,
      gapAfter: 9,
    },
    {
      text: formatNetOutcomeBillions(snapshot),
      size: 31,
      weight: 700,
      color: netLoss ? redText : greenText,
      strokeWidth: 8,
      gapAfter: snapshot.netMarginPct !== null && snapshot.netMarginPct !== undefined ? 11 : 0,
    },
  ];
  if (snapshot.netMarginPct !== null && snapshot.netMarginPct !== undefined) {
    netSummaryLines.push({
      text: `${formatPct(snapshot.netMarginPct)} ${marginLabel()}`,
      size: 18,
      weight: 400,
      color: muted,
      strokeWidth: 6,
      gapAfter: snapshot.netMarginYoyDeltaPp !== null && snapshot.netMarginYoyDeltaPp !== undefined ? 8 : 0,
    });
  }
  if (snapshot.netMarginYoyDeltaPp !== null && snapshot.netMarginYoyDeltaPp !== undefined) {
    netSummaryLines.push({
      text: formatPp(snapshot.netMarginYoyDeltaPp),
      size: 18,
      weight: 400,
      color: muted,
      strokeWidth: 6,
      gapAfter: 0,
    });
  }
  const netSummaryBlockHeight = netSummaryLines.reduce(
    (sum, line, index) => sum + line.size + (index < netSummaryLines.length - 1 ? line.gapAfter : 0),
    0
  );
  const netSummaryCenterY = netTop + netHeight / 2;
  const netSummaryTop = netSummaryCenterY - netSummaryBlockHeight / 2;
  const netSummaryBottom = netSummaryCenterY + netSummaryBlockHeight / 2;
  const rightTerminalCompressionPressure = clamp(
    Math.max(rawCostBreakdown.length + opexItems.length + belowOperatingItems.length - 4, 0) * 0.15 +
      clamp(lowerRightPressureY / scaleY(92), 0, 1) * 0.32 +
      (costBreakdownNearOpexColumn ? 0.22 : 0),
    0,
    0.82
  );
  const rightTerminalSummaryClearance = scaleY(
    safeNumber(
      snapshot.layout?.rightTerminalSummaryClearanceResolvedY,
      Math.max(
        safeNumber(snapshot.layout?.rightTerminalSummaryClearanceMinY, 8),
        safeNumber(snapshot.layout?.rightTerminalSummaryClearanceY, 20) -
          safeNumber(snapshot.layout?.rightTerminalSummaryClearanceCompressionY, 14) * rightTerminalCompressionPressure
      )
    )
  );
  const rightTerminalSummaryObstacleBottom = netSummaryBottom + rightTerminalSummaryClearance;
  const branchSourceGapY = scaleY(safeNumber(snapshot.layout?.branchSourceGapY, 16));
  const branchSourceMinThickness = scaleY(safeNumber(snapshot.layout?.branchSourceMinThickness, 8));
  const netPositiveTop = positiveAdjustments.length
    ? positiveAbove
      ? netTop
      : usesExtremePositiveTopLane
        ? netTop
        : netTop + coreNetTargetHeight
    : netBottom;
  const netCoreTop = positiveAdjustments.length && positiveAbove ? netTop + totalPositiveMergeHeight : netTop;
  const netCoreBottom = netCoreTop + coreNetTargetHeight;
  const revenueGrossSourceBand = {
    top: revenueTop,
    bottom: revenueGrossBottom,
    height: Math.max(revenueGrossBottom - revenueTop, 1),
    center: revenueTop + Math.max(revenueGrossBottom - revenueTop, 1) / 2,
  };
  const revenueCostSourceBand = showCostBridge
    ? {
        top: revenueCostTop,
        bottom: revenueBottom,
        height: Math.max(revenueBottom - revenueCostTop, 1),
        center: revenueCostTop + Math.max(revenueBottom - revenueCostTop, 1) / 2,
      }
    : null;
  const grossProfitSourceBand = hasOperatingLoss
    ? {
        top: grossTop,
        bottom: grossTop,
        height: 0,
        center: grossTop,
      }
    : {
        top: grossTop,
        bottom: grossTop + opHeight,
        height: Math.max(opHeight, 1),
        center: grossTop + Math.max(opHeight, 1) / 2,
      };
  const grossExpenseSourceBand = hasOperatingLoss
    ? {
        top: grossTop,
        bottom: grossBottom,
        height: Math.max(grossBottom - grossTop, 1),
        center: grossTop + Math.max(grossBottom - grossTop, 1) / 2,
      }
    : {
        top: grossTop + opHeight,
        bottom: grossBottom,
        height: Math.max(grossBottom - (grossTop + opHeight), 1),
        center: grossTop + opHeight + Math.max(grossBottom - (grossTop + opHeight), 1) / 2,
      };
  const opexInboundTargetBand = resolveConservedTargetBand(grossExpenseSourceBand, opexTop, opexBottom, {
    align: snapshot.layout?.opexInboundTargetBandAlign || "top",
  });
  const opNetSourceBand = {
    top: operatingLaneTop,
    bottom: operatingLaneTop + coreNetHeight,
    height: Math.max(coreNetHeight, 1),
    center: operatingLaneTop + Math.max(coreNetHeight, 1) / 2,
  };
  const opDeductionSourceBand = {
    top: deductionTop,
    bottom: deductionBottom,
    height: Math.max(deductionBottom - deductionTop, 1),
    center: deductionTop + Math.max(deductionBottom - deductionTop, 1) / 2,
  };
  let deductionSourceSlices = fitSlicesToBand(
    deductionSlices.map((slice) => ({ ...slice })),
    opDeductionSourceBand.top,
    opDeductionSourceBand.bottom,
    {
      minHeight: 0,
    }
  );
  const costBreakdownSourceMinHeight = scaleY(
    safeNumber(snapshot.layout?.costBreakdownSourceMinHeight, Math.max(branchSourceMinThickness, costBreakdownSlices.length === 2 ? 10 : 8))
  );
  let costBreakdownSourceSlices =
    costBreakdownSlices.length > 1
      ? fitSlicesToBand(
          costBreakdownSlices.map((slice) => ({ ...slice })),
          costTop,
          costBottom,
          {
            minHeight: costBreakdownSourceMinHeight,
          }
        )
      : costBreakdownSlices.map((slice) => ({ ...slice }));
  const opexSourceMinHeight = scaleY(
    safeNumber(snapshot.layout?.opexSourceMinHeight, Math.max(branchSourceMinThickness, opexItems.length >= 3 ? 8 : 6))
  );
  let opexSourceSlices =
    opexSlices.length > 1
      ? fitSlicesToBand(
          opexSlices.map((slice) => ({ ...slice })),
          opexTop,
          opexBottom,
          {
            minHeight: opexSourceMinHeight,
          }
        )
      : opexSlices.map((slice) => ({ ...slice }));
  const shiftBoxCenter = (box, nextCenter) => {
    const delta = nextCenter - safeNumber(box?.center, nextCenter);
    if (!(Math.abs(delta) > 0.01)) return box;
    return {
      ...box,
      top: box.top + delta,
      bottom: box.bottom + delta,
      center: nextCenter,
    };
  };
  const shiftBoxSetBy = (boxes, deltaY) => {
    if (!(Math.abs(deltaY) > 0.01) || !Array.isArray(boxes)) return 0;
    boxes.forEach((box, index) => {
      if (!box) return;
      boxes[index] = shiftBoxCenter(box, box.center + deltaY);
    });
    return deltaY;
  };
  const shiftSliceSetBy = (slices, deltaY) => {
    if (!(Math.abs(deltaY) > 0.01) || !Array.isArray(slices)) return 0;
    slices.forEach((slice, index) => {
      if (!slice) return;
      slices[index] = {
        ...slice,
        top: safeNumber(slice.top, 0) + deltaY,
        bottom: safeNumber(slice.bottom, 0) + deltaY,
        center: safeNumber(slice.center, 0) + deltaY,
      };
    });
    return deltaY;
  };
  if (deductionSourceSlices.length) {
    const leadNegativeSourceHeight = Math.max(safeNumber(deductionSourceSlices[0]?.height, 0), 0);
    const primaryNegativeSourceGapY = Math.max(
      scaleY(
        safeNumber(
          snapshot.layout?.primaryNegativeSourceGapY,
          clamp(
            Math.max(
              leadNegativeSourceHeight * 0.42,
              branchSourceGapY * (positiveAdjustments.length && positiveAbove ? 0.78 : 0.68)
            ),
            10,
            positiveAdjustments.length && positiveAbove ? 24 : 22
          )
        )
      ),
      0
    );
    const currentLeadSourceGapY = Math.max(
      safeNumber(deductionSourceSlices[0]?.top, opDeductionSourceBand.top) - opDeductionSourceBand.top,
      0
    );
    const availableLeadSourceShiftY = Math.max(
      opDeductionSourceBand.bottom - safeNumber(deductionSourceSlices[deductionSourceSlices.length - 1]?.bottom, opDeductionSourceBand.bottom),
      0
    );
    const desiredLeadSourceShiftY = Math.max(primaryNegativeSourceGapY - currentLeadSourceGapY, 0);
    const appliedLeadSourceShiftY = Math.min(desiredLeadSourceShiftY, availableLeadSourceShiftY);
    if (appliedLeadSourceShiftY > 0.5) {
      shiftSliceSetBy(deductionSourceSlices, appliedLeadSourceShiftY);
    }
  }
  const resolveTerminalPackingHeight = (nodeHeight, collisionHeight, options = {}) => {
    const baseHeight = Math.max(safeNumber(nodeHeight, 0), 1);
    const resolvedCollisionHeight = Math.max(safeNumber(collisionHeight, baseHeight), baseHeight);
    const maxExtraY = scaleY(safeNumber(options.maxExtraY, 52));
    const collisionOverflowY = Math.max(resolvedCollisionHeight - baseHeight - maxExtraY, 0);
    const retainedOverflowY = Math.min(
      collisionOverflowY * clamp(safeNumber(options.overflowRetentionFactor, 0.78), 0, 1),
      scaleY(safeNumber(options.overflowRetentionMaxY, 38))
    );
    return Math.max(baseHeight, Math.min(resolvedCollisionHeight, baseHeight + maxExtraY + retainedOverflowY));
  };
  const enforceMinimumCenterGap = (boxes, slices, desiredGapY, minTop, maxBottom, collisionHeights = null) => {
    if (!Array.isArray(boxes) || boxes.length !== 2 || !Array.isArray(slices) || slices.length !== 2) return;
    const upperBox = boxes[0];
    const lowerBox = boxes[1];
    if (!upperBox || !lowerBox) return;
    const upperSlice = slices[0];
    const lowerSlice = slices[1];
    const upperEffectiveHeight = Math.max(
      safeNumber(upperSlice?.height, 0),
      safeNumber(upperBox?.height, 0),
      Array.isArray(collisionHeights) ? safeNumber(collisionHeights[0], 0) : 0,
      10
    );
    const lowerEffectiveHeight = Math.max(
      safeNumber(lowerSlice?.height, 0),
      safeNumber(lowerBox?.height, 0),
      Array.isArray(collisionHeights) ? safeNumber(collisionHeights[1], 0) : 0,
      10
    );
    const requiredCenterDelta =
      (upperEffectiveHeight + lowerEffectiveHeight) / 2 + Math.max(desiredGapY, 0);
    const currentCenterDelta = safeNumber(lowerBox?.center, 0) - safeNumber(upperBox?.center, 0);
    if (currentCenterDelta >= requiredCenterDelta) return;
    let remainingDelta = requiredCenterDelta - currentCenterDelta;
    const lowerMaxCenter = maxBottom - lowerEffectiveHeight / 2;
    const lowerShiftY = Math.min(Math.max(lowerMaxCenter - lowerBox.center, 0), remainingDelta);
    if (lowerShiftY > 0.01) {
      boxes[1] = shiftBoxCenter(lowerBox, lowerBox.center + lowerShiftY);
      remainingDelta -= lowerShiftY;
    }
    if (remainingDelta > 0.01) {
      const nextUpperBox = boxes[0];
      const upperMinCenter = minTop + upperEffectiveHeight / 2;
      const upperShiftY = Math.min(Math.max(nextUpperBox.center - upperMinCenter, 0), remainingDelta);
      if (upperShiftY > 0.01) {
        boxes[0] = shiftBoxCenter(nextUpperBox, nextUpperBox.center - upperShiftY);
      }
    }
  };
  const expenseDownwardBranchCenter = (slice, index, count, options = {}) => {
    const indexNorm = count <= 1 ? 0 : index / Math.max(count - 1, 1);
    const baseShiftY = scaleY(safeNumber(options.baseShiftY, 14));
    const stepY = scaleY(safeNumber(options.stepY, 28));
    const fanBoostY = scaleY(safeNumber(options.fanBoostY, 18));
    const sparseBranchBoostY = scaleY(safeNumber(options.sparseBranchBoostY, count <= 1 ? 28 : count === 2 ? 14 : 0));
    const heightBias = safeNumber(options.heightBias, 0.03);
    const maxHeightBiasY = scaleY(safeNumber(options.maxHeightBiasY, 14));
    const heightShiftY = Math.min(Math.max(safeNumber(slice?.height, 0) * heightBias, 0), maxHeightBiasY) * indexNorm;
    return safeNumber(slice?.center, 0) + baseShiftY + sparseBranchBoostY + index * stepY + indexNorm * fanBoostY + heightShiftY;
  };
  const costBreakdownOpexSummaryLayout = resolveReplicaMetricClusterLayout(opTop, false, {
    compactThreshold: scaleY(352),
    noteLineHeight: positivePlacementMetricNoteLineHeight,
    noteSize: positivePlacementMetricNoteSize,
  });
  const costBreakdownSharesOpexColumn = costBreakdownNearOpexColumn;
  const costBreakdownSharedLaneCrowdingStrength = costBreakdownSharesOpexColumn
    ? clamp(
        Math.max(costBreakdownSlices.length + opexItems.length + deductionSlices.length - 4, 0) * 0.16 +
          clamp(lowerRightPressureY / scaleY(92), 0, 1) * 0.36 +
          (costBreakdownSlices.length === 2 ? 0.14 : 0),
        0,
        0.84
      )
    : 0;
  const baseCostBreakdownOpexSummaryGapY = safeNumber(
    snapshot.layout?.opexSummaryGapY,
    36 + Math.max(operatingExpenseLabelLines.length - 1, 0) * 10 + (opexItems.length >= 3 ? 8 : 0)
  );
  const costBreakdownOpexSummaryGapY = safeNumber(
    snapshot.layout?.costBreakdownOpexSummaryGapResolvedY,
    Math.max(
      safeNumber(snapshot.layout?.costBreakdownOpexSummaryGapMinY, 12),
      baseCostBreakdownOpexSummaryGapY -
        safeNumber(snapshot.layout?.costBreakdownOpexSummaryGapCompressionY, 30) * costBreakdownSharedLaneCrowdingStrength
    )
  );
  const costBreakdownOpexSummaryTopY =
    opexBottom + scaleY(costBreakdownOpexSummaryGapY) + costBreakdownOpexSummaryLayout.titleSize * 0.82;
  const costBreakdownOpexSummaryTitleLineHeight = costBreakdownOpexSummaryLayout.titleSize + 1;
  const costBreakdownOpexSummaryValueText = formatBillionsByMode(operatingExpensesBn, "negative-parentheses");
  const costBreakdownOpexSummaryRatioText = revenueBn > 0 ? `${formatPct((operatingExpensesBn / revenueBn) * 100)} ${ofRevenueLabel()}` : "";
  const costBreakdownOpexSummaryMaxTextWidth = Math.max(
    approximateTextBlockWidth(operatingExpenseLabelLines, costBreakdownOpexSummaryLayout.titleSize),
    approximateTextWidth(costBreakdownOpexSummaryValueText, costBreakdownOpexSummaryLayout.valueSize),
    costBreakdownOpexSummaryRatioText
      ? approximateTextWidth(costBreakdownOpexSummaryRatioText, costBreakdownOpexSummaryLayout.subSize)
      : 0,
    1
  );
  const costBreakdownOpexSummaryBottom =
    costBreakdownOpexSummaryTopY +
    (operatingExpenseLabelLines.length - 1) * costBreakdownOpexSummaryTitleLineHeight +
    (costBreakdownOpexSummaryRatioText
      ? costBreakdownOpexSummaryLayout.subOffset + costBreakdownOpexSummaryLayout.subSize * 0.42
      : costBreakdownOpexSummaryLayout.valueOffset + costBreakdownOpexSummaryLayout.valueSize * 0.42);
  const costBreakdownOpexAvoidanceY = scaleY(
    safeNumber(
      snapshot.layout?.costBreakdownOpexAvoidanceResolvedY,
      Math.max(
        safeNumber(snapshot.layout?.costBreakdownOpexAvoidanceMinY, 8),
        safeNumber(snapshot.layout?.costBreakdownOpexAvoidanceY, 24) -
          safeNumber(snapshot.layout?.costBreakdownOpexAvoidanceCompressionY, 16) * costBreakdownSharedLaneCrowdingStrength
      )
    )
  );
  const costBreakdownLabelGapX = safeNumber(snapshot.layout?.costBreakdownLabelGapX, 12);
  const costBreakdownLabelSafeX = costBreakdownX + nodeWidth + costBreakdownLabelGapX;
  const costBreakdownLabelSpecs = costBreakdownSlices.map((slice) =>
    resolveRightBranchLabelSpec(slice.item, costBreakdownX, nodeWidth, {
      density: costBreakdownSlices.length >= 3 ? "dense" : "regular",
      defaultMode: "negative-parentheses",
      labelX: costBreakdownLabelSafeX,
    })
  );
  const costBreakdownNodeHeights = costBreakdownSlices.map((slice) => Math.max(safeNumber(slice?.height, 0), 12));
  const costBreakdownPackingHeights = costBreakdownSlices.map((slice, index) =>
    resolveTerminalPackingHeight(costBreakdownNodeHeights[index], costBreakdownLabelSpecs[index]?.collisionHeight, {
      maxExtraY:
        costBreakdownSlices.length === 2
          ? costBreakdownNearOpexColumn
            ? costBreakdownExpandedFanout
              ? 96
              : 44
            : costBreakdownExpandedFanout
              ? 72
              : 52
          : costBreakdownExpandedFanout
            ? costBreakdownSlices.length >= 4
              ? 108
              : 84
            : 40,
    })
  );
  const costBreakdownBarrierHeights = costBreakdownSlices.map((slice, index) =>
    resolveTerminalPackingHeight(costBreakdownNodeHeights[index], costBreakdownLabelSpecs[index]?.collisionHeight, {
      maxExtraY:
        costBreakdownSlices.length === 2
          ? costBreakdownNearOpexColumn
            ? costBreakdownExpandedFanout
              ? 110
              : 52
            : costBreakdownExpandedFanout
              ? 88
              : 80
          : costBreakdownExpandedFanout
            ? costBreakdownSlices.length >= 4
              ? 132
              : 104
            : 64,
    })
  );
  const costBreakdownGapHeights = costBreakdownSlices.map((slice, index) =>
    costBreakdownSlices.length === 2
      ? Math.max(
          costBreakdownNodeHeights[index],
          Math.min(
            safeNumber(costBreakdownPackingHeights[index], costBreakdownNodeHeights[index]),
            costBreakdownNodeHeights[index] +
              scaleY(
                safeNumber(
                  snapshot.layout?.costBreakdownGapHeightExtraCapY,
                  costBreakdownSharesOpexColumn ? 72 : 60
                )
              )
          )
        )
      : Math.max(
          costBreakdownNodeHeights[index],
          costBreakdownExpandedFanout ? safeNumber(costBreakdownPackingHeights[index], costBreakdownNodeHeights[index]) : costBreakdownNodeHeights[index]
        )
  );
  const costBreakdownTerminalTopBarrierY = costBreakdownSharesOpexColumn
    ? costBreakdownOpexSummaryBottom + costBreakdownOpexAvoidanceY
    : -Infinity;
  const desiredCostBreakdownNodeGapY = scaleY(
    safeNumber(
      snapshot.layout?.costBreakdownNodeGapY,
      costBreakdownSlices.length >= 3
        ? costBreakdownExpandedFanout
          ? 32
          : 20
        : costBreakdownSlices.length === 2
          ? costBreakdownSharesOpexColumn
            ? costBreakdownExpandedFanout
              ? 84
              : 52
            : costBreakdownExpandedFanout
              ? 66
              : 54
          : 38
    )
  );
  const costBreakdownTerminalGap = scaleY(
    safeNumber(
      snapshot.layout?.costBreakdownTerminalGapY,
      costBreakdownSlices.length >= 3
        ? costBreakdownExpandedFanout
          ? 26
          : 14
        : costBreakdownSlices.length === 2
          ? costBreakdownSharesOpexColumn
            ? costBreakdownExpandedFanout
              ? 86
              : 52
            : costBreakdownExpandedFanout
              ? 58
              : 44
          : 22
    )
  );
  const costBreakdownTerminalTopFloor = Math.max(
    Math.max(costTop - scaleY(safeNumber(snapshot.layout?.costBreakdownTerminalTopPadY, 10)), scaleY(620)),
    costBreakdownTerminalTopBarrierY
  );
  const rightTerminalBottomPadding = scaleY(safeNumber(snapshot.layout?.rightTerminalBottomPadding, 18));
  const terminalLayoutBottomLimit = chartBottomLimit - rightTerminalBottomPadding;
  const costBreakdownSharedLaneBottomPadY = scaleY(
    safeNumber(snapshot.layout?.costBreakdownSharedLaneBottomPadY, costBreakdownSlices.length === 2 ? 6 : 12)
  );
  const costBreakdownBottomLimit = Math.max(
    chartBottomLimit -
      (costBreakdownSharesOpexColumn
        ? costBreakdownSharedLaneBottomPadY
        : scaleY(safeNumber(snapshot.layout?.costBreakdownTerminalBottomPadY, 24))),
    costBreakdownSharesOpexColumn ? -Infinity : terminalLayoutBottomLimit
  );
  const costBreakdownRequiredResolvedSpan =
    costBreakdownGapHeights.reduce((sum, heightValue) => sum + Math.max(heightValue, 0), 0) +
    Math.max(costBreakdownGapHeights.length - 1, 0) * Math.max(costBreakdownTerminalGap, desiredCostBreakdownNodeGapY);
  const costBreakdownBarrierAwareBottomBufferY = scaleY(
    safeNumber(
      snapshot.layout?.costBreakdownBarrierAwareBottomBufferY,
      costBreakdownSlices.length === 2
        ? costBreakdownSharesOpexColumn
          ? costBreakdownExpandedFanout
            ? 54
            : 34
          : costBreakdownExpandedFanout
            ? 34
            : 24
        : costBreakdownExpandedFanout
          ? 26
          : 18
    )
  );
  costBreakdownMaxY = clamp(
    Math.max(
      costBreakdownMaxY,
      costBreakdownTerminalTopFloor + costBreakdownRequiredResolvedSpan + costBreakdownBarrierAwareBottomBufferY
    ),
    costBreakdownTerminalTopFloor + scaleY(90),
    costBreakdownBottomLimit
  );
  if (costBreakdownSharesOpexColumn) {
    costBreakdownMaxY = Math.min(
      costBreakdownBottomLimit,
      costBreakdownMaxY +
        scaleY(
          safeNumber(
            snapshot.layout?.costBreakdownSharedLaneReleaseY,
            costBreakdownExpandedFanout
              ? costBreakdownSlices.length === 2
                ? 112
                : 64
              : costBreakdownSlices.length === 2
                ? 54
                : 34
          )
        )
    );
  }
  const baseSharedCostBreakdownMaxY = costBreakdownMaxY;
  const anchoredTerminalBottomCenter = clamp(
    terminalLayoutBottomLimit - scaleY(safeNumber(snapshot.layout?.rightTerminalBottomAnchorInsetY, 34)),
    netBottom + scaleY(safeNumber(snapshot.layout?.rightTerminalMinOffsetFromNet, 22)),
    terminalLayoutBottomLimit - scaleY(10)
  );
  const maxCollisionBasedGroupShiftDown = (boxes, collisionHeights, maxBottom) => {
    if (!Array.isArray(boxes) || !boxes.length || !Array.isArray(collisionHeights) || !collisionHeights.length) return 0;
    return boxes.reduce((minRoom, box, index) => {
      if (!box) return minRoom;
      const heightValue = Math.max(safeNumber(collisionHeights[index], box.height), 1);
      return Math.min(minRoom, maxBottom - heightValue / 2 - box.center);
    }, Infinity);
  };
  const maxActualBoxGroupShiftDown = (boxes, maxBottom) => {
    if (!Array.isArray(boxes) || !boxes.length) return 0;
    return boxes.reduce((minRoom, box) => {
      if (!box) return minRoom;
      return Math.min(minRoom, maxBottom - safeNumber(box.bottom, maxBottom));
    }, Infinity);
  };
  const costBreakdownCollisionTop = () =>
    costBreakdownBoxes.reduce((minTop, box, index) => {
      if (!box) return minTop;
      return Math.min(minTop, box.center - Math.max(safeNumber(costBreakdownBarrierHeights[index], box.height), 1) / 2);
    }, Infinity);
  const expandSharedCostBreakdownBottomCapacity = (requestedExtraShiftY) => {
    if (!(costBreakdownSharesOpexColumn && requestedExtraShiftY > 0.01)) return 0;
    const adaptiveBottomLimit = Math.max(
      costBreakdownBottomLimit,
      Math.min(
        height - scaleY(safeNumber(snapshot.layout?.costBreakdownSharedLaneCanvasBottomPadY, 42)),
        baseSharedCostBreakdownMaxY +
          scaleY(
            safeNumber(snapshot.layout?.costBreakdownSharedLaneAdaptiveReleaseCapY, costBreakdownSlices.length === 2 ? 24 : 18)
          )
      )
    );
    const availableReleaseY = Math.max(adaptiveBottomLimit - costBreakdownMaxY, 0);
    if (!(availableReleaseY > 0.01)) return 0;
    const appliedReleaseY = Math.min(availableReleaseY, requestedExtraShiftY);
    if (!(appliedReleaseY > 0.01)) return 0;
    costBreakdownMaxY += appliedReleaseY;
    return appliedReleaseY;
  };
  const shiftCostBreakdownGroupDown = (requestedShiftY) => {
    if (!(requestedShiftY > 0.01) || !costBreakdownBoxes.length) return 0;
    let availableShiftY = Math.max(
      maxCollisionBasedGroupShiftDown(costBreakdownBoxes, costBreakdownPackingHeights, costBreakdownMaxY),
      maxActualBoxGroupShiftDown(costBreakdownBoxes, costBreakdownMaxY)
    );
    if (requestedShiftY > availableShiftY + 0.01 && costBreakdownSharesOpexColumn) {
      expandSharedCostBreakdownBottomCapacity(
        requestedShiftY - availableShiftY + scaleY(safeNumber(snapshot.layout?.costBreakdownAdaptiveReleaseBufferY, 6))
      );
      availableShiftY = Math.max(
        maxCollisionBasedGroupShiftDown(costBreakdownBoxes, costBreakdownPackingHeights, costBreakdownMaxY),
        maxActualBoxGroupShiftDown(costBreakdownBoxes, costBreakdownMaxY)
      );
    }
    const appliedShiftY = Math.min(Math.max(availableShiftY, 0), requestedShiftY);
    if (!(appliedShiftY > 0.01)) return 0;
    shiftBoxSetBy(costBreakdownBoxes, appliedShiftY);
    clampCostBreakdownBoxesToBounds();
    return appliedShiftY;
  };
  const shiftCostBreakdownBoxDown = (index, requestedShiftY) => {
    const box = costBreakdownBoxes[index];
    if (!(requestedShiftY > 0.01) || !box) return 0;
    const { maxCenter } = resolveCostBreakdownCenterBounds(index, box);
    let nextMaxCenter = maxCenter;
    if (index < costBreakdownBoxes.length - 1) {
      const nextBox = costBreakdownBoxes[index + 1];
      if (nextBox) {
        const currentSpacingHeight = Math.max(
          safeNumber(box.height, 0),
          safeNumber(costBreakdownLabelSpecs[index]?.collisionHeight, 0),
          1
        );
        const nextSpacingHeight = Math.max(
          safeNumber(nextBox.height, 0),
          safeNumber(costBreakdownLabelSpecs[index + 1]?.collisionHeight, 0),
          1
        );
        const minimumGapY = Math.max(
          rightTerminalSeparationGap,
          scaleY(safeNumber(snapshot.layout?.costBreakdownIndividualShiftMinGapY, 20))
        );
        nextMaxCenter = Math.min(
          nextMaxCenter,
          nextBox.center - (currentSpacingHeight + nextSpacingHeight) / 2 - minimumGapY
        );
      }
    }
    if (!(nextMaxCenter > box.center + 0.01)) return 0;
    const nextCenter = Math.min(box.center + requestedShiftY, nextMaxCenter);
    if (!(nextCenter > box.center + 0.01)) return 0;
    costBreakdownBoxes[index] = shiftBoxCenter(box, nextCenter);
    clampCostBreakdownBoxesToBounds();
    return nextCenter - box.center;
  };
  const resolveCostBreakdownMinDownwardShiftY = (index) => {
    const configuredShiftY =
      Array.isArray(snapshot.layout?.costBreakdownMinDownwardShiftByIndex)
        ? snapshot.layout.costBreakdownMinDownwardShiftByIndex[index]
        : snapshot.layout?.costBreakdownMinDownwardShiftY;
    const defaultShiftY =
      costBreakdownSlices.length === 2
        ? index === 0
          ? Math.max(12, 42 - 34 * costBreakdownSharedLaneCrowdingStrength)
          : Math.max(104, 138 - 24 * costBreakdownSharedLaneCrowdingStrength)
        : costBreakdownSlices.length <= 1
          ? 24
          : index === 0
            ? 24
            : 52 + (index - 1) * 18;
    return scaleY(safeNumber(configuredShiftY, defaultShiftY));
  };
  const resolveCostBreakdownDownwardCenterFloor = (index, fallbackCenter = 0) => {
    const slice = costBreakdownSourceSlices[index] || costBreakdownSlices[index];
    if (!slice) return -Infinity;
    return safeNumber(slice.center, fallbackCenter) + resolveCostBreakdownMinDownwardShiftY(index);
  };
  const resolveCostBreakdownCenterBounds = (index, box = costBreakdownBoxes[index]) => {
    const packingHeight = Math.max(safeNumber(costBreakdownPackingHeights[index], box?.height), safeNumber(box?.height, 0), 1);
    const barrierHeight = Math.max(safeNumber(costBreakdownBarrierHeights[index], packingHeight), packingHeight, 1);
    return {
      packingHeight,
      barrierHeight,
      minCenter: Math.max(
        costBreakdownTerminalTopFloor + packingHeight / 2,
        costBreakdownSharesOpexColumn ? costBreakdownTerminalTopBarrierY + barrierHeight / 2 : -Infinity,
        resolveCostBreakdownDownwardCenterFloor(index, safeNumber(box?.center, 0))
      ),
      maxCenter: costBreakdownMaxY - packingHeight / 2,
    };
  };
  const resolveCostBreakdownSpacingHeight = (index, box = costBreakdownBoxes[index]) =>
    Math.max(
      safeNumber(costBreakdownNodeHeights[index], 0),
      Math.min(
        safeNumber(costBreakdownGapHeights[index], safeNumber(costBreakdownNodeHeights[index], 0)),
        safeNumber(costBreakdownNodeHeights[index], 0) +
          scaleY(
            safeNumber(
              snapshot.layout?.costBreakdownUniformSpacingExtraCapY,
              costBreakdownSlices.length >= 5 ? 14 : costBreakdownSlices.length >= 3 ? 10 : 8
            )
          )
      ),
      1
    );
  const clampCostBreakdownBoxesToBounds = () => {
    costBreakdownBoxes.forEach((box, index) => {
      if (!box) return;
      const { minCenter, maxCenter } = resolveCostBreakdownCenterBounds(index, box);
      if (!(maxCenter >= minCenter)) return;
      costBreakdownBoxes[index] = shiftBoxCenter(box, clamp(box.center, minCenter, maxCenter));
    });
  };
  const resolveUniformCostBreakdownCenters = (gapY) => {
    if (costBreakdownBoxes.length <= 1 || costBreakdownBoxes.some((box) => !box)) return null;
    const resolvedGapY = Math.max(safeNumber(gapY, 0), 0);
    const spacingHeights = costBreakdownBoxes.map((box, index) => resolveCostBreakdownSpacingHeight(index, box));
    const prefixDistances = [];
    let cumulativeDistance = 0;
    spacingHeights.forEach((height, index) => {
      if (index === 0) {
        prefixDistances.push(0);
        return;
      }
      cumulativeDistance += spacingHeights[index - 1] / 2 + resolvedGapY + height / 2;
      prefixDistances.push(cumulativeDistance);
    });
    let minStartCenter = -Infinity;
    let maxStartCenter = Infinity;
    spacingHeights.forEach((_height, index) => {
      const { minCenter, maxCenter } = resolveCostBreakdownCenterBounds(index, costBreakdownBoxes[index]);
      minStartCenter = Math.max(minStartCenter, minCenter - prefixDistances[index]);
      maxStartCenter = Math.min(maxStartCenter, maxCenter - prefixDistances[index]);
    });
    if (!(maxStartCenter >= minStartCenter)) return null;
    const currentTop = Math.min(
      ...costBreakdownBoxes.map((box, index) => safeNumber(box?.center, 0) - spacingHeights[index] / 2)
    );
    const currentBottom = Math.max(
      ...costBreakdownBoxes.map((box, index) => safeNumber(box?.center, 0) + spacingHeights[index] / 2)
    );
    const currentClusterCenter = (currentTop + currentBottom) / 2;
    const terminalOffset =
      (prefixDistances[prefixDistances.length - 1] + spacingHeights[spacingHeights.length - 1] / 2 - spacingHeights[0] / 2) / 2;
    const anchoredStartCenter = clamp(currentClusterCenter - terminalOffset, minStartCenter, maxStartCenter);
    return prefixDistances.map((distance) => anchoredStartCenter + distance);
  };
  const findCostBreakdownFeasibleGap = (minGapY, maxGapY) => {
    let lowerGapY = Math.max(safeNumber(minGapY, 0), 0);
    let upperGapY = Math.max(safeNumber(maxGapY, lowerGapY), lowerGapY);
    let bestGapY = resolveUniformCostBreakdownCenters(lowerGapY) ? lowerGapY : 0;
    if (!(upperGapY > lowerGapY + 0.01)) return bestGapY;
    for (let pass = 0; pass < 18; pass += 1) {
      const candidateGapY = (lowerGapY + upperGapY) / 2;
      if (resolveUniformCostBreakdownCenters(candidateGapY)) {
        bestGapY = candidateGapY;
        lowerGapY = candidateGapY;
      } else {
        upperGapY = candidateGapY;
      }
    }
    return bestGapY;
  };
  const rebalanceCostBreakdownSpacing = (options = {}) => {
    if (costBreakdownBoxes.length <= 1 || costBreakdownBoxes.some((box) => !box)) return false;
    const baseGapY = Math.max(
      safeNumber(options.minimumGapY, Math.max(costBreakdownTerminalGap, desiredCostBreakdownNodeGapY)),
      scaleY(8)
    );
    let feasibleBaseGapY = baseGapY;
    let targetCenters = resolveUniformCostBreakdownCenters(feasibleBaseGapY);
    if (!targetCenters) {
      feasibleBaseGapY = findCostBreakdownFeasibleGap(0, baseGapY);
      targetCenters = resolveUniformCostBreakdownCenters(feasibleBaseGapY);
    }
    if (!targetCenters) return false;
    const totalSpacingHeight = costBreakdownBoxes.reduce(
      (sum, box, index) => sum + resolveCostBreakdownSpacingHeight(index, box),
      0
    );
    const theoreticalGapCeilingY = Math.max(
      feasibleBaseGapY,
      (costBreakdownMaxY - costBreakdownTerminalTopFloor - totalSpacingHeight) / Math.max(costBreakdownBoxes.length - 1, 1)
    );
    const feasibleMaxGapY = findCostBreakdownFeasibleGap(feasibleBaseGapY, theoreticalGapCeilingY);
    const defaultSpacingFill =
      costBreakdownSlices.length >= 5
        ? costBreakdownSharesOpexColumn
          ? 0.92
          : 0.86
        : costBreakdownSlices.length === 4
          ? costBreakdownSharesOpexColumn
            ? 0.84
            : 0.76
          : costBreakdownSlices.length === 3
            ? costBreakdownExpandedFanout
              ? 0.7
              : 0.58
            : costBreakdownExpandedFanout
              ? 0.46
              : 0.34;
    const spacingFill = clamp(
      safeNumber(options.spacingFill, safeNumber(snapshot.layout?.costBreakdownSpacingFill, defaultSpacingFill)),
      0,
      1
    );
    const targetGapY = feasibleBaseGapY + Math.max(feasibleMaxGapY - feasibleBaseGapY, 0) * spacingFill;
    const resolvedTargetCenters =
      resolveUniformCostBreakdownCenters(targetGapY) ||
      resolveUniformCostBreakdownCenters(feasibleMaxGapY) ||
      targetCenters;
    const strength = clamp(safeNumber(options.strength, 1), 0, 1);
    costBreakdownBoxes.forEach((box, index) => {
      if (!box) return;
      const targetCenter = safeNumber(resolvedTargetCenters[index], box.center);
      const nextCenter = box.center + (targetCenter - box.center) * strength;
      costBreakdownBoxes[index] = shiftBoxCenter(box, nextCenter);
    });
    clampCostBreakdownBoxesToBounds();
    return true;
  };
  const maintainCostBreakdownNodeGap = (options = {}) => {
    clampCostBreakdownBoxesToBounds();
    if (costBreakdownBoxes.length <= 1) return;
    const rebalanced = rebalanceCostBreakdownSpacing(options);
    if (!rebalanced && costBreakdownBoxes.length === 2) {
      enforceMinimumCenterGap(
        costBreakdownBoxes,
        [costBreakdownSourceSlices[0] || costBreakdownSlices[0], costBreakdownSourceSlices[1] || costBreakdownSlices[1]],
        desiredCostBreakdownNodeGapY,
        costBreakdownTerminalTopFloor,
        costBreakdownMaxY,
        costBreakdownGapHeights
      );
    }
    clampCostBreakdownBoxesToBounds();
  };
  if (costBreakdownSlices.length > 1) {
    const costBreakdownCurrentMinCenter = Math.min(
      ...costBreakdownSlices.map((slice, index) =>
        expenseDownwardBranchCenter(slice, index, costBreakdownSlices.length, {
          baseShiftY: safeNumber(snapshot.layout?.costBreakdownDownwardBaseShiftY, costBreakdownSlices.length === 2 ? 56 : 38),
          stepY: safeNumber(snapshot.layout?.costBreakdownDownwardStepY, costBreakdownSlices.length === 2 ? 168 : 108),
          fanBoostY: safeNumber(snapshot.layout?.costBreakdownDownwardFanBoostY, costBreakdownSlices.length === 2 ? 92 : 40),
          sparseBranchBoostY: safeNumber(snapshot.layout?.costBreakdownSparseBranchBoostY, costBreakdownSlices.length === 2 ? 32 : 0),
          heightBias: safeNumber(snapshot.layout?.costBreakdownDownwardHeightBias, 0.034),
          maxHeightBiasY: safeNumber(snapshot.layout?.costBreakdownDownwardMaxHeightBiasY, costBreakdownSlices.length === 2 ? 24 : 18),
        })
      )
    );
    const costBreakdownCurrentCenters = costBreakdownSlices.map((slice, index) =>
        expenseDownwardBranchCenter(slice, index, costBreakdownSlices.length, {
          baseShiftY: safeNumber(snapshot.layout?.costBreakdownDownwardBaseShiftY, costBreakdownSlices.length === 2 ? 56 : 38),
          stepY: safeNumber(snapshot.layout?.costBreakdownDownwardStepY, costBreakdownSlices.length === 2 ? 168 : 108),
          fanBoostY: safeNumber(snapshot.layout?.costBreakdownDownwardFanBoostY, costBreakdownSlices.length === 2 ? 92 : 40),
          sparseBranchBoostY: safeNumber(snapshot.layout?.costBreakdownSparseBranchBoostY, costBreakdownSlices.length === 2 ? 32 : 0),
          heightBias: safeNumber(snapshot.layout?.costBreakdownDownwardHeightBias, 0.034),
          maxHeightBiasY: safeNumber(snapshot.layout?.costBreakdownDownwardMaxHeightBiasY, costBreakdownSlices.length === 2 ? 24 : 18),
        })
      );
    const costBreakdownCurrentTop = Math.min(
      ...costBreakdownCurrentCenters.map((center, index) => center - (costBreakdownPackingHeights[index] || 0) / 2)
    );
    const costBreakdownCurrentBottom = Math.max(
      ...costBreakdownCurrentCenters.map((center, index) => center + (costBreakdownPackingHeights[index] || 0) / 2)
    );
    const costBreakdownAvailableSpan = Math.max(
      costBreakdownBottomLimit - costBreakdownTerminalTopFloor,
      1
    );
    const costBreakdownRequiredSpan =
      costBreakdownPackingHeights.reduce((sum, heightValue) => sum + Math.max(heightValue, 0), 0) +
      Math.max(costBreakdownPackingHeights.length - 1, 0) * costBreakdownTerminalGap;
    const costBreakdownSpreadStrength = clamp(
      safeNumber(
        snapshot.layout?.costBreakdownSpreadStrength,
        Math.max(costBreakdownRequiredSpan / costBreakdownAvailableSpan - 0.42, 0) * 0.9 +
          Math.max(costBreakdownSlices.length - 1, 0) * 0.12 +
          clamp(lowerRightPressureY / scaleY(92), 0, 1) * 0.34 +
          (costBreakdownSharesOpexColumn ? 0.14 : 0) +
          (costBreakdownExpandedFanout ? 0.18 : 0)
      ),
      0,
      0.78
    );
    const costBreakdownTopSlack = Math.max(costBreakdownCurrentTop - costBreakdownTerminalTopFloor, 0);
    const costBreakdownBottomSlack = Math.max(costBreakdownBottomLimit - costBreakdownCurrentBottom, 0);
    const costBreakdownTerminalBands = resolveAnchoredBandBoxes(
      costBreakdownSlices.map((slice, index) => {
        return {
          center: expenseDownwardBranchCenter(slice, index, costBreakdownSlices.length, {
            baseShiftY: safeNumber(snapshot.layout?.costBreakdownDownwardBaseShiftY, costBreakdownSlices.length === 2 ? 56 : 38),
            stepY: safeNumber(snapshot.layout?.costBreakdownDownwardStepY, costBreakdownSlices.length === 2 ? 168 : 108),
            fanBoostY: safeNumber(snapshot.layout?.costBreakdownDownwardFanBoostY, costBreakdownSlices.length === 2 ? 92 : 40),
            sparseBranchBoostY: safeNumber(snapshot.layout?.costBreakdownSparseBranchBoostY, costBreakdownSlices.length === 2 ? 32 : 0),
            heightBias: safeNumber(snapshot.layout?.costBreakdownDownwardHeightBias, 0.034),
            maxHeightBiasY: safeNumber(snapshot.layout?.costBreakdownDownwardMaxHeightBiasY, costBreakdownSlices.length === 2 ? 24 : 18),
          }),
          height: costBreakdownPackingHeights[index],
        };
      }),
      costBreakdownTerminalTopFloor,
      costBreakdownBottomLimit,
      {
        gap: costBreakdownTerminalGap,
        minGap: scaleY(10),
        bottomAnchorCenter: clamp(
          anchoredTerminalBottomCenter + costBreakdownBottomSlack * Math.min(costBreakdownSpreadStrength * 0.36 + 0.08, 0.42),
          costBreakdownTerminalTopFloor + (costBreakdownPackingHeights[costBreakdownPackingHeights.length - 1] || 0) / 2,
          costBreakdownBottomLimit - (costBreakdownPackingHeights[costBreakdownPackingHeights.length - 1] || 0) / 2
        ),
        topAnchorCenter: clamp(
          Math.max(costTop + scaleY(34), costBreakdownSlices[0]?.center ?? costTop) - costBreakdownTopSlack * costBreakdownSpreadStrength,
          costBreakdownTerminalTopFloor + (costBreakdownPackingHeights[0] || 0) / 2,
          costBreakdownBottomLimit - (costBreakdownPackingHeights[0] || 0) / 2
        ),
        spreadExponent: clamp(
          safeNumber(snapshot.layout?.costBreakdownSpreadExponent, 1.16) - costBreakdownSpreadStrength * 0.18,
          1.02,
          1.16
        ),
        fallbackMinHeight: 24,
      }
    );
    costBreakdownTerminalBands.forEach((band, index) => {
      const slice = costBreakdownSourceSlices[index] || costBreakdownSlices[index];
      const enforcedCenter = Math.max(
        band.center,
        resolveCostBreakdownDownwardCenterFloor(index, safeNumber(slice?.center, band.center))
      );
      costBreakdownBoxes[index] = shiftBoxCenter(costBreakdownBoxes[index], enforcedCenter);
    });
    maintainCostBreakdownNodeGap();
  } else if (costBreakdownBoxes.length === 1 && costBreakdownTerminalTopBarrierY > 0) {
    const box = costBreakdownBoxes[0];
    const { minCenter, maxCenter } = resolveCostBreakdownCenterBounds(0, box);
    costBreakdownBoxes[0] = shiftBoxCenter(box, clamp(Math.max(box.center, minCenter), minCenter, maxCenter));
  }
  clampCostBreakdownBoxesToBounds();
  const rightTerminalSeparationGap = scaleY(
    safeNumber(snapshot.layout?.rightTerminalSeparationGapY, positiveAdjustments.length && !positiveAbove ? 18 : 14)
  );
  const rightTerminalCrowdedUpwardLiftY = scaleY(safeNumber(snapshot.layout?.rightTerminalCrowdedUpwardLiftY, 0));
  const rightTerminalTopPackingStrength = clamp(safeNumber(snapshot.layout?.rightTerminalTopPackingStrength, 0), 0, 0.24);
  const rightTerminalTopPackingLiftY = scaleY(
    safeNumber(
      snapshot.layout?.rightTerminalTopPackingLiftY,
      20
    )
  ) * rightTerminalTopPackingStrength;
  const rightTerminalEntries = [];
  deductionBoxes.forEach((box, index) => {
    const slice = deductionSourceSlices[index] || deductionSlices[index];
    const minTargetHeight = deductionSlices[index]?.item?.name === "Other" ? 6 : 12;
    const labelSpec = resolveRightBranchLabelSpec(slice.item, rightTerminalNodeX, nodeWidth, {
      density: deductionSlices.length >= 3 ? "dense" : "regular",
      defaultMode: "negative-parentheses",
    });
    const packingHeight = resolveTerminalPackingHeight(
      Math.max(safeNumber(slice?.height, 0), minTargetHeight),
      labelSpec.collisionHeight,
      { maxExtraY: deductionSlices.length >= 3 ? 38 : 46 }
    );
    const deductionBaseCenter = expenseDownwardBranchCenter(slice, index, deductionBoxes.length, {
      baseShiftY: safeNumber(snapshot.layout?.deductionDownwardBaseShiftY, 24),
      stepY: safeNumber(snapshot.layout?.deductionDownwardStepY, 46),
      fanBoostY: safeNumber(snapshot.layout?.deductionDownwardFanBoostY, 30),
      sparseBranchBoostY: safeNumber(snapshot.layout?.deductionSparseBranchBoostY, 20),
      heightBias: safeNumber(snapshot.layout?.deductionDownwardHeightBias, 0.024),
      maxHeightBiasY: safeNumber(snapshot.layout?.deductionDownwardMaxHeightBiasY, 14),
    });
    const deductionLiftFactor =
      deductionBoxes.length <= 1 ? 1 : 1 - (index / Math.max(deductionBoxes.length - 1, 1)) * 0.32;
    rightTerminalEntries.push({
      lane: "deduction",
      index,
      center: Math.max(
        Math.min(box.center, deductionBaseCenter) - rightTerminalCrowdedUpwardLiftY * 0.74 * deductionLiftFactor,
        0
      ),
      height: packingHeight,
    });
  });
  opexBoxes.forEach((box, index) => {
    const slice = opexSourceSlices[index] || opexSlices[index];
    const labelSpec = resolveRightBranchLabelSpec(slice.item, rightTerminalNodeX, nodeWidth, {
      density: opexDensity,
      defaultMode: "negative-parentheses",
    });
    const packingHeight = resolveTerminalPackingHeight(
      Math.max(safeNumber(slice?.height, 0), 14),
      labelSpec.collisionHeight,
      { maxExtraY: opexDensity === "dense" ? 42 : 52 }
    );
    const opexBaseCenter = expenseDownwardBranchCenter(slice, index, opexBoxes.length, {
      baseShiftY: safeNumber(snapshot.layout?.opexDownwardBaseShiftY, 28),
      stepY: safeNumber(snapshot.layout?.opexDownwardStepY, 52),
      fanBoostY: safeNumber(snapshot.layout?.opexDownwardFanBoostY, 36),
      sparseBranchBoostY: safeNumber(snapshot.layout?.opexSparseBranchBoostY, 26),
      heightBias: safeNumber(snapshot.layout?.opexDownwardHeightBias, 0.026),
      maxHeightBiasY: safeNumber(snapshot.layout?.opexDownwardMaxHeightBiasY, 16),
    });
    const opexLiftFactor = opexBoxes.length <= 1 ? 1 : 1 - (index / Math.max(opexBoxes.length - 1, 1)) * 0.26;
    rightTerminalEntries.push({
      lane: "opex",
      index,
      center: Math.max(
        Math.min(box.center, opexBaseCenter) - rightTerminalCrowdedUpwardLiftY * 0.56 * opexLiftFactor,
        0
      ),
      height: packingHeight,
    });
  });
  if (rightTerminalEntries.length > 1) {
    if (rightTerminalTopPackingLiftY > 0.5) {
      const orderedPreferredEntries = [...rightTerminalEntries].sort((left, right) => left.center - right.center || left.index - right.index);
      const topPackingExponent = Math.max(safeNumber(snapshot.layout?.rightTerminalTopPackingExponent, 1.12), 0.72);
      orderedPreferredEntries.forEach((entry, orderIndex) => {
        const orderNorm = orderedPreferredEntries.length <= 1 ? 0 : orderIndex / Math.max(orderedPreferredEntries.length - 1, 1);
        const topBias = Math.pow(1 - orderNorm, topPackingExponent);
        const laneWeight = entry.lane === "deduction" ? 1 : entry.lane === "opex" ? 0.84 : 0.9;
        entry.center = Math.max(entry.center - rightTerminalTopPackingLiftY * topBias * laneWeight, 0);
      });
    }
    const currentTerminalTop = Math.min(...rightTerminalEntries.map((entry) => entry.center - entry.height / 2));
    const currentTerminalBottom = Math.max(...rightTerminalEntries.map((entry) => entry.center + entry.height / 2));
    const rightTerminalMinOffsetFromNetY = scaleY(
      safeNumber(
        snapshot.layout?.rightTerminalMinOffsetFromNetResolvedY,
        Math.max(
          safeNumber(snapshot.layout?.rightTerminalMinOffsetFromNetMinY, 8),
          safeNumber(snapshot.layout?.rightTerminalMinOffsetFromNet, positiveAdjustments.length && positiveAbove ? 16 : 22) -
            safeNumber(snapshot.layout?.rightTerminalMinOffsetFromNetCompressionY, 12) * rightTerminalCompressionPressure
        )
      )
    );
    const terminalMinY = Math.max(
      netBottom + rightTerminalMinOffsetFromNetY,
      rightTerminalSummaryObstacleBottom
    );
    const terminalMaxY = terminalLayoutBottomLimit;
    const orderedRightTerminalEntries = [...rightTerminalEntries].sort((left, right) => left.center - right.center || left.index - right.index);
    const firstRightTerminalHeight = Math.max(safeNumber(orderedRightTerminalEntries[0]?.height, 0), 1);
    const lastRightTerminalHeight = Math.max(
      safeNumber(orderedRightTerminalEntries[orderedRightTerminalEntries.length - 1]?.height, 0),
      1
    );
    const rightTerminalAvailableSpan = Math.max(terminalMaxY - terminalMinY, 1);
    const rightTerminalRequiredSpan =
      rightTerminalEntries.reduce((sum, entry) => sum + Math.max(safeNumber(entry.height, 0), 0), 0) +
      Math.max(rightTerminalEntries.length - 1, 0) * rightTerminalSeparationGap;
    const rightTerminalUtilization = rightTerminalRequiredSpan / rightTerminalAvailableSpan;
    const rightTerminalSpreadStrength = clamp(
      safeNumber(
        snapshot.layout?.rightTerminalSpreadStrength,
        Math.max(rightTerminalUtilization - 0.4, 0) * 0.78 +
          Math.max(rightTerminalEntries.length - 2, 0) * 0.06 +
          (costBreakdownSharesOpexColumn ? 0.08 : 0)
      ),
      0.08,
      0.72
    );
    const rightTerminalUniformLiftStrength = clamp(
      safeNumber(
        snapshot.layout?.rightTerminalUniformLiftStrength,
        Math.max(rightTerminalUtilization - 0.48, 0) * 0.92 +
          Math.max(rightTerminalEntries.length - 4, 0) * 0.08
      ),
      0,
      0.56
    );
    const rightTerminalSparseCompactionStrength = clamp(
      safeNumber(
        snapshot.layout?.rightTerminalSparseCompactionStrength,
        Math.max(safeNumber(snapshot.layout?.rightTerminalSparseCompactionActivationUtilization, 0.74) - rightTerminalUtilization, 0) *
          safeNumber(snapshot.layout?.rightTerminalSparseCompactionFactor, 1.18) +
          Math.max(rightTerminalEntries.length - 3, 0) * safeNumber(snapshot.layout?.rightTerminalSparseCompactionCountBoost, 0.08)
      ),
      0,
      0.82
    );
    const rightTerminalAnchorCompressionStrength = clamp(
      rightTerminalUniformLiftStrength +
        rightTerminalSparseCompactionStrength *
          safeNumber(snapshot.layout?.rightTerminalSparseAnchorCompressionFactor, 0.46),
      0,
      0.76
    );
    const rightTerminalSymmetryReleaseStrength = 0;
    const rightTerminalPositiveAboveLiftY =
      scaleY(
        safeNumber(
          snapshot.layout?.rightTerminalPositiveAboveLiftY,
          positiveAdjustments.length && positiveAbove ? 28 : 0
        )
      ) * rightTerminalSymmetryReleaseStrength;
    const rightTerminalTopSlack = Math.max(currentTerminalTop - terminalMinY, 0);
    const rightTerminalBottomSlack = Math.max(terminalMaxY - currentTerminalBottom, 0);
    const compressedTopAnchorCenter = terminalMinY + firstRightTerminalHeight / 2;
    const compressedBottomAnchorCenter = clamp(
      terminalMinY + rightTerminalRequiredSpan - lastRightTerminalHeight / 2,
      compressedTopAnchorCenter + Math.max(lastRightTerminalHeight - firstRightTerminalHeight, 0),
      terminalMaxY - lastRightTerminalHeight / 2
    );
    const releasedBottomAnchorBase = clamp(
      anchoredTerminalBottomCenter,
      terminalMinY + lastRightTerminalHeight / 2,
      terminalMaxY - lastRightTerminalHeight / 2
    );
    const sparseBottomSlackAllowanceY = scaleY(
      safeNumber(
        snapshot.layout?.rightTerminalSparseBottomSlackAllowanceY,
        rightTerminalEntries.length >= 5 ? 84 : rightTerminalEntries.length === 4 ? 72 : 58
      )
    );
    const sparseBottomAnchorBase = clamp(
      terminalMinY + rightTerminalRequiredSpan - lastRightTerminalHeight / 2 + sparseBottomSlackAllowanceY,
      compressedTopAnchorCenter + Math.max(lastRightTerminalHeight - firstRightTerminalHeight, 0),
      terminalMaxY - lastRightTerminalHeight / 2
    );
    const releasedBottomAnchorBaseCompacted =
      sparseBottomAnchorBase +
      (releasedBottomAnchorBase - sparseBottomAnchorBase) * (1 - rightTerminalSparseCompactionStrength);
    const sparseTopLiftY = scaleY(
      safeNumber(
        snapshot.layout?.rightTerminalSparseTopLiftY,
        rightTerminalEntries.length >= 5 ? 42 : rightTerminalEntries.length === 4 ? 36 : 26
      )
    ) * rightTerminalSparseCompactionStrength;
    const topAnchorCenterRaw = clamp(
      orderedRightTerminalEntries[0].center -
        rightTerminalTopSlack * Math.min(0.12 + rightTerminalSpreadStrength * 0.16, 0.28) -
        rightTerminalTopPackingLiftY * 0.14 -
        sparseTopLiftY,
      terminalMinY + firstRightTerminalHeight / 2,
      terminalMaxY - firstRightTerminalHeight / 2
    );
    const bottomAnchorCenterRaw = clamp(
      releasedBottomAnchorBaseCompacted +
        rightTerminalBottomSlack * Math.min(0.12 + rightTerminalSpreadStrength * 0.18, 0.3) * (1 - rightTerminalSparseCompactionStrength * 0.9) -
        rightTerminalTopPackingLiftY * 0.14,
      terminalMinY + lastRightTerminalHeight / 2,
      terminalMaxY - lastRightTerminalHeight / 2
    );
    const topAnchorCenter = clamp(
      compressedTopAnchorCenter + (topAnchorCenterRaw - compressedTopAnchorCenter) * (1 - rightTerminalAnchorCompressionStrength),
      compressedTopAnchorCenter,
      terminalMaxY - firstRightTerminalHeight / 2
    );
    const bottomAnchorCenter = clamp(
      compressedBottomAnchorCenter + (bottomAnchorCenterRaw - compressedBottomAnchorCenter) * (1 - rightTerminalAnchorCompressionStrength),
      compressedBottomAnchorCenter,
      terminalMaxY - lastRightTerminalHeight / 2
    );
    const resolvedTerminalBands = resolveAnchoredBandBoxes(
      rightTerminalEntries.map((entry) => ({
        center: entry.center,
        height: entry.height,
      })),
      terminalMinY,
      terminalMaxY,
      {
        gap: rightTerminalSeparationGap,
        minGap: scaleY(10),
        bottomAnchorCenter,
        topAnchorCenter,
        spreadExponent: clamp(
          safeNumber(snapshot.layout?.rightTerminalSpreadExponent, 1.12) -
            rightTerminalSpreadStrength * 0.1 -
            rightTerminalAnchorCompressionStrength * 0.08,
          1.0,
          1.14
        ),
        fallbackMinHeight: 22,
      }
    );
    resolvedTerminalBands.forEach((band, entryIndex) => {
      const entry = rightTerminalEntries[entryIndex];
      if (entry.lane === "deduction") {
        deductionBoxes[entry.index] = shiftBoxCenter(deductionBoxes[entry.index], band.center);
      } else if (entry.lane === "opex") {
        opexBoxes[entry.index] = shiftBoxCenter(opexBoxes[entry.index], band.center);
      } else {
        const box = costBreakdownBoxes[entry.index];
        const { minCenter, maxCenter } = resolveCostBreakdownCenterBounds(entry.index, box);
        costBreakdownBoxes[entry.index] = shiftBoxCenter(box, clamp(band.center, minCenter, maxCenter));
      }
    });
    if (positiveAdjustments.length && positiveAbove) {
      const liftableTerminalBoxes = [...deductionBoxes, ...opexBoxes].filter(Boolean);
      if (liftableTerminalBoxes.length) {
        const currentGroupTop = Math.min(...liftableTerminalBoxes.map((box) => box.top));
        const availableLiftY = Math.max(currentGroupTop - terminalMinY, 0);
        const desiredLiftY =
          scaleY(safeNumber(snapshot.layout?.rightTerminalVisualLiftY, positiveAbove ? 28 : 22)) *
          clamp(rightTerminalTopPackingStrength + 0.18 + rightTerminalSymmetryReleaseStrength * 0.22, 0, 0.78);
        const appliedLiftY = Math.min(availableLiftY, desiredLiftY);
        if (appliedLiftY > 0.5) {
          deductionBoxes = deductionBoxes.map((box) => (box ? shiftBoxCenter(box, box.center - appliedLiftY) : box));
          opexBoxes = opexBoxes.map((box) => (box ? shiftBoxCenter(box, box.center - appliedLiftY) : box));
        }
      }
    }
    if (costBreakdownBoxes.length) {
      maintainCostBreakdownNodeGap();
    }
    if (costBreakdownSharesOpexColumn && costBreakdownBoxes.length) {
      const topBarrierDeficit = costBreakdownTerminalTopBarrierY - costBreakdownCollisionTop();
      if (topBarrierDeficit > 0.5) {
        shiftCostBreakdownGroupDown(topBarrierDeficit + scaleY(2));
        maintainCostBreakdownNodeGap();
      }
    }
  }
  let netCoreTargetBand = {
    top: netCoreTop,
    bottom: netCoreBottom,
    height: Math.max(coreNetTargetHeight, 1),
    center: netCoreTop + Math.max(coreNetTargetHeight, 1) / 2,
  };
  let positiveTargetBands = [];
  if (positiveAdjustments.length) {
    if (positiveAbove) {
      let positiveCursor = netTop;
      // When gains exceed net profit, share the visible net port proportionally.
      // This keeps the smallest gain inside the node after the larger one.
      const targetScale = hasGainDrivenProfitSplit ? netHeight / totalPositiveMergeHeight : 1;
      positiveTargetBands = positiveMergeHeights.map((reportedHeight) => {
        const height = reportedHeight * targetScale;
        const top = positiveCursor;
        positiveCursor += height;
        return {
          top,
          bottom: top + height,
          height,
          center: top + height / 2,
        };
      });
      netCoreTargetBand = {
        top: positiveCursor,
        bottom: positiveCursor + coreNetTargetHeight,
        height: Math.max(coreNetTargetHeight, 1),
        center: positiveCursor + Math.max(coreNetTargetHeight, 1) / 2,
      };
    } else {
      let positiveCursor = netCoreTop + coreNetTargetHeight;
      positiveTargetBands = positiveMergeHeights.map((height) => {
        const top = positiveCursor;
        positiveCursor += height;
        return {
          top,
          bottom: top + height,
          height,
          center: top + height / 2,
        };
      });
      netCoreTargetBand = {
        top: netTop,
        bottom: netTop + coreNetTargetHeight,
        height: Math.max(coreNetTargetHeight, 1),
        center: netTop + Math.max(coreNetTargetHeight, 1) / 2,
      };
    }
  }
  const netDisplayTargetBand = {
    ...netCoreTargetBand,
  };
  const netRibbonLeavesOperatingFork = belowOperatingItems.length > 0;
  const netRibbonOptions = positiveAdjustments.length
    ? {
        ...mergeOutflowRibbonOptions(),
        curveProfile: netRibbonLeavesOperatingFork ? "smootherstep" : "cubic",
        smootherStepSegments: 4,
        startCurveFactor: clamp(safeNumber(outflowRibbonOptions.startCurveFactor, 0.2) - (positiveAbove ? 0.03 : 0.01), 0.1, 0.22),
        endCurveFactor: clamp(safeNumber(outflowRibbonOptions.endCurveFactor, 0.22) + (positiveAbove ? 0.05 : 0.04), 0.18, 0.32),
        minStartCurveFactor: clamp(safeNumber(outflowRibbonOptions.minStartCurveFactor, 0.12) - 0.01, 0.08, 0.16),
        maxEndCurveFactor: clamp(safeNumber(outflowRibbonOptions.maxEndCurveFactor, 0.28) + (positiveAbove ? 0.06 : 0.04), 0.24, 0.34),
        deltaScale: Math.max(safeNumber(outflowRibbonOptions.deltaScale, 0.9) - 0.08, 0.42),
        deltaInfluence: Math.min(safeNumber(outflowRibbonOptions.deltaInfluence, 0.06) + 0.02, 0.12),
        sourceHoldFactor: clamp(
          safeNumber(
            snapshot.layout?.netSourceHoldFactor,
            netRibbonLeavesOperatingFork ? 0.012 : safeNumber(outflowRibbonOptions.sourceHoldFactor, 0.05)
          ),
          netRibbonLeavesOperatingFork ? 0.002 : 0.04,
          0.28
        ),
        minSourceHoldLength: Math.max(
          safeNumber(
            snapshot.layout?.netMinSourceHoldLength,
            netRibbonLeavesOperatingFork ? 3 : safeNumber(outflowRibbonOptions.minSourceHoldLength, 6)
          ),
          netRibbonLeavesOperatingFork ? 2 : 4
        ),
        maxSourceHoldLength: Math.max(
          safeNumber(
            snapshot.layout?.netMaxSourceHoldLength,
            netRibbonLeavesOperatingFork ? 10 : safeNumber(outflowRibbonOptions.maxSourceHoldLength, 18)
          ),
          netRibbonLeavesOperatingFork ? 4 : 10
        ),
        sourceHoldDeltaReduction: clamp(
          safeNumber(
            snapshot.layout?.netSourceHoldDeltaReduction,
            netRibbonLeavesOperatingFork ? 0.58 : safeNumber(outflowRibbonOptions.sourceHoldDeltaReduction, 0.56)
          ),
          0,
          0.88
        ),
        minAdaptiveSourceHoldLength: Math.max(
          safeNumber(
            snapshot.layout?.netMinAdaptiveSourceHoldLength,
            netRibbonLeavesOperatingFork ? 2.5 : safeNumber(outflowRibbonOptions.minAdaptiveSourceHoldLength, 2)
          ),
          netRibbonLeavesOperatingFork ? 2 : 1
        ),
      }
    : mergeOutflowRibbonOptions();
  const netBridgePath = (x0, y0Top, y0Bottom, x1, y1Top, y1Bottom) =>
    flowPath(
      x0,
      y0Top,
      y0Bottom,
      x1 + safeNumber(snapshot.layout?.netTargetCoverInsetX, 0),
      y1Top,
      y1Bottom,
      netRibbonOptions
    );
  const mainNetRibbonEnvelopeAtX = (sampleX) => {
    return flowEnvelopeAtX(
      sampleX,
      opX + nodeWidth,
      opNetSourceBand.top,
      opNetSourceBand.bottom,
      netX + safeNumber(snapshot.layout?.netTargetCoverInsetX, 0),
      netDisplayTargetBand.top,
      netDisplayTargetBand.bottom,
      netRibbonOptions
    );
  };
  const sourceGrowthNoteSize = safeNumber(
    snapshot.layout?.sourceTemplateYoySize,
    safeNumber(snapshot.layout?.sourceTemplateQoqSize, 14)
  );
  const sourceGrowthNoteLineHeight = Math.max(
    safeNumber(snapshot.layout?.sourceTemplateSubtitleLineHeight, currentChartLanguage() === "zh" ? 17 : 18),
    sourceGrowthNoteSize + (currentChartLanguage() === "zh" ? 3 : 4)
  );
  const profitMetricNoteSize = safeNumber(snapshot.layout?.profitMetricNoteSize, 18);
  const profitMetricNoteLineHeight = Math.max(
    safeNumber(snapshot.layout?.profitMetricNoteLineHeight, currentChartLanguage() === "zh" ? 22 : 23),
    profitMetricNoteSize + (currentChartLanguage() === "zh" ? 4 : 5)
  );
  const renderMetricCluster = (...args) => ReplicaAnnotations.renderMetricCluster({ background, muted }, ...args);
  const metricClusterObstacleRect = (...args) => ReplicaAnnotations.metricClusterObstacleRect({ scaleY }, ...args);
  const grossMetricLayout = resolveReplicaMetricClusterLayout(grossTop, snapshot.grossMarginYoyDeltaPp !== null && snapshot.grossMarginYoyDeltaPp !== undefined, {
    compactThreshold: scaleY(352),
    noteLineHeight: profitMetricNoteLineHeight,
    noteSize: profitMetricNoteSize,
  });
  const operatingMetricLayout = resolveReplicaMetricClusterLayout(operatingLaneTop, snapshot.operatingMarginYoyDeltaPp !== null && snapshot.operatingMarginYoyDeltaPp !== undefined, {
    compactThreshold: scaleY(352),
    noteLineHeight: profitMetricNoteLineHeight,
    noteSize: profitMetricNoteSize,
  });
  const expenseSummaryLayout = resolveReplicaMetricClusterLayout(operatingLaneTop, false, {
    compactThreshold: scaleY(352),
    noteLineHeight: profitMetricNoteLineHeight,
    noteSize: profitMetricNoteSize,
  });
  const resolveExpenseSummaryBaselineY = (nodeBottom, options = {}) => {
    const visualGap = scaleY(safeNumber(options.visualGapY, 28));
    return nodeBottom + visualGap + expenseSummaryLayout.titleSize * 0.82;
  };
  const grossMetricY = clamp(
    layoutY(
      snapshot.layout?.grossMetricY,
      (grossTop - scaleY(grossMetricLayout.preferredClearance)) / Math.max(verticalScale, 0.0001)
    ),
    scaleY(grossMetricLayout.minTop),
    grossTop - scaleY(grossMetricLayout.bottomClearance)
  );
  const operatingMetricY = clamp(
    layoutY(
      snapshot.layout?.operatingMetricY,
      (operatingLaneTop - scaleY(operatingMetricLayout.preferredClearance)) / Math.max(verticalScale, 0.0001)
    ),
    scaleY(operatingMetricLayout.minTop),
    operatingLaneTop - scaleY(operatingMetricLayout.bottomClearance)
  );
  const logoVisibleMetrics = corporateLogoVisibleMetrics(snapshot.companyLogoKey);
  const normalizedCompanyLogoKey = normalizeLogoKey(snapshot.companyLogoKey);
  const titleText = localizeChartTitle(snapshot);
  const titleBaseSize = 82;
  const titleMaxWidth = safeNumber(snapshot.layout?.titleMaxWidth, 1540);
  const titleFontSize = titleBaseSize;
  const titleX = width / 2;
  const titleY = scaleY(
    safeNumber(snapshot.layout?.titleY, 112) -
      positiveAdjustmentExtremeStrength * safeNumber(snapshot.layout?.positiveBridgeHeaderLiftY, 46)
  );
  const periodEndFontSize = 28;
  const inlinePeriodLayout = inlinePeriodEndLayout({
    titleText,
    titleFontSize,
    titleX,
    titleY,
    periodEndFontSize,
    width,
    titleMaxWidth,
    rightPadding: 84,
  });
  const titleVisualWidth = inlinePeriodLayout.titleVisualWidth;
  const periodEndY = layoutY(snapshot.layout?.periodEndInlineY, inlinePeriodLayout.periodEndY / verticalScale);
  const referenceLogoMetrics = corporateLogoVisibleMetrics("microsoft");
  const referenceLogoScale = corporateLogoBaseScale("microsoft", {
    hero: usesHeroLockups,
    config: templateTokens.logo?.corporate || BASE_CORPORATE_LOGO_TOKENS,
  });
  const logoTargetArea = safeNumber(
    snapshot.layout?.logoTargetArea,
    Math.max(referenceLogoMetrics.width * referenceLogoMetrics.height * referenceLogoScale * referenceLogoScale, 1)
  );
  const rawLogoScale = Math.sqrt(logoTargetArea / Math.max(logoVisibleMetrics.width * logoVisibleMetrics.height, 1));
  const autoLogoScale = clamp(
    rawLogoScale * safeNumber(snapshot.layout?.logoAreaScaleFactor, 1),
    safeNumber(snapshot.layout?.logoMinScale, 0.74),
    safeNumber(snapshot.layout?.logoMaxScale, 1.32)
  );
  const titleAnchor = "middle";
  const periodEndPreferredX =
    snapshot.layout?.periodEndInlineX !== null && snapshot.layout?.periodEndInlineX !== undefined
      ? safeNumber(snapshot.layout?.periodEndInlineX) + leftShiftX
      : inlinePeriodLayout.periodEndX;
  const periodEndX = Math.min(periodEndPreferredX, width - 84);
  const periodEndObstacle = snapshot.periodEndLabel
    ? {
        left: periodEndX - scaleY(safeNumber(snapshot.layout?.periodEndObstaclePadX, 10)),
        right:
          periodEndX +
          approximateTextWidth(localizePeriodEndLabel(snapshot.periodEndLabel || ""), periodEndFontSize) +
          scaleY(safeNumber(snapshot.layout?.periodEndObstaclePadX, 10)),
        top: periodEndY - periodEndFontSize - scaleY(safeNumber(snapshot.layout?.periodEndObstaclePadY, 8)),
        bottom: periodEndY + periodEndFontSize * 0.42 + scaleY(safeNumber(snapshot.layout?.periodEndObstaclePadY, 8)),
      }
    : null;
  const titleObstacle = {
    left: titleX - titleVisualWidth / 2 - scaleY(safeNumber(snapshot.layout?.titleObstaclePadX, 10)),
    right: titleX + titleVisualWidth / 2 + scaleY(safeNumber(snapshot.layout?.titleObstaclePadX, 10)),
    top: titleY - titleFontSize - scaleY(safeNumber(snapshot.layout?.titleObstaclePadY, 8)),
    bottom: titleY + titleFontSize * 0.42 + scaleY(safeNumber(snapshot.layout?.titleObstaclePadY, 8)),
  };
  const headerClearanceBottom = Math.max(
    titleObstacle.bottom,
    periodEndObstacle ? periodEndObstacle.bottom : 0
  ) + scaleY(
    safeNumber(
      snapshot.layout?.headerContentClearanceY,
      42 + positiveAdjustmentExtremeStrength * 34
    )
  );
  const positiveHeaderLabelClearanceBottom = (
    periodEndObstacle ? periodEndObstacle.bottom : titleObstacle.bottom
  ) + scaleY(
    safeNumber(
      snapshot.layout?.positiveHeaderLabelClearanceY,
      24 + positiveAdjustmentExtremeStrength * 14
    )
  );
  const nodeOffsetForLogoReference = (nodeId) => {
    const structuralOffset = snapshot.layout?.structuralNodeOffsets?.[nodeId] || {};
    const manualOffset = snapshot.editorNodeOverrides?.[nodeId] || {};
    return {
      dx: safeNumber(structuralOffset.dx, 0) + safeNumber(manualOffset.dx, 0),
      dy: scaleY(safeNumber(structuralOffset.dy, 0)) + safeNumber(manualOffset.dy, 0),
    };
  };
  const revenueLogoReferenceOffset =
    snapshot.layout?.logoFollowRevenueOffset === false
      ? { dx: 0, dy: 0 }
      : nodeOffsetForLogoReference("revenue");
  const logoRevenueReferenceCenterX = revenueX + revenueLogoReferenceOffset.dx + nodeWidth / 2;
  const logoRevenueReferenceTop = revenueTop + revenueLogoReferenceOffset.dy;
  const hasExplicitLogoPosition =
    snapshot.layout?.logoPositionMode === "manual" &&
    snapshot.layout?.logoX !== null &&
    snapshot.layout?.logoX !== undefined &&
    snapshot.layout?.logoY !== null &&
    snapshot.layout?.logoY !== undefined;
  const logoScale = hasExplicitLogoPosition ? safeNumber(snapshot.layout?.logoScale, autoLogoScale) : autoLogoScale;
  const renderedLogoMetrics = corporateLogoRenderedMetrics(snapshot.companyLogoKey, logoScale);
  const logoX = hasExplicitLogoPosition
    ? safeNumber(snapshot.layout?.logoX) + leftShiftX
    : logoRevenueReferenceCenterX - renderedLogoMetrics.width / 2;
  const logoHeight = renderedLogoMetrics.height;
  const logoDefaultY =
    logoRevenueReferenceTop -
    logoHeight -
    scaleY(safeNumber(snapshot.layout?.logoGapAboveRevenueY, 42) * CORPORATE_LOGO_REVENUE_GAP_MULTIPLIER);
  const logoMinY = layoutY(snapshot.layout?.logoMinY, 134);
  const logoY = hasExplicitLogoPosition
    ? layoutY(snapshot.layout?.logoY)
    : clamp(
        logoDefaultY,
        logoMinY,
        logoRevenueReferenceTop - logoHeight - scaleY(safeNumber(snapshot.layout?.logoBottomClearanceY, 16))
      );
  const opexSummaryX =
    snapshot.layout?.opexSummaryX !== null && snapshot.layout?.opexSummaryX !== undefined
      ? safeNumber(snapshot.layout?.opexSummaryX) + leftShiftX
      : opX + 124;
  const opexSummaryY = layoutY(snapshot.layout?.opexSummaryY, Math.min(opexBottom / verticalScale + 56, 904));
  const opexSummaryAnchor = snapshot.layout?.opexSummaryAnchor || "middle";
  const autoLayoutNodeOffsets = Object.create(null);
  const structuralNodeOffsets = snapshot.layout?.structuralNodeOffsets;
  if (structuralNodeOffsets && typeof structuralNodeOffsets === "object") {
    Object.entries(structuralNodeOffsets).forEach(([nodeId, offset]) => {
      if (!nodeId || !offset || typeof offset !== "object") return;
      autoLayoutNodeOffsets[nodeId] = {
        dx: safeNumber(offset.dx, 0),
        dy: scaleY(safeNumber(offset.dy, 0)),
      };
    });
  }
  const autoLayoutOffsetForNode = (nodeId) => {
    const offset = autoLayoutNodeOffsets?.[nodeId] || {};
    return {
      dx: safeNumber(offset?.dx, 0),
      dy: safeNumber(offset?.dy, 0),
    };
  };
  const manualNodeOffsetFor = (nodeId) => {
    const override = snapshot.editorNodeOverrides?.[nodeId] || {};
    return {
      dx: safeNumber(override?.dx, 0),
      dy: safeNumber(override?.dy, 0),
    };
  };
  const combinedNodeOffsetFor = (nodeId, options = {}) => {
    const manualOffset = options.includeManual === false ? { dx: 0, dy: 0 } : manualNodeOffsetFor(nodeId);
    const autoOffset = options.includeAuto === false ? { dx: 0, dy: 0 } : autoLayoutOffsetForNode(nodeId);
    return {
      dx: manualOffset.dx + autoOffset.dx,
      dy: manualOffset.dy + autoOffset.dy,
    };
  };
  const layoutReferenceOffsetFor = (nodeId) =>
    combinedNodeOffsetFor(nodeId, {
      includeManual: false,
    });
  const learnedEditorOffsetForNode = (nodeId) => {
    const override = snapshot.learnedEditorNodeOverrides?.[nodeId] || {};
    return {
      dx: safeNumber(override.dx, 0),
      dy: safeNumber(override.dy, 0),
    };
  };
  const balancedLayoutOffsetForNode = (nodeId) => {
    const automaticOffset = layoutReferenceOffsetFor(nodeId);
    const learnedOffset = learnedEditorOffsetForNode(nodeId);
    return {
      dx: automaticOffset.dx + learnedOffset.dx,
      dy: automaticOffset.dy + learnedOffset.dy,
    };
  };
  const renderRevenueLabelMarkup = () => {
    const revenueShift = combinedNodeOffsetFor("revenue");
    const lines = [
      { text: localizeChartPhrase("Revenue"), size: revenueLabelTitleSize, weight: 700, color: revenueTextColor, strokeWidth: 10, gapAfter: 12 },
      {
        text: formatBillions(revenueBn),
        size: revenueLabelValueSize,
        weight: 700,
        color: revenueTextColor,
        strokeWidth: 10,
        gapAfter:
          (showQoq && snapshot.revenueQoqPct !== null && snapshot.revenueQoqPct !== undefined) ||
          (snapshot.revenueYoyPct !== null && snapshot.revenueYoyPct !== undefined)
            ? 12
            : 0,
      },
    ];
    if (showQoq && snapshot.revenueQoqPct !== null && snapshot.revenueQoqPct !== undefined) {
      lines.push({
        text: formatGrowthMetric(snapshot.revenueQoqPct, "qoq"),
        size: revenueLabelQoqSize,
        weight: 500,
        color: muted,
        strokeWidth: 7,
        gapAfter: snapshot.revenueYoyPct !== null && snapshot.revenueYoyPct !== undefined ? 6 : 0,
      });
    }
    if (snapshot.revenueYoyPct !== null && snapshot.revenueYoyPct !== undefined) {
      lines.push({
        text: formatGrowthMetric(snapshot.revenueYoyPct, "yoy"),
        size: revenueLabelNoteSize,
        weight: 500,
        color: muted,
        strokeWidth: 7,
        gapAfter: 0,
      });
    }
    const blockHeight = lines.reduce((sum, line, index) => sum + line.size + (index < lines.length - 1 ? line.gapAfter : 0), 0);
    let cursor = revenueLabelCenterY - blockHeight / 2;
    return lines
      .map((line, index) => {
        cursor += line.size;
        const markup = `<text x="${revenueLabelCenterX + revenueShift.dx}" y="${cursor + revenueShift.dy}" text-anchor="middle" font-size="${line.size}" font-weight="${line.weight}" fill="${line.color}" opacity="0.98" paint-order="stroke fill" stroke="${background}" stroke-width="${line.strokeWidth}" stroke-linejoin="round">${escapeHtml(line.text)}</text>`;
        if (index < lines.length - 1) cursor += line.gapAfter;
        return markup;
      })
      .join("");
  };
  const opexSummaryCenterX = opX + nodeWidth / 2;
  const opexSummaryGapY = safeNumber(
    snapshot.layout?.opexSummaryGapY,
    36 + Math.max(operatingExpenseLabelLines.length - 1, 0) * 10 + (opexItems.length >= 3 ? 8 : 0)
  );
  const opexSummaryTopY = resolveExpenseSummaryBaselineY(opexBottom, {
    visualGapY: opexSummaryGapY,
  });
  const opexSummaryTitleLineHeight = expenseSummaryLayout.titleSize + 1;
  const opexSummaryTitleHeight = operatingExpenseLabelLines.length * opexSummaryTitleLineHeight;
  const opexSummaryValueY = opexSummaryTopY + (operatingExpenseLabelLines.length - 1) * opexSummaryTitleLineHeight + expenseSummaryLayout.valueOffset;
  const opexSummaryRatioY = opexSummaryTopY + (operatingExpenseLabelLines.length - 1) * opexSummaryTitleLineHeight + expenseSummaryLayout.subOffset;
  const opexSummaryValueOffsetY = opexSummaryValueY - opexSummaryTopY;
  const opexSummaryRatioOffsetY = opexSummaryRatioY - opexSummaryTopY;
  let opexSummaryAutoLiftY = 0;
  const opexSummaryVisibleTopOffsetY = -expenseSummaryLayout.titleSize * safeNumber(snapshot.layout?.opexSummaryVisibleTopFactor, 0.933);
  const opexSummaryVisibleBottomOffsetY =
    (revenueBn > 0
      ? opexSummaryRatioOffsetY + expenseSummaryLayout.subSize * 0.42
      : opexSummaryValueOffsetY + expenseSummaryLayout.valueSize * 0.42);
  const resolveCostSummaryVisibleTopGapY = () =>
    resolveExpenseSummaryBaselineY(costBottom, {
      visualGapY: safeNumber(snapshot.layout?.costSummaryGapY, 28),
    }) +
    opexSummaryVisibleTopOffsetY -
    costBottom;
  const resolveOpexSummaryTargetTopGapY = () =>
    snapshot.layout?.opexSummaryTargetTopGapY !== null && snapshot.layout?.opexSummaryTargetTopGapY !== undefined
      ? scaleY(safeNumber(snapshot.layout?.opexSummaryTargetTopGapY))
      : resolveCostSummaryVisibleTopGapY() + scaleY(safeNumber(snapshot.layout?.opexSummaryTargetTopGapAdjustY, 0));
  const resolveOpexSummaryTitleBaselineY = (
    shift = combinedNodeOffsetFor("operating-expenses"),
    summaryLiftY = opexSummaryAutoLiftY
  ) =>
    opexBottom + shift.dy + resolveOpexSummaryTargetTopGapY() - opexSummaryVisibleTopOffsetY - summaryLiftY;
  const resolveOpexSummaryMetrics = (shift = combinedNodeOffsetFor("operating-expenses"), summaryLiftY = opexSummaryAutoLiftY) => {
    const baselineTopY = resolveOpexSummaryTitleBaselineY(shift, summaryLiftY);
    return {
      centerX: opexSummaryCenterX + shift.dx,
      top: baselineTopY + opexSummaryVisibleTopOffsetY,
      bottom: baselineTopY + opexSummaryVisibleBottomOffsetY,
      titleY: baselineTopY,
      valueY: baselineTopY + opexSummaryValueOffsetY,
      ratioY: baselineTopY + opexSummaryRatioOffsetY,
    };
  };
  const resolveOpexSummaryObstacleRect = (
    shift = combinedNodeOffsetFor("operating-expenses"),
    summaryLiftY = opexSummaryAutoLiftY,
    options = {}
  ) => {
    const summaryMetrics = resolveOpexSummaryMetrics(shift, summaryLiftY);
    const obstaclePadX = scaleY(safeNumber(options.padX, 10));
    const obstaclePadY = scaleY(safeNumber(options.padY, 8));
    const obstacleWidth = Math.max(
      approximateTextBlockWidth(operatingExpenseLabelLines, expenseSummaryLayout.titleSize),
      approximateTextWidth(formatBillionsByMode(operatingExpensesBn, "negative-parentheses"), expenseSummaryLayout.valueSize),
      revenueBn > 0 ? approximateTextWidth(`${formatPct((operatingExpensesBn / revenueBn) * 100)} ${ofRevenueLabel()}`, expenseSummaryLayout.subSize) : 0,
      1
    );
    return {
      metrics: summaryMetrics,
      left: summaryMetrics.centerX - obstacleWidth / 2 - obstaclePadX,
      right: summaryMetrics.centerX + obstacleWidth / 2 + obstaclePadX,
      top: summaryMetrics.top - obstaclePadY,
      bottom: summaryMetrics.bottom + obstaclePadY,
    };
  };
  const alignOpexSummaryToNode = () => {
    opexSummaryAutoLiftY = 0;
  };
  const renderOpexSummaryMarkup = () => {
    const summaryMetrics = resolveOpexSummaryMetrics();
    return `<g data-layout-label-id="operating-expenses-summary">
      ${svgTextBlock(summaryMetrics.centerX, summaryMetrics.titleY, operatingExpenseLabelLines, {
        fill: redText,
        fontSize: expenseSummaryLayout.titleSize,
        weight: 700,
        anchor: "middle",
        lineHeight: opexSummaryTitleLineHeight,
        haloColor: background,
        haloWidth: expenseSummaryLayout.titleStroke,
      })}
      <text x="${summaryMetrics.centerX}" y="${summaryMetrics.valueY}" text-anchor="middle" font-size="${expenseSummaryLayout.valueSize}" font-weight="700" fill="${redText}" paint-order="stroke fill" stroke="${background}" stroke-width="${expenseSummaryLayout.valueStroke}" stroke-linejoin="round">${escapeHtml(formatBillionsByMode(operatingExpensesBn, "negative-parentheses"))}</text>
      ${revenueBn > 0 ? `<text x="${summaryMetrics.centerX}" y="${summaryMetrics.ratioY}" text-anchor="middle" font-size="${expenseSummaryLayout.subSize}" fill="${muted}" paint-order="stroke fill" stroke="${background}" stroke-width="${expenseSummaryLayout.subStroke}" stroke-linejoin="round">${escapeHtml(formatPct((operatingExpensesBn / revenueBn) * 100))} ${ofRevenueLabel()}</text>` : ""}
      </g>
    `;
  };
  const shiftOpexGroupDownForSummaryClearance = () => {
    if (!opexBoxes.length) return;
    const opexSummaryObstacle = resolveOpexSummaryObstacleRect(layoutReferenceOffsetFor("operating-expenses"), opexSummaryAutoLiftY, {
      padX: safeNumber(snapshot.layout?.opexSummaryOpexObstaclePadX, 10),
      padY: safeNumber(snapshot.layout?.opexSummaryOpexObstaclePadY, 8),
    });
    const sampleXsAcrossRange = (left, right, count = 7) => {
      if (!(right > left)) return [left];
      return Array.from({ length: count }, (_value, index) => left + ((right - left) * index) / Math.max(count - 1, 1));
    };
    const computeOpexEnvelopeDeficit = (index) => {
      const box = opexBoxes[index];
      const sourceSlice = opexSourceSlices[index] || opexSlices[index];
      if (!box || !sourceSlice) return 0;
      const sourceShift = layoutReferenceOffsetFor("operating-expenses");
      const targetShift = layoutReferenceOffsetFor(`opex-${index}`);
      const sourceCoverInset = Math.max(
        safeNumber(standardTerminalBranchOptions.sourceCoverInsetX, safeNumber(snapshot.layout?.branchSourceCoverInsetX, 1.5)),
        0
      );
      const mergedBranchOptions = {
        ...mergeOutflowRibbonOptions(standardTerminalBranchOptions),
        endCapWidth: 0,
        targetCoverInsetX: safeNumber(
          standardTerminalBranchOptions.targetCoverInsetX,
          safeNumber(snapshot.layout?.branchTargetCoverInsetX, 14)
        ),
      };
      const bridge = constantThicknessBridge(sourceSlice, box.center, 14, opexTop, opexBottom);
      const targetTop = bridge.targetTop + targetShift.dy;
      const targetHeight = bridge.targetHeight;
      const branchOptions = resolveAdaptiveNegativeTerminalBranchOptions(
        standardTerminalBranchOptions,
        bridge.sourceTop + sourceShift.dy,
        bridge.sourceBottom + sourceShift.dy,
        targetTop,
        targetHeight,
        {
          index,
          count: Math.max(opexBoxes.filter(Boolean).length, 1),
          laneBias: 0.04,
        }
      );
      const sourceX = opX + nodeWidth + sourceShift.dx - sourceCoverInset;
      const targetX = rightTerminalNodeX + mergedBranchOptions.targetCoverInsetX + targetShift.dx;
      const overlapLeft = Math.max(opexSummaryObstacle.left, sourceX + scaleY(4));
      const overlapRight = Math.min(opexSummaryObstacle.right, targetX - scaleY(4));
      if (!(overlapRight > overlapLeft)) return 0;
      const ribbonClearanceY = scaleY(safeNumber(snapshot.layout?.opexSummaryToRibbonGapY, 14));
      return sampleXsAcrossRange(overlapLeft, overlapRight).reduce((maxDeficit, sampleX) => {
        const envelope = flowEnvelopeAtX(
          sampleX,
          sourceX,
          bridge.sourceTop + sourceShift.dy,
          bridge.sourceBottom + sourceShift.dy,
          targetX,
          targetTop,
          targetTop + targetHeight,
          branchOptions
        );
        if (!envelope) return maxDeficit;
        return Math.max(maxDeficit, opexSummaryObstacle.bottom + ribbonClearanceY - envelope.top);
      }, 0);
    };
    const summaryClearanceY = scaleY(
      safeNumber(snapshot.layout?.opexSummaryToFirstOpexGapY, opexBoxes.length >= 2 ? 52 : 44)
    );
    const desiredFirstOpexTopY = opexSummaryObstacle.metrics.bottom + summaryClearanceY;
    const firstOpexTopY = Math.min(...opexBoxes.filter(Boolean).map((box) => safeNumber(box.top, Infinity)));
    const topDeficitY = desiredFirstOpexTopY - firstOpexTopY;
    const ribbonDeficitY = opexBoxes.reduce(
      (maxDeficit, _box, index) => Math.max(maxDeficit, computeOpexEnvelopeDeficit(index)),
      0
    );
    let requiredShiftY = Math.max(topDeficitY, ribbonDeficitY);
    if (!(requiredShiftY > 0.5)) return;
    const currentOpexBottomY = Math.max(...opexBoxes.filter(Boolean).map((box) => safeNumber(box.bottom, -Infinity)));
    if (costBreakdownSharesOpexColumn && costBreakdownBoxes.length) {
      const firstCostBreakdownTopY = Math.min(...costBreakdownBoxes.filter(Boolean).map((box) => safeNumber(box.top, Infinity)));
      const minOpexToCostGapY = scaleY(safeNumber(snapshot.layout?.opexToCostBreakdownMinGapY, 74));
      const availableOpexToCostGapY = firstCostBreakdownTopY - currentOpexBottomY;
      const nextGapAfterShiftY = availableOpexToCostGapY - requiredShiftY;
      if (nextGapAfterShiftY < minOpexToCostGapY) {
        const costBreakdownFollowShiftY = minOpexToCostGapY - nextGapAfterShiftY;
        if (costBreakdownFollowShiftY > 0.5) {
          shiftCostBreakdownGroupDown(costBreakdownFollowShiftY + scaleY(2));
          maintainCostBreakdownNodeGap();
        }
      }
    }
    const opexShiftHeadroomY = maxActualBoxGroupShiftDown(opexBoxes, opexMaxY);
    const appliedShiftY = Math.min(Math.max(requiredShiftY, 0), opexShiftHeadroomY);
    if (!(appliedShiftY > 0.5)) return;
    shiftBoxSetBy(opexBoxes, appliedShiftY);
  };
  const resolveSourceMetricBaselines = (...args) => ReplicaAnnotations.resolveSourceMetricBaselines({ scaleY, sourceSlices }, ...args);
  const renderSourceMetricBlock = (...args) => ReplicaAnnotations.renderSourceMetricBlock({ background, muted, showQoq }, ...args);
  const sourceTemplatePreset = (...args) => ReplicaAnnotations.sourceTemplatePreset({  }, ...args);
  const renderTemplateSourceAnnotation = (...args) => ReplicaAnnotations.renderTemplateSourceAnnotation({ background, compactSources, dark, leftX, muted, scaleY, showQoq, sourceLabelX, sourceTemplatePreset }, ...args);
  const renderLeftDetailLabel = (...args) => ReplicaAnnotations.renderLeftDetailLabel({ compactSources, dark, detailSourceFlowPath, detailSourceLabelX, detailSourceMetricX, editableNodeFrame, editorOffsetForNode, leftDetailWidth, leftDetailX, leftX, renderEditableNodeRect, renderTemplateSourceAnnotation, snapshot, sourceSlices }, ...args);
  const renderLeftLabel = (...args) => ReplicaAnnotations.renderLeftLabel({ compactSources, dark, editorOffsetForNode, leftX, renderTemplateSourceAnnotation, snapshot, sourceSlices, sourceSummaryLabelGapX, sourceTemplateLabelX, sourceTemplateMetricX, usesPreDetailRevenueLayout }, ...args);
  const renderTreeLabelBlock = (...args) => ReplicaAnnotations.renderTreeLabelBlock({ background, muted }, ...args);
  function resolveRightBranchLabelSpec(...args) { return ReplicaAnnotations.resolveRightBranchLabelSpec({ rightBranchLabelGapX, rightLabelPaddingRight, snapshot, width }, ...args); }
  const sampleXsAcrossRect = (...args) => ReplicaAnnotations.sampleXsAcrossRect({  }, ...args);
  const resolveRightBranchLabelCenterY = (...args) => ReplicaAnnotations.resolveRightBranchLabelCenterY({ sampleXsAcrossRect, scaleY }, ...args);
  const renderRightBranchLabel = (...args) => ReplicaAnnotations.renderRightBranchLabel({ renderTreeLabelBlock, resolveRightBranchLabelCenterY, resolveRightBranchLabelSpec }, ...args);
  const renderRightSummaryLabel = (...args) => ReplicaAnnotations.renderRightSummaryLabel({ background }, ...args);
  const rightSummaryObstacleRect = (...args) => ReplicaAnnotations.rightSummaryObstacleRect({ scaleY }, ...args);
  const renderTerminalCapRibbon = ({
    sourceX,
    sourceTop,
    sourceBottom,
    capX,
    capWidth,
    targetTop,
    targetHeight,
    flowColor,
    capColor,
      branchOptions = {},
      opacity = 0.97,
  }) => {
    const sourceCoverInset = Math.max(safeNumber(branchOptions.sourceCoverInsetX, safeNumber(snapshot.layout?.branchSourceCoverInsetX, 1.5)), 0);
    const mergedBranchOptions = {
      ...mergeOutflowRibbonOptions(branchOptions),
      endCapWidth: 0,
      targetCoverInsetX: safeNumber(branchOptions.targetCoverInsetX, safeNumber(snapshot.layout?.branchTargetCoverInsetX, 14)),
    };
    let html = `<path d="${outboundFlowPath(
      sourceX - sourceCoverInset,
      sourceTop,
      sourceBottom,
      capX,
      targetTop,
      targetTop + targetHeight,
      mergedBranchOptions
    )}" fill="${flowColor}" opacity="${opacity}"></path>`;
    if (capColor) {
      html += `<rect x="${capX.toFixed(1)}" y="${targetTop.toFixed(1)}" width="${capWidth.toFixed(1)}" height="${targetHeight.toFixed(1)}" fill="${capColor}"></rect>`;
    }
    return html;
  };
  const mirrorFlowBoundaryOptions = (options = {}) => ({
    ...options,
    sourceHoldFactor: safeNumber(options.targetHoldFactor, options.sourceHoldFactor),
    minSourceHoldLength: safeNumber(options.minTargetHoldLength, options.minSourceHoldLength),
    maxSourceHoldLength: safeNumber(options.maxTargetHoldLength, options.maxSourceHoldLength),
    sourceHoldLength:
      options.targetHoldLength !== null && options.targetHoldLength !== undefined
        ? safeNumber(options.targetHoldLength)
        : undefined,
    targetHoldFactor: safeNumber(options.sourceHoldFactor, options.targetHoldFactor),
    minTargetHoldLength: safeNumber(options.minSourceHoldLength, options.minTargetHoldLength),
    maxTargetHoldLength: safeNumber(options.maxSourceHoldLength, options.maxTargetHoldLength),
    targetHoldLength:
      options.sourceHoldLength !== null && options.sourceHoldLength !== undefined
        ? safeNumber(options.sourceHoldLength)
        : undefined,
    sourceHoldDeltaReduction: safeNumber(options.targetHoldDeltaReduction, options.sourceHoldDeltaReduction),
    targetHoldDeltaReduction: safeNumber(options.sourceHoldDeltaReduction, options.targetHoldDeltaReduction),
    minAdaptiveSourceHoldLength: safeNumber(options.minAdaptiveTargetHoldLength, options.minAdaptiveSourceHoldLength),
    minAdaptiveTargetHoldLength: safeNumber(options.minAdaptiveSourceHoldLength, options.minAdaptiveTargetHoldLength),
    startCurveFactor: safeNumber(options.endCurveFactor, options.startCurveFactor),
    endCurveFactor: safeNumber(options.startCurveFactor, options.endCurveFactor),
    minStartCurveFactor: safeNumber(options.minEndCurveFactor, options.minStartCurveFactor),
    maxStartCurveFactor: safeNumber(options.maxEndCurveFactor, options.maxStartCurveFactor),
    minEndCurveFactor: safeNumber(options.minStartCurveFactor, options.minEndCurveFactor),
    maxEndCurveFactor: safeNumber(options.maxStartCurveFactor, options.maxEndCurveFactor),
  });
  const buildFlowBoundarySegment = (startX, startY, endX, endY, options = {}) => {
    const geometry = resolveFlowCurveGeometry(startX, startY, startY, endX, endY, endY, options);
    if (Math.abs(geometry.targetJoinX - geometry.sourceJoinX) <= 0.5) {
      return `L ${endX} ${endY}`;
    }
    return [
      `L ${geometry.sourceJoinX} ${startY}`,
      smoothBoundaryCurve(geometry.sourceJoinX, geometry.targetJoinX, startY, endY, {
        startCurve: geometry.topStartCurve,
        endCurve: geometry.topEndCurve,
      }),
      `L ${endX} ${endY}`,
    ].join(" ");
  };
  const selectedEditorNodeId = String(snapshot.editorSelectedNodeId || "");
  const setAutoLayoutNodeOffset = (nodeId, nextOffset = {}) => {
    if (!nodeId) return;
    const previous = autoLayoutOffsetForNode(nodeId);
    const resolvedOffset = {
      dx: safeNumber(nextOffset.dx, previous.dx),
      dy: safeNumber(nextOffset.dy, previous.dy),
    };
    if (Math.abs(resolvedOffset.dx) <= 0.01 && Math.abs(resolvedOffset.dy) <= 0.01) {
      delete autoLayoutNodeOffsets[nodeId];
      return;
    }
    autoLayoutNodeOffsets[nodeId] = resolvedOffset;
  };
  const balanceHierarchicalRevenueDetailFans = () => {
    if (
      snapshot.layout?.disableBalancedHierarchicalRevenueFans === true ||
      !prototypeFlags.hierarchicalDetails ||
      !leftDetailRenderSlices.length
    ) {
      return;
    }

    const detailGroupsByTarget = new Map();
    leftDetailRenderSlices.forEach((slice, index) => {
      if (!slice?.targetSlice) return;
      const entries = detailGroupsByTarget.get(slice.targetSlice) || [];
      entries.push({ index, slice });
      detailGroupsByTarget.set(slice.targetSlice, entries);
    });

    // When several published detail rows feed more than one parent segment,
    // balancing each parent independently produces two disconnected clusters.
    // The later order guard then has no choice but to keep pushing the lower
    // cluster down. Lay out the entire published sequence as one fan first so
    // it keeps a deliberate top-to-bottom rhythm while remaining non-crossing.
    const denseFanThreshold = Math.max(
      Math.round(safeNumber(snapshot.layout?.hierarchicalRevenueGlobalDenseDetailThreshold, 5)),
      4
    );
    const orderedTargetSlices = [...detailGroupsByTarget.keys()].sort(
      (left, right) => sourceSlices.indexOf(left) - sourceSlices.indexOf(right)
    );
    const hasLearnedDetailPlacement = leftDetailRenderSlices.some((_slice, index) => {
      const learnedOffset = learnedEditorOffsetForNode(`left-detail-${index}`);
      return Math.abs(learnedOffset.dx) > 0.01 || Math.abs(learnedOffset.dy) > 0.01;
    });
    const usesGlobalDenseFan =
      leftDetailRenderSlices.length >= denseFanThreshold &&
      orderedTargetSlices.length >= 2 &&
      !hasLearnedDetailPlacement;

    if (usesGlobalDenseFan) {
      const firstTargetSlice = orderedTargetSlices[0];
      const lastTargetSlice = orderedTargetSlices[orderedTargetSlices.length - 1];
      const firstTargetIndex = sourceSlices.indexOf(firstTargetSlice);
      const lastTargetIndex = sourceSlices.indexOf(lastTargetSlice);
      const firstTargetOffset = balancedLayoutOffsetForNode(`source-${firstTargetIndex}`);
      const lastTargetOffset = balancedLayoutOffsetForNode(`source-${lastTargetIndex}`);
      const totalDetailHeight = leftDetailRenderSlices.reduce(
        (sum, slice) => sum + Math.max(safeNumber(slice.height, 0), 0),
        0
      );
      const desiredTopY = clamp(
        firstTargetSlice.top + firstTargetOffset.dy -
          firstTargetSlice.height *
            safeNumber(snapshot.layout?.hierarchicalRevenueGlobalDenseTopSpreadFactor, 0.72),
        leftDetailNodeMinY,
        leftDetailNodeMaxY
      );
      const desiredBottomY = clamp(
        lastTargetSlice.top + lastTargetSlice.height + lastTargetOffset.dy +
          lastTargetSlice.height *
            safeNumber(snapshot.layout?.hierarchicalRevenueGlobalDenseBottomSpreadFactor, 1.45),
        desiredTopY + totalDetailHeight,
        leftDetailNodeMaxY
      );
      const gapCount = Math.max(leftDetailRenderSlices.length - 1, 0);
      const minimumGapY = scaleY(
        safeNumber(snapshot.layout?.hierarchicalRevenueGlobalDenseMinGapY, 64)
      );
      const availableGapBudget = Math.max(
        desiredBottomY - desiredTopY - totalDetailHeight,
        0
      );
      const maximumGapBudget = Math.max(
        leftDetailNodeMaxY - desiredTopY - totalDetailHeight,
        0
      );
      const gapBudget = Math.min(
        Math.max(availableGapBudget, minimumGapY * gapCount),
        maximumGapBudget
      );
      const configuredGapProfile = Array.isArray(snapshot.layout?.hierarchicalRevenueGlobalDenseGapProfile)
        ? snapshot.layout.hierarchicalRevenueGlobalDenseGapProfile
        : [1.49, 0.78, 0.95, 0.96, 1.13];
      const gapProfile = configuredGapProfile
        .map((value) => Math.max(safeNumber(value, 1), 0.1));
      const sampleGapWeight = (positionNorm) => {
        if (gapProfile.length < 2) return gapProfile[0] || 1;
        const profilePosition = clamp(positionNorm, 0, 1) * (gapProfile.length - 1);
        const leftIndex = Math.floor(profilePosition);
        const rightIndex = Math.min(leftIndex + 1, gapProfile.length - 1);
        const mix = profilePosition - leftIndex;
        return gapProfile[leftIndex] * (1 - mix) + gapProfile[rightIndex] * mix;
      };
      const gapWeights = Array.from({ length: gapCount }, (_value, index) =>
        sampleGapWeight(gapCount <= 1 ? 0 : index / (gapCount - 1))
      );
      const gapWeightTotal = gapWeights.reduce((sum, value) => sum + value, 0) || 1;
      let detailCursorY = desiredTopY;
      leftDetailRenderSlices.forEach((slice, index) => {
        const nodeId = `left-detail-${index}`;
        const automaticOffset = autoLayoutOffsetForNode(nodeId);
        const currentRenderedTopY = slice.top + balancedLayoutOffsetForNode(nodeId).dy;
        setAutoLayoutNodeOffset(nodeId, {
          dy: automaticOffset.dy + detailCursorY - currentRenderedTopY,
        });
        detailCursorY += slice.height;
        if (index < gapWeights.length) {
          detailCursorY += gapBudget * (gapWeights[index] / gapWeightTotal);
        }
      });
      return;
    }

    detailGroupsByTarget.forEach((entries, targetSlice) => {
      const targetSourceIndex = sourceSlices.indexOf(targetSlice);
      if (targetSourceIndex < 0 || !entries.length) return;

      const orderedEntries = [...entries].sort(
        (left, right) =>
          safeNumber(left.slice.groupIndex, left.index) -
          safeNumber(right.slice.groupIndex, right.index)
      );
      const detailCount = orderedEntries.length;
      const configuredMaxGapY = safeNumber(
        snapshot.layout?.balancedHierarchicalRevenueMaxGapY,
        detailCount >= 5 ? 72 : detailCount === 4 ? 96 : detailCount === 3 ? 120 : Infinity
      );
      const maxGapY = Number.isFinite(configuredMaxGapY)
        ? scaleY(Math.max(configuredMaxGapY, 0))
        : Infinity;
      const minGapY = scaleY(
        safeNumber(
          snapshot.layout?.balancedHierarchicalRevenueMinGapY,
          detailCount >= 5 ? 70 : detailCount === 4 ? 78 : detailCount === 3 ? 90 : 0
        )
      );
      const denseDetailThreshold = Math.max(
        Math.round(safeNumber(snapshot.layout?.hierarchicalRevenueDenseDetailThreshold, 5)),
        3
      );
      const usesDenseDetailLift = detailCount >= denseDetailThreshold;
      const groupedDetailHeight = orderedEntries.reduce(
        (sum, entry) => sum + Math.max(safeNumber(entry.slice.height, 0), 0),
        0
      );
      const dominantDetailIndex = orderedEntries.reduce((bestIndex, entry, index) => {
        const bestHeight = Math.max(safeNumber(orderedEntries[bestIndex]?.slice?.height, 0), 0);
        return Math.max(safeNumber(entry.slice.height, 0), 0) > bestHeight ? index : bestIndex;
      }, 0);
      const dominantDetailShare =
        groupedDetailHeight > 0
          ? Math.max(safeNumber(orderedEntries[dominantDetailIndex]?.slice?.height, 0), 0) / groupedDetailHeight
          : 0;
      const outerDominanceMaxShare = safeNumber(
        snapshot.layout?.hierarchicalRevenueOuterDominanceMaxShare,
        0.985
      );
      const outerDominantDirection =
        !usesDenseDetailLift && detailCount >= 2 && dominantDetailShare <= outerDominanceMaxShare && dominantDetailIndex === 0
          ? -1
          : !usesDenseDetailLift &&
              detailCount >= 2 &&
              dominantDetailShare <= outerDominanceMaxShare &&
              dominantDetailIndex === detailCount - 1
            ? 1
            : 0;
      const outerDominanceStrength = outerDominantDirection
        ? clamp(
            (dominantDetailShare - safeNumber(snapshot.layout?.hierarchicalRevenueOuterDominanceThreshold, 0.62)) /
              Math.max(safeNumber(snapshot.layout?.hierarchicalRevenueOuterDominanceActivationSpan, 0.08), 0.01),
            0,
            1
          )
        : 0;
      const outerDominantFanAmplitudeY = outerDominanceStrength > 0
        ? Math.min(
            scaleY(safeNumber(snapshot.layout?.hierarchicalRevenueOuterDominantMaxSpreadY, 78)),
            Math.max(
              scaleY(safeNumber(snapshot.layout?.hierarchicalRevenueOuterDominantMinSpreadY, 36)),
              targetSlice.height * safeNumber(snapshot.layout?.hierarchicalRevenueOuterDominantHeightFactor, 0.23)
            )
          ) * outerDominanceStrength
        : 0;
      const outerDominantFanExponent = Math.max(
        safeNumber(snapshot.layout?.hierarchicalRevenueOuterDominantSpreadExponent, 1.2),
        0.25
      );
      const currentFrames = orderedEntries.map(({ index, slice }) => {
        const nodeId = `left-detail-${index}`;
        const offset = balancedLayoutOffsetForNode(nodeId);
        return {
          index,
          nodeId,
          slice,
          autoOffset: autoLayoutOffsetForNode(nodeId),
          top: slice.top + offset.dy,
          height: slice.height,
        };
      });
      const balancedFrames = currentFrames.map((frame) => ({ ...frame }));
      if (usesDenseDetailLift) {
        const liftProfile = Array.isArray(snapshot.layout?.hierarchicalRevenueDenseLiftProfile)
          ? snapshot.layout.hierarchicalRevenueDenseLiftProfile
          : [0, 0.0625, 0.34375, 0.65625, 0.8125, 1];
        const normalizedLiftProfile = liftProfile
          .map((value) => clamp(safeNumber(value, 0), 0, 1))
          .sort((left, right) => left - right);
        const denseLiftStartY = safeNumber(
          snapshot.layout?.hierarchicalRevenueDenseLiftStartY,
          64
        );
        const denseLiftEndY = Math.max(
          safeNumber(snapshot.layout?.hierarchicalRevenueDenseLiftEndY, 192),
          denseLiftStartY
        );
        const sampleLiftProfile = (positionNorm) => {
          if (normalizedLiftProfile.length < 2) return clamp(positionNorm, 0, 1);
          const profilePosition = clamp(positionNorm, 0, 1) * (normalizedLiftProfile.length - 1);
          const leftIndex = Math.floor(profilePosition);
          const rightIndex = Math.min(leftIndex + 1, normalizedLiftProfile.length - 1);
          const mix = profilePosition - leftIndex;
          return normalizedLiftProfile[leftIndex] * (1 - mix) + normalizedLiftProfile[rightIndex] * mix;
        };
        balancedFrames.forEach((frame, index) => {
          const positionNorm = detailCount <= 1 ? 0 : index / (detailCount - 1);
          const liftWeight = sampleLiftProfile(positionNorm);
          const liftY = scaleY(
            denseLiftStartY + (denseLiftEndY - denseLiftStartY) * liftWeight
          );
          frame.top -= liftY;
        });
      } else {
        for (let index = 1; index < balancedFrames.length; index += 1) {
          const previousCurrent = currentFrames[index - 1];
          const current = currentFrames[index];
          const previousBalanced = balancedFrames[index - 1];
          const currentGapY = current.top - (previousCurrent.top + previousCurrent.height);
          const balancedGapY = clamp(currentGapY, minGapY, maxGapY);
          balancedFrames[index].top = previousBalanced.top + previousBalanced.height + balancedGapY;
        }
      }

      const totalFlowHeight = balancedFrames.reduce((sum, frame) => sum + frame.height, 0);
      if (!(totalFlowHeight > 0)) return;
      const detailFlowCenterY =
        balancedFrames.reduce(
          (sum, frame) => sum + (frame.top + frame.height / 2) * frame.height,
          0
        ) / totalFlowHeight;
      const targetOffset = balancedLayoutOffsetForNode(`source-${targetSourceIndex}`);
      const targetFlowCenterY = targetSlice.center + targetOffset.dy;
      const balanceStrength = clamp(
        safeNumber(snapshot.layout?.balancedHierarchicalRevenueStrength, 1),
        0,
        1
      );
      let groupShiftY = usesDenseDetailLift
        ? 0
        : (targetFlowCenterY - detailFlowCenterY) * balanceStrength;

      // A centered detail fan can still form a visible corner when the parent
      // immediately continues toward a higher or lower revenue band. Extend
      // that downstream direction through the parent so the incoming and
      // outgoing ribbons read as one continuous trajectory.
      if (!usesDenseDetailLift && detailCount >= 2 && outerDominanceStrength <= 0) {
        const revenueOffset = balancedLayoutOffsetForNode("revenue");
        const revenueBandCenterY =
          (safeNumber(targetSlice.revenueTop, targetSlice.center) +
            safeNumber(targetSlice.revenueBottom, targetSlice.center)) /
            2 +
          revenueOffset.dy;
        const downstreamDeltaY = revenueBandCenterY - targetFlowCenterY;
        const targetNodeX = safeNumber(targetSlice.nodeX, leftX) + targetOffset.dx;
        const detailExitX = leftDetailX + leftDetailWidth;
        const targetExitX = targetNodeX + sourceNodeWidth;
        const revenueEntryX = revenueX + revenueOffset.dx;
        const incomingRunX = Math.max(targetNodeX - detailExitX, 1);
        const outgoingRunX = Math.max(revenueEntryX - targetExitX, 1);
        const continuityStrength = clamp(
          safeNumber(snapshot.layout?.hierarchicalRevenueFlowContinuityStrength, 0.46),
          0,
          1
        );
        const continuityMaxShiftY = Math.min(
          scaleY(safeNumber(snapshot.layout?.hierarchicalRevenueFlowContinuityMaxShiftY, 84)),
          targetSlice.height * safeNumber(snapshot.layout?.hierarchicalRevenueFlowContinuityHeightFactor, 0.3)
        );
        const continuityShiftY = clamp(
          -downstreamDeltaY * (incomingRunX / outgoingRunX) * continuityStrength,
          -continuityMaxShiftY,
          continuityMaxShiftY
        );
        groupShiftY += continuityShiftY;
      }

      const outerDominantOffsetsY = balancedFrames.map((_frame, index) => {
        if (!(outerDominantFanAmplitudeY > 0) || detailCount <= 1) return 0;
        const positionNorm = index / (detailCount - 1);
        const edgeWeight = outerDominantDirection < 0
          ? Math.pow(1 - positionNorm, outerDominantFanExponent)
          : Math.pow(positionNorm, outerDominantFanExponent);
        return outerDominantDirection * outerDominantFanAmplitudeY * edgeWeight;
      });

      const groupTopY = Math.min(...balancedFrames.map((frame, index) => frame.top + outerDominantOffsetsY[index]));
      const groupBottomY = Math.max(
        ...balancedFrames.map((frame, index) => frame.top + outerDominantOffsetsY[index] + frame.height)
      );
      const topLimitY = scaleY(
        safeNumber(snapshot.layout?.balancedHierarchicalRevenueTopLimitY, 118)
      );
      const bottomLimitY = Math.min(
        height - scaleY(safeNumber(snapshot.layout?.balancedHierarchicalRevenueBottomClearanceY, 72)),
        scaleY(safeNumber(snapshot.layout?.balancedHierarchicalRevenueBottomLimitY, 1160))
      );
      groupShiftY = clamp(
        groupShiftY,
        Math.min(topLimitY - groupTopY, 0),
        Math.max(bottomLimitY - groupBottomY, 0)
      );

      balancedFrames.forEach((frame, index) => {
        const requestedRenderedTopY = frame.top + groupShiftY + outerDominantOffsetsY[index];
        const currentRenderedTopY = frame.slice.top + balancedLayoutOffsetForNode(frame.nodeId).dy;
        setAutoLayoutNodeOffset(frame.nodeId, {
          dy: frame.autoOffset.dy + requestedRenderedTopY - currentRenderedTopY,
        });
      });
    });
  };
  balanceHierarchicalRevenueDetailFans();
  if (snapshot.layout?.disableCompactOuterBranches !== true) {
    sourceSlices.forEach((slice, index) => {
      if (!index || slice.height > revenueHeight * 0.3 ||
          snapshot.layout?.sourceNodeOffsets?.[index] != null) return;
      const id = `source-${index}`, previousId = `source-${index - 1}`;
      const top = slice.top + balancedLayoutOffsetForNode(id).dy;
      const previousBottom = sourceSlices[index - 1].bottom + balancedLayoutOffsetForNode(previousId).dy;
      const runway = revenueX - (safeNumber(slice.nodeX, leftX) + sourceNodeWidth);
      const metricClearance = sourceMetricRequirements[index] + sourceNodeGap;
      const lift = Math.min(resolveOuterBranchLift(top - previousBottom, runway),
        Math.max(top - previousBottom - metricClearance, 0));
      if (lift > 0) setAutoLayoutNodeOffset(id, { dy: autoLayoutOffsetForNode(id).dy - lift });
    });
  }
  const enforceOrderedRevenueRibbonSources = () => {
    if (snapshot.layout?.disableRevenueRibbonOrderGuard === true) return;
    const packSlices = (slices, nodeIdForIndex, minTop, maxBottom, minimumGapY, annotationInsets = []) => {
      if (slices.length < 2) return;
      const entries = slices.map((slice, index) => {
          const nodeId = nodeIdForIndex(index);
          const offset = balancedLayoutOffsetForNode(nodeId);
          const inset = annotationInsets[index] || { above: 0, below: 0 };
          return {
            top: slice.top + offset.dy - inset.above,
            height: slice.height + inset.above + inset.below,
          };
        });
      const packingTop = minTop - Math.max(0, ...annotationInsets.map(inset => inset.above));
      const requiredSpan = entries.reduce((sum, entry) => sum + entry.height, 0) + (entries.length - 1) * minimumGapY;
      const reservesAnnotations = annotationInsets.some(inset => inset.above > 0 || inset.below > 0);
      const packingBottom = Math.max(maxBottom + Math.max(0, ...annotationInsets.map(inset => inset.below)),
        reservesAnnotations ? packingTop + requiredSpan : maxBottom);
      const packed = resolveOrderedVerticalBoxes(
        entries,
        packingTop,
        packingBottom,
        minimumGapY
      );
      packed.forEach((box, index) => {
        const nodeId = nodeIdForIndex(index);
        const automaticOffset = autoLayoutOffsetForNode(nodeId);
        const currentRenderedTop = slices[index].top + balancedLayoutOffsetForNode(nodeId).dy;
        setAutoLayoutNodeOffset(nodeId, {
          dy: automaticOffset.dy + box.top + (annotationInsets[index]?.above || 0) - currentRenderedTop,
        });
      });
    };

    // Small peer sources need room for the same full-size metrics that the
    // renderer prints, even when their monetary ribbon is only a few pixels.
    const sourceAnnotationInsets = sourceSlices.map(slice => {
      const key = normalizeLabelKey(slice.item.id || slice.item.memberKey || slice.item.name);
      if (!autoStackRegularSourcesBelowDetails || leftDetailTargetKeys.has(key)) return { above: 0, below: 0 };
      const metrics = [safeNumber(snapshot.layout?.sourceTemplateValueSize, 24)];
      if (showQoq && slice.item.qoqPct != null) metrics.push(safeNumber(snapshot.layout?.sourceTemplateQoqSize, 14));
      if (slice.item.yoyPct != null) metrics.push(safeNumber(snapshot.layout?.sourceTemplateYoySize, 14));
      const titleSize = safeNumber(snapshot.layout?.sourceTemplateTitleSize, 28);
      const lineCount = Math.max(...["zh", "en"].map(language => resolveSourceLabelLines(slice.item, {
        compactMode: compactSources || slice.item.compactLabel, fontSize: titleSize,
        maxWidth: language === "zh" ? 166 : 198, language,
      }).length));
      return { above: metrics.reduce((sum, size) => sum + size, 0) + (metrics.length - 1) * 4 + scaleY(20),
        below: Math.max(lineCount * safeNumber(snapshot.layout?.sourceTemplateTitleLineHeight, 31) * 0.6 - slice.height / 2, 0) };
    });
    packSlices(
      sourceSlices,
      (index) => `source-${index}`,
      sourceNodeMinY,
      sourceNodeMaxY,
      scaleY(
        safeNumber(
          snapshot.layout?.sourceRibbonOrderMinGapY,
          sourceSlices.length >= 6 ? 64 : sourceSlices.length >= 5 ? 36 : 4
        )
      ),
      sourceAnnotationInsets
    );
    if (prototypeFlags.hierarchicalDetails && leftDetailRenderSlices.length) {
      packSlices(
        leftDetailRenderSlices,
        (index) => `left-detail-${index}`,
        leftDetailNodeMinY,
        leftDetailNodeMaxY,
        scaleY(safeNumber(snapshot.layout?.hierarchicalRevenueRibbonOrderMinGapY, 64))
      );
    }
  };
  enforceOrderedRevenueRibbonSources();
  const enforceRevenueInflowDirections = offsetFor => {
    if (snapshot.layout?.disableDirectedRevenueInflows === true || sourceSlices.length < 2) return;
    [0, sourceSlices.length - 1].forEach(index => {
      const slice = sourceSlices[index], id = `source-${index}`;
      const offset = offsetFor(id);
      const previous = sourceSlices[index - 1], next = sourceSlices[index + 1];
      const currentTop = slice.top + offset.dy, currentBottom = slice.bottom + offset.dy;
      const previousBottom = previous && previous.bottom + offsetFor(`source-${index - 1}`).dy;
      const nextTop = next && next.top + offsetFor(`source-${index + 1}`).dy;
      const minTop = previous
        ? previousBottom + Math.min(sourceMetricRequirements[index] + sourceNodeGap, currentTop - previousBottom)
        : sourceNodeMinY;
      const maxBottom = next
        ? nextTop - Math.min(sourceMetricRequirements[index + 1] + sourceNodeGap, nextTop - currentBottom)
        : sourceNodeMaxY;
      const center = slice.center + offset.dy;
      const resolved = resolveRevenueInflowCenter({ center,
        targetCenter: (slice.revenueTop + slice.revenueBottom) / 2 + offsetFor("revenue").dy,
        runway: revenueX + offsetFor("revenue").dx -
          (safeNumber(slice.nodeX, leftX) + offset.dx + sourceNodeWidth),
        side: index ? 1 : -1,
      }, { minCenter: minTop + slice.height / 2, maxCenter: maxBottom - slice.height / 2, unit: verticalScale });
      setAutoLayoutNodeOffset(id, { dy: autoLayoutOffsetForNode(id).dy + resolved - center });
    });
  };
  // Constrain learned preferences in the automatic baseline. Explicit parent
  // drags remain additive in both view and edit modes, without moving siblings.
  enforceRevenueInflowDirections(balancedLayoutOffsetForNode);
  const editorOffsetForNode = (nodeId, options = {}) => combinedNodeOffsetFor(nodeId, options);
  if (snapshot.layout?.disableSourceInformationPacking !== true && sourceSlices.length >= 2) {
    const informationOffsetFor = snapshot.editModeEnabled ? balancedLayoutOffsetForNode : editorOffsetForNode;
    // Presentation uses one grid for each source column, including tiny
    // residuals. Saved offsets remain preferences rather than permission to
    // overlap information. The editor remains free and the saved draft is never
    // rewritten; a common horizontal translation of the column is retained.
    if (snapshot.layout?.alignPreDetailRegularSourceColumn !== false) {
      const columns = new Map();
      sourceSlices.forEach((slice, index) => {
        const key = safeNumber(slice.nodeX, leftX).toFixed(1);
        if (!columns.has(key)) columns.set(key, []);
        columns.get(key).push(index);
      });
      for (const indexes of columns.values()) {
        if (indexes.length < 2) continue;
        const xs = indexes.map(index => safeNumber(sourceSlices[index].nodeX, leftX) + informationOffsetFor(`source-${index}`).dx).sort((a, b) => a - b);
        const columnX = xs[Math.floor((xs.length - 1) / 2)];
        indexes.forEach(index => {
          const id = `source-${index}`, offset = autoLayoutOffsetForNode(id);
          setAutoLayoutNodeOffset(id, { dx: offset.dx + columnX - safeNumber(sourceSlices[index].nodeX, leftX) - informationOffsetFor(id).dx });
        });
      }
    }
    const entries = sourceSlices.map((slice, index) => {
      const offset = informationOffsetFor(`source-${index}`);
      const top = slice.top + offset.dy, x = safeNumber(slice.nodeX, leftX) + offset.dx;
      const rects = [{ left: x, right: x + sourceNodeWidth, top, bottom: top + slice.height }];
      // Measure with the exact formatter used below: translated wrapped titles,
      // visible growth lines, their font sizes, baselines and outline widths.
      renderLeftLabel(slice, leftBoxes[index], index, rects, informationOffsetFor);
      const targetCenter = (slice.revenueTop + slice.revenueBottom) / 2 + informationOffsetFor("revenue").dy;
      const runway = Math.max(revenueX + informationOffsetFor("revenue").dx - x - sourceNodeWidth, 0);
      const lead = clamp(runway * 0.14, scaleY(20), scaleY(56));
      return { top, rects,
        ...(index === 0 && top + slice.height / 2 < targetCenter ? { maxTop: targetCenter - lead - slice.height / 2 } : {}),
        ...(index === sourceSlices.length - 1 && top + slice.height / 2 > targetCenter ? { minTop: targetCenter + lead - slice.height / 2 } : {}),
      };
    });
    const packed = resolveSourceInformationColumn(entries, {
      minY: Math.max(scaleY(160), titleObstacle.bottom + scaleY(20)),
      maxY: height - scaleY(40), gap: scaleY(12),
    });
    if (packed.feasible) packed.tops.forEach((top, index) => {
      const id = `source-${index}`, offset = autoLayoutOffsetForNode(id);
      setAutoLayoutNodeOffset(id, { dy: offset.dy + top - entries[index].top });
    });
  }
  const editableNodeFrame = (nodeId, x, y, widthValue, heightValue) => {
    const offset = editorOffsetForNode(nodeId);
    return {
      id: nodeId,
      x: x + offset.dx,
      y: y + offset.dy,
      width: widthValue,
      height: heightValue,
      left: x + offset.dx,
      right: x + offset.dx + widthValue,
      top: y + offset.dy,
      bottom: y + offset.dy + heightValue,
      centerX: x + offset.dx + widthValue / 2,
      centerY: y + offset.dy + heightValue / 2,
      dx: offset.dx,
      dy: offset.dy,
    };
  };
  const resolveDeductionTerminalSourceSlice = (index, sourceSlice) =>
    index === 0 && positiveAdjustments.length && !positiveAbove
      ? {
          ...sourceSlice,
          center: clamp(
            sourceSlice.center + positiveTaxSourceDropY,
            opDeductionSourceBand.top + sourceSlice.height / 2,
            opDeductionSourceBand.bottom - sourceSlice.height / 2
          ),
        }
      : sourceSlice;
  const resolveDeductionTerminalBranchOptions = (index) =>
    index === 0 && positiveAdjustments.length && !positiveAbove
      ? {
          curveFactor: 0.52,
          startCurveFactor: 0.16,
          endCurveFactor: 0.24,
          minStartCurveFactor: 0.12,
          maxStartCurveFactor: 0.24,
          minEndCurveFactor: 0.18,
          maxEndCurveFactor: 0.3,
          deltaScale: 0.92,
          deltaInfluence: 0.046,
          sourceHoldFactor: 0.036,
          maxSourceHoldLength: 12,
        }
      : {
          curveFactor: 0.5,
          startCurveFactor: 0.16,
          endCurveFactor: 0.24,
          minStartCurveFactor: 0.12,
          maxStartCurveFactor: 0.24,
          minEndCurveFactor: 0.16,
          maxEndCurveFactor: 0.3,
          deltaScale: 0.9,
          deltaInfluence: 0.05,
          sourceHoldFactor: 0.034,
          maxSourceHoldLength: 10,
        };
  const resolveNegativeTerminalGeometry = (entry, options = {}) => {
    if (!entry?.box || !entry?.sourceSlice) return null;
    const sourceSlice =
      entry.lane === "deduction"
        ? resolveDeductionTerminalSourceSlice(entry.index, entry.sourceSlice)
        : entry.sourceSlice;
    const resolvedCenter = safeNumber(options.center, entry.box.center);
    const bridge = constantThicknessBridge(sourceSlice, resolvedCenter, entry.minHeight, entry.sourceTop, entry.sourceBottom);
    const includeManualOffsets = options.includeManualOffsets === true;
    const sourceShift = editorOffsetForNode(entry.sourceNodeId, { includeManual: includeManualOffsets });
    const targetShift = editorOffsetForNode(entry.targetNodeId, { includeManual: includeManualOffsets });
    const targetTop = bridge.targetTop + targetShift.dy;
    return {
      bridge,
      sourceTop: bridge.sourceTop + sourceShift.dy,
      sourceBottom: bridge.sourceBottom + sourceShift.dy,
      targetTop,
      targetHeight: bridge.targetHeight,
      targetBottom: targetTop + bridge.targetHeight,
      targetCenter: targetTop + bridge.targetHeight / 2,
    };
  };
  const shiftedInterval = (topValue, bottomValue, nodeId) => {
    const offset = editorOffsetForNode(nodeId);
    return {
      top: topValue + offset.dy,
      bottom: bottomValue + offset.dy,
      height: bottomValue - topValue,
      center: (topValue + bottomValue) / 2 + offset.dy,
    };
  };
  const renderEditableNodeRect = (frame, fill, options = {}) => {
    const hitPaddingX = safeNumber(options.hitPaddingX, Math.max(12, (28 - frame.width) / 2));
    const hitPaddingY = safeNumber(options.hitPaddingY, Math.max(10, (24 - frame.height) / 2));
    const isSelected = selectedEditorNodeId === frame.id;
    const visibleStroke = isSelected ? ` stroke="${rgba("#175C8E", 0.8)}" stroke-width="3"` : "";
    return `
      <rect x="${frame.x.toFixed(1)}" y="${frame.y.toFixed(1)}" width="${frame.width.toFixed(1)}" height="${frame.height.toFixed(1)}" fill="${fill}"${visibleStroke} data-edit-node-visible-id="${escapeHtml(frame.id)}"></rect>
      <rect x="${(frame.x - hitPaddingX).toFixed(1)}" y="${(frame.y - hitPaddingY).toFixed(1)}" width="${(frame.width + hitPaddingX * 2).toFixed(1)}" height="${(frame.height + hitPaddingY * 2).toFixed(1)}" fill="transparent" opacity="0.001" data-edit-hit="true" data-edit-node-id="${escapeHtml(frame.id)}"></rect>
    `;
  };
  const standardTerminalBranchOptions = {
    curveFactor: 0.56,
    startCurveFactor: 0.18,
    endCurveFactor: 0.3,
    minStartCurveFactor: 0.14,
    maxStartCurveFactor: 0.28,
    minEndCurveFactor: 0.2,
    maxEndCurveFactor: 0.34,
    deltaScale: 0.96,
    deltaInfluence: 0.042,
    sourceHoldFactor: 0.03,
    minSourceHoldLength: 4,
    maxSourceHoldLength: 8,
    targetHoldFactor: 0.072,
    minTargetHoldLength: 8,
    maxTargetHoldLength: 22,
    sourceHoldDeltaReduction: 0.72,
    targetHoldDeltaReduction: 0.82,
    minAdaptiveSourceHoldLength: 1.5,
    minAdaptiveTargetHoldLength: 2.5,
    holdDeltaScale: 0.46,
  };
  const resolveAdaptiveNegativeTerminalBranchOptions = (...args) => ReplicaAnnotations.resolveAdaptiveNegativeTerminalBranchOptions({ scaleY }, ...args);
  const costBreakdownTerminalBranchOptions = {
    ...standardTerminalBranchOptions,
    curveFactor: 0.6,
    startCurveFactor: 0.13,
    endCurveFactor: 0.3,
    minStartCurveFactor: 0.1,
    maxStartCurveFactor: 0.2,
    minEndCurveFactor: 0.2,
    maxEndCurveFactor: 0.34,
    deltaScale: 0.9,
    deltaInfluence: 0.038,
    sourceHoldFactor: 0.062,
    minSourceHoldLength: 12,
    maxSourceHoldLength: 26,
    targetHoldFactor: 0.084,
    minTargetHoldLength: 10,
    maxTargetHoldLength: 24,
    sourceHoldDeltaReduction: 0.62,
    targetHoldDeltaReduction: 0.74,
    minAdaptiveSourceHoldLength: 3,
    minAdaptiveTargetHoldLength: 3,
    holdDeltaScale: 0.5,
  };
  const costBreakdownCrowdingNorm = clamp(lowerRightPressureY / scaleY(88), 0, 1);
  const costBreakdownEarlySplitMode = costBreakdownNearOpexColumn || costBreakdownCrowdingNorm >= 0.28;
  const resolvedCostBreakdownTerminalBranchOptions =
    costBreakdownSlices.length <= 2
      ? {
          ...costBreakdownTerminalBranchOptions,
          curveFactor: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.84 : 0.74) : 0.68,
          startCurveFactor: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.28 : 0.18) : 0.09,
          endCurveFactor: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.46 : 0.38) : 0.34,
          minStartCurveFactor: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.18 : 0.12) : 0.05,
          maxStartCurveFactor: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.38 : 0.24) : 0.12,
          minEndCurveFactor: 0.22,
          maxEndCurveFactor: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.5 : 0.4) : 0.36,
          deltaScale: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.72 : 0.78) : 0.88,
          deltaInfluence: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.042 : 0.032) : 0.05,
          sourceHoldFactor: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.012 : 0.034) : 0.1,
          minSourceHoldLength: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 1 : 4) : 28,
          maxSourceHoldLength: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 8 : 16) : 44,
          targetHoldFactor: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.028 : 0.038) : 0.052,
          minTargetHoldLength: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 2 : 4) : 6,
          maxTargetHoldLength: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 7 : 9) : 12,
          sourceHoldDeltaReduction: costBreakdownEarlySplitMode ? 0.76 : 0,
          targetHoldDeltaReduction: costBreakdownEarlySplitMode ? 0.68 : 0.52,
          minAdaptiveSourceHoldLength: costBreakdownEarlySplitMode ? 1 : 22,
          minAdaptiveTargetHoldLength: 2,
          holdDeltaScale: costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.36 : 0.42) : 0.56,
        }
      : costBreakdownSlices.length === 3
        ? {
            ...costBreakdownTerminalBranchOptions,
            curveFactor: 0.64,
            startCurveFactor: 0.15,
            endCurveFactor: 0.32,
            sourceHoldFactor: 0.04,
            minSourceHoldLength: 8,
            maxSourceHoldLength: 16,
            targetHoldFactor: 0.074,
            maxTargetHoldLength: 20,
          }
        : costBreakdownTerminalBranchOptions;
  const refineOpexSplitSmoothness = () => {
    if (!opexBoxes.length || !opexSourceSlices.length) return;
    const currentOpexNodeShift = layoutReferenceOffsetFor("operating-expenses");
    const currentNodeOffsetY = currentOpexNodeShift.dy;
    const denseOpexStageBalance = !costBreakdownBoxes.length && opexBoxes.filter(Boolean).length >= 3;
    const relevantOpexIndexes = opexBoxes
      .map((box, index) => ({ box, index }))
      .filter((entry) => entry.box)
      .slice(0, Math.min(opexBoxes.length, denseOpexStageBalance ? 3 : 2))
      .map((entry) => entry.index);
    if (!relevantOpexIndexes.length) return;
    const currentTopGapY =
      Math.min(...relevantOpexIndexes.map((index) => safeNumber(opexBoxes[index]?.top, Infinity))) - (opexBottom + currentNodeOffsetY);
    const currentOpeningGapY = opexTop + currentNodeOffsetY - grossBottom;
    const currentAverageBranchDropY =
      relevantOpexIndexes.reduce((sum, index) => {
        const box = opexBoxes[index];
        const sourceSlice = opexSourceSlices[index] || opexSlices[index];
        if (!box || !sourceSlice) return sum;
        return sum + (safeNumber(box.center, 0) - (safeNumber(sourceSlice.center, 0) + currentNodeOffsetY));
      }, 0) / Math.max(relevantOpexIndexes.length, 1);
    const sampleXsAcrossRange = (left, right, count = 7) => {
      if (!(right > left)) return [left];
      return Array.from({ length: count }, (_value, index) => left + ((right - left) * index) / Math.max(count - 1, 1));
    };
    const evaluateCostBreakdownSummaryClearance = (nodeDropY, costShiftY) => {
      if (!(costBreakdownSharesOpexColumn && costBreakdownBoxes.length)) {
        return {
          deficitY: 0,
          minGapY: Infinity,
        };
      }
      const summaryObstacle = resolveOpexSummaryObstacleRect(
        {
          dx: currentOpexNodeShift.dx,
          dy: currentNodeOffsetY + nodeDropY,
        },
        0,
        {
          padX: safeNumber(snapshot.layout?.costBreakdownOpexRibbonObstaclePadX, 10),
          padY: safeNumber(snapshot.layout?.costBreakdownOpexRibbonObstaclePadY, 8),
        }
      );
      const sourceShift = layoutReferenceOffsetFor("cost");
      const ribbonClearanceY = scaleY(safeNumber(snapshot.layout?.costBreakdownOpexRibbonClearanceY, 10));
      const summaryClearanceY = scaleY(
        safeNumber(
          snapshot.layout?.costBreakdownOpexSummaryClearanceY,
          costBreakdownSlices.length === 2 && costBreakdownSharesOpexColumn ? 18 : 14
        )
      );
      const nodeClearanceY = scaleY(safeNumber(snapshot.layout?.costBreakdownOpexNodeClearanceY, 8));
      let minGapY = Infinity;
      let deficitY = 0;
      costBreakdownBoxes.forEach((box, index) => {
        const sourceSlice = costBreakdownSourceSlices[index] || costBreakdownSlices[index];
        if (!box || !sourceSlice) return;
        const targetShift = layoutReferenceOffsetFor(`cost-breakdown-${index}`);
        const shiftedCenter = safeNumber(box.center, 0) + costShiftY;
        const collisionHeight = Math.max(
          safeNumber(costBreakdownGapHeights[index], box.height),
          safeNumber(costBreakdownPackingHeights[index], box.height),
          safeNumber(box.height, 0),
          1
        );
        const collisionTop = shiftedCenter + targetShift.dy - collisionHeight / 2;
        const nodeTop = safeNumber(box.top, 0) + targetShift.dy + costShiftY;
        minGapY = Math.min(minGapY, collisionTop - summaryObstacle.bottom, nodeTop - summaryObstacle.bottom);
        deficitY = Math.max(
          deficitY,
          summaryObstacle.bottom + summaryClearanceY - collisionTop,
          summaryObstacle.bottom + nodeClearanceY - nodeTop
        );
        const sourceCoverInset = Math.max(
          safeNumber(resolvedCostBreakdownTerminalBranchOptions.sourceCoverInsetX, safeNumber(snapshot.layout?.branchSourceCoverInsetX, 1.5)),
          0
        );
        const mergedBranchOptions = {
          ...mergeOutflowRibbonOptions(resolvedCostBreakdownTerminalBranchOptions),
          endCapWidth: 0,
          targetCoverInsetX: safeNumber(
            resolvedCostBreakdownTerminalBranchOptions.targetCoverInsetX,
            safeNumber(snapshot.layout?.branchTargetCoverInsetX, 14)
          ),
        };
        const bridge = constantThicknessBridge(sourceSlice, shiftedCenter, 10, costTop, costBottom);
        const sourceX = grossX + nodeWidth + sourceShift.dx - sourceCoverInset;
        const sourceTop = bridge.sourceTop + sourceShift.dy;
        const sourceBottom = bridge.sourceBottom + sourceShift.dy;
        const targetX = costBreakdownX + targetShift.dx + mergedBranchOptions.targetCoverInsetX;
        const targetTop = bridge.targetTop + targetShift.dy + costShiftY;
        const targetBottom = targetTop + bridge.targetHeight;
        const overlapLeft = Math.max(summaryObstacle.left, sourceX + scaleY(4));
        const overlapRight = Math.min(summaryObstacle.right, targetX - scaleY(4));
        if (!(overlapRight > overlapLeft) || targetBottom <= summaryObstacle.top) return;
        sampleXsAcrossRange(overlapLeft, overlapRight).forEach((sampleX) => {
          const envelope = flowEnvelopeAtX(
            sampleX,
            sourceX,
            sourceTop,
            sourceBottom,
            targetX,
            targetTop,
            targetBottom,
            mergedBranchOptions
          );
          if (!envelope) return;
          minGapY = Math.min(minGapY, envelope.top - summaryObstacle.bottom);
          deficitY = Math.max(deficitY, summaryObstacle.bottom + ribbonClearanceY - envelope.top);
        });
      });
      return {
        deficitY: Math.max(deficitY, 0),
        minGapY,
      };
    };
    const currentCostClusterGapY = costBreakdownBoxes.length
      ? Math.min(
          ...costBreakdownBoxes.filter(Boolean).map((box, index) => {
            const shift = layoutReferenceOffsetFor(`cost-breakdown-${index}`);
            return safeNumber(box.top, Infinity) + shift.dy;
          })
        ) - (opexBottom + currentNodeOffsetY)
      : 0;
    const currentSummaryCostClearance = evaluateCostBreakdownSummaryClearance(0, 0);
    const branchSeverityThresholdY = scaleY(
      safeNumber(snapshot.layout?.opexSmoothSeverityThresholdY, costBreakdownBoxes.length >= 2 ? 222 : 246)
    );
    const topGapThresholdY = scaleY(
      safeNumber(snapshot.layout?.opexSmoothTopGapThresholdY, costBreakdownBoxes.length >= 2 ? 176 : 188)
    );
    const costClusterGapSeverityY = scaleY(
      safeNumber(snapshot.layout?.opexSmoothCostClusterGapSeverityY, costBreakdownBoxes.length >= 2 ? 212 : 196)
    );
    const summaryGapSeverityY = scaleY(
      safeNumber(snapshot.layout?.opexSmoothSummaryGapSeverityY, costBreakdownBoxes.length >= 2 ? 24 : 20)
    );
    const minOpeningGapY = scaleY(safeNumber(snapshot.layout?.opexSmoothMinOpeningGapY, denseOpexStageBalance ? 24 : 18));
    const preferredOpeningGapY = clamp(
      safeNumber(
        snapshot.layout?.opexSmoothPreferredOpeningGapResolvedY,
        Math.max(
          scaleY(safeNumber(snapshot.layout?.opexSmoothPreferredOpeningGapY, denseOpexStageBalance ? 44 : 30)),
          desiredGrossLowerSplitOpeningDeltaY *
            safeNumber(snapshot.layout?.opexSmoothPreferredOpeningGapMatchFactor, denseOpexStageBalance ? 1.08 : 0.94)
        )
      ),
      minOpeningGapY,
      scaleY(safeNumber(snapshot.layout?.opexSmoothMaxOpeningGapY, denseOpexStageBalance ? 76 : 60))
    );
    const openingGapSeverityY = Math.max(
      minOpeningGapY,
      preferredOpeningGapY - scaleY(safeNumber(snapshot.layout?.opexSmoothOpeningGapSeverityToleranceY, denseOpexStageBalance ? 8 : 6))
    );
    const preferredTopGapY = scaleY(
      safeNumber(snapshot.layout?.opexSmoothPreferredNodeToTerminalGapY, costBreakdownBoxes.length >= 2 ? 104 : 100)
    );
    if (
      !(
        currentAverageBranchDropY > branchSeverityThresholdY ||
        currentTopGapY > topGapThresholdY ||
        currentOpeningGapY < openingGapSeverityY ||
        currentCostClusterGapY > costClusterGapSeverityY ||
        currentSummaryCostClearance.deficitY > 0.5 ||
        currentSummaryCostClearance.minGapY < summaryGapSeverityY
      )
    ) {
      return;
    }
    const costFollowFactor = costBreakdownBoxes.length
      ? clamp(
          safeNumber(snapshot.layout?.opexSmoothCostFollowFactor, costBreakdownBoxes.length >= 2 ? 1.04 : 0.94),
          0,
          1.34
        )
      : 0;
    const costShiftHeadroomY = costBreakdownBoxes.length
      ? Math.max(
          maxCollisionBasedGroupShiftDown(costBreakdownBoxes, costBreakdownPackingHeights, costBreakdownMaxY),
          maxActualBoxGroupShiftDown(costBreakdownBoxes, costBreakdownMaxY)
        )
      : 0;
    const nodeDropHeadroomFromCostY = costFollowFactor > 0.01 ? costShiftHeadroomY / costFollowFactor : Infinity;
    const denseNodeDropBoostY = denseOpexStageBalance
      ? Math.min(
          scaleY(safeNumber(snapshot.layout?.opexSmoothDenseNodeDropBoostMaxY, 34)),
          Math.max(preferredOpeningGapY - currentOpeningGapY, 0) * 0.82 +
            Math.max(currentTopGapY - preferredTopGapY, 0) * 0.18
        )
      : 0;
    const nodeDropMaxY = Math.max(
      0,
      Math.min(
        scaleY(safeNumber(snapshot.layout?.opexSmoothNodeDropMaxY, costBreakdownBoxes.length ? 92 : denseOpexStageBalance ? 86 : 34)) +
          denseNodeDropBoostY,
        nodeDropHeadroomFromCostY
      )
    );
    const costExtraShiftMaxY =
      costBreakdownSharesOpexColumn && costBreakdownBoxes.length
        ? Math.max(
            0,
            Math.min(
              scaleY(safeNumber(snapshot.layout?.opexSmoothCostExtraShiftMaxY, costBreakdownBoxes.length >= 2 ? 42 : 28)),
              costShiftHeadroomY
            )
          )
        : 0;
    const rightLaneEntries = [
      ...deductionBoxes.filter(Boolean).map((box) => ({ lane: "deduction", box })),
      ...opexBoxes.filter(Boolean).map((box) => ({ lane: "opex", box })),
      ...(costBreakdownSharesOpexColumn ? costBreakdownBoxes.filter(Boolean).map((box) => ({ lane: "costBreakdown", box })) : []),
    ].sort((left, right) => left.box.center - right.box.center);
    const firstOpexEntryIndex = rightLaneEntries.findIndex((entry) => entry.lane === "opex");
    const previousNonOpexEntry =
      firstOpexEntryIndex > 0
        ? [...rightLaneEntries.slice(0, firstOpexEntryIndex)].reverse().find((entry) => entry.lane !== "opex")
        : null;
    const opexLiftFloorTop = previousNonOpexEntry
      ? previousNonOpexEntry.box.bottom + rightTerminalSeparationGap
      : Math.max(
          rightTerminalSummaryObstacleBottom,
          netBottom + scaleY(safeNumber(snapshot.layout?.opexSmoothMinOffsetFromNetY, 18))
        );
    const currentOpexGroupTop = Math.min(...opexBoxes.filter(Boolean).map((box) => box.top));
    const opexLiftMaxY = Math.max(
      0,
      Math.min(
        scaleY(safeNumber(snapshot.layout?.opexSmoothTerminalLiftMaxY, 72)),
        Math.max(currentOpexGroupTop - opexLiftFloorTop, 0)
      )
    );
    if (!(nodeDropMaxY > 0.5 || opexLiftMaxY > 0.5 || costExtraShiftMaxY > 0.5)) return;
    const buildAxisCandidates = (maxY, segments = 6) =>
      Array.from(
        new Set(
          [0, maxY, ...Array.from({ length: segments + 1 }, (_unused, index) => (maxY * index) / Math.max(segments, 1))].map(
            (value) => Number(clamp(value, 0, maxY).toFixed(2))
          )
        )
      );
    const nodeDropCandidates = buildAxisCandidates(nodeDropMaxY, costBreakdownBoxes.length ? 6 : 4);
    const opexLiftCandidates = buildAxisCandidates(opexLiftMaxY, 6);
    const costExtraShiftCandidates = buildAxisCandidates(costExtraShiftMaxY, costBreakdownBoxes.length ? 4 : 1);
    const minTopGapY = scaleY(safeNumber(snapshot.layout?.opexSmoothMinNodeToTerminalGapY, 84));
    const maxTopGapY = scaleY(safeNumber(snapshot.layout?.opexSmoothMaxNodeToTerminalGapY, costBreakdownBoxes.length >= 2 ? 176 : 164));
    const preferredInboundDeltaY = scaleY(safeNumber(snapshot.layout?.opexSmoothPreferredInboundDeltaY, 22));
    const maxInboundDeltaY = scaleY(safeNumber(snapshot.layout?.opexSmoothMaxInboundDeltaY, 54));
    const preferredBranchDropBaseY = scaleY(
      safeNumber(snapshot.layout?.opexSmoothPreferredBranchDropBaseY, opexBoxes.length <= 2 ? 148 : 140)
    );
    const preferredBranchDropStepY = scaleY(
      safeNumber(snapshot.layout?.opexSmoothPreferredBranchDropStepY, opexBoxes.length <= 2 ? 134 : 88)
    );
    const minCostClusterGapY = scaleY(safeNumber(snapshot.layout?.opexSmoothMinCostClusterGapY, 116));
    const preferredCostClusterGapY = scaleY(
      safeNumber(snapshot.layout?.opexSmoothPreferredCostClusterGapY, costBreakdownBoxes.length >= 2 ? 160 : 138)
    );
    const minSummaryClearanceGapY = scaleY(
      safeNumber(snapshot.layout?.opexSmoothMinSummaryClearanceGapY, costBreakdownBoxes.length >= 2 ? 28 : 24)
    );
    const preferredSummaryClearanceGapY = scaleY(
      safeNumber(snapshot.layout?.opexSmoothPreferredSummaryClearanceGapY, costBreakdownBoxes.length >= 2 ? 46 : 38)
    );
    const evaluateCandidate = (nodeDropY, opexLiftY, costExtraShiftY) => {
      const costShiftY = Math.min(costShiftHeadroomY, nodeDropY * costFollowFactor + costExtraShiftY);
      const topGapY =
        Math.min(...relevantOpexIndexes.map((index) => safeNumber(opexBoxes[index]?.top, Infinity) - opexLiftY)) -
        (opexBottom + currentNodeOffsetY + nodeDropY);
      const openingGapY = opexTop + currentNodeOffsetY + nodeDropY - grossBottom;
      let score = 0;
      relevantOpexIndexes.forEach((index, orderIndex) => {
        const box = opexBoxes[index];
        const sourceSlice = opexSourceSlices[index] || opexSlices[index];
        if (!box || !sourceSlice) return;
        const branchDropY =
          safeNumber(box.center, 0) - opexLiftY - (safeNumber(sourceSlice.center, 0) + currentNodeOffsetY + nodeDropY);
        const preferredBranchDropY =
          preferredBranchDropBaseY +
          orderIndex * preferredBranchDropStepY +
          Math.min(Math.max(safeNumber(sourceSlice.height, 0) - 28, 0), scaleY(42)) * 0.18;
        const minBranchDropY = scaleY(
          safeNumber(snapshot.layout?.opexSmoothMinBranchDropBaseY, 112) +
            orderIndex * safeNumber(snapshot.layout?.opexSmoothMinBranchDropStepY, 42)
        );
        const branchWeight = orderIndex === 0 ? (denseOpexStageBalance ? 5.6 : 4.4) : denseOpexStageBalance ? 2.6 : 2.1;
        score += Math.abs(branchDropY - preferredBranchDropY) * branchWeight;
        score += Math.max(minBranchDropY - branchDropY, 0) * (orderIndex === 0 ? 58 : 34);
      });
      const inboundDeltaY = Math.abs(opexInboundTargetBand.center + currentNodeOffsetY + nodeDropY - grossExpenseSourceBand.center);
      score += Math.max(minOpeningGapY - openingGapY, 0) * (denseOpexStageBalance ? 320 : 210);
      score += Math.abs(openingGapY - preferredOpeningGapY) * (denseOpexStageBalance ? 9.6 : 4.4);
      score += Math.max(minTopGapY - topGapY, 0) * 210;
      score += Math.max(topGapY - maxTopGapY, 0) * 44;
      score += Math.abs(topGapY - preferredTopGapY) * 6.4;
      score += Math.abs(inboundDeltaY - preferredInboundDeltaY) * 1.2;
      score += Math.max(inboundDeltaY - maxInboundDeltaY, 0) * 12;
      if (costBreakdownBoxes.length) {
        const summaryClearance = evaluateCostBreakdownSummaryClearance(nodeDropY, costShiftY);
        const costClusterGapY =
          Math.min(
            ...costBreakdownBoxes.filter(Boolean).map((box, index) => {
              const shift = layoutReferenceOffsetFor(`cost-breakdown-${index}`);
              return box.top + shift.dy + costShiftY;
            })
          ) - (opexBottom + currentNodeOffsetY + nodeDropY);
        score += Math.max(minCostClusterGapY - costClusterGapY, 0) * 90;
        score += Math.abs(costClusterGapY - preferredCostClusterGapY) * 1.9;
        score += summaryClearance.deficitY * 320;
        if (Number.isFinite(summaryClearance.minGapY)) {
          score += Math.max(minSummaryClearanceGapY - summaryClearance.minGapY, 0) * 170;
          score += Math.abs(summaryClearance.minGapY - preferredSummaryClearanceGapY) * 4.8;
        }
      }
      score += nodeDropY * 0.08 + opexLiftY * 0.1 + costExtraShiftY * 0.22;
      return {
        score,
        costShiftY,
      };
    };
    const baselineCandidate = evaluateCandidate(0, 0, 0);
    let bestCandidate = {
      nodeDropY: 0,
      opexLiftY: 0,
      costShiftY: 0,
      score: baselineCandidate.score,
    };
    nodeDropCandidates.forEach((nodeDropY) => {
      opexLiftCandidates.forEach((opexLiftY) => {
        costExtraShiftCandidates.forEach((costExtraShiftY) => {
          const candidate = evaluateCandidate(nodeDropY, opexLiftY, costExtraShiftY);
          if (candidate.score < bestCandidate.score) {
            bestCandidate = {
              nodeDropY,
              opexLiftY,
              costShiftY: candidate.costShiftY,
              score: candidate.score,
            };
          }
        });
      });
    });
    if (bestCandidate.score >= baselineCandidate.score - 1.5) return;
    if (bestCandidate.nodeDropY > 0.5) {
      setAutoLayoutNodeOffset("operating-expenses", { dy: currentNodeOffsetY + bestCandidate.nodeDropY });
    }
    if (bestCandidate.costShiftY > 0.5 && costBreakdownBoxes.length) {
      shiftCostBreakdownGroupDown(bestCandidate.costShiftY);
      maintainCostBreakdownNodeGap();
    }
    if (bestCandidate.opexLiftY > 0.5) {
      opexBoxes = opexBoxes.map((box) => (box ? shiftBoxCenter(box, box.center - bestCandidate.opexLiftY) : box));
    }
  };
  const refineSharedNegativeLadder = () => {
    if (!(costBreakdownSharesOpexColumn && costBreakdownBoxes.length >= 2 && opexBoxes.length >= 2)) return;
    const firstOpexEntry = {
      lane: "opex",
      index: 0,
      box: opexBoxes[0],
      sourceSlice: opexSourceSlices[0] || opexSlices[0],
      minHeight: 14,
      sourceTop: opexTop,
      sourceBottom: opexBottom,
      sourceNodeId: "operating-expenses",
      targetNodeId: "opex-0",
    };
    const deductionEntry =
      deductionBoxes.length && deductionBoxes[0]
        ? {
            lane: "deduction",
            index: 0,
            box: deductionBoxes[0],
            sourceSlice: deductionSourceSlices[0] || deductionSlices[0],
            minHeight: 0,
            sourceTop: opDeductionSourceBand.top,
            sourceBottom: opDeductionSourceBand.bottom,
            sourceNodeId: "operating",
            targetNodeId: "deduction-0",
          }
        : null;
    const firstOpexBox = opexBoxes[0];
    const secondOpexBox = opexBoxes[1];
    const firstCostBox = costBreakdownBoxes[0];
    if (!firstOpexBox || !secondOpexBox || !firstCostBox || !firstOpexEntry.sourceSlice) return;
    const firstOpexGeometry = resolveNegativeTerminalGeometry(firstOpexEntry);
    const deductionGeometry = deductionEntry ? resolveNegativeTerminalGeometry(deductionEntry) : null;
    if (!firstOpexGeometry) return;
    const currentNodeOffsetY = autoLayoutOffsetForNode("operating-expenses").dy;
    const nodeBottomShifted = opexBottom + currentNodeOffsetY;
    const nodeToFirstGapY = firstOpexGeometry.targetTop - nodeBottomShifted;
    const firstBranchDropY =
      safeNumber(firstOpexGeometry.targetCenter, 0) -
      (safeNumber(opexSourceSlices[0]?.center, firstOpexGeometry.targetCenter) + currentNodeOffsetY);
    const costClusterGapY = firstCostBox.top - nodeBottomShifted;
    const severeSplit =
      firstBranchDropY > scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderBranchSeverityY, 156)) ||
      nodeToFirstGapY > scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderNodeGapSeverityY, 94)) ||
      costClusterGapY > scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderCostGapSeverityY, 216));
    if (!severeSplit) return;
    const availableCostShiftY = Math.max(
      maxCollisionBasedGroupShiftDown(costBreakdownBoxes, costBreakdownPackingHeights, costBreakdownMaxY),
      maxActualBoxGroupShiftDown(costBreakdownBoxes, costBreakdownMaxY)
    );
    const costFollowFactor = clamp(safeNumber(snapshot.layout?.sharedNegativeLadderCostFollowFactor, 1.02), 0.84, 1.22);
    const nodeShiftMaxY = Math.max(
      0,
      Math.min(
        scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderNodeShiftMaxY, 132)),
        availableCostShiftY / Math.max(costFollowFactor, 0.0001)
      )
    );
    const deductionShiftMaxY =
      deductionGeometry && deductionBoxes[0]
        ? Math.min(
            Math.max(
              safeNumber(firstOpexGeometry.targetTop, firstOpexBox.top) -
                safeNumber(deductionGeometry.targetBottom, deductionBoxes[0].bottom) -
                scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderMinDeductionToOpexGapY, 54)),
              0
            ),
            scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderDeductionShiftMaxY, 58))
          )
        : 0;
    const opexLiftFloorY = deductionGeometry
      ? safeNumber(deductionGeometry.targetBottom, deductionBoxes[0]?.bottom) +
        scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderMinOpexAboveDeductionGapY, 88))
      : Math.max(
          rightTerminalSummaryObstacleBottom,
          netBottom + scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderMinOffsetFromNetY, 42))
        );
    const opexLiftMaxY = Math.max(
      0,
      Math.min(
        safeNumber(firstOpexGeometry.targetTop, firstOpexBox.top) - opexLiftFloorY,
        scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderOpexLiftMaxY, 44))
      )
    );
    if (!(nodeShiftMaxY > 0.5 || deductionShiftMaxY > 0.5 || opexLiftMaxY > 0.5)) return;
    const secondOpexEntry =
      opexBoxes.length > 1 && opexBoxes[1]
        ? {
            lane: "opex",
            index: 1,
            box: opexBoxes[1],
            sourceSlice: opexSourceSlices[1] || opexSlices[1],
            minHeight: 14,
            sourceTop: opexTop,
            sourceBottom: opexBottom,
            sourceNodeId: "operating-expenses",
            targetNodeId: "opex-1",
          }
        : null;
    const buildAxisCandidates = (maxY, segments = 6) =>
      Array.from(
        new Set(
          [0, maxY, ...Array.from({ length: segments + 1 }, (_unused, index) => (maxY * index) / Math.max(segments, 1))].map(
            (value) => Number(clamp(value, 0, maxY).toFixed(2))
          )
        )
      );
    const nodeShiftCandidates = buildAxisCandidates(nodeShiftMaxY, 7);
    const deductionShiftCandidates = buildAxisCandidates(deductionShiftMaxY, deductionGeometry ? 5 : 1);
    const opexLiftCandidates = buildAxisCandidates(opexLiftMaxY, 6);
    const netBottomShifted = netBottom + layoutReferenceOffsetFor("net").dy;
    const minNodeToFirstGapY = scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderMinNodeGapY, 58));
    const preferredNodeToFirstGapY = scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderPreferredNodeGapY, 72));
    const maxNodeToFirstGapY = scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderMaxNodeGapY, 96));
    const preferredBranchDropY = scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderPreferredBranchDropY, 118));
    const maxBranchDropY = scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderMaxBranchDropY, 156));
    const minCostClusterGapY = scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderMinCostClusterGapY, 152));
    const preferredCostClusterGapY = scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderPreferredCostClusterGapY, 198));
    const minSummaryGapY = scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderMinSummaryGapY, 24));
    const preferredSummaryGapY = scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderPreferredSummaryGapY, 42));
    const minDeductionNetGapY = scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderMinDeductionNetGapY, 74));
    const preferredDeductionNetGapY = scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderPreferredDeductionNetGapY, 118));
    const minTerminalGapY = scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderMinTerminalGapY, 72));
    const preferredTerminalGapY = scaleY(
      safeNumber(snapshot.layout?.sharedNegativeLadderPreferredTerminalGapY, secondOpexEntry ? 138 : 124)
    );
    const evaluateCandidate = (nodeShiftY, deductionShiftY, opexLiftY) => {
      const costShiftY = Math.min(availableCostShiftY, nodeShiftY * costFollowFactor);
      const firstOpexGeometryCandidate = resolveNegativeTerminalGeometry({
        ...firstOpexEntry,
        box: shiftBoxCenter(firstOpexBox, firstOpexBox.center - opexLiftY),
      });
      if (!firstOpexGeometryCandidate) {
        return {
          score: Infinity,
          costShiftY,
        };
      }
      const secondOpexGeometryCandidate = secondOpexEntry
        ? resolveNegativeTerminalGeometry({
            ...secondOpexEntry,
            box: shiftBoxCenter(secondOpexBox, secondOpexBox.center - opexLiftY),
          })
        : null;
      const deductionGeometryCandidate =
        deductionEntry && deductionBoxes[0]
          ? resolveNegativeTerminalGeometry({
              ...deductionEntry,
              box: shiftBoxCenter(deductionBoxes[0], deductionBoxes[0].center + deductionShiftY),
            })
          : null;
      const nodeBottomCandidate = opexBottom + currentNodeOffsetY + nodeShiftY;
      const nodeToFirstGapCandidateY = firstOpexGeometryCandidate.targetTop - nodeBottomCandidate;
      const firstBranchDropCandidateY =
        safeNumber(firstOpexGeometryCandidate.targetCenter, 0) -
        (safeNumber(opexSourceSlices[0]?.center, firstOpexGeometryCandidate.targetCenter) + currentNodeOffsetY + nodeShiftY);
      const costClusterGapCandidateY = firstCostBox.top + costShiftY - nodeBottomCandidate;
      const summaryLiftAllowanceY = Math.min(
        scaleY(safeNumber(snapshot.layout?.sharedNegativeLadderSummaryLiftAllowanceMaxY, 26)),
        Math.max(
          nodeShiftY * safeNumber(snapshot.layout?.sharedNegativeLadderSummaryLiftFollowFactor, 0.78),
          0
        )
      );
      const summaryBottomCandidateY = costBreakdownOpexSummaryBottom + currentNodeOffsetY + nodeShiftY - summaryLiftAllowanceY;
      const summaryGapCandidateY = firstOpexGeometryCandidate.targetTop - summaryBottomCandidateY;
      const deductionNetGapCandidateY = deductionGeometryCandidate
        ? deductionGeometryCandidate.targetTop - netBottomShifted
        : Infinity;
      const deductionToFirstGapCandidateY = deductionGeometryCandidate
        ? firstOpexGeometryCandidate.targetTop - deductionGeometryCandidate.targetBottom
        : preferredTerminalGapY;
      const firstToSecondGapCandidateY = secondOpexGeometryCandidate
        ? secondOpexGeometryCandidate.targetTop - firstOpexGeometryCandidate.targetBottom
        : deductionToFirstGapCandidateY;
      const terminalGapMeanY = secondOpexGeometryCandidate
        ? (deductionToFirstGapCandidateY + firstToSecondGapCandidateY) / 2
        : deductionToFirstGapCandidateY;
      let score =
        Math.max(minNodeToFirstGapY - nodeToFirstGapCandidateY, 0) * 230 +
        Math.max(nodeToFirstGapCandidateY - maxNodeToFirstGapY, 0) * 124 +
        Math.abs(nodeToFirstGapCandidateY - preferredNodeToFirstGapY) * 9.1 +
        Math.max(firstBranchDropCandidateY - maxBranchDropY, 0) * 164 +
        Math.abs(firstBranchDropCandidateY - preferredBranchDropY) * 8.6 +
        Math.max(minCostClusterGapY - costClusterGapCandidateY, 0) * 82 +
        Math.abs(costClusterGapCandidateY - preferredCostClusterGapY) * 1.8 +
        Math.max(minSummaryGapY - summaryGapCandidateY, 0) * 260 +
        Math.abs(summaryGapCandidateY - preferredSummaryGapY) * 4.9;
      if (deductionGeometryCandidate) {
        score +=
          Math.max(minDeductionNetGapY - deductionNetGapCandidateY, 0) * 92 +
          Math.abs(deductionNetGapCandidateY - preferredDeductionNetGapY) * 1.6 +
          Math.max(minTerminalGapY - deductionToFirstGapCandidateY, 0) * 128 +
          Math.abs(deductionToFirstGapCandidateY - preferredTerminalGapY) * 1.8;
      }
      if (secondOpexGeometryCandidate) {
        score +=
          Math.max(minTerminalGapY - firstToSecondGapCandidateY, 0) * 116 +
          Math.abs(firstToSecondGapCandidateY - preferredTerminalGapY * 1.04) * 1.5 +
          Math.abs(deductionToFirstGapCandidateY - terminalGapMeanY) * 2.3 +
          Math.abs(firstToSecondGapCandidateY - terminalGapMeanY) * 2.1;
      }
      score += nodeShiftY * 0.18 + deductionShiftY * 0.24 + opexLiftY * 0.22;
      return {
        score,
        costShiftY,
      };
    };
    const baselineCandidate = evaluateCandidate(0, 0, 0);
    let bestCandidate = {
      nodeShiftY: 0,
      deductionShiftY: 0,
      opexLiftY: 0,
      costShiftY: 0,
      score: baselineCandidate.score,
    };
    nodeShiftCandidates.forEach((nodeShiftY) => {
      deductionShiftCandidates.forEach((deductionShiftY) => {
        opexLiftCandidates.forEach((opexLiftY) => {
          const candidate = evaluateCandidate(nodeShiftY, deductionShiftY, opexLiftY);
          if (candidate.score < bestCandidate.score) {
            bestCandidate = {
              nodeShiftY,
              deductionShiftY,
              opexLiftY,
              costShiftY: candidate.costShiftY,
              score: candidate.score,
            };
          }
        });
      });
    });
    if (bestCandidate.score >= baselineCandidate.score - 1.5) return;
    if (bestCandidate.nodeShiftY > 0.5) {
      setAutoLayoutNodeOffset("operating-expenses", { dy: currentNodeOffsetY + bestCandidate.nodeShiftY });
    }
    if (bestCandidate.costShiftY > 0.5) {
      shiftCostBreakdownGroupDown(bestCandidate.costShiftY);
      maintainCostBreakdownNodeGap();
    }
    if (bestCandidate.deductionShiftY > 0.5 && deductionBoxes.length && deductionBoxes[0]) {
      deductionBoxes[0] = shiftBoxCenter(deductionBoxes[0], deductionBoxes[0].center + bestCandidate.deductionShiftY);
    }
    if (bestCandidate.opexLiftY > 0.5) {
      opexBoxes = opexBoxes.map((box) => (box ? shiftBoxCenter(box, box.center - bestCandidate.opexLiftY) : box));
    }
  };
  const refinePrimaryNegativeLead = () => {
    const leadNegativeEntry =
      deductionBoxes.length && deductionSlices.length
        ? {
            lane: "deduction",
            index: 0,
            box: deductionBoxes[0],
            sourceSlice: deductionSourceSlices[0] || deductionSlices[0],
            minHeight: 0,
            sourceTop: opDeductionSourceBand.top,
            sourceBottom: opDeductionSourceBand.bottom,
            sourceX: operatingFrame.right,
            targetX: rightTerminalNodeX,
            sourceNodeId: "operating",
            targetNodeId: "deduction-0",
            branchOptions: resolveDeductionTerminalBranchOptions(0),
          }
        : opexBoxes.length && opexSlices.length
          ? {
              lane: "opex",
              index: 0,
              box: opexBoxes[0],
              sourceSlice: opexSourceSlices[0] || opexSlices[0],
              minHeight: 14,
              sourceTop: opexTop,
              sourceBottom: opexBottom,
              sourceX: operatingExpenseFrame.right,
              targetX: opexTargetX,
              sourceNodeId: "operating-expenses",
              targetNodeId: "opex-0",
              branchOptions: standardTerminalBranchOptions,
            }
          : null;
    if (!leadNegativeEntry?.box || !leadNegativeEntry?.sourceSlice) return;
    const followingNegativeEntries = [
      ...(leadNegativeEntry.lane === "deduction"
        ? deductionBoxes.slice(1).map((box, relativeIndex) => {
            const index = relativeIndex + 1;
            const sourceSlice = deductionSourceSlices[index] || deductionSlices[index];
            if (!box || !sourceSlice) return null;
            return {
              lane: "deduction",
              index,
              box,
              sourceSlice,
              minHeight: 0,
              sourceTop: opDeductionSourceBand.top,
              sourceBottom: opDeductionSourceBand.bottom,
              sourceNodeId: "operating",
              targetNodeId: `deduction-${index}`,
            };
          })
        : []),
      ...opexBoxes.map((box, index) => {
        const sourceSlice = opexSourceSlices[index] || opexSlices[index];
        if (!box || !sourceSlice) return null;
        return {
          lane: "opex",
          index,
          box,
          sourceSlice,
          minHeight: 14,
          sourceTop: opexTop,
          sourceBottom: opexBottom,
          sourceNodeId: "operating-expenses",
          targetNodeId: `opex-${index}`,
        };
      }),
    ]
      .filter(Boolean)
      .sort((left, right) => left.box.center - right.box.center);
    const nextNegativeEntry = followingNegativeEntries.find(
      (entry) => safeNumber(entry.box.center, Infinity) > safeNumber(leadNegativeEntry.box.center, -Infinity)
    );
    const nextNegativeGeometry = nextNegativeEntry ? resolveNegativeTerminalGeometry(nextNegativeEntry) : null;
    const leadNegativeCount =
      leadNegativeEntry.lane === "deduction"
        ? Math.max(deductionBoxes.filter(Boolean).length + opexBoxes.filter(Boolean).length, 1)
        : Math.max(opexBoxes.filter(Boolean).length, 1);
    const leadingLaneDensityNorm = clamp(
      (leadNegativeCount - 1) * 0.22 + (leadNegativeEntry.lane === "deduction" && costBreakdownSharesOpexColumn ? 0.22 : 0),
      0,
      0.9
    );
    const leadCurrentTargetBottom =
      safeNumber(leadNegativeEntry.box.bottom, -Infinity) + layoutReferenceOffsetFor(leadNegativeEntry.targetNodeId).dy;
    const currentNextGapY = nextNegativeGeometry ? nextNegativeGeometry.targetTop - leadCurrentTargetBottom : Infinity;
    const leadSpacingPressureNorm = Math.max(
      leadingLaneDensityNorm,
      nextNegativeGeometry ? clamp((currentNextGapY - scaleY(92)) / scaleY(220), 0, 1) : 0
    );
    const netShift = layoutReferenceOffsetFor("net");
    const sourceShift = layoutReferenceOffsetFor(leadNegativeEntry.sourceNodeId);
    const targetShift = layoutReferenceOffsetFor(leadNegativeEntry.targetNodeId);
    const netBottomShifted = netBottom + netShift.dy;
    const sourceCoverInset = Math.max(
      safeNumber(
        leadNegativeEntry.branchOptions.sourceCoverInsetX,
        safeNumber(snapshot.layout?.branchSourceCoverInsetX, 1.5)
      ),
      0
    );
    const mergedBranchOptions = {
      ...mergeOutflowRibbonOptions(leadNegativeEntry.branchOptions),
      endCapWidth: 0,
      targetCoverInsetX: safeNumber(
        leadNegativeEntry.branchOptions.targetCoverInsetX,
        safeNumber(snapshot.layout?.branchTargetCoverInsetX, 14)
      ),
    };
    const sourceX = leadNegativeEntry.sourceX - sourceCoverInset + sourceShift.dx;
    const targetX = leadNegativeEntry.targetX + mergedBranchOptions.targetCoverInsetX + targetShift.dx;
    const minNodeGapY = scaleY(
      safeNumber(snapshot.layout?.primaryNegativeMinNodeGapY, positiveAdjustments.length && positiveAbove ? 22 : 18)
    );
    const preferredNodeGapBaseY = scaleY(
      safeNumber(
        snapshot.layout?.primaryNegativePreferredNodeGapY,
        clamp(
          netHeight * 0.18 +
            safeNumber(leadNegativeEntry.box.height, 0) * 0.24 +
            (positiveAdjustments.length && positiveAbove ? 12 : 6),
          30,
          positiveAdjustments.length && positiveAbove ? 84 : 72
        )
      )
    );
    const preferredNodeGapY =
      preferredNodeGapBaseY +
      scaleY(safeNumber(snapshot.layout?.primaryNegativePreferredNodeGapBoostY, 28)) * leadSpacingPressureNorm;
    const maxNodeGapBaseY = scaleY(
      safeNumber(
        snapshot.layout?.primaryNegativeMaxNodeGapY,
        Math.max(preferredNodeGapBaseY / Math.max(verticalScale, 0.0001) + (positiveAdjustments.length && positiveAbove ? 34 : 26), 56)
      )
    );
    const maxNodeGapY =
      maxNodeGapBaseY + scaleY(safeNumber(snapshot.layout?.primaryNegativeMaxNodeGapBoostY, 54)) * leadSpacingPressureNorm;
    const candidateSourceSlice =
      leadNegativeEntry.lane === "deduction"
        ? resolveDeductionTerminalSourceSlice(0, leadNegativeEntry.sourceSlice)
        : leadNegativeEntry.sourceSlice;
    const leadNegativeThickness = Math.max(
      safeNumber(leadNegativeEntry.box.height, 0),
      safeNumber(candidateSourceSlice?.height, 0),
      1
    );
    const minCorridorGapY = scaleY(
      safeNumber(
        snapshot.layout?.primaryNegativeMinCorridorGapY,
        clamp(
          leadNegativeThickness * 0.14 + (positiveAdjustments.length && positiveAbove ? 3 : 2),
          6,
          positiveAdjustments.length && positiveAbove ? 14 : 12
        )
      )
    );
    const earlyCorridorGapY = scaleY(
      safeNumber(
        snapshot.layout?.primaryNegativeEarlyCorridorGapY,
        clamp(
          leadNegativeThickness * 0.22 + (positiveAdjustments.length && positiveAbove ? 6 : 4),
          10,
          positiveAdjustments.length && positiveAbove ? 20 : 16
        )
      )
    );
    const preferredCorridorGapY = scaleY(
      safeNumber(
        snapshot.layout?.primaryNegativePreferredCorridorGapY,
        clamp(
          leadNegativeThickness * 0.34 + (positiveAdjustments.length && positiveAbove ? 9 : 7),
          14,
          positiveAdjustments.length && positiveAbove ? 30 : 24
        )
      )
    );
    const maxCorridorGapY = scaleY(
      safeNumber(
        snapshot.layout?.primaryNegativeMaxCorridorGapY,
        clamp(
          preferredCorridorGapY / Math.max(verticalScale, 0.0001) +
            leadNegativeThickness * 0.34 +
            (positiveAdjustments.length && positiveAbove ? 16 : 14),
          34,
          positiveAdjustments.length && positiveAbove ? 72 : 58
        )
      )
    );
    const spacingBalanceActivationRatio = safeNumber(snapshot.layout?.primaryNegativeSpacingBalanceActivationRatio, 2.12);
    const spacingBalanceActivationExtraY = scaleY(safeNumber(snapshot.layout?.primaryNegativeSpacingBalanceActivationExtraY, 26));
    const enableSpacingBalance =
      nextNegativeGeometry &&
      currentNextGapY >
        Math.max(
          safeNumber(leadNegativeEntry.box.height, 0) + safeNumber(nextNegativeGeometry.targetHeight, 0) + rightTerminalSeparationGap,
          (safeNumber(leadNegativeEntry.box.top, 0) - netBottomShifted) * spacingBalanceActivationRatio + spacingBalanceActivationExtraY
        );
    const preferredNextGapY = enableSpacingBalance
      ? scaleY(
          safeNumber(
            snapshot.layout?.primaryNegativePreferredNextGapY,
            clamp(
              preferredNodeGapBaseY / Math.max(verticalScale, 0.0001) * 1.06 + leadNegativeThickness * 0.28 + 12,
              72,
              148
            )
          )
        ) +
        scaleY(safeNumber(snapshot.layout?.primaryNegativePreferredNextGapBoostY, 24)) * leadSpacingPressureNorm
      : null;
    const minNextGapY = enableSpacingBalance
      ? scaleY(safeNumber(snapshot.layout?.primaryNegativeMinNextGapY, 26))
      : null;
    const maxNextGapY = enableSpacingBalance
      ? scaleY(safeNumber(snapshot.layout?.primaryNegativeMaxNextGapY, 184)) +
        scaleY(safeNumber(snapshot.layout?.primaryNegativeMaxNextGapBoostY, 44)) * leadSpacingPressureNorm
      : null;
    const candidateMinCenter = Math.max(
      leadNegativeEntry.box.height / 2,
      rightTerminalSummaryObstacleBottom + leadNegativeEntry.box.height / 2,
      netBottom + leadNegativeEntry.box.height / 2 + minNodeGapY
    );
    const candidateMaxCenterFromNext = nextNegativeGeometry
      ? nextNegativeGeometry.targetCenter - (leadNegativeEntry.box.height + nextNegativeGeometry.targetHeight) / 2 - rightTerminalSeparationGap
      : terminalLayoutBottomLimit - leadNegativeEntry.box.height / 2;
    const candidateMaxCenter = Math.max(candidateMinCenter, candidateMaxCenterFromNext);
    if (!(candidateMaxCenter >= candidateMinCenter)) return;
    const sampleXs = [0.12, 0.24, 0.42, 0.62, 0.8]
      .map((ratio) => sourceX + (targetX - sourceX) * ratio)
      .filter((value, index, values) => Number.isFinite(value) && (index === 0 || Math.abs(value - values[index - 1]) > 0.5));
    const candidateCenters = Array.from(
      new Set(
        [
          candidateMinCenter,
          candidateMaxCenter,
          leadNegativeEntry.box.center,
          ...Array.from({ length: 11 }, (_unused, index) =>
            candidateMinCenter + ((candidateMaxCenter - candidateMinCenter) * index) / 10
          ),
        ].map((value) => Number(clamp(value, candidateMinCenter, candidateMaxCenter).toFixed(2)))
      )
    );
    let bestCandidate = null;
    candidateCenters.forEach((candidateCenter) => {
      const bridge = constantThicknessBridge(
        candidateSourceSlice,
        candidateCenter,
        leadNegativeEntry.minHeight,
        leadNegativeEntry.sourceTop,
        leadNegativeEntry.sourceBottom
      );
      const targetTop = candidateCenter - bridge.targetHeight / 2 + targetShift.dy;
      const nodeGapY = targetTop - netBottomShifted;
      const adaptedBranchOptions = resolveAdaptiveNegativeTerminalBranchOptions(
        mergedBranchOptions,
        bridge.sourceTop + sourceShift.dy,
        bridge.sourceBottom + sourceShift.dy,
          targetTop,
          bridge.targetHeight,
          {
            index: leadNegativeEntry.index,
            count: leadNegativeCount,
            laneBias: leadNegativeEntry.lane === "deduction" ? 0.12 : 0.06,
          }
        );
      let minGap = Infinity;
      let earlyMinGap = Infinity;
      let averageGap = 0;
      let sampleCount = 0;
      sampleXs.forEach((sampleX, sampleIndex) => {
        const mainEnvelope = mainNetRibbonEnvelopeAtX(sampleX);
        const branchEnvelope = flowEnvelopeAtX(
          sampleX,
          sourceX,
          bridge.sourceTop + sourceShift.dy,
          bridge.sourceBottom + sourceShift.dy,
          targetX,
          targetTop,
          targetTop + bridge.targetHeight,
          adaptedBranchOptions
        );
        if (!mainEnvelope || !branchEnvelope) return;
        const gapY = branchEnvelope.top - mainEnvelope.bottom;
        minGap = Math.min(minGap, gapY);
        if (sampleIndex < 2) earlyMinGap = Math.min(earlyMinGap, gapY);
        averageGap += gapY;
        sampleCount += 1;
      });
      if (!sampleCount) return;
      averageGap /= sampleCount;
      const nextGapY = nextNegativeGeometry ? nextNegativeGeometry.targetTop - (targetTop + bridge.targetHeight) : Infinity;
      const corridorPenaltyBoost = 1 + leadSpacingPressureNorm * 0.72;
      const score =
        Math.max(minCorridorGapY - minGap, 0) * 220 * corridorPenaltyBoost +
        Math.max(earlyCorridorGapY - earlyMinGap, 0) * (enableSpacingBalance ? 320 : 250) * (1 + leadSpacingPressureNorm) +
        Math.max(preferredCorridorGapY - averageGap, 0) * 34 +
        Math.max(averageGap - maxCorridorGapY, 0) * 18 +
        Math.max(minNodeGapY - nodeGapY, 0) * 150 +
        Math.max(nodeGapY - maxNodeGapY, 0) * (leadNegativeEntry.lane === "deduction" ? 28 : 42) +
        Math.abs(nodeGapY - preferredNodeGapY) * (enableSpacingBalance ? 1.08 : 1.82) +
        (enableSpacingBalance
          ? Math.max(minNextGapY - nextGapY, 0) * 146 +
            Math.abs(nextGapY - preferredNextGapY) * 4.1 +
            Math.max(nextGapY - maxNextGapY, 0) * 42
          : 0) +
        Math.abs(candidateCenter - leadNegativeEntry.box.center) * 0.04;
      if (!bestCandidate || score < bestCandidate.score) {
        bestCandidate = {
          center: candidateCenter,
          score,
        };
      }
    });
    if (!bestCandidate || Math.abs(bestCandidate.center - leadNegativeEntry.box.center) <= 0.5) return;
    if (leadNegativeEntry.lane === "deduction") {
      deductionBoxes[0] = shiftBoxCenter(deductionBoxes[0], bestCandidate.center);
    } else {
      opexBoxes[0] = shiftBoxCenter(opexBoxes[0], bestCandidate.center);
    }
  };
  refineOpexSplitSmoothness();
  refineSharedNegativeLadder();
  if (costBreakdownSharesOpexColumn) {
    alignOpexSummaryToNode();
  }
  const repelCostBreakdownFromOpexSummary = () => {
    if (!(costBreakdownSharesOpexColumn && costBreakdownBoxes.length)) return;
    const opexSummaryShift = layoutReferenceOffsetFor("operating-expenses");
    const opexSummaryMetrics = resolveOpexSummaryMetrics(opexSummaryShift);
    const opexSummaryObstaclePadX = scaleY(safeNumber(snapshot.layout?.costBreakdownOpexRibbonObstaclePadX, 10));
    const opexSummaryObstaclePadY = scaleY(safeNumber(snapshot.layout?.costBreakdownOpexRibbonObstaclePadY, 8));
    const opexSummaryObstacleWidth = Math.max(
      approximateTextBlockWidth(operatingExpenseLabelLines, expenseSummaryLayout.titleSize),
      approximateTextWidth(formatBillionsByMode(operatingExpensesBn, "negative-parentheses"), expenseSummaryLayout.valueSize),
      revenueBn > 0 ? approximateTextWidth(formatPct((operatingExpensesBn / revenueBn) * 100) + ` ${ofRevenueLabel()}`, expenseSummaryLayout.subSize) : 0,
      1
    );
    const opexSummaryObstacle = {
      left: opexSummaryMetrics.centerX - opexSummaryObstacleWidth / 2 - opexSummaryObstaclePadX,
      right: opexSummaryMetrics.centerX + opexSummaryObstacleWidth / 2 + opexSummaryObstaclePadX,
      top: opexSummaryMetrics.top - opexSummaryObstaclePadY,
      bottom: opexSummaryMetrics.bottom + opexSummaryObstaclePadY,
    };
    const costBreakdownRibbonClearanceY = scaleY(safeNumber(snapshot.layout?.costBreakdownOpexRibbonClearanceY, 10));
    const costBreakdownSummaryClearanceY = scaleY(
      safeNumber(
        snapshot.layout?.costBreakdownOpexSummaryClearanceY,
        costBreakdownSlices.length === 2 && costBreakdownSharesOpexColumn ? 18 : 14
      )
    );
    const topBarrierDeficit = costBreakdownTerminalTopBarrierY - costBreakdownCollisionTop();
    if (topBarrierDeficit > 0.5) {
      shiftCostBreakdownGroupDown(topBarrierDeficit + scaleY(2));
      maintainCostBreakdownNodeGap();
    }
    const sampleXsAcrossRange = (left, right, count = 7) => {
      if (!(right > left)) return [left];
      return Array.from({ length: count }, (_value, index) => left + ((right - left) * index) / Math.max(count - 1, 1));
    };
    const computeCostBreakdownEnvelopeDeficit = (index) => {
      const box = costBreakdownBoxes[index];
      const sourceSlice = costBreakdownSourceSlices[index] || costBreakdownSlices[index];
      if (!box || !sourceSlice) return 0;
      const sourceShift = layoutReferenceOffsetFor("cost");
      const targetShift = layoutReferenceOffsetFor(`cost-breakdown-${index}`);
      const sourceCoverInset = Math.max(
        safeNumber(resolvedCostBreakdownTerminalBranchOptions.sourceCoverInsetX, safeNumber(snapshot.layout?.branchSourceCoverInsetX, 1.5)),
        0
      );
      const mergedBranchOptions = {
        ...mergeOutflowRibbonOptions(resolvedCostBreakdownTerminalBranchOptions),
        endCapWidth: 0,
        targetCoverInsetX: safeNumber(
          resolvedCostBreakdownTerminalBranchOptions.targetCoverInsetX,
          safeNumber(snapshot.layout?.branchTargetCoverInsetX, 14)
        ),
      };
      const bridge = constantThicknessBridge(sourceSlice, box.center, 10, costTop, costBottom);
      const sourceX = grossX + nodeWidth + sourceShift.dx - sourceCoverInset;
      const sourceTop = bridge.sourceTop + sourceShift.dy;
      const sourceBottom = bridge.sourceBottom + sourceShift.dy;
      const targetX = costBreakdownX + targetShift.dx + mergedBranchOptions.targetCoverInsetX;
      const targetTop = bridge.targetTop + targetShift.dy;
      const targetBottom = targetTop + bridge.targetHeight;
      const overlapLeft = Math.max(opexSummaryObstacle.left, sourceX + scaleY(4));
      const overlapRight = Math.min(opexSummaryObstacle.right, targetX - scaleY(4));
      if (!(overlapRight > overlapLeft) || targetBottom <= opexSummaryObstacle.top) return 0;
      return sampleXsAcrossRange(overlapLeft, overlapRight).reduce((maxDeficit, sampleX) => {
        const envelope = flowEnvelopeAtX(
          sampleX,
          sourceX,
          sourceTop,
          sourceBottom,
          targetX,
          targetTop,
          targetBottom,
          mergedBranchOptions
        );
        if (!envelope) return maxDeficit;
        return Math.max(maxDeficit, opexSummaryObstacle.bottom + costBreakdownRibbonClearanceY - envelope.top);
      }, 0);
    };
    const computeCostBreakdownSummaryDeficit = (index) => {
      const box = costBreakdownBoxes[index];
      if (!box) return 0;
      const targetShift = layoutReferenceOffsetFor(`cost-breakdown-${index}`);
      const labelSpec = costBreakdownLabelSpecs[index];
      const collisionHeight = Math.max(
        safeNumber(costBreakdownGapHeights[index], box.height),
        safeNumber(costBreakdownPackingHeights[index], box.height),
        safeNumber(box.height, 0),
        1
      );
      const collisionTop = safeNumber(box.center, 0) + targetShift.dy - collisionHeight / 2;
      const nodeTop = safeNumber(box.top, 0) + targetShift.dy;
      const labelCenterY = safeNumber(box.center, 0) + targetShift.dy;
      const labelTop = labelCenterY - safeNumber(labelSpec?.collisionHeight, 0) / 2;
      const summaryTitleToCostLabelGapY = scaleY(
        safeNumber(
          snapshot.layout?.opexSummaryTitleToCostBreakdownLabelGapY,
          costBreakdownSlices.length === 2 && costBreakdownSharesOpexColumn ? 210 : 168
        )
      );
      return Math.max(
        opexSummaryObstacle.bottom + costBreakdownSummaryClearanceY - collisionTop,
        opexSummaryObstacle.bottom + scaleY(8) - nodeTop,
        opexSummaryMetrics.titleY + summaryTitleToCostLabelGapY - labelTop,
        computeCostBreakdownEnvelopeDeficit(index)
      );
    };
    for (let pass = 0; pass < 4; pass += 1) {
      let moved = false;
      let movedIndividually = false;
      const groupDeficit = costBreakdownBoxes.reduce(
        (maxDeficit, _box, index) => Math.max(maxDeficit, computeCostBreakdownSummaryDeficit(index)),
        0
      );
      if (groupDeficit > 0.5) {
        const groupShiftY = shiftCostBreakdownGroupDown(groupDeficit + scaleY(2));
        if (groupShiftY > 0.01) {
          maintainCostBreakdownNodeGap();
          moved = true;
        }
      }
      for (let index = 0; index < costBreakdownBoxes.length; index += 1) {
        const deficit = computeCostBreakdownSummaryDeficit(index);
        if (deficit <= 0.5) continue;
        const appliedShiftY = shiftCostBreakdownBoxDown(index, deficit + scaleY(2));
        if (appliedShiftY > 0.01) {
          moved = true;
          movedIndividually = true;
        }
      }
      if (movedIndividually) {
        clampCostBreakdownBoxesToBounds();
      }
      if (!moved) break;
    }
  };
  repelCostBreakdownFromOpexSummary();
  const renderStandardTerminalBranchBlock = ({
    sourceX,
    sourceNodeId = null,
    terminalNodeX,
    terminalNodeWidth,
    terminalNodeId,
    block,
    targetTop,
    targetHeight,
    flowColor,
    labelColor,
    density,
    labelX = undefined,
    centerWrapped = true,
    lockLabelCenterY = false,
    branchOptions = standardTerminalBranchOptions,
  }) => {
    const sourceShift = sourceNodeId ? editorOffsetForNode(sourceNodeId) : { dx: 0, dy: 0 };
    const sourceTop = safeNumber(block.bridge?.sourceTop, block.top) + sourceShift.dy;
    const sourceBottom = safeNumber(block.bridge?.sourceBottom, block.bottom) + sourceShift.dy;
    const targetFrame = editableNodeFrame(terminalNodeId, terminalNodeX, targetTop, terminalNodeWidth, targetHeight);
    const sourceCoverInset = Math.max(
      safeNumber(branchOptions.sourceCoverInsetX, safeNumber(snapshot.layout?.branchSourceCoverInsetX, 1.5)),
      0
    );
    const avoidFlowModel = {
      x0: sourceX + sourceShift.dx - sourceCoverInset,
      x1: targetFrame.x + safeNumber(branchOptions.targetCoverInsetX, safeNumber(snapshot.layout?.branchTargetCoverInsetX, 14)),
      sourceTop,
      sourceBottom,
      targetTop: targetFrame.y,
      targetHeight,
      options: mergeOutflowRibbonOptions(branchOptions),
    };
    let html = renderTerminalCapRibbon({
      sourceX: sourceX + sourceShift.dx,
      sourceTop,
      sourceBottom,
      capX: targetFrame.x,
      capWidth: terminalNodeWidth,
      targetTop: targetFrame.y,
      targetHeight,
      flowColor,
      capColor: redNode,
      branchOptions,
    });
    html += renderEditableNodeRect(targetFrame, redNode);
    html += renderRightBranchLabel(block.item, block.box, targetFrame.x, terminalNodeWidth, labelColor, {
      labelId: terminalNodeId,
      density,
      defaultMode: "negative-parentheses",
      labelX,
      centerWrapped,
      lockLabelCenterY,
      labelCenterY: targetFrame.centerY,
      avoidFlowModel,
    });
    return html;
  };
  const renderRightExpenseBlock = (_nodeX, nodeWidthValue, block, targetTop, targetHeight, _labelX, fillColor, index) => {
    const terminalNodeX = rightTerminalNodeX + Math.max(nodeWidth - nodeWidthValue, 0);
    const branchOptions = resolveAdaptiveNegativeTerminalBranchOptions(
      standardTerminalBranchOptions,
      safeNumber(block.bridge?.sourceTop, block.top),
      safeNumber(block.bridge?.sourceBottom, block.bottom),
      targetTop,
      targetHeight,
      {
        index,
        count: Math.max(opexSlices.length, 1),
        laneBias: 0.04,
      }
    );
    return renderStandardTerminalBranchBlock({
      sourceX: opX + nodeWidth,
      sourceNodeId: "operating-expenses",
      terminalNodeX,
      terminalNodeWidth: nodeWidthValue,
      terminalNodeId: `opex-${index}`,
      block,
      targetTop,
      targetHeight,
      flowColor: fillColor,
      labelColor: redText,
      density: opexDensity,
      labelX: negativeTerminalLabelX,
      lockLabelCenterY: true,
      branchOptions,
    });
  };
  const renderCostBreakdownBlock = (block, targetTop, targetHeight, index) => {
    return renderStandardTerminalBranchBlock({
      sourceX: grossX + nodeWidth,
      sourceNodeId: "cost",
      terminalNodeX: costBreakdownX,
      terminalNodeWidth: nodeWidth,
      terminalNodeId: `cost-breakdown-${index}`,
      block,
      targetTop,
      targetHeight,
      flowColor: redFlow,
      labelColor: redText,
      density: costBreakdownSlices.length >= 3 ? "dense" : "regular",
      labelX: costBreakdownLabelSafeX,
      centerWrapped: false,
      lockLabelCenterY: true,
      branchOptions: resolvedCostBreakdownTerminalBranchOptions,
    });
  };
  const resolveSplitBranchBoundaryOptions = (baseOptions = {}, overrides = {}) => ({
    ...baseOptions,
    ...overrides,
    adaptiveHold: false,
    sourceHoldLength: 0,
    minSourceHoldLength: 0,
    maxSourceHoldLength: 0,
    sourceHoldDeltaReduction: 0,
    minAdaptiveSourceHoldLength: 0,
  });
  let costBreakdownFinalPackingApplied = false;
  const renderSharedTrunkCostBreakdownPair = (upperBlock, lowerBlock) => {
    if (!upperBlock || !lowerBlock) return "";
    const density = costBreakdownSlices.length >= 3 ? "dense" : "regular";
    const sourceShift = editorOffsetForNode("cost");
    const shiftFrameY = (frame, deltaY) => ({
      ...frame,
      y: frame.y + deltaY,
      top: frame.top + deltaY,
      bottom: frame.bottom + deltaY,
      centerY: frame.centerY + deltaY,
    });
    const upperTargetTop = safeNumber(upperBlock.box?.center, upperBlock.bridge.targetTop + upperBlock.bridge.targetHeight / 2) - upperBlock.bridge.targetHeight / 2;
    const lowerTargetTop = safeNumber(lowerBlock.box?.center, lowerBlock.bridge.targetTop + lowerBlock.bridge.targetHeight / 2) - lowerBlock.bridge.targetHeight / 2;
    let upperFrame = editableNodeFrame("cost-breakdown-0", costBreakdownX, upperTargetTop, nodeWidth, upperBlock.bridge.targetHeight);
    let lowerFrame = editableNodeFrame("cost-breakdown-1", costBreakdownX, lowerTargetTop, nodeWidth, lowerBlock.bridge.targetHeight);
    const desiredRenderGapY = scaleY(
      safeNumber(
        snapshot.layout?.costBreakdownRenderGapY,
        costBreakdownExpandedFanout
          ? costBreakdownSharesOpexColumn
            ? 36
            : 24
          : costBreakdownSharesOpexColumn
            ? 14
            : 10
      )
    );
    const currentRenderGapY = lowerFrame.y - (upperFrame.y + upperFrame.height);
    if (!costBreakdownFinalPackingApplied && currentRenderGapY < desiredRenderGapY) {
      let remainingGapY = desiredRenderGapY - currentRenderGapY;
      const lowerMaxY = costBreakdownMaxY - lowerFrame.height;
      const lowerShiftY = Math.min(Math.max(lowerMaxY - lowerFrame.y, 0), remainingGapY);
      if (lowerShiftY > 0.01) {
        lowerFrame = shiftFrameY(lowerFrame, lowerShiftY);
        remainingGapY -= lowerShiftY;
      }
      if (remainingGapY > 0.01) {
        const upperMinY = Math.max(
          costBreakdownTerminalTopFloor,
          costBreakdownSharesOpexColumn ? costBreakdownTerminalTopBarrierY + scaleY(8) : costBreakdownTerminalTopFloor
        );
        const upperShiftY = Math.min(Math.max(upperFrame.y - upperMinY, 0), remainingGapY);
        if (upperShiftY > 0.01) {
          upperFrame = shiftFrameY(upperFrame, -upperShiftY);
        }
      }
    }
    const sourceCoverInset = Math.max(
      safeNumber(resolvedCostBreakdownTerminalBranchOptions.sourceCoverInsetX, safeNumber(snapshot.layout?.branchSourceCoverInsetX, 1.5)),
      0
    );
    const resolvedBranchOptions = {
      ...mergeOutflowRibbonOptions(resolvedCostBreakdownTerminalBranchOptions),
      endCapWidth: 0,
      targetCoverInsetX: safeNumber(
        resolvedCostBreakdownTerminalBranchOptions.targetCoverInsetX,
        safeNumber(snapshot.layout?.branchTargetCoverInsetX, 14)
      ),
    };
    const mirroredResolvedBranchOptions = mirrorFlowBoundaryOptions(resolvedBranchOptions);
    const sourcePathX = grossX + nodeWidth + sourceShift.dx - sourceCoverInset;
    const upperSourceTop = safeNumber(upperBlock.bridge?.sourceTop, upperBlock.top) + sourceShift.dy;
    const upperSourceBottom = safeNumber(upperBlock.bridge?.sourceBottom, upperBlock.bottom) + sourceShift.dy;
    const lowerSourceTop = safeNumber(lowerBlock.bridge?.sourceTop, lowerBlock.top) + sourceShift.dy;
    const lowerSourceBottom = safeNumber(lowerBlock.bridge?.sourceBottom, lowerBlock.bottom) + sourceShift.dy;
    const sharedSeamY = (upperSourceBottom + lowerSourceTop) / 2;
    const targetCoverInsetX = resolvedBranchOptions.targetCoverInsetX;
    const upperTargetPathX = upperFrame.x + targetCoverInsetX;
    const lowerTargetPathX = lowerFrame.x + targetCoverInsetX;
    const sharedTrunkAvailableX = Math.max(
      Math.min(upperTargetPathX, lowerTargetPathX) - sourcePathX - safeNumber(snapshot.layout?.costBreakdownSharedTargetReserveX, 10),
      12
    );
    const sharedTrunkLength = clamp(
      safeNumber(
        snapshot.layout?.costBreakdownSharedTrunkLength,
        sharedTrunkAvailableX *
          safeNumber(
            snapshot.layout?.costBreakdownSharedTrunkFactor,
            costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.05 : 0.1) : 0.2
          )
      ),
      safeNumber(snapshot.layout?.costBreakdownMinSharedTrunkLength, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 4 : 8) : 18),
      Math.max(
        Math.min(
          sharedTrunkAvailableX,
          safeNumber(snapshot.layout?.costBreakdownMaxSharedTrunkLength, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 10 : 18) : 30)
        ),
        8
      )
    );
    const splitX = sourcePathX + sharedTrunkLength;
    const splitOuterBranchOptions = resolveSplitBranchBoundaryOptions(resolvedBranchOptions, {
      targetHoldFactor: safeNumber(snapshot.layout?.costBreakdownSplitOuterTargetHoldFactor, costBreakdownEarlySplitMode ? 0.03 : 0.05),
      minTargetHoldLength: safeNumber(snapshot.layout?.costBreakdownSplitOuterMinTargetHoldLength, costBreakdownEarlySplitMode ? 3 : 6),
      maxTargetHoldLength: safeNumber(snapshot.layout?.costBreakdownSplitOuterMaxTargetHoldLength, costBreakdownEarlySplitMode ? 8 : 12),
      startCurveFactor: safeNumber(snapshot.layout?.costBreakdownSplitOuterStartCurveFactor, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.36 : 0.22) : 0.12),
      endCurveFactor: safeNumber(snapshot.layout?.costBreakdownSplitOuterEndCurveFactor, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.5 : 0.38) : 0.3),
      minStartCurveFactor: safeNumber(snapshot.layout?.costBreakdownSplitOuterMinStartCurveFactor, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.22 : 0.14) : 0.08),
      maxStartCurveFactor: safeNumber(snapshot.layout?.costBreakdownSplitOuterMaxStartCurveFactor, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.46 : 0.28) : 0.18),
      minEndCurveFactor: safeNumber(snapshot.layout?.costBreakdownSplitOuterMinEndCurveFactor, 0.18),
      maxEndCurveFactor: safeNumber(snapshot.layout?.costBreakdownSplitOuterMaxEndCurveFactor, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.56 : 0.42) : 0.36),
      deltaScale: safeNumber(snapshot.layout?.costBreakdownSplitOuterDeltaScale, 0.92),
      deltaInfluence: safeNumber(snapshot.layout?.costBreakdownSplitOuterDeltaInfluence, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.034 : 0.024) : 0.036),
    });
    const splitInnerBranchOptions = resolveSplitBranchBoundaryOptions(resolvedBranchOptions, {
      targetHoldFactor: safeNumber(snapshot.layout?.costBreakdownSplitInnerTargetHoldFactor, costBreakdownEarlySplitMode ? 0.028 : 0.046),
      minTargetHoldLength: safeNumber(snapshot.layout?.costBreakdownSplitInnerMinTargetHoldLength, costBreakdownEarlySplitMode ? 2 : 4),
      maxTargetHoldLength: safeNumber(snapshot.layout?.costBreakdownSplitInnerMaxTargetHoldLength, costBreakdownEarlySplitMode ? 7 : 10),
      startCurveFactor: safeNumber(snapshot.layout?.costBreakdownSplitInnerStartCurveFactor, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.4 : 0.24) : 0.14),
      endCurveFactor: safeNumber(snapshot.layout?.costBreakdownSplitInnerEndCurveFactor, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.44 : 0.34) : 0.28),
      minStartCurveFactor: safeNumber(snapshot.layout?.costBreakdownSplitInnerMinStartCurveFactor, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.24 : 0.16) : 0.1),
      maxStartCurveFactor: safeNumber(snapshot.layout?.costBreakdownSplitInnerMaxStartCurveFactor, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.5 : 0.3) : 0.2),
      minEndCurveFactor: safeNumber(snapshot.layout?.costBreakdownSplitInnerMinEndCurveFactor, 0.18),
      maxEndCurveFactor: safeNumber(snapshot.layout?.costBreakdownSplitInnerMaxEndCurveFactor, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.48 : 0.38) : 0.34),
      deltaScale: safeNumber(snapshot.layout?.costBreakdownSplitInnerDeltaScale, 0.9),
      deltaInfluence: safeNumber(snapshot.layout?.costBreakdownSplitInnerDeltaInfluence, costBreakdownEarlySplitMode ? (costBreakdownExpandedFanout ? 0.03 : 0.02) : 0.03),
    });
    const mirroredSplitOuterBranchOptions = mirrorFlowBoundaryOptions(splitOuterBranchOptions);
    const mirroredSplitInnerBranchOptions = mirrorFlowBoundaryOptions(splitInnerBranchOptions);
    const upperPath = [
      `M ${sourcePathX} ${upperSourceTop}`,
      `L ${splitX} ${upperSourceTop}`,
      buildFlowBoundarySegment(splitX, upperSourceTop, upperTargetPathX, upperFrame.y, splitOuterBranchOptions),
      `L ${upperTargetPathX} ${upperFrame.y + upperFrame.height}`,
      buildFlowBoundarySegment(
        upperTargetPathX,
        upperFrame.y + upperFrame.height,
        splitX,
        sharedSeamY,
        mirroredSplitInnerBranchOptions
      ),
      `L ${sourcePathX} ${sharedSeamY}`,
      "Z",
    ].join(" ");
    const lowerPath = [
      `M ${sourcePathX} ${sharedSeamY}`,
      `L ${splitX} ${sharedSeamY}`,
      buildFlowBoundarySegment(splitX, sharedSeamY, lowerTargetPathX, lowerFrame.y, splitInnerBranchOptions),
      `L ${lowerTargetPathX} ${lowerFrame.y + lowerFrame.height}`,
      buildFlowBoundarySegment(
        lowerTargetPathX,
        lowerFrame.y + lowerFrame.height,
        splitX,
        lowerSourceBottom,
        mirroredSplitOuterBranchOptions
      ),
      `L ${sourcePathX} ${lowerSourceBottom}`,
      "Z",
    ].join(" ");
    let html = `<path d="${upperPath}" fill="${redFlow}" opacity="0.97"></path>`;
    html += `<path d="${lowerPath}" fill="${redFlow}" opacity="0.97"></path>`;
    html += renderEditableNodeRect(upperFrame, redNode);
    html += renderEditableNodeRect(lowerFrame, redNode);
    html += renderRightBranchLabel(upperBlock.item, upperBlock.box, upperFrame.x, nodeWidth, redText, {
      labelId: "cost-breakdown-0",
      density,
      defaultMode: "negative-parentheses",
      labelX: costBreakdownLabelSafeX,
      centerWrapped: false,
      lockLabelCenterY: true,
      labelCenterY: upperFrame.centerY,
    });
    html += renderRightBranchLabel(lowerBlock.item, lowerBlock.box, lowerFrame.x, nodeWidth, redText, {
      labelId: "cost-breakdown-1",
      density,
      defaultMode: "negative-parentheses",
      labelX: costBreakdownLabelSafeX,
      centerWrapped: false,
      lockLabelCenterY: true,
      labelCenterY: lowerFrame.centerY,
    });
    return html;
  };
  const renderOperatingProfitBreakdownCallout = () => {
    if (!operatingProfitBreakdown.length) return "";
    const boxX =
      snapshot.layout?.operatingProfitBreakdownX !== null && snapshot.layout?.operatingProfitBreakdownX !== undefined
        ? safeNumber(snapshot.layout?.operatingProfitBreakdownX) + leftShiftX
        : opX + 140;
    const boxY = layoutY(snapshot.layout?.operatingProfitBreakdownY, 554);
    const boxWidth = safeNumber(snapshot.layout?.operatingProfitBreakdownWidth, 232);
    const rowHeight = scaleY(safeNumber(snapshot.layout?.operatingProfitBreakdownRowHeight, 42));
    const paddingX = safeNumber(snapshot.layout?.operatingProfitBreakdownPaddingX, 16);
    const paddingTop = scaleY(safeNumber(snapshot.layout?.operatingProfitBreakdownPaddingTop, 18));
    const pointerX =
      snapshot.layout?.operatingProfitBreakdownPointerX !== null && snapshot.layout?.operatingProfitBreakdownPointerX !== undefined
        ? safeNumber(snapshot.layout?.operatingProfitBreakdownPointerX) + leftShiftX
        : boxX + boxWidth / 2;
    const pointerWidth = safeNumber(snapshot.layout?.operatingProfitBreakdownPointerWidth, 30);
    const pointerHeight = scaleY(safeNumber(snapshot.layout?.operatingProfitBreakdownPointerHeight, 16));
    const boxHeight = paddingTop * 2 + operatingProfitBreakdown.length * rowHeight;
    let html = `
      <path d="M ${pointerX - pointerWidth / 2} ${boxY} L ${pointerX} ${boxY - pointerHeight} L ${pointerX + pointerWidth / 2} ${boxY}" fill="#FFFFFF" stroke="#111111" stroke-width="2.4" stroke-linejoin="round"></path>
      <rect x="${boxX}" y="${boxY}" width="${boxWidth}" height="${boxHeight}" rx="16" fill="#FFFFFF" stroke="#111111" stroke-width="2.4"></rect>
    `;
    operatingProfitBreakdown.forEach((item, index) => {
      const rowY = boxY + paddingTop + rowHeight * index;
      const valueX = boxX + boxWidth - paddingX;
      const labelX = boxX + paddingX + (item.lockupKey ? safeNumber(item.labelOffsetX, 88) : 0);
      if (item.lockupKey) {
        html += renderBusinessLockup(item.lockupKey, boxX + paddingX, rowY - scaleY(safeNumber(item.lockupYOffset, 18)), {
          scale: safeNumber(item.lockupScale, 0.34),
        });
      }
      if (!item.hideLabel) {
        html += `<text x="${labelX}" y="${rowY + scaleY(10)}" font-size="18" font-weight="700" fill="${dark}">${escapeHtml(item.name)}</text>`;
      }
      html += `<text x="${valueX}" y="${rowY + scaleY(10)}" text-anchor="end" font-size="18" font-weight="700" fill="${greenText}">${escapeHtml(formatItemBillions(item, "plain"))}</text>`;
    });
    return html;
  };
  let revenueFrame;
  let grossFrame;
  let costFrame;
  let operatingFrame;
  let operatingExpenseFrame;
  let netFrame;
  const refreshEditableNodeFrames = () => {
    revenueFrame = editableNodeFrame("revenue", revenueX, revenueTop, nodeWidth, revenueHeight);
    grossFrame = editableNodeFrame("gross", grossX, grossTop, nodeWidth, grossHeight);
    costFrame = editableNodeFrame("cost", grossX, costTop, nodeWidth, costHeight);
    operatingFrame = editableNodeFrame("operating", opX, operatingLaneTop, nodeWidth, opHeight);
    operatingExpenseFrame = editableNodeFrame("operating-expenses", opX, opexTop, nodeWidth, opexHeight);
    netFrame = editableNodeFrame("net", netX, netTop, nodeWidth, netHeight);
  };
  refreshEditableNodeFrames();
  const refineLeadingNegativeExpansion = () => {
    const negativeEntries = [
      ...deductionBoxes
        .map((box, index) => {
          const sourceSlice = deductionSourceSlices[index] || deductionSlices[index];
          if (!box || !sourceSlice) return null;
          return {
            lane: "deduction",
            index,
            box,
            sourceSlice,
            minHeight: 0,
            sourceTop: opDeductionSourceBand.top,
            sourceBottom: opDeductionSourceBand.bottom,
            sourceX: operatingFrame.right,
            targetX: rightTerminalNodeX,
            sourceNodeId: "operating",
            targetNodeId: `deduction-${index}`,
            branchOptions: resolveDeductionTerminalBranchOptions(index),
          };
        })
        .filter(Boolean),
      ...opexBoxes
        .map((box, index) => {
          const sourceSlice = opexSourceSlices[index] || opexSlices[index];
          if (!box || !sourceSlice) return null;
          return {
            lane: "opex",
            index,
            box,
            sourceSlice,
            minHeight: 14,
            sourceTop: opexTop,
            sourceBottom: opexBottom,
            sourceX: operatingExpenseFrame.right,
            targetX: opexTargetX,
            sourceNodeId: "operating-expenses",
            targetNodeId: `opex-${index}`,
            branchOptions: standardTerminalBranchOptions,
          };
        })
        .filter(Boolean),
    ].sort((left, right) => left.box.center - right.box.center);
    if (negativeEntries.length < 2) return;
    const leadEntry = negativeEntries[0];
    const suffixEntries = negativeEntries.slice(1);
    const nextEntry = suffixEntries[0];
    if (!nextEntry) return;
    const sampleRatios = [0.18, 0.36, 0.56, 0.76, 0.92];
    const resolveEntryGeometry = (entry, centerShiftY = 0) => {
      const sourceSlice =
        entry.lane === "deduction"
          ? resolveDeductionTerminalSourceSlice(entry.index, entry.sourceSlice)
          : entry.sourceSlice;
      const sourceShift = layoutReferenceOffsetFor(entry.sourceNodeId);
      const targetShift = layoutReferenceOffsetFor(entry.targetNodeId);
      const sourceCoverInset = Math.max(
        safeNumber(entry.branchOptions.sourceCoverInsetX, safeNumber(snapshot.layout?.branchSourceCoverInsetX, 1.5)),
        0
      );
      const mergedBranchOptions = {
        ...mergeOutflowRibbonOptions(entry.branchOptions),
        endCapWidth: 0,
        targetCoverInsetX: safeNumber(
          entry.branchOptions.targetCoverInsetX,
          safeNumber(snapshot.layout?.branchTargetCoverInsetX, 14)
        ),
      };
      const bridge = constantThicknessBridge(
        sourceSlice,
        entry.box.center + centerShiftY,
        entry.minHeight,
        entry.sourceTop,
        entry.sourceBottom
      );
      const targetTop = bridge.targetTop + targetShift.dy;
      return {
        sourceX: entry.sourceX - sourceCoverInset + sourceShift.dx,
        sourceTop: bridge.sourceTop + sourceShift.dy,
        sourceBottom: bridge.sourceBottom + sourceShift.dy,
        targetX: entry.targetX + mergedBranchOptions.targetCoverInsetX + targetShift.dx,
        targetTop,
        targetBottom: targetTop + bridge.targetHeight,
        options: mergedBranchOptions,
      };
    };
    const leadGeometry = resolveEntryGeometry(leadEntry, 0);
    const suffixShiftHeadroomY = Math.max(
      terminalLayoutBottomLimit - Math.max(...suffixEntries.map((entry) => entry.box.bottom)),
      0
    );
    if (!(suffixShiftHeadroomY > 0.5)) return;
    const buildCandidates = (maxY, segments = 6) =>
      Array.from(
        new Set(
          [0, maxY, ...Array.from({ length: segments + 1 }, (_unused, index) => (maxY * index) / Math.max(segments, 1))].map(
            (value) => Number(clamp(value, 0, maxY).toFixed(2))
          )
        )
      );
    const candidateShiftYs = buildCandidates(
      Math.min(
        suffixShiftHeadroomY,
        scaleY(safeNumber(snapshot.layout?.leadingNegativeExpansionMaxShiftY, 88))
      ),
      7
    );
    const minExpansionY = scaleY(safeNumber(snapshot.layout?.leadingNegativeExpansionMinY, 18));
    const sourceGapY = scaleY(safeNumber(snapshot.layout?.leadingNegativeExpansionSourceGapY, 10));
    const preferredTargetGapBaseY = scaleY(
      safeNumber(snapshot.layout?.leadingNegativeExpansionPreferredTargetGapY, leadEntry.lane === "deduction" ? 96 : 82)
    );
    const minTargetGapY = scaleY(safeNumber(snapshot.layout?.leadingNegativeExpansionMinTargetGapY, 34));
    const maxTargetGapOvershootY = scaleY(safeNumber(snapshot.layout?.leadingNegativeExpansionMaxOvershootY, 30));
    const measureCorridor = (shiftY) => {
      const nextGeometry = resolveEntryGeometry(nextEntry, shiftY);
      const targetGapY = nextGeometry.targetTop - leadGeometry.targetBottom;
      let maxDeficitY = 0;
      let earlyMinGapY = Infinity;
      let lateMinGapY = Infinity;
      const sampleLeft = Math.max(leadGeometry.sourceX, nextGeometry.sourceX);
      const sampleRight = Math.min(leadGeometry.targetX, nextGeometry.targetX);
      if (sampleRight > sampleLeft + 4) {
        sampleRatios.forEach((ratio) => {
          const sampleX = sampleLeft + (sampleRight - sampleLeft) * ratio;
          const leadEnvelope = flowEnvelopeAtX(
            sampleX,
            leadGeometry.sourceX,
            leadGeometry.sourceTop,
            leadGeometry.sourceBottom,
            leadGeometry.targetX,
            leadGeometry.targetTop,
            leadGeometry.targetBottom,
            leadGeometry.options
          );
          const nextEnvelope = flowEnvelopeAtX(
            sampleX,
            nextGeometry.sourceX,
            nextGeometry.sourceTop,
            nextGeometry.sourceBottom,
            nextGeometry.targetX,
            nextGeometry.targetTop,
            nextGeometry.targetBottom,
            nextGeometry.options
          );
          if (!leadEnvelope || !nextEnvelope) return;
          const corridorGapY = nextEnvelope.top - leadEnvelope.bottom;
          const desiredGapY = sourceGapY + (preferredTargetGapBaseY - sourceGapY) * Math.pow(ratio, 1.34);
          maxDeficitY = Math.max(maxDeficitY, desiredGapY - corridorGapY);
          if (ratio <= 0.36) earlyMinGapY = Math.min(earlyMinGapY, corridorGapY);
          if (ratio >= 0.56) lateMinGapY = Math.min(lateMinGapY, corridorGapY);
        });
      }
      return {
        nextGeometry,
        targetGapY,
        maxDeficitY,
        earlyMinGapY,
        lateMinGapY,
      };
    };
    const currentGapProfile = measureCorridor(0);
    const currentTargetGapY = currentGapProfile.targetGapY;
    const activationGapY = scaleY(
      safeNumber(snapshot.layout?.leadingNegativeExpansionActivationGapY, leadEntry.lane === "deduction" ? 78 : 62)
    );
    const activationCorridorDeficitY = scaleY(
      safeNumber(snapshot.layout?.leadingNegativeExpansionActivationCorridorDeficitY, 16)
    );
    const insufficientCorridor =
      currentGapProfile.maxDeficitY > activationCorridorDeficitY ||
      currentGapProfile.lateMinGapY <
        preferredTargetGapBaseY * safeNumber(snapshot.layout?.leadingNegativeExpansionLateGapFloorFactor, 0.56);
    if (currentTargetGapY >= activationGapY && !insufficientCorridor) return;
    const preferredTargetGapY = Math.max(
      preferredTargetGapBaseY,
      currentTargetGapY +
        clamp(
          candidateShiftYs[candidateShiftYs.length - 1] * safeNumber(snapshot.layout?.leadingNegativeExpansionFactor, 0.68),
          minExpansionY,
          candidateShiftYs[candidateShiftYs.length - 1]
        )
    );
    const evaluateShift = (shiftY) => {
      const gapProfile = measureCorridor(shiftY);
      const nextGeometry = gapProfile.nextGeometry;
      const targetGapY = gapProfile.targetGapY;
      let score =
        Math.max(minTargetGapY - targetGapY, 0) * 180 +
        Math.abs(targetGapY - preferredTargetGapY) * 3.1 +
        shiftY * 0.12;
      const sampleLeft = Math.max(leadGeometry.sourceX, nextGeometry.sourceX);
      const sampleRight = Math.min(leadGeometry.targetX, nextGeometry.targetX);
      if (sampleRight > sampleLeft + 4) {
        sampleRatios.forEach((ratio) => {
          const sampleX = sampleLeft + (sampleRight - sampleLeft) * ratio;
          const leadEnvelope = flowEnvelopeAtX(
            sampleX,
            leadGeometry.sourceX,
            leadGeometry.sourceTop,
            leadGeometry.sourceBottom,
            leadGeometry.targetX,
            leadGeometry.targetTop,
            leadGeometry.targetBottom,
            leadGeometry.options
          );
          const nextEnvelope = flowEnvelopeAtX(
            sampleX,
            nextGeometry.sourceX,
            nextGeometry.sourceTop,
            nextGeometry.sourceBottom,
            nextGeometry.targetX,
            nextGeometry.targetTop,
            nextGeometry.targetBottom,
            nextGeometry.options
          );
          if (!leadEnvelope || !nextEnvelope) return;
          const corridorGapY = nextEnvelope.top - leadEnvelope.bottom;
          const desiredGapY = sourceGapY + (preferredTargetGapY - sourceGapY) * Math.pow(ratio, 1.34);
          const weight = 1.2 + ratio * 3.4;
          score += Math.max(desiredGapY - corridorGapY, 0) * 22 * weight;
          score += Math.max(corridorGapY - (desiredGapY + maxTargetGapOvershootY), 0) * 2.8 * weight;
        });
      }
      score += Math.max(sourceGapY - gapProfile.earlyMinGapY, 0) * 18;
      return score;
    };
    const baselineScore = evaluateShift(0);
    let bestShiftY = 0;
    let bestScore = baselineScore;
    candidateShiftYs.forEach((shiftY) => {
      const score = evaluateShift(shiftY);
      if (score < bestScore) {
        bestScore = score;
        bestShiftY = shiftY;
      }
    });
    if (!(bestShiftY > 0.5) || bestScore >= baselineScore - 1.5) return;
    suffixEntries.forEach((entry) => {
      if (entry.lane === "deduction") {
        deductionBoxes[entry.index] = shiftBoxCenter(deductionBoxes[entry.index], deductionBoxes[entry.index].center + bestShiftY);
      } else {
        opexBoxes[entry.index] = shiftBoxCenter(opexBoxes[entry.index], opexBoxes[entry.index].center + bestShiftY);
      }
    });
  };
  const refineSparseOpexLadderBalance = () => {
    if (deductionBoxes.length || costBreakdownSharesOpexColumn || opexBoxes.length !== 2) return;
    const firstBox = opexBoxes[0];
    const secondBox = opexBoxes[1];
    const firstSourceSlice = opexSourceSlices[0] || opexSlices[0];
    const secondSourceSlice = opexSourceSlices[1] || opexSlices[1];
    if (!firstBox || !secondBox || !firstSourceSlice || !secondSourceSlice) return;
    const currentNodeOffsetY = autoLayoutOffsetForNode("operating-expenses").dy;
    const currentTopGapY = safeNumber(firstBox.top, Infinity) - (opexBottom + currentNodeOffsetY);
    const currentInterGapY = safeNumber(secondBox.top, Infinity) - safeNumber(firstBox.bottom, -Infinity);
    const currentBranchSpreadY =
      (safeNumber(secondBox.center, 0) - (safeNumber(secondSourceSlice.center, 0) + currentNodeOffsetY)) -
      (safeNumber(firstBox.center, 0) - (safeNumber(firstSourceSlice.center, 0) + currentNodeOffsetY));
    const activationInterGapY = scaleY(safeNumber(snapshot.layout?.sparseOpexLadderActivationGapY, 244));
    const activationBranchSpreadY = scaleY(safeNumber(snapshot.layout?.sparseOpexLadderActivationBranchSpreadY, 316));
    if (currentTopGapY >= scaleY(safeNumber(snapshot.layout?.sparseOpexLadderTopGapActivationY, 10)) &&
        currentInterGapY < activationInterGapY &&
        currentBranchSpreadY < activationBranchSpreadY) {
      return;
    }
    const minInterGapY = scaleY(safeNumber(snapshot.layout?.sparseOpexLadderMinGapY, 92));
    const availableCompressionY = Math.max(currentInterGapY - minInterGapY, 0);
    const nodeDropMaxY = scaleY(safeNumber(snapshot.layout?.sparseOpexLadderNodeDropMaxY, 44));
    const topShiftMaxY = Math.max(
      0,
      Math.min(scaleY(safeNumber(snapshot.layout?.sparseOpexLadderTopShiftMaxY, 42)), availableCompressionY)
    );
    const bottomLiftMaxY = Math.max(
      0,
      Math.min(scaleY(safeNumber(snapshot.layout?.sparseOpexLadderBottomLiftMaxY, 520)), availableCompressionY)
    );
    if (!(nodeDropMaxY > 0.5 || topShiftMaxY > 0.5 || bottomLiftMaxY > 0.5)) return;
    const buildAxisCandidates = (maxY, segments = 6) =>
      Array.from(
        new Set(
          [0, maxY, ...Array.from({ length: segments + 1 }, (_unused, index) => (maxY * index) / Math.max(segments, 1))].map(
            (value) => Number(clamp(value, 0, maxY).toFixed(2))
          )
        )
      );
    const nodeDropCandidates = buildAxisCandidates(nodeDropMaxY, 5);
    const topShiftCandidates = buildAxisCandidates(topShiftMaxY, 5);
    const bottomLiftCandidates = buildAxisCandidates(bottomLiftMaxY, 8);
    const sparseAvailableSpanY = Math.max(
      terminalLayoutBottomLimit - Math.max(rightTerminalSummaryObstacleBottom, opexBottom + currentNodeOffsetY),
      1
    );
    const preferredTopGapY = scaleY(safeNumber(snapshot.layout?.sparseOpexLadderPreferredNodeGapY, 16));
    const minTopGapY = scaleY(safeNumber(snapshot.layout?.sparseOpexLadderMinNodeGapY, 4));
    const maxTopGapY = scaleY(safeNumber(snapshot.layout?.sparseOpexLadderMaxNodeGapY, 42));
    const preferredInterGapY = clamp(
      sparseAvailableSpanY * safeNumber(snapshot.layout?.sparseOpexLadderPreferredGapFactor, 0.2),
      scaleY(148),
      scaleY(228)
    );
    const maxInterGapY = Math.max(
      preferredInterGapY + scaleY(56),
      scaleY(safeNumber(snapshot.layout?.sparseOpexLadderMaxGapY, 296))
    );
    const preferredFirstBranchDropY = scaleY(safeNumber(snapshot.layout?.sparseOpexLadderPreferredFirstDropY, 54));
    const maxFirstBranchDropY = scaleY(safeNumber(snapshot.layout?.sparseOpexLadderMaxFirstDropY, 104));
    const preferredBranchSpreadY = preferredInterGapY + scaleY(safeNumber(snapshot.layout?.sparseOpexLadderBranchSpreadBufferY, 38));
    const maxBranchSpreadY = preferredBranchSpreadY + scaleY(safeNumber(snapshot.layout?.sparseOpexLadderMaxBranchSpreadOvershootY, 84));
    const preferredSecondBranchDropY = preferredFirstBranchDropY + preferredBranchSpreadY;
    const maxSecondBranchDropY = preferredSecondBranchDropY + scaleY(safeNumber(snapshot.layout?.sparseOpexLadderMaxSecondDropOvershootY, 110));
    const resolveCandidateGeometry = (sourceSlice, center, nodeDropY) => {
      const shiftedSourceSlice = {
        ...sourceSlice,
        center: safeNumber(sourceSlice.center, 0) + currentNodeOffsetY + nodeDropY,
      };
      const shiftedClampTop = opexTop + currentNodeOffsetY + nodeDropY;
      const shiftedClampBottom = opexBottom + currentNodeOffsetY + nodeDropY;
      const bridge = constantThicknessBridge(shiftedSourceSlice, center, 14, shiftedClampTop, shiftedClampBottom);
      return {
        targetTop: bridge.targetTop,
        targetHeight: bridge.targetHeight,
        targetBottom: bridge.targetTop + bridge.targetHeight,
        targetCenter: bridge.targetTop + bridge.targetHeight / 2,
      };
    };
    const evaluateCandidate = (nodeDropY, topShiftY, bottomLiftY) => {
      const firstGeometry = resolveCandidateGeometry(firstSourceSlice, firstBox.center + topShiftY, nodeDropY);
      const secondGeometry = resolveCandidateGeometry(secondSourceSlice, secondBox.center - bottomLiftY, nodeDropY);
      const nodeBottomY = opexBottom + currentNodeOffsetY + nodeDropY;
      const topGapY = firstGeometry.targetTop - nodeBottomY;
      const interGapY = secondGeometry.targetTop - firstGeometry.targetBottom;
      const firstBranchDropY = firstGeometry.targetCenter - (safeNumber(firstSourceSlice.center, 0) + currentNodeOffsetY + nodeDropY);
      const secondBranchDropY = secondGeometry.targetCenter - (safeNumber(secondSourceSlice.center, 0) + currentNodeOffsetY + nodeDropY);
      const branchSpreadY = secondBranchDropY - firstBranchDropY;
      let score =
        Math.max(minTopGapY - topGapY, 0) * 240 +
        Math.max(topGapY - maxTopGapY, 0) * 74 +
        Math.abs(topGapY - preferredTopGapY) * 8.2 +
        Math.max(minInterGapY - interGapY, 0) * 210 +
        Math.max(interGapY - maxInterGapY, 0) * 92 +
        Math.abs(interGapY - preferredInterGapY) * 2.4 +
        Math.max(firstBranchDropY - maxFirstBranchDropY, 0) * 128 +
        Math.abs(firstBranchDropY - preferredFirstBranchDropY) * 5.2 +
        Math.max(branchSpreadY - maxBranchSpreadY, 0) * 96 +
        Math.abs(branchSpreadY - preferredBranchSpreadY) * 2.8 +
        Math.max(secondBranchDropY - maxSecondBranchDropY, 0) * 84 +
        Math.abs(secondBranchDropY - preferredSecondBranchDropY) * 2.1;
      score += nodeDropY * 0.1 + topShiftY * 0.12 + bottomLiftY * 0.08;
      return score;
    };
    const baselineScore = evaluateCandidate(0, 0, 0);
    let bestCandidate = {
      nodeDropY: 0,
      topShiftY: 0,
      bottomLiftY: 0,
      score: baselineScore,
    };
    nodeDropCandidates.forEach((nodeDropY) => {
      topShiftCandidates.forEach((topShiftY) => {
        bottomLiftCandidates.forEach((bottomLiftY) => {
          if (topShiftY + bottomLiftY > availableCompressionY + 0.01) return;
          const score = evaluateCandidate(nodeDropY, topShiftY, bottomLiftY);
          if (score < bestCandidate.score) {
            bestCandidate = {
              nodeDropY,
              topShiftY,
              bottomLiftY,
              score,
            };
          }
        });
      });
    });
    if (bestCandidate.score >= baselineScore - 1.5) return;
    if (bestCandidate.nodeDropY > 0.5) {
      setAutoLayoutNodeOffset("operating-expenses", { dy: currentNodeOffsetY + bestCandidate.nodeDropY });
    }
    if (bestCandidate.topShiftY > 0.5 && opexBoxes[0]) {
      opexBoxes[0] = shiftBoxCenter(opexBoxes[0], opexBoxes[0].center + bestCandidate.topShiftY);
    }
    if (bestCandidate.bottomLiftY > 0.5 && opexBoxes[1]) {
      opexBoxes[1] = shiftBoxCenter(opexBoxes[1], opexBoxes[1].center - bestCandidate.bottomLiftY);
    }
  };
  refinePrimaryNegativeLead();
  refineLeadingNegativeExpansion();
  if (costBreakdownSharesOpexColumn) {
    alignOpexSummaryToNode();
    refineSharedNegativeLadder();
    refinePrimaryNegativeLead();
  }
  alignOpexSummaryToNode();
  shiftOpexGroupDownForSummaryClearance();
  refineSparseOpexLadderBalance();
  alignOpexSummaryToNode();
  shiftOpexGroupDownForSummaryClearance();
  if (costBreakdownSharesOpexColumn && costBreakdownBoxes.length) {
    const opexSummaryMetrics = resolveOpexSummaryMetrics(layoutReferenceOffsetFor("operating-expenses"));
    const firstCostBreakdownTopY = Math.min(
      ...costBreakdownBoxes.filter(Boolean).map((box, index) => {
        const shift = layoutReferenceOffsetFor(`cost-breakdown-${index}`);
        const clearanceHeight = Math.max(
          safeNumber(costBreakdownGapHeights[index], box.height),
          safeNumber(costBreakdownPackingHeights[index], box.height),
          safeNumber(box.height, 0),
          1
        );
        return safeNumber(box.center, Infinity) + shift.dy - clearanceHeight / 2;
      })
    );
    const desiredCostBreakdownTopY =
      opexSummaryMetrics.bottom +
      scaleY(
        safeNumber(
          snapshot.layout?.opexSummaryToCostBreakdownGapY,
          costBreakdownSlices.length === 2 && costBreakdownSharesOpexColumn ? 86 : 34
        )
      );
    const costBreakdownShiftY = desiredCostBreakdownTopY - firstCostBreakdownTopY;
    if (costBreakdownShiftY > 0.5) {
      shiftCostBreakdownGroupDown(costBreakdownShiftY + scaleY(2));
      maintainCostBreakdownNodeGap();
    }
    alignOpexSummaryToNode();
  }
  if (costBreakdownSharesOpexColumn && costBreakdownBoxes.length >= 2 && opexBoxes.length) {
    const relevantOpexIndexes = opexBoxes
      .map((box, index) => ({ box, index }))
      .filter((entry) => entry.box)
      .slice(0, Math.min(opexBoxes.length, 2))
      .map((entry) => entry.index);
    if (relevantOpexIndexes.length) {
      const computeFirstCostBreakdownTopY = () =>
        Math.min(
          ...costBreakdownBoxes.filter(Boolean).map((box, index) => {
            const shift = layoutReferenceOffsetFor(`cost-breakdown-${index}`);
            return safeNumber(box.top, Infinity) + shift.dy;
          })
        );
      const currentNodeShiftY = autoLayoutOffsetForNode("operating-expenses").dy;
      const summaryObstacle = resolveOpexSummaryObstacleRect(layoutReferenceOffsetFor("operating-expenses"), opexSummaryAutoLiftY, {
        padX: safeNumber(snapshot.layout?.costBreakdownOpexRibbonObstaclePadX, 10),
        padY: safeNumber(snapshot.layout?.costBreakdownOpexRibbonObstaclePadY, 8),
      });
      let summaryGapY = computeFirstCostBreakdownTopY() - summaryObstacle.bottom;
      const preferredSummaryGapY = scaleY(
        safeNumber(snapshot.layout?.sharedOpexClusterPreferredSummaryGapY, costBreakdownBoxes.length >= 2 ? 42 : 32)
      );
      const minSummaryGapY = scaleY(
        safeNumber(snapshot.layout?.sharedOpexClusterMinSummaryGapY, costBreakdownBoxes.length >= 2 ? 26 : 20)
      );
      if (summaryGapY < preferredSummaryGapY - 0.5) {
        const appliedCostShiftY = shiftCostBreakdownGroupDown(preferredSummaryGapY - summaryGapY + scaleY(2));
        if (appliedCostShiftY > 0.01) {
          maintainCostBreakdownNodeGap();
          summaryGapY += appliedCostShiftY;
        }
      }
      const currentTopGapY =
        Math.min(...relevantOpexIndexes.map((index) => safeNumber(opexBoxes[index]?.top, Infinity))) - (opexBottom + currentNodeShiftY);
      const currentAverageBranchDropY =
        relevantOpexIndexes.reduce((sum, index) => {
          const box = opexBoxes[index];
          const sourceSlice = opexSourceSlices[index] || opexSlices[index];
          if (!box || !sourceSlice) return sum;
          return sum + (safeNumber(box.center, 0) - (safeNumber(sourceSlice.center, 0) + currentNodeShiftY));
        }, 0) / Math.max(relevantOpexIndexes.length, 1);
      const preferredTopGapY = scaleY(
        safeNumber(snapshot.layout?.sharedOpexClusterPreferredTopGapY, costBreakdownBoxes.length >= 2 ? 100 : 92)
      );
      const preferredBranchDropY = scaleY(
        safeNumber(snapshot.layout?.sharedOpexClusterPreferredBranchDropY, opexBoxes.length <= 2 ? 146 : 138)
      );
      const requestedNodeDropY = Math.max(
        currentTopGapY - preferredTopGapY,
        currentAverageBranchDropY - preferredBranchDropY,
        0
      );
      const nodeDropMaxY = Math.max(
        0,
        Math.min(
          scaleY(safeNumber(snapshot.layout?.sharedOpexClusterNodeDropMaxY, 28)),
          summaryGapY - minSummaryGapY
        )
      );
      const appliedNodeDropY = clamp(requestedNodeDropY, 0, nodeDropMaxY);
      if (appliedNodeDropY > 0.5) {
        setAutoLayoutNodeOffset("operating-expenses", { dy: currentNodeShiftY + appliedNodeDropY });
        alignOpexSummaryToNode();
        repelCostBreakdownFromOpexSummary();
      }
    }
  }
  const refineCostStageElbowBalance = () => {
    if (!(showCostBridge && costBreakdownBoxes.length)) return;
    const leadCostBreakdownEntry = costBreakdownBoxes
      .map((box, index) => ({
        box,
        index,
        sourceSlice: costBreakdownSourceSlices[index] || costBreakdownSlices[index] || null,
      }))
      .filter((entry) => entry.box && entry.sourceSlice)
      .sort(
        (left, right) =>
          safeNumber(left.sourceSlice?.top, Infinity) - safeNumber(right.sourceSlice?.top, Infinity) || left.index - right.index
      )[0];
    if (!leadCostBreakdownEntry) return;
    const costShift = layoutReferenceOffsetFor("cost");
    const grossShift = layoutReferenceOffsetFor("gross");
    const targetShift = layoutReferenceOffsetFor(`cost-breakdown-${leadCostBreakdownEntry.index}`);
    const leadSourceHeight = Math.max(
      safeNumber(leadCostBreakdownEntry.sourceSlice?.height, 0),
      safeNumber(leadCostBreakdownEntry.box?.height, 0),
      1
    );
    const leadBridge = constantThicknessBridge(
      leadCostBreakdownEntry.sourceSlice,
      safeNumber(leadCostBreakdownEntry.box?.center, safeNumber(leadCostBreakdownEntry.sourceSlice?.center, 0)),
      10,
      costTop,
      costBottom
    );
    const leadTargetTopY = safeNumber(leadBridge?.targetTop, safeNumber(leadCostBreakdownEntry.box?.top, 0)) + targetShift.dy;
    const leadDropHeightRatio = clamp(
      safeNumber(
        snapshot.layout?.costStageLeadBreakdownDropHeightRatio,
        costBreakdownBoxes.length >= 5
          ? 0.26
          : costBreakdownBoxes.length === 4
            ? 0.24
            : costBreakdownBoxes.length === 3
              ? 0.22
              : 0.18
      ),
      0.1,
      0.42
    );
    const currentLeadTopDropY =
      leadTargetTopY -
      (safeNumber(leadCostBreakdownEntry.sourceSlice?.top, 0) + costShift.dy);
    const desiredLeadTopDropY = clamp(
      Math.max(
        scaleY(
          safeNumber(
            snapshot.layout?.costStageLeadBreakdownMinTopDropY,
            costBreakdownBoxes.length >= 5
              ? 64
              : costBreakdownBoxes.length === 4
                ? 56
                : costBreakdownBoxes.length === 3
                  ? 48
                  : costBreakdownBoxes.length === 2
                    ? 40
                    : 30
          )
        ),
        leadSourceHeight * leadDropHeightRatio
      ) +
        lowerRightPressureY *
          safeNumber(
            snapshot.layout?.costStageLeadBreakdownDropPressureFactor,
            costBreakdownBoxes.length >= 4 ? 0.14 : 0.1
          ),
      scaleY(24),
      Math.max(
        scaleY(safeNumber(snapshot.layout?.costStageLeadBreakdownMaxTopDropY, costBreakdownBoxes.length >= 4 ? 92 : 74)),
        leadSourceHeight * safeNumber(snapshot.layout?.costStageLeadBreakdownMaxHeightRatio, 0.42)
      )
    );
    const requestedLiftY = Math.max(desiredLeadTopDropY - currentLeadTopDropY, 0);
    const currentVisibleCostGapY =
      costTop + costShift.dy - (grossBottom + grossShift.dy);
    const retainedGapFactor = clamp(
      safeNumber(snapshot.layout?.costStageLiftRetainedGapFactor, costBreakdownBoxes.length >= 3 ? 0.62 : 0.72),
      0.35,
      1
    );
    const retainedCostGapY = Math.max(
      costMinGapFromGross,
      desiredCostGapFromGrossY * retainedGapFactor,
      scaleY(safeNumber(snapshot.layout?.costStageLiftGuardGapY, costBreakdownBoxes.length >= 3 ? 26 : 22))
    );
    const availableLiftY = Math.max(currentVisibleCostGapY - retainedCostGapY, 0);
    const appliedLiftY = Math.min(
      requestedLiftY,
      availableLiftY,
      scaleY(
        safeNumber(
          snapshot.layout?.costStageElbowLiftMaxY,
          costBreakdownBoxes.length >= 5 ? 34 : costBreakdownBoxes.length >= 3 ? 28 : 22
        )
      )
    );
    if (!(requestedLiftY > 0.5)) return;
    if (!(appliedLiftY > 0.5)) return;
    const currentAutoCostShiftY = autoLayoutOffsetForNode("cost").dy;
    setAutoLayoutNodeOffset("cost", { dy: currentAutoCostShiftY - appliedLiftY });
  };
  const refineCostStageInboundSmoothness = () => {
    if (!showCostBridge) return;
    const costShift = layoutReferenceOffsetFor("cost");
    const grossShift = layoutReferenceOffsetFor("gross");
    const currentVisibleCostGapY = costTop + costShift.dy - (grossBottom + grossShift.dy);
    const preferredVisibleCostGapY = scaleY(
      safeNumber(
        snapshot.layout?.costStageSmoothPreferredGrossGapY,
        costBreakdownBoxes.length >= 3 ? 164 : costBreakdownBoxes.length ? 172 : 188
      )
    );
    const activationToleranceY = scaleY(safeNumber(snapshot.layout?.costStageSmoothActivationToleranceY, 10));
    if (!(currentVisibleCostGapY > preferredVisibleCostGapY + activationToleranceY)) return;
    const retainedVisibleCostGapY = Math.max(
      costMinGapFromGross,
      scaleY(safeNumber(snapshot.layout?.costStageSmoothMinGrossGapY, costBreakdownBoxes.length >= 3 ? 128 : 140))
    );
    const availableLiftY = Math.max(currentVisibleCostGapY - retainedVisibleCostGapY, 0);
    const requestedLiftY = Math.max(currentVisibleCostGapY - preferredVisibleCostGapY, 0);
    const appliedLiftY = Math.min(
      requestedLiftY,
      availableLiftY,
      scaleY(
        safeNumber(
          snapshot.layout?.costStageSmoothInboundLiftMaxY,
          costBreakdownBoxes.length >= 3 ? 64 : costBreakdownBoxes.length ? 52 : 40
        )
      )
    );
    if (!(appliedLiftY > 0.5)) return;
    const currentAutoCostShiftY = autoLayoutOffsetForNode("cost").dy;
    setAutoLayoutNodeOffset("cost", { dy: currentAutoCostShiftY - appliedLiftY });
  };
  const refineNegativeTerminalElbowSmoothness = () => {
    const entries = [
      ...deductionBoxes.map((box, index) => {
        const sourceSlice = deductionSourceSlices[index] || deductionSlices[index];
        if (!box || !sourceSlice) return null;
        return {
          lane: "deduction",
          index,
          box,
          sourceSlice,
          sourceNodeId: "operating",
          targetNodeId: `deduction-${index}`,
          height: Math.max(safeNumber(box.height, 0), deductionSlices[index]?.item?.name === "Other" ? 6 : 12),
        };
      }),
      ...opexBoxes.map((box, index) => {
        const sourceSlice = opexSourceSlices[index] || opexSlices[index];
        if (!box || !sourceSlice) return null;
        return {
          lane: "opex",
          index,
          box,
          sourceSlice,
          sourceNodeId: "operating-expenses",
          targetNodeId: `opex-${index}`,
          height: Math.max(safeNumber(box.height, 0), 14),
        };
      }),
    ]
      .filter(Boolean)
      .sort((left, right) => left.box.center - right.box.center || left.index - right.index);
    if (!entries.length) return;
    const minTopY = Math.max(
      rightTerminalSummaryObstacleBottom,
      netBottom + scaleY(safeNumber(snapshot.layout?.negativeTerminalSmoothMinOffsetFromNetY, 18))
    );
    const minGapY = Math.max(
      rightTerminalSeparationGap,
      scaleY(safeNumber(snapshot.layout?.negativeTerminalSmoothMinGapY, entries.length >= 4 ? 30 : 24))
    );
    const deductionMaxLiftY = scaleY(
      safeNumber(snapshot.layout?.negativeTerminalSmoothMaxLiftY, entries.length >= 4 ? 168 : entries.length >= 3 ? 132 : 96)
    );
    const opexNeedsElbowLift = entries
      .filter((entry) => entry.lane === "opex")
      .some((entry) => {
        const sourceShift = layoutReferenceOffsetFor(entry.sourceNodeId);
        const targetShift = layoutReferenceOffsetFor(entry.targetNodeId);
        const sourceCenterY = safeNumber(entry.sourceSlice.center, entry.box.center) + sourceShift.dy;
        const renderedCenterY = safeNumber(entry.box.center, 0) + targetShift.dy;
        const activationDropY = scaleY(
          safeNumber(
            snapshot.layout?.negativeTerminalSmoothOpexGroupActivationDropY,
            opexBoxes.length <= 2 ? 330 : 280
          )
        );
        return renderedCenterY - sourceCenterY > activationDropY;
      });
    const opexMaxLiftY = scaleY(
      safeNumber(
        snapshot.layout?.negativeTerminalSmoothOpexMaxLiftY,
        opexNeedsElbowLift
          ? opexBoxes.length <= 2
            ? 300
            : opexBoxes.length >= 4
              ? 168
              : 220
          : entries.length >= 4
            ? 168
            : entries.length >= 3
              ? 132
              : 96
      )
    );
    const deductionActivationOvershootY = scaleY(
      safeNumber(snapshot.layout?.negativeTerminalSmoothActivationOvershootY, 32)
    );
    const opexActivationOvershootY = scaleY(
      safeNumber(
        snapshot.layout?.negativeTerminalSmoothOpexActivationOvershootY,
        opexNeedsElbowLift ? 14 : 32
      )
    );
    let previousCenter = null;
    let previousHeight = 0;
    const nextCenters = entries.map((entry) => {
      const sourceShift = layoutReferenceOffsetFor(entry.sourceNodeId);
      const targetShift = layoutReferenceOffsetFor(entry.targetNodeId);
      const sourceCenterY = safeNumber(entry.sourceSlice.center, entry.box.center) + sourceShift.dy;
      const renderedCenterY = safeNumber(entry.box.center, 0) + targetShift.dy;
      const preferredDropY =
        entry.lane === "opex"
          ? scaleY(
              safeNumber(
                snapshot.layout?.negativeTerminalSmoothOpexPreferredDropY,
                opexNeedsElbowLift
                  ? 68 + entry.index * (opexBoxes.length <= 2 ? 124 : 78)
                  : 132 + entry.index * (opexBoxes.length <= 2 ? 112 : 88)
              )
            )
          : scaleY(
              safeNumber(
                snapshot.layout?.negativeTerminalSmoothDeductionPreferredDropY,
                88 + entry.index * (deductionBoxes.length <= 2 ? 58 : 46)
              )
            );
      const overshootY = renderedCenterY - (sourceCenterY + preferredDropY);
      const maximumLiftY = entry.lane === "opex" ? opexMaxLiftY : deductionMaxLiftY;
      const activationOvershootY =
        entry.lane === "opex" ? opexActivationOvershootY : deductionActivationOvershootY;
      const requestedLiftY =
        overshootY > activationOvershootY
          ? Math.min(overshootY - activationOvershootY * 0.35, maximumLiftY)
          : 0;
      const preferredCenter = entry.box.center - Math.max(requestedLiftY, 0);
      const entryMinCenter = Math.max(
        minTopY + entry.height / 2,
        previousCenter === null ? -Infinity : previousCenter + (previousHeight + entry.height) / 2 + minGapY
      );
      const nextCenter = entryMinCenter <= entry.box.center
        ? clamp(preferredCenter, entryMinCenter, entry.box.center)
        : entry.box.center;
      previousCenter = nextCenter;
      previousHeight = entry.height;
      return nextCenter;
    });
    let moved = false;
    entries.forEach((entry, orderIndex) => {
      const nextCenter = nextCenters[orderIndex];
      if (!(entry.box.center - nextCenter > 0.5)) return;
      moved = true;
      if (entry.lane === "deduction") {
        deductionBoxes[entry.index] = shiftBoxCenter(entry.box, nextCenter);
      } else {
        opexBoxes[entry.index] = shiftBoxCenter(entry.box, nextCenter);
      }
    });
    if (moved && costBreakdownBoxes.length) {
      maintainCostBreakdownNodeGap();
    }
  };
  const refineCostBreakdownTerminalFanSmoothness = () => {
    if (!costBreakdownBoxes.length || !costBreakdownSourceSlices.length) return;
    const sourceShift = combinedNodeOffsetFor("cost");
    const minimumGapY = scaleY(
      safeNumber(snapshot.layout?.costBreakdownTerminalSmoothMinGapY, costBreakdownBoxes.length >= 4 ? 18 : 24)
    );
    const activationOvershootY = scaleY(
      safeNumber(snapshot.layout?.costBreakdownTerminalSmoothActivationOvershootY, 12)
    );
    const maximumLiftY = scaleY(
      safeNumber(snapshot.layout?.costBreakdownTerminalSmoothMaxLiftY, costBreakdownBoxes.length >= 3 ? 184 : 148)
    );
    let previousCenter = null;
    let previousHeight = 0;
    costBreakdownBoxes.forEach((box, index) => {
      const sourceSlice = costBreakdownSourceSlices[index] || costBreakdownSlices[index];
      if (!box || !sourceSlice) return;
      const targetShift = layoutReferenceOffsetFor(`cost-breakdown-${index}`);
      const renderedSourceBridge = constantThicknessBridge(
        sourceSlice,
        box.center,
        10,
        costTop,
        costBottom
      );
      const sourceCenterY =
        (safeNumber(renderedSourceBridge.sourceTop, 0) +
          safeNumber(renderedSourceBridge.sourceBottom, 0)) /
          2 +
        sourceShift.dy;
      const renderedCenterY = safeNumber(box.center, 0) + targetShift.dy;
      const preferredDropY = scaleY(
        safeNumber(
          snapshot.layout?.costBreakdownTerminalSmoothPreferredDropY,
          84 + index * 86 - index * index * 10
        )
      );
      const overshootY = renderedCenterY - (sourceCenterY + preferredDropY);
      const requestedLiftY =
        overshootY > activationOvershootY
          ? Math.min(overshootY - activationOvershootY * 0.35, maximumLiftY)
          : 0;
      const preferredCenterY = box.center - Math.max(requestedLiftY, 0);
      const minimumCenterY = Math.max(
        costBreakdownTerminalTopFloor + box.height / 2,
        costBreakdownOpexSummaryBottom + scaleY(12) + box.height / 2,
        previousCenter === null
          ? -Infinity
          : previousCenter + (previousHeight + box.height) / 2 + minimumGapY
      );
      if (minimumCenterY <= box.center) {
        costBreakdownBoxes[index] = shiftBoxCenter(
          box,
          clamp(preferredCenterY, minimumCenterY, box.center)
        );
      }
      const resolvedBox = costBreakdownBoxes[index] || box;
      previousCenter = resolvedBox.center;
      previousHeight = resolvedBox.height;
    });
  };
  refineCostStageInboundSmoothness();
  refineCostStageElbowBalance();
  refineNegativeTerminalElbowSmoothness();
  const rebalanceNegativeTerminalLabelClearance = () => {
    const labelGapY = scaleY(safeNumber(snapshot.layout?.rightTerminalLabelClearanceGapY, 8));
    const minTopY = Math.max(
      rightTerminalSummaryObstacleBottom,
      netBottom + scaleY(safeNumber(snapshot.layout?.rightTerminalLabelClearanceMinOffsetFromNetY, 18))
    );
    const getEntryBox = (entry) => (entry.lane === "deduction" ? deductionBoxes[entry.index] : opexBoxes[entry.index]);
    const setEntryBoxCenter = (entry, nextCenterY) => {
      const currentBox = getEntryBox(entry);
      if (!currentBox) return;
      const nextBox = shiftBoxCenter(currentBox, nextCenterY);
      if (entry.lane === "deduction") {
        deductionBoxes[entry.index] = nextBox;
      } else {
        opexBoxes[entry.index] = nextBox;
      }
      entry.box = nextBox;
    };
    const buildEntries = () => {
      const entries = [];
      deductionBoxes.forEach((box, index) => {
        const slice = deductionSourceSlices[index] || deductionSlices[index];
        if (!box || !slice?.item) return;
        entries.push({
          lane: "deduction",
          index,
          box,
          spec: resolveRightBranchLabelSpec(slice.item, rightTerminalNodeX, nodeWidth, {
            density: deductionSlices.length >= 3 ? "dense" : "regular",
            defaultMode: "negative-parentheses",
            labelX: negativeTerminalLabelX,
          }),
        });
      });
      opexBoxes.forEach((box, index) => {
        const slice = opexSourceSlices[index] || opexSlices[index];
        if (!box || !slice?.item) return;
        entries.push({
          lane: "opex",
          index,
          box,
          spec: resolveRightBranchLabelSpec(slice.item, rightTerminalNodeX, nodeWidth, {
            density: opexDensity,
            defaultMode: "negative-parentheses",
          }),
        });
      });
      return entries.sort((left, right) => left.box.center - right.box.center || left.index - right.index);
    };
    const shiftEntryRange = (entries, startIndex, endIndex, deltaY) => {
      if (!(Math.abs(deltaY) > 0.01)) return;
      for (let index = startIndex; index <= endIndex; index += 1) {
        const entry = entries[index];
        if (!entry) continue;
        setEntryBoxCenter(entry, safeNumber(getEntryBox(entry)?.center, entry.box.center) + deltaY);
      }
    };
    for (let pass = 0; pass < 4; pass += 1) {
      const entries = buildEntries();
      let moved = false;
      for (let index = 0; index < entries.length - 1; index += 1) {
        const upper = entries[index];
        const lower = entries[index + 1];
        if (!upper?.box || !lower?.box) continue;
        const horizontalOverlapX =
          Math.min(upper.spec.labelX + upper.spec.blockWidth, lower.spec.labelX + lower.spec.blockWidth) -
          Math.max(upper.spec.labelX, lower.spec.labelX);
        if (!(horizontalOverlapX > 1)) continue;
        const upperBottomY = safeNumber(upper.box.center, 0) + upper.spec.collisionHeight / 2;
        const lowerTopY = safeNumber(lower.box.center, 0) - lower.spec.collisionHeight / 2;
        const deficitY = upperBottomY + labelGapY - lowerTopY;
        if (!(deficitY > 0.5)) continue;
        const prefixTopY = entries
          .slice(0, index + 1)
          .reduce((minValue, entry) => Math.min(minValue, safeNumber(getEntryBox(entry)?.top, Infinity)), Infinity);
        const suffixBottomY = entries
          .slice(index + 1)
          .reduce((maxValue, entry) => Math.max(maxValue, safeNumber(getEntryBox(entry)?.bottom, -Infinity)), -Infinity);
        const availableUpY = Math.max(prefixTopY - minTopY, 0);
        const availableDownY = Math.max(terminalLayoutBottomLimit - suffixBottomY, 0);
        let shiftDownY = Math.min(deficitY * 0.72, availableDownY);
        let remainingDeficitY = deficitY - shiftDownY;
        let shiftUpY = Math.min(remainingDeficitY, availableUpY);
        remainingDeficitY -= shiftUpY;
        if (remainingDeficitY > 0.01 && availableDownY > shiftDownY) {
          const extraDownY = Math.min(remainingDeficitY, availableDownY - shiftDownY);
          shiftDownY += extraDownY;
          remainingDeficitY -= extraDownY;
        }
        if (remainingDeficitY > 0.01 && availableUpY > shiftUpY) {
          const extraUpY = Math.min(remainingDeficitY, availableUpY - shiftUpY);
          shiftUpY += extraUpY;
        }
        if (shiftUpY > 0.01) {
          shiftEntryRange(entries, 0, index, -shiftUpY);
        }
        if (shiftDownY > 0.01) {
          shiftEntryRange(entries, index + 1, entries.length - 1, shiftDownY);
        }
        if (shiftUpY > 0.01 || shiftDownY > 0.01) {
          moved = true;
        }
      }
      if (!moved) break;
    }
  };
  rebalanceNegativeTerminalLabelClearance();
  const compactTwoItemOpexTerminalFan = () => {
    if (
      opexBoxes.length !== 2 ||
      !rawBelowOperatingItems.length ||
      rawCostBreakdown.length < 2 ||
      snapshot.layout?.compactTwoItemOpexTerminalFan === false
    ) {
      return;
    }
    const upper = opexBoxes[0];
    const lower = opexBoxes[1];
    if (!upper || !lower) return;
    const currentGapY = lower.top - upper.bottom;
    const maxGapY = scaleY(
      safeNumber(
        snapshot.layout?.twoItemOpexTerminalFanMaxGapY,
        hasExpandedPreDetailRevenueStack ? 142 : 164
      )
    );
    if (!(currentGapY > maxGapY + 0.5)) return;
    const availableLiftY = Math.max(lower.top - (upper.bottom + maxGapY), 0);
    const minLowerCenterY = upper.bottom + maxGapY + lower.height / 2;
    const nextCenterY = Math.max(lower.center - availableLiftY, minLowerCenterY);
    if (!(lower.center - nextCenterY > 0.5)) return;
    opexBoxes[1] = shiftBoxCenter(lower, nextCenterY);
  };
  compactTwoItemOpexTerminalFan();
  const balanceOperatingStageSplit = () => {
    if (
      snapshot.layout?.disableOperatingStageSplitBalance === true ||
      hasOperatingLoss ||
      !showOperatingOutcomeBridge ||
      rawPositiveAdjustments.length > 0 ||
      !(opexHeight > 0.5)
    ) {
      return 0;
    }
    const grossShiftY = balancedLayoutOffsetForNode("gross").dy;
    const operatingShiftY = balancedLayoutOffsetForNode("operating").dy;
    const opexShiftY = balancedLayoutOffsetForNode("operating-expenses").dy;
    const visibleGrossTop = grossTop + grossShiftY;
    const upperOpeningY = visibleGrossTop - (operatingLaneTop + operatingShiftY);
    const lowerOpeningY = opexTop + opexShiftY - (visibleGrossTop + opHeight);
    const openingImbalanceY = lowerOpeningY - upperOpeningY;
    const preferredResidualImbalanceY = scaleY(
      safeNumber(snapshot.layout?.operatingStageSplitPreferredLowerBiasY, usesHeroLockups ? 20 : 16)
    );
    const activationImbalanceY = scaleY(
      safeNumber(snapshot.layout?.operatingStageSplitBalanceActivationY, usesHeroLockups ? 30 : 26)
    );
    const requestedCorrectionY = openingImbalanceY - preferredResidualImbalanceY;
    if (!(requestedCorrectionY > activationImbalanceY)) return 0;

    const balanceStrength = clamp(
      safeNumber(snapshot.layout?.operatingStageSplitBalanceStrength, 1),
      0,
      1
    );
    const profitLiftShare = clamp(
      safeNumber(snapshot.layout?.operatingStageSplitProfitLiftShare, 0.55),
      0.35,
      0.7
    );
    const desiredOperatingLiftY = requestedCorrectionY * balanceStrength * profitLiftShare;
    const desiredOpexLiftY = requestedCorrectionY * balanceStrength * (1 - profitLiftShare);
    const operatingTopFloorY = scaleY(
      safeNumber(snapshot.layout?.operatingStageSplitTopFloorY, usesHeroLockups ? 220 : 206)
    );
    const availableOperatingLiftY = Math.max(
      operatingLaneTop + operatingShiftY - operatingTopFloorY,
      0
    );
    const availableOpexLiftY = Math.max(
      opexTop + opexShiftY - scaleY(safeNumber(snapshot.layout?.operatingStageExpenseTopFloorY, 340)),
      0
    );
    const operatingLiftLimitY = scaleY(
      safeNumber(snapshot.layout?.operatingStageSplitOperatingMaxLiftY, usesHeroLockups ? 112 : 98)
    );
    const opexLiftLimitY = scaleY(
      safeNumber(snapshot.layout?.operatingStageSplitExpenseMaxLiftY, usesHeroLockups ? 98 : 88)
    );
    const appliedOperatingLiftY = Math.min(
      desiredOperatingLiftY,
      availableOperatingLiftY,
      operatingLiftLimitY
    );
    const appliedOpexLiftY = Math.min(
      desiredOpexLiftY,
      availableOpexLiftY,
      opexLiftLimitY
    );
    if (!(appliedOperatingLiftY > 0.5 || appliedOpexLiftY > 0.5)) return 0;

    const currentOperatingAutoShiftY = autoLayoutOffsetForNode("operating").dy;
    const currentOpexAutoShiftY = autoLayoutOffsetForNode("operating-expenses").dy;
    setAutoLayoutNodeOffset("operating", { dy: currentOperatingAutoShiftY - appliedOperatingLiftY });
    setAutoLayoutNodeOffset("operating-expenses", { dy: currentOpexAutoShiftY - appliedOpexLiftY });
    return Math.max(appliedOperatingLiftY, appliedOpexLiftY);
  };
  const smoothMainProfitChainTurn = () => {
    if (
      snapshot.layout?.disableProfitChainTurnSmoothing === true ||
      hasExplicitOpNodeTop ||
      hasOperatingLoss ||
      !showOperatingOutcomeBridge ||
      !(grossProfitSourceBand.height > 0.5) ||
      !(opNetSourceBand.height > 0.5) ||
      !(netDisplayTargetBand.height > 0.5)
    ) {
      return 0;
    }

    const grossOffset = balancedLayoutOffsetForNode("gross");
    const operatingOffset = balancedLayoutOffsetForNode("operating");
    const netOffset = balancedLayoutOffsetForNode("net");
    const grossBoundaryTopY = grossProfitSourceBand.top + grossOffset.dy;
    const operatingBoundaryTopY = opNetSourceBand.top + operatingOffset.dy;
    const netBoundaryTopY = netDisplayTargetBand.top + netOffset.dy;
    const minimumChainRiseY = scaleY(
      safeNumber(snapshot.layout?.profitChainTurnMinRiseY, usesHeroLockups ? 34 : 30)
    );
    if (!(grossBoundaryTopY - netBoundaryTopY > minimumChainRiseY)) return 0;

    const incomingRunX = Math.max(
      opX + operatingOffset.dx - (grossX + grossOffset.dx + nodeWidth),
      1
    );
    const outgoingRunX = Math.max(
      netX + netOffset.dx - (opX + operatingOffset.dx + nodeWidth),
      1
    );
    const straightChainOperatingTopY =
      (grossBoundaryTopY * outgoingRunX + netBoundaryTopY * incomingRunX) /
      (incomingRunX + outgoingRunX);
    const turnExcessY = operatingBoundaryTopY - straightChainOperatingTopY;
    const preferredUpwardFlowBiasY = scaleY(
      safeNumber(snapshot.layout?.profitChainPreferredUpwardFlowBiasY, usesHeroLockups ? 12 : 10)
    );
    const preferredOperatingTopY = clamp(
      straightChainOperatingTopY + preferredUpwardFlowBiasY,
      netBoundaryTopY + minimumChainRiseY,
      grossBoundaryTopY - minimumChainRiseY
    );
    const downwardCorrectionY = preferredOperatingTopY - operatingBoundaryTopY;
    const downwardActivationY = scaleY(
      safeNumber(snapshot.layout?.profitChainDownwardSmoothingActivationY, 4)
    );
    if (
      netProfitBn > operatingProfitBn &&
      positiveAdjustmentOpRatio < 0.8 &&
      downwardCorrectionY > downwardActivationY + 0.5
    ) {
      const downwardStrength = clamp(
        safeNumber(snapshot.layout?.profitChainDownwardSmoothingStrength, 0.88),
        0,
        1
      );
      const maximumDropY = scaleY(
        safeNumber(snapshot.layout?.profitChainDownwardSmoothingMaxDropY, usesHeroLockups ? 14 : 12)
      );
      const appliedDropY = Math.min(
        downwardCorrectionY * downwardStrength,
        maximumDropY,
        Math.max(grossBoundaryTopY - minimumChainRiseY - operatingBoundaryTopY, 0)
      );
      if (appliedDropY > 0.5) {
        const currentOperatingAutoShiftY = autoLayoutOffsetForNode("operating").dy;
        setAutoLayoutNodeOffset("operating", {
          dy: currentOperatingAutoShiftY + appliedDropY,
        });
        return appliedDropY;
      }
    }
    const preferredTurnResidualY = scaleY(
      safeNumber(snapshot.layout?.profitChainTurnResidualY, usesHeroLockups ? 22 : 20)
    );
    const turnActivationY = scaleY(
      safeNumber(snapshot.layout?.profitChainTurnActivationY, usesHeroLockups ? 50 : 48)
    );
    if (!(turnExcessY > turnActivationY + 0.5)) return 0;
    const fullStrengthTurnY = Math.max(
      scaleY(
        safeNumber(snapshot.layout?.profitChainTurnFullStrengthY, usesHeroLockups ? 70 : 66)
      ),
      turnActivationY + 1
    );
    const turnSeverity = clamp(
      (turnExcessY - turnActivationY) / (fullStrengthTurnY - turnActivationY),
      0,
      1
    );

    const smoothingStrength = clamp(
      safeNumber(snapshot.layout?.profitChainTurnSmoothingStrength, 1),
      0,
      1
    );
    const requestedLiftY =
      (turnExcessY - preferredTurnResidualY) * smoothingStrength * turnSeverity;
    const operatingTopFloorY = scaleY(
      safeNumber(snapshot.layout?.profitChainTurnTopFloorY, usesHeroLockups ? 220 : 206)
    );
    const availableLiftY = Math.max(operatingBoundaryTopY - operatingTopFloorY, 0);
    const maximumLiftY = scaleY(
      safeNumber(snapshot.layout?.profitChainTurnMaxLiftY, usesHeroLockups ? 96 : 86)
    );
    const appliedLiftY = Math.min(requestedLiftY, availableLiftY, maximumLiftY);
    if (!(appliedLiftY > 0.5)) return 0;

    const currentOperatingAutoShiftY = autoLayoutOffsetForNode("operating").dy;
    setAutoLayoutNodeOffset("operating", {
      dy: currentOperatingAutoShiftY - appliedLiftY,
    });
    return appliedLiftY;
  };
  const liftHighRetentionProfitFinish = () => {
    if (hasOrdinaryProfitSpine) return 0;
    if (!(highRetentionNetFinishLiftY > 0.5)) return 0;
    const operatingFinishLiftY = hasExplicitOpNodeTop
      ? 0
      : Math.min(
          highRetentionNetFinishLiftY * safeNumber(snapshot.layout?.highRetentionOperatingFinishLiftRatio, 0.32),
          scaleY(safeNumber(snapshot.layout?.highRetentionOperatingFinishLiftMaxY, 12))
        );
    if (operatingFinishLiftY > 0.5) {
      const currentOperatingAutoShiftY = autoLayoutOffsetForNode("operating").dy;
      setAutoLayoutNodeOffset("operating", {
        dy: currentOperatingAutoShiftY - operatingFinishLiftY,
      });
    }
    const currentNetAutoShiftY = autoLayoutOffsetForNode("net").dy;
    setAutoLayoutNodeOffset("net", {
      dy: currentNetAutoShiftY - highRetentionNetFinishLiftY,
    });
    return highRetentionNetFinishLiftY;
  };
  const enforceDownwardOpexTerminalFan = () => {
    if (
      snapshot.layout?.disableDownwardOpexTerminalFan === true ||
      !opexBoxes.length ||
      !opexSourceSlices.length
    ) {
      return;
    }
    const sourceShiftY = combinedNodeOffsetFor("operating-expenses").dy;
    const denseFan = opexBoxes.length >= 4;
    const firstDropY = scaleY(
      safeNumber(snapshot.layout?.opexTerminalMinFirstDropY, denseFan ? 24 : 28)
    );
    const dropStepY = scaleY(
      safeNumber(snapshot.layout?.opexTerminalMinDropStepY, denseFan ? 52 : 56)
    );
    const dropCurveY = scaleY(
      safeNumber(snapshot.layout?.opexTerminalMinDropCurveY, denseFan ? 5 : 22)
    );
    const terminalGapY = Math.max(
      rightTerminalSeparationGap,
      scaleY(safeNumber(snapshot.layout?.opexTerminalDownwardFanMinGapY, denseFan ? 18 : 24))
    );
    const terminalBottomLimitY = height - scaleY(
      safeNumber(snapshot.layout?.opexTerminalBottomClearanceY, 56)
    );
    let previousCenterY = null;
    let previousHeight = 0;
    opexBoxes.forEach((box, index) => {
      const sourceSlice = opexSourceSlices[index] || opexSlices[index];
      if (!box || !sourceSlice) return;
      const targetShiftY = combinedNodeOffsetFor(`opex-${index}`).dy;
      const minimumDropY = firstDropY + dropStepY * index + dropCurveY * index * index;
      const sourceCenterY = safeNumber(sourceSlice.center, box.center) + sourceShiftY;
      const currentRenderedCenterY = safeNumber(box.center, 0) + targetShiftY;
      const minimumCenterY = Math.max(
        sourceCenterY + minimumDropY,
        previousCenterY === null
          ? -Infinity
          : previousCenterY + (previousHeight + box.height) / 2 + terminalGapY
      );
      const maximumCenterY = terminalBottomLimitY - box.height / 2 + targetShiftY;
      const nextRenderedCenterY = clamp(
        Math.max(currentRenderedCenterY, minimumCenterY),
        currentRenderedCenterY,
        Math.max(maximumCenterY, currentRenderedCenterY)
      );
      if (nextRenderedCenterY - currentRenderedCenterY > 0.5) {
        opexBoxes[index] = shiftBoxCenter(box, box.center + nextRenderedCenterY - currentRenderedCenterY);
      }
      const resolvedBox = opexBoxes[index] || box;
      previousCenterY = safeNumber(resolvedBox.center, box.center) + targetShiftY;
      previousHeight = resolvedBox.height;
    });
  };
  const enforceDominantPositiveOpexTerminalFan = () => {
    if (
      dominantPositiveBridgeLaneStrength <= 0.12 ||
      opexBoxes.length < 3 ||
      !opexSourceSlices.length
    ) {
      return;
    }
    const sourceShiftY = combinedNodeOffsetFor("operating-expenses").dy;
    const firstBox = opexBoxes[0];
    const lastBox = opexBoxes[opexBoxes.length - 1];
    if (!firstBox || !lastBox) return;
    const terminalGapY = Math.max(
      rightTerminalSeparationGap,
      scaleY(safeNumber(snapshot.layout?.dominantPositiveOpexTerminalGapY, 18))
    );
    const firstCenterFloorY =
      opexTop +
      sourceShiftY -
      scaleY(
        safeNumber(
          snapshot.layout?.dominantPositiveOpexFirstTerminalRiseY,
          8
        )
      );
    const terminalBottomLimitY =
      height -
      scaleY(
        safeNumber(
          snapshot.layout?.dominantPositiveOpexTerminalBottomClearanceY,
          56
        )
      );
    const lastCenterTargetY = Math.min(
      terminalBottomLimitY - lastBox.height / 2,
      Math.max(
        lastBox.center,
        lastBox.center +
          scaleY(
            safeNumber(
              snapshot.layout?.dominantPositiveOpexLastTerminalDropY,
              dominantPositiveBridgeLaneStrength * 76
            )
          )
      )
    );
    const firstCenterTargetY = Math.max(firstBox.center, firstCenterFloorY);
    let previousCenterY = null;
    let previousHeight = 0;
    opexBoxes.forEach((box, index) => {
      if (!box) return;
      const progress =
        opexBoxes.length <= 1
          ? 0
          : Math.pow(
              index / (opexBoxes.length - 1),
              safeNumber(
                snapshot.layout?.dominantPositiveOpexFanSpreadExponent,
                0.94
              )
            );
      const interpolatedCenterY =
        firstCenterTargetY +
        (lastCenterTargetY - firstCenterTargetY) * progress;
      const separatedCenterY =
        previousCenterY === null
          ? interpolatedCenterY
          : Math.max(
              interpolatedCenterY,
              previousCenterY +
                (previousHeight + box.height) / 2 +
                terminalGapY
            );
      const maximumCenterY =
        terminalBottomLimitY - box.height / 2;
      const nextCenterY = clamp(
        separatedCenterY,
        box.center,
        Math.max(maximumCenterY, box.center)
      );
      opexBoxes[index] = shiftBoxCenter(box, nextCenterY);
      previousCenterY = nextCenterY;
      previousHeight = box.height;
    });
  };
  const enforceDownwardDeductionTerminalFan = () => {
    if (
      snapshot.layout?.disableDownwardDeductionTerminalFan === true ||
      (rawPositiveAdjustments.length > 0 && dominantPositiveBridgeLaneStrength <= 0.12) ||
      !deductionBoxes.length ||
      !deductionSourceSlices.length
    ) {
      return;
    }
    const sourceShiftY = combinedNodeOffsetFor("operating").dy;
    const minimumFirstDropY = scaleY(
      safeNumber(
        snapshot.layout?.deductionTerminalMinFirstDropY,
        safeNumber(snapshot.layout?.dominantPositiveDeductionMinDropY, 24)
      )
    );
    const dropStepY = scaleY(
      safeNumber(
        snapshot.layout?.deductionTerminalMinDropStepY,
        safeNumber(snapshot.layout?.dominantPositiveDeductionDropStepY, 18)
      )
    );
    const firstOpexTopY = opexBoxes.length
      ? Math.min(...opexBoxes.filter(Boolean).map((box) => box.top))
      : height;
    const deductionBottomLimitY =
      firstOpexTopY -
      scaleY(
        safeNumber(
          snapshot.layout?.deductionTerminalToOpexGapY,
          safeNumber(snapshot.layout?.dominantPositiveDeductionToOpexGapY, 34)
        )
      );
    let previousBottomY = -Infinity;
    deductionBoxes.forEach((box, index) => {
      const sourceSlice = deductionSourceSlices[index] || deductionSlices[index];
      if (!box || !sourceSlice) return;
      const targetShiftY = combinedNodeOffsetFor(`deduction-${index}`).dy;
      const sourceCenterY = safeNumber(sourceSlice.center, box.center) + sourceShiftY;
      const currentRenderedCenterY = box.center + targetShiftY;
      const minimumRenderedCenterY = Math.max(
        sourceCenterY + minimumFirstDropY + dropStepY * index,
        previousBottomY +
          scaleY(
            safeNumber(
              snapshot.layout?.deductionTerminalDownwardFanMinGapY,
              safeNumber(snapshot.layout?.dominantPositiveDeductionTerminalGapY, 18)
            )
          ) +
          box.height / 2
      );
      const maximumRenderedCenterY =
        deductionBottomLimitY - box.height / 2 + targetShiftY;
      const nextRenderedCenterY = clamp(
        Math.max(currentRenderedCenterY, minimumRenderedCenterY),
        currentRenderedCenterY,
        Math.max(maximumRenderedCenterY, currentRenderedCenterY)
      );
      if (nextRenderedCenterY - currentRenderedCenterY > 0.5) {
        deductionBoxes[index] = shiftBoxCenter(
          box,
          box.center + nextRenderedCenterY - currentRenderedCenterY
        );
      }
      const resolvedBox = deductionBoxes[index] || box;
      previousBottomY =
        resolvedBox.center + targetShiftY + resolvedBox.height / 2;
    });
  };
  const refineCrossSourceNegativeRibbonSeparation = () => {
    if (
      snapshot.layout?.disableCrossSourceNegativeRibbonSeparation === true ||
      netLoss ||
      !positiveAdjustments.length ||
      !positiveAbove ||
      hasExplicitNetNodeTop ||
      useExtremePositiveLayout ||
      usesExtremePositiveTopLane ||
      dominantPositiveBridgeLaneStrength > 0.12 ||
      deductionBoxes.length < 2 ||
      deductionSlices.length < 2 ||
      !opexBoxes.length
    ) {
      return;
    }
    const deductionGeometries = deductionBoxes.map((box, index) => {
      const sourceSlice = deductionSourceSlices[index] || deductionSlices[index];
      if (!box || !sourceSlice) return null;
      return resolveNegativeTerminalGeometry({
        lane: "deduction",
        index,
        box,
        sourceSlice,
        minHeight: 0,
        sourceTop: opDeductionSourceBand.top,
        sourceBottom: opDeductionSourceBand.bottom,
        sourceNodeId: "operating",
        targetNodeId: `deduction-${index}`,
      });
    });
    const firstOpexGeometry = resolveNegativeTerminalGeometry({
      lane: "opex",
      index: 0,
      box: opexBoxes[0],
      sourceSlice: opexSourceSlices[0] || opexSlices[0],
      minHeight: 14,
      sourceTop: opexTop,
      sourceBottom: opexBottom,
      sourceNodeId: "operating-expenses",
      targetNodeId: "opex-0",
    });
    const validDeductionGeometries = deductionGeometries.filter(Boolean);
    const firstDeductionGeometry = validDeductionGeometries[0];
    const lastDeductionGeometry = validDeductionGeometries[validDeductionGeometries.length - 1];
    if (!firstDeductionGeometry || !lastDeductionGeometry || !firstOpexGeometry) return;

    const sourceLaneGapY = Math.max(
      firstOpexGeometry.sourceTop - lastDeductionGeometry.sourceBottom,
      0
    );
    const currentTargetGapY =
      firstOpexGeometry.targetTop - lastDeductionGeometry.targetBottom;
    const preferredTargetGapY = clamp(
      sourceLaneGapY *
        safeNumber(snapshot.layout?.crossSourceNegativeRibbonSourceGapFactor, 0.88) +
        (lastDeductionGeometry.targetHeight + firstOpexGeometry.targetHeight) *
          safeNumber(snapshot.layout?.crossSourceNegativeRibbonThicknessFactor, 0.18),
      scaleY(safeNumber(snapshot.layout?.crossSourceNegativeRibbonMinTargetGapY, 126)),
      scaleY(safeNumber(snapshot.layout?.crossSourceNegativeRibbonMaxTargetGapY, 228))
    );
    const requestedLiftY = Math.max(preferredTargetGapY - currentTargetGapY, 0) *
      clamp(
        safeNumber(snapshot.layout?.crossSourceNegativeRibbonSeparationStrength, 0.94),
        0,
        1
      );
    if (!(requestedLiftY > 0.5)) return;

    const minimumDeductionTopY = Math.max(
      rightTerminalSummaryObstacleBottom +
        scaleY(safeNumber(snapshot.layout?.crossSourceNegativeRibbonSummaryGapY, 18)),
      netFrame.bottom +
        scaleY(safeNumber(snapshot.layout?.crossSourceNegativeRibbonMinNetGapY, 34))
    );
    const availableTopLiftY = Math.max(
      safeNumber(deductionBoxes[0]?.top, minimumDeductionTopY) - minimumDeductionTopY,
      0
    );
    const availableDownwardFanLiftY = validDeductionGeometries.reduce(
      (availableLiftY, geometry, index) => {
        const sourceCenterY = (geometry.sourceTop + geometry.sourceBottom) / 2;
        const minimumDropY = scaleY(
          safeNumber(snapshot.layout?.crossSourceNegativeRibbonMinDropY, 24) +
            index * safeNumber(snapshot.layout?.crossSourceNegativeRibbonMinDropStepY, 18)
        );
        return Math.min(
          availableLiftY,
          Math.max(geometry.targetCenter - sourceCenterY - minimumDropY, 0)
        );
      },
      Infinity
    );
    const appliedLiftY = Math.min(
      requestedLiftY,
      availableTopLiftY,
      availableDownwardFanLiftY,
      scaleY(safeNumber(snapshot.layout?.crossSourceNegativeRibbonMaxLiftY, 152))
    );
    if (!(appliedLiftY > 0.5)) return;

    deductionBoxes = deductionBoxes.map((box) =>
      box ? shiftBoxCenter(box, box.center - appliedLiftY) : box
    );

    const separationPressure = clamp(
      (preferredTargetGapY - currentTargetGapY) / Math.max(preferredTargetGapY, 1),
      0,
      1
    );
    const firstLiftedDeductionGeometry = resolveNegativeTerminalGeometry({
      lane: "deduction",
      index: 0,
      box: deductionBoxes[0],
      sourceSlice: deductionSourceSlices[0] || deductionSlices[0],
      minHeight: 0,
      sourceTop: opDeductionSourceBand.top,
      sourceBottom: opDeductionSourceBand.bottom,
      sourceNodeId: "operating",
      targetNodeId: "deduction-0",
    });
    if (!firstLiftedDeductionGeometry) return;
    const requestedNetDropY =
      scaleY(safeNumber(snapshot.layout?.crossSourceNegativeRibbonNetDropBaseY, 18)) *
        separationPressure +
      appliedLiftY *
        safeNumber(snapshot.layout?.crossSourceNegativeRibbonNetDropFollowFactor, 0.2);
    const availableNetDropY = Math.max(
      firstLiftedDeductionGeometry.targetTop -
        netFrame.bottom -
        scaleY(safeNumber(snapshot.layout?.crossSourceNegativeRibbonNetToDeductionGapY, 96)),
      0
    );
    const appliedNetDropY = Math.min(
      requestedNetDropY,
      availableNetDropY,
      scaleY(safeNumber(snapshot.layout?.crossSourceNegativeRibbonNetDropMaxY, 46))
    );
    if (appliedNetDropY > 0.5) {
      const currentNetOffset = autoLayoutOffsetForNode("net");
      setAutoLayoutNodeOffset("net", {
        dy: currentNetOffset.dy + appliedNetDropY,
      });
    }
  };
  balanceOperatingStageSplit();
  smoothMainProfitChainTurn();
  liftHighRetentionProfitFinish();
  enforceDownwardDeductionTerminalFan();
  enforceDominantPositiveOpexTerminalFan();
  enforceDownwardOpexTerminalFan();
  refineCrossSourceNegativeRibbonSeparation();
  const requestedOpexTerminalGroupShiftY = scaleY(
    Math.max(safeNumber(snapshot.layout?.opexTerminalGroupShiftY, 0), 0)
  );
  if (requestedOpexTerminalGroupShiftY > 0.5 && opexBoxes.length) {
    const opexTerminalBottomLimit = height - scaleY(
      safeNumber(snapshot.layout?.opexTerminalBottomClearanceY, 56)
    );
    const availableOpexTerminalShiftY = maxActualBoxGroupShiftDown(
      opexBoxes,
      opexTerminalBottomLimit
    );
    shiftBoxSetBy(
      opexBoxes,
      Math.min(requestedOpexTerminalGroupShiftY, availableOpexTerminalShiftY)
    );
  }
  repelCostBreakdownFromOpexSummary();
  refineCostBreakdownTerminalFanSmoothness();
  repelCostBreakdownFromOpexSummary();
  if (useExtremePositiveLayout && costBreakdownBoxes.length) {
    const compactTopY = Math.max(
      costTop + scaleY(safeNumber(snapshot.layout?.extremePositiveCostBreakdownSourceGapY, 18)),
      opexBottom + scaleY(safeNumber(snapshot.layout?.extremePositiveCostBreakdownOpexGapY, 42))
    );
    const compactGapY = scaleY(safeNumber(snapshot.layout?.extremePositiveCostBreakdownGapY, 38));
    let compactCursorY = compactTopY;
    costBreakdownBoxes.forEach((box, index) => {
      if (!box) return;
      costBreakdownBoxes[index] = shiftBoxCenter(box, compactCursorY + box.height / 2);
      compactCursorY += box.height + compactGapY;
    });
  }
  refreshEditableNodeFrames();
  // Balance the two visible fans only after their packing is complete. Work in
  // automatic and learned coordinates; keep manual offsets separate from the solution.
  // A small outcome has less visual weight and must not force a steep profit
  // climb just to imitate the outline of a much larger revenue fan.
  let balancedPositiveTop = null;
  if (hasOrdinaryProfitSpine) {
    const leftFrames = [
      ...sourceSlices.map((slice, index) => ({ top: slice.top + balancedLayoutOffsetForNode(`source-${index}`).dy,
        bottom: slice.bottom + balancedLayoutOffsetForNode(`source-${index}`).dy })),
      ...leftDetailRenderSlices.map((slice, index) => ({ top: slice.top + balancedLayoutOffsetForNode(`left-detail-${index}`).dy,
        bottom: slice.bottom + balancedLayoutOffsetForNode(`left-detail-${index}`).dy })),
    ];
    const terminalBottoms = [
      ...deductionBoxes.map((box, index) => box.bottom + balancedLayoutOffsetForNode(`deduction-${index}`).dy),
      ...opexBoxes.map((box, index) => box.bottom + balancedLayoutOffsetForNode(`opex-${index}`).dy),
      costFrame.bottom - manualNodeOffsetFor("cost").dy + learnedEditorOffsetForNode("cost").dy,
    ];
    if (leftFrames.length) {
      const leftTop = Math.min(...leftFrames.map((frame) => frame.top));
      const leftBottom = Math.max(...leftFrames.map((frame) => frame.bottom));
      const terminalBottom = Math.max(...terminalBottoms);
      const firstRun = Math.max(operatingFrame.left - grossFrame.right, 1);
      const lastRun = Math.max(netFrame.left - operatingFrame.right, 1);
      const netShare = clamp(netHeight / Math.max(revenueHeight, 1), 0, 1);
      const currentGrossTop = grossFrame.top - manualNodeOffsetFor("gross").dy + learnedEditorOffsetForNode("gross").dy;
      const currentOpTop = operatingFrame.top - manualNodeOffsetFor("operating").dy + learnedEditorOffsetForNode("operating").dy;
      const currentNetTop = netFrame.top - manualNodeOffsetFor("net").dy + learnedEditorOffsetForNode("net").dy;
      const stackGap = positiveAdjustments.length > 1 ? positiveGap * (positiveAdjustments.length - 1) : 0;
      const gainStack = totalPositiveHeight + stackGap;
      const envelopeTop = leftTop + clamp(leftBottom - terminalBottom, -(leftBottom - leftTop) * 0.15, (leftBottom - leftTop) * 0.15);
      const headerFloor = Math.max(titleObstacle.bottom, periodEndObstacle?.bottom || 0) + scaleY(24);
      const upperTop = Math.max(envelopeTop, headerFloor);
      const netTarget = upperTop + (gainStack > 0 ? gainStack + scaleY(30) : 0);
      // Short canvases may not fit the preferred ascent plus the gain port.
      // Reduce both minimum rises together rather than reversing one segment.
      const riseCapacity = Math.max(currentGrossTop - headerFloor - (positiveAbove ? totalPositiveMergeHeight : 0), 0);
      const riseScale = Math.min(riseCapacity * 0.92 / (firstRun * 0.14 + lastRun * 0.18), 1);
      const firstDeductionTop = deductionBoxes.length
        ? Math.min(...deductionBoxes.map((box, index) => box.top + balancedLayoutOffsetForNode(`deduction-${index}`).dy))
        : Infinity;
      const spine = resolveProfitSpinePositions({
        grossTop: currentGrossTop, operatingTop: currentOpTop, netTop: currentNetTop,
        operatingRunway: firstRun, netRunway: lastRun, positiveMergeHeight: positiveAbove ? totalPositiveMergeHeight : 0,
        unit: verticalScale, netBalanceTarget: netTarget,
        balanceWeight: snapshot.layout?.disableProfitFanBalance === true ? 0 : 10 * netShare ** 2,
        // The visible spine must rise through both connected ports, including
        // the gain thickness above the operating contribution at the net node.
        minOperatingRise: firstRun * 0.14 * riseScale, maxOperatingRise: firstRun * 0.349,
        minNetRise: lastRun * 0.18 * riseScale, maxNetRise: lastRun * 0.38,
        maxSlopeChange: safeNumber(snapshot.layout?.profitSpineMaxSlopeChange, 0.07),
        operatingMin: headerFloor + scaleY(100),
        operatingMax: Math.min(chartBottomLimit - opHeight,
          operatingExpenseFrame.top - manualNodeOffsetFor("operating-expenses").dy +
            learnedEditorOffsetForNode("operating-expenses").dy - opHeight - Math.min(opexMinGapFromOperating, scaleY(24))),
        netMin: headerFloor,
        netMax: Math.min(chartBottomLimit - netHeight, firstDeductionTop - netHeight - scaleY(72)),
        pinOperating: hasExplicitOpNodeTop, pinNet: hasExplicitNetNodeTop,
      });
      const movesSpine = Math.abs(spine.netTop - currentNetTop) > 0.5 || Math.abs(spine.operatingTop - currentOpTop) > 0.5;
      if (movesSpine) {
        for (const [id, next, current] of [["operating", spine.operatingTop, currentOpTop], ["net", spine.netTop, currentNetTop]]) {
          const offset = autoLayoutOffsetForNode(id);
          setAutoLayoutNodeOffset(id, { dy: offset.dy + next - current });
        }
        refreshEditableNodeFrames();
        // Keep a short downward lead into the gain merge, rather than letting
        // its source sag next to the net node. The corridor search still owns
        // title, metric and ribbon collision avoidance.
        if (positiveAdjustments.length > 1 || totalPositiveHeight <= lastRun * 0.25) {
          balancedPositiveTop = Math.max(upperTop, netFrame.top - manualNodeOffsetFor("net").dy + learnedEditorOffsetForNode("net").dy - gainStack - lastRun * 0.22);
        }
      }
    }
  }
  // Saved interactive offsets are additive to the automatic solution. A draft
  // made against an older layout must not double the new lift in the final
  // presentation. Validate actual visible ports, not the offset-free baseline.
  // Keep editing unrestricted and never mutate the user's saved draft.
  if (hasOrdinaryProfitSpine && !snapshot.editModeEnabled) {
    const firstRun = Math.max(operatingFrame.left - grossFrame.right, 1);
    const lastRun = Math.max(netFrame.left - operatingFrame.right, 1);
    const gainPort = positiveAbove ? totalPositiveMergeHeight : 0;
    const headerFloor = Math.max(titleObstacle.bottom, periodEndObstacle?.bottom || 0) + scaleY(24);
    const capSpace = positiveAbove && positiveAdjustments.length
      ? totalPositiveHeight + Math.max(positiveAdjustments.length - 1, 0) * positiveGap + scaleY(12)
      : 0;
    const liftedNodes = ["operating", "net", ...positiveAdjustments.map((_item, index) => `positive-${index}`)];
    const hasInteractiveLift = liftedNodes.some(id => safeNumber(snapshot.interactiveEditorNodeOverrides?.[id]?.dy, 0) < -1);
    const hasInteractivePosition = liftedNodes.some(id =>
      Math.abs(safeNumber(snapshot.interactiveEditorNodeOverrides?.[id]?.dy, 0)) > 1);
    const netFloor = headerFloor + (hasInteractiveLift ? capSpace : 0);
    const firstRise = grossFrame.top - operatingFrame.top;
    const lastRise = operatingFrame.top - netFrame.top - gainPort;
    const overshoots = firstRise > firstRun * 0.5 + 1 || lastRise > lastRun * 0.5 + 1 ||
      operatingFrame.top < headerFloor + scaleY(100) || netFrame.top < netFloor;
    if (overshoots && (!hasInteractivePosition || hasInteractiveLift)) {
      const room = Math.max(grossFrame.top - netFloor - gainPort, 0);
      const riseScale = Math.min(room * 0.92 / (firstRun * 0.08 + lastRun * 0.1), 1);
      const safe = resolveProfitSpinePositions({
        grossTop: grossFrame.top, operatingTop: operatingFrame.top, netTop: netFrame.top,
        operatingRunway: firstRun, netRunway: lastRun, positiveMergeHeight: gainPort,
        unit: verticalScale, positionWeight: 100,
        minOperatingRise: firstRun * 0.08 * riseScale, maxOperatingRise: firstRun * 0.349,
        minNetRise: lastRun * 0.1 * riseScale, maxNetRise: lastRun * 0.38, maxSlopeChange: 0.14,
        operatingMin: headerFloor + scaleY(100),
        operatingMax: Math.min(chartBottomLimit - opHeight,
          operatingExpenseFrame.top - opHeight - Math.min(opexMinGapFromOperating, scaleY(24))),
        netMin: netFloor, netMax: chartBottomLimit - netHeight,
        pinOperating: hasExplicitOpNodeTop, pinNet: hasExplicitNetNodeTop,
      });
      for (const [id, next, frame] of [["operating", safe.operatingTop, operatingFrame], ["net", safe.netTop, netFrame]]) {
        const offset = autoLayoutOffsetForNode(id);
        setAutoLayoutNodeOffset(id, { dy: offset.dy + next - frame.top });
      }
      refreshEditableNodeFrames();
      // Rebuild the gain corridor from the corrected final net position.
      if (positiveAbove) {
        const gap = positiveAdjustments.length > 1 ? positiveGap * (positiveAdjustments.length - 1) : 0;
        balancedPositiveTop = Math.max(headerFloor,
          netFrame.top - totalPositiveHeight - gap - lastRun * 0.22);
      }
    }
  }
  if (hasOrdinaryProfitSpine && deductionBoxes.length >= 2 && opexBoxes.length &&
      !costBreakdownSharesOpexColumn &&
      !Object.keys(snapshot.interactiveEditorNodeOverrides || {}).some((id) => /^(deduction|opex)-/.test(id))) {
    // Repack the shared terminal column after moving the spine. Deductions
    // and operating expenses retain the separation of their parent lanes;
    // this prevents a flatter spine from squeezing red branches together.
    const parentGap = Math.max(operatingExpenseFrame.top - operatingFrame.bottom, 0);
    const familyGap = Math.max(parentGap * 0.9, scaleY(40));
    const entries = [
      ...deductionBoxes.map((box, index) => ({ box, lane: "deduction", index,
        gapAbove: index ? scaleY(84) : 0 })),
      ...opexBoxes.map((box, index) => ({ box, lane: "opex", index,
        gapAbove: index ? Math.max(scaleY(40), box.top - opexBoxes[index - 1].bottom) : familyGap })),
    ];
    const minY = Math.max(netFrame.bottom + familyGap * 0.9, netSummaryBottom + scaleY(20));
    const availableGaps = Math.max(terminalLayoutBottomLimit - minY - entries.reduce((sum, e) => sum + e.box.height, 0), 0);
    const requestedGaps = entries.reduce((sum, e) => sum + e.gapAbove, 0);
    const gapScale = requestedGaps > 0 ? Math.min(availableGaps / requestedGaps, 1) : 1;
    if (terminalLayoutBottomLimit - minY >= entries.reduce((sum, e) => sum + Math.max(e.box.height, 1), 0)) {
      const packed = resolveVerticalBoxesVariableGap(entries.map((e) => ({
        center: e.box.center + combinedNodeOffsetFor(`${e.lane}-${e.index}`).dy,
        height: e.box.height, gapAbove: e.gapAbove * gapScale,
      })), minY, terminalLayoutBottomLimit, 0);
      entries.forEach((e, index) => {
        const next = shiftBoxCenter(e.box, packed[index].center - combinedNodeOffsetFor(`${e.lane}-${e.index}`).dy);
        if (e.lane === "deduction") deductionBoxes[e.index] = next;
        else opexBoxes[e.index] = next;
      });
    }
  }
  refreshEditableNodeFrames();
  // Resolve the red split by its final incoming port, using the same gentle
  // downward lead whether the statement has two expense rows or three.
  const automaticFrameCoordinate = (frame, coordinate) =>
    frame[coordinate] - manualNodeOffsetFor(frame.id)[coordinate === "top" ? "dy" : "dx"] +
      learnedEditorOffsetForNode(frame.id)[coordinate === "top" ? "dy" : "dx"];
  if (hasOrdinaryProfitSpine && !hasExplicitOpexNodeTop &&
      snapshot.layout?.disableBalancedExpenseFan !== true) {
    const runway = Math.max(automaticFrameCoordinate(operatingExpenseFrame, "left") - automaticFrameCoordinate(grossFrame, "right"), 1);
    const sourceTop = grossExpenseSourceBand.top + balancedLayoutOffsetForNode("gross").dy;
    const preferredTop = sourceTop + clamp(runway * 0.14, scaleY(28), scaleY(60));
    const currentTop = automaticFrameCoordinate(operatingExpenseFrame, "top");
    if (currentTop < preferredTop && preferredTop + opexHeight < chartBottomLimit) {
      const offset = autoLayoutOffsetForNode("operating-expenses");
      setAutoLayoutNodeOffset("operating-expenses", { dy: offset.dy + preferredTop - currentTop });
      refreshEditableNodeFrames();
    }
  }
  if (hasOrdinaryProfitSpine && !hasExplicitCostNodeTop &&
      snapshot.layout?.disableBalancedExpenseFan !== true) {
    const currentTop = automaticFrameCoordinate(costFrame, "top");
    const nextTop = resolveCostStageTop({
      grossBottom: automaticFrameCoordinate(grossFrame, "top") + grossFrame.height,
      grossTop: automaticFrameCoordinate(grossFrame, "top"),
      revenueTop: automaticFrameCoordinate(revenueFrame, "top"), costTop: currentTop,
      costHeight: costFrame.height, maxY: chartBottomLimit,
      runway: Math.max(automaticFrameCoordinate(costFrame, "left") - automaticFrameCoordinate(revenueFrame, "right"), 1),
      unit: verticalScale,
    });
    const offset = autoLayoutOffsetForNode("cost");
    setAutoLayoutNodeOffset("cost", { dy: offset.dy + nextTop - currentTop });
    refreshEditableNodeFrames();
  }
  if (hasOrdinaryProfitSpine && !hasExplicitCostNodeTop &&
      costBreakdownBoxes.length >= 2 && costBreakdownBoxes.length <= 3 &&
      snapshot.layout?.disableBalancedExpenseFan !== true) {
    const sourceShift = balancedLayoutOffsetForNode("cost");
    const entries = costBreakdownBoxes.map((box, index) => {
      const slice = costBreakdownSourceSlices[index] || costBreakdownSlices[index];
      const bridge = constantThicknessBridge(slice, box.center, 10, costTop, costBottom);
      return { center: box.center, height: Math.max(bridge.targetHeight, costBreakdownLabelSpecs[index].collisionHeight),
        sourceCenter: (bridge.sourceTop + bridge.sourceBottom) / 2 + sourceShift.dy };
    });
    const summaryBottom = costBreakdownOpexSummaryBottom + balancedLayoutOffsetForNode("operating-expenses").dy;
    const currentTop = automaticFrameCoordinate(costFrame, "top");
    const compact = resolveCompactCostFan(entries, {
      grossBottom: automaticFrameCoordinate(grossFrame, "top") + grossFrame.height,
      grossTop: automaticFrameCoordinate(grossFrame, "top"), revenueTop: automaticFrameCoordinate(revenueFrame, "top"),
      costTop: currentTop, costHeight: costFrame.height,
      runway: Math.max(costBreakdownX - automaticFrameCoordinate(costFrame, "right"), 1), unit: verticalScale,
      minY: costBreakdownSharesOpexColumn ? summaryBottom + scaleY(20) : scaleY(180),
      maxY: height - scaleY(40),
    });
    if (compact.feasible) {
      const offset = autoLayoutOffsetForNode("cost");
      setAutoLayoutNodeOffset("cost", { dy: offset.dy + compact.costTop - currentTop });
      compact.centers.forEach((center, index) => {
        costBreakdownBoxes[index] = shiftBoxCenter(costBreakdownBoxes[index], center - balancedLayoutOffsetForNode(`cost-breakdown-${index}`).dy);
      });
      refreshEditableNodeFrames();
    }
  }
  if (sharedCore) {
    const currentFrames = new Map([revenueFrame, grossFrame, costFrame, operatingFrame, operatingExpenseFrame, netFrame]
      .map((frame) => [frame.id, frame]));
    for (const frame of sharedCore.frames) {
      const current = currentFrames.get(frame.id);
      const offset = autoLayoutOffsetForNode(frame.id);
      setAutoLayoutNodeOffset(frame.id, { dx: offset.dx + frame.x - current.x, dy: offset.dy + frame.y - current.y });
    }
    balancedPositiveTop = sharedCore.balancedPositiveTop;
    refreshEditableNodeFrames();
  }
  // Pull an overextended deduction toward its final source port, reserving the
  // net summary and earlier deductions. Resolve the automatic baseline before
  // adding interactive drags so opening the editor cannot shift the tax cap.
  if (!netLoss && snapshot.layout?.disableCompactOuterBranches !== true) {
    let previousBottom = Math.max(automaticFrameCoordinate(netFrame, "top") + netFrame.height,
      netSummaryBottom + balancedLayoutOffsetForNode("net").dy) + scaleY(28);
    deductionBoxes.forEach((box, index) => {
      const slice = deductionSourceSlices[index] || deductionSlices[index];
      if (!box || !slice) return;
      const id = `deduction-${index}`;
      const bridge = constantThicknessBridge(resolveDeductionTerminalSourceSlice(index, slice), box.center, 0,
        opDeductionSourceBand.top, opDeductionSourceBand.bottom);
      const sourceCenter = (bridge.sourceTop + bridge.sourceBottom) / 2 + balancedLayoutOffsetForNode("operating").dy;
      const label = resolveRightBranchLabelSpec(slice.item, rightTerminalNodeX, nodeWidth, {
        density: deductionBoxes.length >= 3 ? "dense" : "regular", defaultMode: "negative-parentheses",
      });
      const halfHeight = Math.max(box.height, bridge.targetHeight, label.collisionHeight) / 2;
      const offset = balancedLayoutOffsetForNode(id);
      const center = box.center + offset.dy;
      const runway = Math.max(rightTerminalNodeX + offset.dx - automaticFrameCoordinate(operatingFrame, "right"), 0);
      const lift = Math.min(resolveOuterBranchLift(center - sourceCenter, runway, 0.34),
        Math.max(center - halfHeight - previousBottom, 0));
      deductionBoxes[index] = shiftBoxCenter(box, box.center - lift);
      previousBottom = center - lift + halfHeight + scaleY(18);
    });
  }
  // Last geometry pass: the final visible source ports own negative-flow
  // direction, including small positive adjustments and learned offsets. Earlier
  // fan heuristics run before the profit spine settles and cannot guarantee it.
  const terminalFamilies = [
    { lane: "deduction", boxes: deductionBoxes, slices: deductionSourceSlices, fallback: deductionSlices,
      source: operatingFrame, top: opDeductionSourceBand.top, bottom: opDeductionSourceBand.bottom,
      x: rightTerminalNodeX, minHeight: 0 },
    { lane: "opex", boxes: opexBoxes, slices: opexSourceSlices, fallback: opexSlices,
      source: operatingExpenseFrame, top: opexTop, bottom: opexBottom,
      x: rightTerminalNodeX, minHeight: 14 },
    { lane: "cost-breakdown", boxes: costBreakdownBoxes, slices: costBreakdownSourceSlices, fallback: costBreakdownSlices,
      source: costFrame, top: costTop, bottom: costBottom, x: costBreakdownX, minHeight: 10 },
  ];
  const terminalEntriesFor = offsetFor => terminalFamilies.flatMap(family => family.boxes.flatMap((box, index) => {
    if (!box || (family.lane === "deduction" && netLoss)) return [];
    const slice = family.slices[index] || family.fallback[index];
    if (!slice) return [];
    const id = `${family.lane}-${index}`, shift = offsetFor(id);
    const sourceSlice = family.lane === "deduction" ? resolveDeductionTerminalSourceSlice(index, slice) : slice;
    const bridge = constantThicknessBridge(sourceSlice, box.center, family.minHeight, family.top, family.bottom);
    const sourceShift = offsetFor(family.source.id);
    const sourceRight = family.source.right - editorOffsetForNode(family.source.id).dx + sourceShift.dx;
    const label = resolveRightBranchLabelSpec(slice.item, family.x, nodeWidth, {
      density: family.boxes.length >= 3 ? "dense" : "regular", defaultMode: "negative-parentheses",
    });
    return [{ id, family, index, box, x: family.x + shift.dx, center: box.center + shift.dy,
      height: Math.max(box.height, bridge.targetHeight, label.collisionHeight),
      sourceCenter: (bridge.sourceTop + bridge.sourceBottom) / 2 + sourceShift.dy,
      lane: family.lane, runway: Math.max(family.x + shift.dx - sourceRight, 1),
      drop: clamp((family.x + shift.dx - sourceRight) * 0.14, scaleY(24), scaleY(64)) }];
  }));
  const terminalColumnsFor = entries => {
    const columns = [];
    for (const entry of [...entries].sort((a, b) => a.x - b.x)) {
      let column = columns.at(-1);
      if (!column || entry.x > column.right + scaleY(12)) {
        column = { right: entry.x + nodeWidth, entries: [] }; columns.push(column);
      }
      column.right = Math.max(column.right, entry.x + nodeWidth); column.entries.push(entry);
    }
    return columns;
  };
  if (hasOrdinaryProfitSpine && snapshot.layout?.disableCompactOpexFan !== true) {
    // Resolve the automatic baseline before interactive drags, in both viewing
    // and editing modes. Adjacent families keep their final positions.
    for (const column of terminalColumnsFor(terminalEntriesFor(balancedLayoutOffsetForNode))) {
      const entries = column.entries.sort((a, b) => a.sourceCenter - b.sourceCenter);
      if (!entries.some(entry => entry.lane === "opex")) continue;
      const overlaps = frame => entries.some(entry => entry.x < frame.right + scaleY(12) && entry.x + nodeWidth > frame.left - scaleY(12));
      const floors = [netFrame, operatingExpenseFrame, costFrame].filter(overlaps)
        .map(frame => automaticFrameCoordinate(frame, "top") + frame.height + scaleY(24));
      if (overlaps(netFrame)) floors.push(netSummaryBottom + balancedLayoutOffsetForNode("net").dy + scaleY(24));
      const result = resolveCompactOpexFan(entries, {
        unit: verticalScale, minY: Math.max(scaleY(180), ...floors),
        maxY: Math.max(terminalLayoutBottomLimit, Math.min(height - scaleY(40), Math.max(...entries.map(entry => entry.center + entry.height / 2)))),
        gap: scaleY(18),
      });
      if (!result.compacted) continue;
      entries.forEach((entry, index) => {
        if (entry.lane === "opex") entry.family.boxes[entry.index] = shiftBoxCenter(entry.box,
          entry.box.center + result.centers[index] - entry.center);
      });
    }
  }
  if (!sharedCore && hasOrdinaryProfitSpine && !hasExplicitOpexNodeTop && opexBoxes.length &&
      snapshot.layout?.disableExpenseStagePortBalance !== true) {
    // Earlier crowding passes lift the parent and spread its children
    // independently. Reconcile the final real ports after those passes; the
    // number of expense rows is not a reason to leave a kink at the parent.
    // Use the automatic baseline so editor offsets remain additive.
    const currentTop = automaticFrameCoordinate(operatingExpenseFrame, "top");
    const sourceShift = balancedLayoutOffsetForNode("operating-expenses");
    const incomingRunway = automaticFrameCoordinate(operatingExpenseFrame, "left") -
      automaticFrameCoordinate(grossFrame, "right");
    const sourceTop = grossExpenseSourceBand.center + balancedLayoutOffsetForNode("gross").dy -
      (opexInboundTargetBand.center - opexTop);
    const ports = opexBoxes.flatMap((box, index) => {
      const slice = opexSourceSlices[index] || opexSlices[index];
      if (!box || !slice) return [];
      const bridge = constantThicknessBridge(slice, box.center, 14, opexTop, opexBottom);
      const targetShift = balancedLayoutOffsetForNode(`opex-${index}`);
      return [{
        runway: rightTerminalNodeX + targetShift.dx -
          (automaticFrameCoordinate(operatingExpenseFrame, "left") + nodeWidth),
        targetTop: box.center + targetShift.dy - (bridge.sourceTop + bridge.sourceBottom) / 2 + opexTop,
        maxTop: Math.min(
          bridge.targetTop + targetShift.dy - (bridge.sourceTop - opexTop),
          bridge.targetTop + bridge.targetHeight + targetShift.dy - (bridge.sourceBottom - opexTop)
        ),
      }];
    });
    const first = ports[0];
    if (first && incomingRunway > 0 && first.runway > 0) {
      const minTop = Math.max(sourceTop + clamp(incomingRunway * 0.14, scaleY(28), scaleY(60)),
        automaticFrameCoordinate(operatingFrame, "top") + opHeight + opexMinGapFromOperating);
      let maxTop = Math.min(chartBottomLimit - opexHeight, sourceTop + incomingRunway * 0.4,
        ...ports.map(port => port.maxTop - clamp(port.runway * 0.14, scaleY(24), scaleY(64))));
      // Lowering the parent also lowers its summary. Reserve actual labels in
      // a shared cost column instead of asking a later pass to push them away.
      const summary = resolveOpexSummaryObstacleRect(sourceShift);
      costBreakdownBoxes.forEach((box, index) => {
        const offset = balancedLayoutOffsetForNode(`cost-breakdown-${index}`);
        const label = resolveRightBranchLabelSpec(costBreakdownSlices[index].item, costBreakdownX + offset.dx, nodeWidth, {
          labelX: costBreakdownLabelSafeX,
          density: costBreakdownBoxes.length >= 3 ? "dense" : "regular", defaultMode: "negative-parentheses",
        });
        if (summary && Math.min(costBreakdownX + offset.dx, label.labelX) < summary.right &&
            Math.max(costBreakdownX + offset.dx + nodeWidth, label.labelX + label.blockWidth) > summary.left)
          maxTop = Math.min(maxTop, box.center + offset.dy - label.collisionHeight / 2 - scaleY(20) -
            (summary.bottom - currentTop));
      });
      let nextTop = resolveExpenseStageTop({ top: currentTop, sourceTop, targetTop: first.targetTop,
        incomingRunway, outgoingRunway: first.runway, minTop, maxTop });
      if (Object.keys(snapshot.interactiveEditorNodeOverrides || {}).some(id =>
          id === "operating-expenses" || /^(opex|cost-breakdown)-/.test(id))) {
        // Child dragging can change the provisional packing itself. Solve the
        // untouched baseline once, so the new parent balance never cancels a
        // drag or changes when the user opens the editor with a saved draft.
        const baseline = renderPixelReplicaSvg({ ...snapshot,
          editorNodeOverrides: snapshot.learnedEditorNodeOverrides || {},
          interactiveEditorNodeOverrides: {}, editModeEnabled: false,
        }, { captureCore: true });
        nextTop = baseline.frames.find(frame => frame.id === "operating-expenses").top;
      }
      if (Math.abs(nextTop - currentTop) > 0.5) {
        const offset = autoLayoutOffsetForNode("operating-expenses");
        setAutoLayoutNodeOffset("operating-expenses", { dy: offset.dy + nextTop - currentTop });
        refreshEditableNodeFrames();
      }
    }
  }
  if (hasGainDrivenProfitSplit && !sharedCore) {
    // There is no operating-to-net ribbon in this case. Give the two outgoing
    // flows separate lanes using their visible ports after template offsets.
    const firstRun = Math.max(operatingFrame.left - grossFrame.right, 1);
    const lastRun = Math.max(netFrame.left - operatingFrame.right, 1);
    const targetOperatingTop = hasExplicitOpNodeTop ? automaticFrameCoordinate(operatingFrame, "top") : Math.min(
      automaticFrameCoordinate(grossFrame, "top") - firstRun * 0.20,
      automaticFrameCoordinate(operatingExpenseFrame, "top") - opHeight - opexMinGapFromOperating,
    );
    const targetNetTop = targetOperatingTop - netHeight - clamp(lastRun * 0.08, scaleY(14), scaleY(28));
    const headerFloor = Math.max(titleObstacle.bottom, periodEndObstacle?.bottom || 0) + scaleY(24);
    if (!hasExplicitOpNodeTop) {
      const offset = autoLayoutOffsetForNode("operating");
      setAutoLayoutNodeOffset("operating", {
        dy: offset.dy + targetOperatingTop - automaticFrameCoordinate(operatingFrame, "top"),
      });
    }
    if (!hasExplicitNetNodeTop && targetNetTop >= headerFloor) {
      const offset = autoLayoutOffsetForNode("net");
      setAutoLayoutNodeOffset("net", { dy: offset.dy + targetNetTop - automaticFrameCoordinate(netFrame, "top") });
    }
    refreshEditableNodeFrames();
  }
  if (geometryOptions.captureCore) {
    return { canvas, positiveAbove, balancedPositiveTop,
      frames: [revenueFrame, grossFrame, costFrame, operatingFrame, operatingExpenseFrame, netFrame] };
  }
  const terminalEntries = terminalEntriesFor(editorOffsetForNode);
  if (!snapshot.editModeEnabled && snapshot.layout?.disableDirectedTerminalLayout !== true) {
    // Terminals sharing a column must be solved together. Sorting by their
    // source ports preserves ribbon order; label footprints also reserve space
    // when a thin tax cap is placed beside a much wider expense cap.
    for (const column of terminalColumnsFor(terminalEntries)) {
      const entries = column.entries.sort((a, b) => a.sourceCenter - b.sourceCenter);
      if (!entries.some(e => e.center < e.sourceCenter + e.drop - 0.5)) continue;
      const overlaps = frame => entries.some(e => e.x < frame.right + scaleY(12) && e.x + nodeWidth > frame.left - scaleY(12));
      const obstacles = [netFrame, operatingExpenseFrame, costFrame].filter(overlaps);
      const minY = Math.max(scaleY(180), ...obstacles.map(frame => frame.bottom + scaleY(24)));
      const result = resolveDirectedBranchColumn(entries, {
        minY,
        // Some dense layouts already use the reserved lower margin. Reuse that
        // occupied space, bounded by the canvas, instead of declaring the whole
        // column infeasible merely because it exceeds the preferred bottom.
        maxY: Math.max(terminalLayoutBottomLimit, Math.min(height - scaleY(40),
          Math.max(...entries.map(e => e.center + e.height / 2)))),
        gap: scaleY(18), repairLegacyCrowding: true,
      });
      if (!result.feasible && !result.repaired) continue;
      entries.forEach((e, i) => {
        e.family.boxes[e.index] = shiftBoxCenter(e.box, e.box.center + result.centers[i] - e.center);
      });
    }
  }
  // The compact fan and spine have now reached their final positions. Earlier
  // barriers use provisional summary coordinates and can be invalidated by a
  // later parent move. Reserve the actual summary, labels and node footprints
  // together, then do not let the shared-trunk renderer repack them again.
  if (costBreakdownBoxes.length && snapshot.layout?.disableFinalExpenseLabelClearance !== true) {
    const offsetFor = snapshot.editModeEnabled ? balancedLayoutOffsetForNode : editorOffsetForNode;
    const summary = resolveOpexSummaryObstacleRect(offsetFor("operating-expenses"));
    const sourceShift = offsetFor("cost");
    const entries = costBreakdownBoxes.map((box, index) => {
      const slice = costBreakdownSourceSlices[index] || costBreakdownSlices[index];
      const bridge = constantThicknessBridge(slice, box.center, 10, costTop, costBottom);
      const offset = offsetFor(`cost-breakdown-${index}`);
      const label = resolveRightBranchLabelSpec(slice.item, costBreakdownX + offset.dx, nodeWidth, {
        labelX: costBreakdownLabelSafeX,
        density: costBreakdownSlices.length >= 3 ? "dense" : "regular", defaultMode: "negative-parentheses",
      });
      return { center: box.center + offset.dy, height: Math.max(box.height, bridge.targetHeight, label.collisionHeight),
        sourceCenter: (bridge.sourceTop + bridge.sourceBottom) / 2 + sourceShift.dy,
        drop: Math.max(bridge.sourceBottom - bridge.sourceTop - bridge.targetHeight, 0) / 2,
        left: Math.min(costBreakdownX + offset.dx, label.labelX),
        right: Math.max(costBreakdownX + offset.dx + nodeWidth, label.labelX + label.blockWidth),
      };
    });
    const result = resolveBranchColumnBelowObstacles(entries, [summary], {
      minY: scaleY(180), maxY: height - scaleY(40), gap: scaleY(36), clearance: scaleY(24),
    });
    if (result.feasible) {
      result.centers.forEach((center, index) => {
        costBreakdownBoxes[index] = shiftBoxCenter(costBreakdownBoxes[index], center - offsetFor(`cost-breakdown-${index}`).dy);
      });
      costBreakdownFinalPackingApplied = true;
    }
  }
  const revenueGrossBand = shiftedInterval(revenueGrossSourceBand.top, revenueGrossSourceBand.bottom, "revenue");
  const revenueCostBand = revenueCostSourceBand ? shiftedInterval(revenueCostSourceBand.top, revenueCostSourceBand.bottom, "revenue") : null;
  const grossProfitBand = shiftedInterval(grossProfitSourceBand.top, grossProfitSourceBand.bottom, "gross");
  const grossExpenseBand = shiftedInterval(grossExpenseSourceBand.top, grossExpenseSourceBand.bottom, "gross");
  const opexInboundBand = shiftedInterval(opexInboundTargetBand.top, opexInboundTargetBand.bottom, "operating-expenses");
  const opNetBand = shiftedInterval(opNetSourceBand.top, opNetSourceBand.bottom, "operating");
  const netDisplayBand = shiftedInterval(netDisplayTargetBand.top, netDisplayTargetBand.bottom, "net");
  const grossMetricYShifted = grossMetricY + editorOffsetForNode("gross").dy;
  const operatingMetricYShifted = operatingMetricY + editorOffsetForNode("operating").dy;
  const revenueLabelCenterXShifted = revenueLabelCenterX + editorOffsetForNode("revenue").dx;
  const revenueLabelCenterYShifted = revenueLabelCenterY + editorOffsetForNode("revenue").dy;
  const opexSummaryCenterXShifted = operatingExpenseFrame.centerX;
  const opexSummaryTopYShifted = opexSummaryTopY + editorOffsetForNode("operating-expenses").dy;
  const opexSummaryValueYShifted = opexSummaryValueY + editorOffsetForNode("operating-expenses").dy;
  const opexSummaryRatioYShifted = opexSummaryRatioY + editorOffsetForNode("operating-expenses").dy;
  const costSummaryBaselineY = resolveExpenseSummaryBaselineY(costFrame.bottom, {
    visualGapY: safeNumber(snapshot.layout?.costSummaryGapY, 28),
  });
  const mainOutflowSmoothingBoost = clamp(lowerRightPressureY / scaleY(92), 0, 1);
  const grossToOperatingRibbonOptions = {
    curveFactor: 0.6 + mainOutflowSmoothingBoost * 0.04,
    startCurveFactor: 0.2 + mainOutflowSmoothingBoost * 0.03,
    endCurveFactor: 0.33 + mainOutflowSmoothingBoost * 0.03,
    minStartCurveFactor: 0.17,
    maxStartCurveFactor: 0.32,
    minEndCurveFactor: 0.24,
    maxEndCurveFactor: 0.38,
    deltaScale: 0.84,
    deltaInfluence: 0.028,
    deltaCurveBoost: 0.028,
    sourceHoldFactor: 0.024,
    minSourceHoldLength: 0,
    maxSourceHoldLength: 4,
    targetHoldFactor: 0.054,
    minTargetHoldLength: 4,
    maxTargetHoldLength: 16,
    sourceHoldDeltaReduction: 0.76,
    targetHoldDeltaReduction: 0.84,
    minAdaptiveSourceHoldLength: 0.5,
    minAdaptiveTargetHoldLength: 1.5,
    holdDeltaScale: 0.42,
  };
  const grossToExpenseRibbonOptions = {
    curveFactor: 0.62 + mainOutflowSmoothingBoost * 0.05,
    startCurveFactor: 0.22 + mainOutflowSmoothingBoost * 0.04,
    endCurveFactor: 0.34 + mainOutflowSmoothingBoost * 0.03,
    minStartCurveFactor: 0.18,
    maxStartCurveFactor: 0.34,
    minEndCurveFactor: 0.24,
    maxEndCurveFactor: 0.4,
    deltaScale: 0.78,
    deltaInfluence: 0.026,
    deltaCurveBoost: 0.03,
    sourceHoldFactor: 0.018,
    minSourceHoldLength: 0,
    maxSourceHoldLength: 3,
    targetHoldFactor: 0.048,
    minTargetHoldLength: 3,
    maxTargetHoldLength: 14,
    sourceHoldDeltaReduction: 0.82,
    targetHoldDeltaReduction: 0.88,
    minAdaptiveSourceHoldLength: 0.5,
    minAdaptiveTargetHoldLength: 1.5,
    holdDeltaScale: 0.4,
  };
  const shiftedMainNetRibbonEnvelopeAtX = (sampleX) =>
    coreNetHeight > 0 && coreNetTargetHeight > 0 ? flowEnvelopeAtX(
      sampleX,
      operatingFrame.right,
      opNetBand.top,
      opNetBand.bottom,
      netFrame.x + safeNumber(snapshot.layout?.netTargetCoverInsetX, 0),
      netDisplayBand.top,
      netDisplayBand.bottom,
      netRibbonOptions
    ) : null;
  // Tiny gain/loss bridge nodes cannot safely carry adjacent labels. Place
  // those labels in collision-tested callout lanes and point back to the node.
  const smallBridgeCalloutRects = [];
  const smallBridgeCalloutObstacles = [
    titleObstacle,
    periodEndObstacle,
    metricClusterObstacleRect(
      grossFrame.centerX,
      grossMetricYShifted,
      snapshot.grossProfitLabel || "Gross profit",
      formatBillions(grossProfitBn),
      snapshot.grossMarginPct !== null && snapshot.grossMarginPct !== undefined ? `${formatPct(snapshot.grossMarginPct)} ${marginLabel()}` : "",
      snapshot.grossMarginYoyDeltaPp !== null && snapshot.grossMarginYoyDeltaPp !== undefined ? formatPp(snapshot.grossMarginYoyDeltaPp) : "",
      grossMetricLayout,
      scaleY(10)
    ),
    hasOperatingLoss
      ? null
      : metricClusterObstacleRect(
          operatingFrame.centerX,
          operatingMetricYShifted,
          operatingOutcomeLabel,
          operatingOutcomeValueText,
          snapshot.operatingMarginPct !== null && snapshot.operatingMarginPct !== undefined ? `${formatPct(snapshot.operatingMarginPct)} ${marginLabel()}` : "",
          snapshot.operatingMarginYoyDeltaPp !== null && snapshot.operatingMarginYoyDeltaPp !== undefined ? formatPp(snapshot.operatingMarginYoyDeltaPp) : "",
          operatingMetricLayout,
          scaleY(10)
        ),
    rightSummaryObstacleRect(
      netSummaryLines,
      netFrame.x + nodeWidth + rightPrimaryLabelGapX,
      netFrame.centerY,
      scaleY(10)
    ),
  ].filter(Boolean);
  // Give the interactive preview the final node order without changing exported SVGs.
  geometryOptions.onNodeGroups?.({
    source: sources, "left-detail": leftDetailRenderSlices.map(slice => slice.item),
    "cost-breakdown": costBreakdown, opex: opexItems, positive: positiveAdjustments,
    deduction: belowOperatingItems,
  });
  return renderReplicaSvgMarkup({
    autoLayoutOffsetForNode, background, balancedPositiveTop, belowLabelX,
    belowOperatingItems, chartBottomLimit, coreNetHeight, coreNetTargetHeight,
    costBottom, costBreakdownBoxes, costBreakdownSlices, costBreakdownSourceSlices,
    costFrame, costLabelLines, costOfRevenueBn, costSummaryBaselineY,
    costTop, deductionBoxes, deductionSlices, deductionSourceSlices,
    editableNodeFrame, editorOffsetForNode, expenseSummaryLayout, extremePositiveTopLaneBottomGapY,
    greenFlow, greenNode, greenText, grossExpenseBand,
    grossFrame, grossMetricLayout, grossMetricY, grossMetricYShifted,
    grossProfitBand, grossProfitBn, grossToExpenseRibbonOptions, grossToOperatingRibbonOptions,
    hasGainDrivenProfitSplit, hasOperatingLoss, hasOrdinaryProfitSpine, height, layoutY,
    learnedEditorOffsetForNode, leftBoxes, leftDetailLabelBoxes, leftDetailRenderSlices,
    leftX, logoScale, logoX, logoY,
    lowerRightPressureY, maxPositiveLabelBlockWidth, mergeOutflowRibbonOptions, metricClusterObstacleRect,
    muted, negativeTerminalLabelX, netBottom, netBridgePath,
    netDisplayBand, netFrame, netLoss, netPositiveTop,
    netSummaryLines, netTop, netX, nodeWidth,
    opDeductionSourceBand, opNetBand, opX, operatingExpenseFrame,
    operatingFrame, operatingLaneTop, operatingMetricLayout, operatingMetricY,
    operatingMetricYShifted, operatingOutcomeLabel, operatingOutcomeLoss, operatingOutcomeNodeFill,
    operatingOutcomeTextColor, operatingOutcomeValueText, opexBottom, opexBoxes,
    opexInboundBand, opexLabelX, opexSlices, opexSourceSlices,
    opexTargetX, opexTop, periodEndFontSize, periodEndObstacle,
    periodEndX, periodEndY, positiveAbove, positiveAdjustmentExtremeStrength,
    positiveAdjustmentOpRatio, positiveAdjustmentScaleStrength, positiveAdjustments, positiveExtremeTopFloorY,
    positiveGap, positiveHeaderLabelClearanceBottom, positiveHeights, positiveLabelBlockHeight,
    positiveMergeHeights, positiveNodeGap, positiveSourceTopFloorY, positiveTargetBands,
    preDetailProfitContinuityStrength, rawBelowOperatingItems, rawCostBreakdown, rawOpexItems,
    redFlow, redNode, redText, renderCostBreakdownBlock,
    renderEditableNodeRect, renderLeftDetailLabel, renderLeftLabel, renderMetricCluster,
    renderOperatingProfitBreakdownCallout, renderOpexSummaryMarkup, renderRevenueLabelMarkup, renderRightBranchLabel,
    renderRightExpenseBlock, renderRightSummaryLabel, renderSharedTrunkCostBreakdownPair, renderTerminalCapRibbon,
    replicaFlowPath, replicaOutflowPath, resolveAdaptiveNegativeTerminalBranchOptions, resolveDeductionTerminalBranchOptions,
    resolveDeductionTerminalSourceSlice, revenueCostBand, revenueFrame, revenueGrossBand,
    revenueNodeFill, rightBranchLabelGapX, rightPrimaryLabelGapX, rightSummaryObstacleRect,
    rightTerminalNodeX, scale, scaleY, setAutoLayoutNodeOffset,
    shiftedMainNetRibbonEnvelopeAtX, showCostBridge, showOperatingOutcomeBridge, smallBridgeCalloutObstacles,
    smallBridgeCalloutRects, snapshot, sourceFlowPath, sourceNodeWidth,
    sourceSlices, standardTerminalBranchOptions, titleAnchor, titleColor,
    titleFontSize, titleObstacle, titleText, titleX,
    titleY, topCanvasPaddingY, totalPositiveHeight, totalPositiveMergeHeight,
    totalPositiveStackHeight, useExtremePositiveLayout, usesExtremePositiveTopLane, width

  });
}
