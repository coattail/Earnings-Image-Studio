const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.resolve(__dirname, '..');
function runtime() {
  const noop = () => {};
  const document = { addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({style:{},setAttribute:noop}), documentElement: null };
  const context = vm.createContext({console, setTimeout, clearTimeout, requestAnimationFrame: () => 1, cancelAnimationFrame: noop, Math, Number, String, Boolean, Array, Object, JSON, Date, RegExp, Map, Set, Intl, Promise, URL, URLSearchParams, Blob, document, window: { addEventListener: noop, document }, navigator: {userAgent:'node'} });
  context.globalThis = context;
  for (const file of [...require(path.join(ROOT, 'js', 'runtime-files.json')).shared, ...require(path.join(ROOT, 'js', 'runtime-files.json')).browserSuffix]) vm.runInContext(fs.readFileSync(path.join(ROOT,'js',file),'utf8'),context,{filename:file});
  return context;
}
test('company lists sort by USD market cap in both loading modes despite stale ranks', () => {
  for (const mode of ['latest-only', 'full']) {
    const ctx = runtime();
    ctx.payload = [
      {id:'private',rank:1},
      {id:'small',rank:2,marketCapUsd:100},
      {id:'invalid',rank:3,marketCapUsd:'unknown'},
      {id:'large',rank:9,marketCapUsd:'500'},
      {id:'equal',rank:10,marketCapUsd:100},
      {id:'zero',rank:4,marketCapUsd:0},
      {id:'negative',rank:5,marketCapUsd:-20},
      {id:'infinite',rank:6,marketCapUsd:Infinity},
      {id:'null',rank:7,marketCapUsd:null},
      {id:'nan',rank:8,marketCapUsd:NaN},
    ];
    ctx.mode = mode;
    const result = vm.runInContext(`(() => {
      state.dataset = {};
      applyLoadedCompaniesToState(payload, mode);
      refs.companyList = {innerHTML:''};
      refs.companySearch = {value:''};
      EarningsDesk.renderCompanyList();
      return JSON.stringify({ids:state.filteredCompanyIds, ranks:companies().map(c=>c.rank),
        count:state.dataset.companyCount, mode:getCompany('large').dataLoadMode});
    })()`, ctx);
    const actual = JSON.parse(result);
    assert.deepEqual(actual.ids,['large','small','equal','private','invalid','zero','negative','infinite','null','nan']);
    assert.deepEqual(actual.ranks,[1,2,3,4,5,6,7,8,9,10]);
    assert.equal(actual.count,10);
    assert.equal(actual.mode,mode);
    assert.equal(ctx.payload[0].rank,1,'loading must not mutate the source payload');
  }
});
test('market-cap updates reorder state and search results without changing the selection', async () => {
  const ctx = runtime();
  vm.runInContext(`
    applyLoadedCompaniesToState([
      {id:'small',ticker:'S',nameEn:'Example Small',rank:1,marketCapUsd:100},
      {id:'large',ticker:'L',nameEn:'Example Large',rank:2,marketCapUsd:500}
    ]);
    state.selectedCompanyId='small';
    state.selectedQuarter='2026Q2';
    replaceCompanyInState({...getCompany('small'),marketCapUsd:1000,rank:99});
    refs.companyList={innerHTML:''}; refs.companySearch={value:'example'};
    EarningsDesk.renderCompanyList();
  `,ctx);
  assert.equal(vm.runInContext('state.filteredCompanyIds.join(",")',ctx),'small,large');
  assert.match(vm.runInContext('refs.companyList.innerHTML',ctx),/Example Small.*Example Large/s);
  // Background enrichment must preserve the same order even if old ranks arrive.
  vm.runInContext(`
    fetchJson=async()=>({ok:false});
    state.sortedCompanies[0].rank=99; state.sortedCompanies[1].rank=1;
  `,ctx);
  await vm.runInContext('enrichDatasetWithFinancialFallbacks()',ctx);
  assert.equal(vm.runInContext('companies().map(c=>c.id).join(",")',ctx),'small,large');
  assert.equal(vm.runInContext('getCompany("small").rank',ctx),1);
  assert.equal(vm.runInContext('state.selectedCompanyId',ctx),'small');
  assert.equal(vm.runInContext('state.selectedQuarter',ctx),'2026Q2');
});
test('company rows visibly show market cap, ranking and the snapshot date', () => {
  const ctx = runtime();
  const status = {textContent:''};
  ctx.document.getElementById = id => id === 'companySortStatus' ? status : null;
  vm.runInContext(`
    applyLoadedCompaniesToState([
      {id:'large',ticker:'L',marketCapUsd:5.2e12,marketCapAsOf:'2026-10-26'},
      {id:'small',ticker:'S',marketCapUsd:750e9,marketCapAsOf:'2026-10-26'},
      {id:'missing',ticker:'M'}
    ]);
    refs.companyList={innerHTML:''}; EarningsDesk.renderCompanyList();
  `,ctx);
  const html = vm.runInContext('refs.companyList.innerHTML',ctx);
  assert.match(html,/市值 \$5.2T/);
  assert.match(html,/市值 \$750B/);
  assert.match(html,/市值暂无/);
  assert.match(html,/#1/);
  assert.match(html,/美元市值 · 2026-10-26/);
  assert.equal(status.textContent,'市值降序 · 更新 2026-10-26');
});
test('short history windows span the plot while preserving chart ratio, column proportions and values', () => {
  const ctx = runtime();
  ctx.payload = JSON.parse(fs.readFileSync(path.join(ROOT,'data/earnings-dataset.json'),'utf8'));
  const windows = vm.runInContext(`(() => {
    applyLoadedCompaniesToState(payload.companies, 'full');
    state.logoCatalog = {}; state.supplementalComponents = {};
    const company = getCompany('nvidia');
    const snapshot = buildSnapshot(company, company.latestQuarter);
    const original = stackedBarSegmentElement;
    let segments = [];
    stackedBarSegmentElement = (...args) => { segments.push(args); return original(...args); };
    return [8, 12, 30].map(count => {
      segments = [];
      const result = renderRevenueSegmentBarsSvg(snapshot, company, {maxQuarters:count});
      return {count:result.history.quarters.length, segments, svg:result.svg, width:result.width, height:result.height,
        values:result.history.quarters.map(quarter=>quarter.segmentRows.map(row=>row.valueBn))};
    });
  })()`,ctx);
  for (const result of windows) {
    const positions = [...new Set(result.segments.map(segment=>segment[0]))];
    assert.equal(positions.length,result.count);
    const width = result.segments[0][2];
    assert.equal(result.width,2048);
    assert.equal(result.height,1325);
    assert.equal(width,56,'retain the original column width instead of stretching data marks');
    if (result.count<=12) {
      assert.ok(Math.abs(positions[0]-94)<.001,'short windows must start at the plot edge');
      assert.ok(Math.abs(positions.at(-1)+width-2010)<.001,'short windows must reach the opposite plot edge');
    }
    assert.ok(positions.every((x,index)=>!index || x>positions[index-1]+width),'bars must remain separated');
    assert.ok(positions[0]>=94 && positions.at(-1)+width<=2010,'bars must stay inside axes');
    assert.equal(result.svg.includes('NaN'),false);
    assert.equal(result.svg.includes('rotate(38 '),true);
  }
  const gap = result => {
    const positions = [...new Set(result.segments.map(segment=>segment[0]))];
    return positions[1]-positions[0]-result.segments[0][2];
  };
  assert.ok(gap(windows[0])>gap(windows[1]));
  assert.ok(gap(windows[1])>gap(windows[2]));
  assert.equal(gap(windows[2]),7);
  assert.deepEqual(windows[0].values,windows[2].values.slice(-8),'changing the window must preserve segment values');
});
test('shared URLs do not inherit another saved company or quarter', () => {
  const ctx = runtime();
  const result = ctx.EarningsDesk.selectionFrom({company:'apple',quarter:'2020Q1',view:'bars',table:true}, new URLSearchParams('company=nvidia&view=sankey'));
  assert.equal(result.company,'nvidia'); assert.equal(result.quarter,''); assert.equal(result.view,'sankey'); assert.equal(result.table,false);
  assert.equal(ctx.EarningsDesk.selectionFrom({},new URLSearchParams('range=900')).range,30);
});
test('bar clicks, keyboard activation and the return button request the selected chart', () => {
  const ctx = runtime();
  const listeners = {};
  ctx.document.getElementById = id => {
    if (id === 'chartPanel') return {setAttribute() {}};
    if (id === 'chartOutput' || id === 'resetBarSegmentBtn') {
      return {addEventListener(type, handler) { listeners[id + ':' + type] = handler; }};
    }
    return null;
  };
  ctx.requests = [];
  vm.runInContext(`
    state.chartViewMode = 'bars';
    requestRenderCurrent = () => requests.push(state.barSegmentKey);
    EarningsDesk.init();
  `,ctx);
  const target = {dataset:{barSegment:'services'}, closest:() => target};
  listeners['chartOutput:click']({target}); // Ignore clicks on stale marks while loading.
  ctx.EarningsDesk.setBusy(false);
  listeners['chartOutput:click']({target:{closest:() => null}});
  listeners['chartOutput:click']({target});
  listeners['resetBarSegmentBtn:click']({detail:1});
  listeners['chartOutput:keydown']({target, key:'Enter', preventDefault() {}});
  assert.deepEqual(ctx.requests, ['services', null, 'services']);
});

test('bar segment selection follows the shared view and resets on company change', () => {
  const ctx = runtime();
  const saved = {company:'apple', view:'bars', segment:'iphone'};
  const select = query => ctx.EarningsDesk.selectionFrom(saved, new URLSearchParams(query)).segment;
  assert.equal(select(''), 'iphone');
  assert.equal(select('company=alphabet&view=bars&segment=googlecloud'), 'googlecloud');
  assert.equal(select('company=alphabet&view=bars'), null);
  assert.equal(select('company=apple&view=sankey&segment=iphone'), null);
  ctx.payload = JSON.parse(fs.readFileSync(path.join(ROOT,'data/dataset-index.json'),'utf8'));
  vm.runInContext(`
    applyLoadedCompaniesToState(payload.companies, 'latest-only');
    refs.quarterSelect = {value:'2026Q3', innerHTML:''};
    state.selectedCompanyId = 'alphabet';
    state.chartViewMode = 'bars';
    state.barSegmentKey = 'googlecloud';
    selectCompany('apple');
  `, ctx);
  assert.equal(vm.runInContext('state.barSegmentKey', ctx), null);
});

test('focused bars reuse the clicked amounts, periods and color while rescaling the axis', () => {
  const ctx = runtime();
  ctx.payload = JSON.parse(fs.readFileSync(path.join(ROOT,'data/cache/alphabet.json'),'utf8'));
  vm.runInContext("applyLoadedCompaniesToState([payload], 'full')", ctx);
  const company = ctx.getCompany('alphabet');
  const snapshot = ctx.buildSnapshot(company, '2026Q3');
  const render = options => ctx.renderRevenueSegmentBarsSvg(snapshot, company, {maxQuarters:12, ...options});
  const overall = render();
  const marks = [];
  const {history, svg} = render({segmentKey:'googlecloud', onSegment:(q,k,v)=>marks.push([q.quarterKey,k,v])});
  const expected = Array.from(overall.history.quarters, q => [q.quarterKey,'googlecloud',q.segmentMap.googlecloud]);
  assert.match(overall.svg, /data-bar-legend="googlecloud"/);
  assert.equal(overall.history.colorBySegment.googlecloud, '#34a853');
  assert.match(overall.svg, /data-bar-legend="googlecloud"><rect [^>]*fill="#34a853"/);
  assert.match(svg, /opacity="1" data-bar-chart-logo="true"/);
  assert.match(svg, /谷歌云营收趋势/);
  assert.doesNotMatch(svg, /谷歌搜索|data-bar-legend|NaN/);
  assert.equal(marks.length, 12);
  assert.deepEqual(marks, expected);
  assert.equal(history.maxRevenueBn, Math.max(...expected.map(row=>row[2])));
  assert.equal(history.maxStackRevenueBn, history.maxRevenueBn);
  const bars = svg.split('<g data-bar-series="true"')[1].split('</g>')[0];
  const colors = Array.from(bars.matchAll(/<rect [^>]*fill="([^"]+)"/g), m=>m[1]);
  assert.deepEqual(colors, Array(12).fill(overall.history.colorBySegment.googlecloud));
  const table = ctx.EarningsDesk.buildTable(snapshot,company,history);
  assert.equal(table.headers.length,6);
  assert.equal(table.headers[4],'谷歌云');
  table.rows.forEach((row,i) => {
    assert.equal(row[3],overall.history.quarters[i].totalRevenueBn);
    assert.equal(row[4],expected[i][2]);
  });
  assert.equal(render({segmentKey:'invalid'}).svg, overall.svg);
  assert.equal(render({segmentKey:null}).svg, overall.svg);
});

test('axis clears both unit lines and Amazon only marks the affected revenue series', () => {
  const ctx = runtime();
  ctx.payload = JSON.parse(fs.readFileSync(path.join(ROOT,'data/cache/amazon.json'),'utf8'));
  vm.runInContext("applyLoadedCompaniesToState([payload], 'full')", ctx);
  const company = ctx.getCompany('amazon');
  const snapshot = ctx.buildSnapshot(company,'2026Q3');
  for (const language of ['zh','en']) {
    vm.runInContext(`state.uiLanguage = '${language}'`,ctx);
    for (const [segmentKey, affected] of [[null,true],['amazonwebservices',false],['onlinestores',false],['advertisingservices',true],['otherservices',true]]) {
      const {svg,history} = ctx.renderRevenueSegmentBarsSvg(snapshot,company,{segmentKey});
      assert.equal(history.focusedSegment?.key ?? null,segmentKey);
      assert.equal(history.taxonomyBreaks.length,Number(affected),segmentKey);
      assert.equal(svg.includes('data-bar-taxonomy-break="amazon-fy21-q4"'),affected,segmentKey);
      const unit = svg.match(/<g data-bar-unit="true"[^>]*>([\s\S]*?)<\/g>/)[1];
      const lines = Array.from(unit.matchAll(/<text [^>]*y="([\d.]+)"/g),m=>Number(m[1]));
      const axisTop = Number(svg.match(/<line [^>]*y1="([\d.]+)"[^>]*data-bar-axis="true"/)[1]);
      assert.equal(lines.length,2);
      assert.ok(Math.max(...lines) <= axisTop-20);
    }
  }
});

test('automatic breaks track changed keys and manual changes can affect a stable key', () => {
  const ctx = runtime();
  ctx.payload = ['samsung','oracle'].map(id=>JSON.parse(fs.readFileSync(path.join(ROOT,'data/cache',id+'.json'),'utf8')));
  vm.runInContext("applyLoadedCompaniesToState(payload, 'full')",ctx);
  for (const [id, event, unchanged, changed] of [
    ['samsung','samsung-2022Q1','harman','dx'],
    ['oracle','oracle-fy26','hardware','cloud'],
  ]) {
    const history = ctx.buildRevenueSegmentBarHistory(ctx.getCompany(id),'2026Q3',30);
    const hasEvent = view => view.taxonomyBreaks.some(b => b.id === event);
    const unaffected = ctx.focusBarSegment(history,unchanged);
    assert.equal(hasEvent(unaffected),false);
    assert.equal(hasEvent(ctx.focusBarSegment(history,changed)),true);
    assert.equal(hasEvent(history),true);
    if (id === 'oracle') assert.ok(unaffected.taxonomyBreaks.some(b => b.id === 'oracle-2019Q3'));
  }
});

test('focused history distinguishes missing periods from zero and supports small segments', () => {
  const ctx = runtime();
  ctx.buildRevenueSegmentBarHistory = () => ({
    segmentStats: [{key:'new', name:'New', nameZh:'新业务', color:'#123456'}],
    stackOrder:['new'], colorBySegment:{new:'#123456'}, maxRevenueBn:20,
    quarters: [{}, {new:0}, {new:0.08}].map((segmentMap,i) => ({label:'Q'+(i+1),segmentMap,totalRevenueBn:20})),
  });
  const {history,svg} = ctx.renderRevenueSegmentBarsSvg({}, {nameZh:'测试'}, {segmentKey:'new'});
  assert.equal(history.maxRevenueBn,0.08);
  assert.match(svg,/data-bar-scale-max="0.085"/);
  assert.match(svg,/亿美元/);
  const bars = svg.split('<g data-bar-series="true"')[1].split('</g>')[0];
  assert.match(bars,/>—<\/text>/);
  assert.match(bars,/>0<\/text>/);
  assert.equal((bars.match(/<rect /g) || []).length,1);
  assert.ok(!ctx.focusBarSegment({...history,focusedSegment:null,quarters:[{segmentMap:{}}]},'new').focusedSegment);
});
test('unsafe provenance links are rejected and CSV preserves numbers without executable formulas', () => {
  const { EarningsDesk: desk } = runtime();
  assert.equal(desk.safeUrl('javascript:alert(1)'), null);
  assert.equal(desk.safeUrl('https://user:secret@example.com'), null);
  assert.equal(desk.safeUrl('https://www.sec.gov/Archives/example.htm'),'https://www.sec.gov/Archives/example.htm');
  const csv = desk.csvText(['项目','值'],[['=HYPERLINK("x")',-1.25],['业务,甲','line\n2'],[' -cmd',null]]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"\'=HYPERLINK(""x"")","-1.25"'));
  assert.ok(csv.includes('"业务,甲","line\n2"'));
  assert.ok(csv.includes('"\' -cmd",""'));
});
test('financial data tables apply the same FX factor while preserving missing values and computed provenance', () => {
  const desk = runtime().EarningsDesk;
  const snapshot = {quarterKey:'2026Q2',fiscalLabel:'FY2026 Q2',displayScaleFactor:.125,sourceCurrency:'CNY',displayCurrency:'USD',revenueBn:80,grossProfitBn:30,operatingProfitBn:10,netProfitBn:8,taxBn:2,businessGroups:[{name:'Cloud',nameZh:'云',valueBn:50,inferredFromQuarter:'2026Q1'}]};
  const company = {nameZh:'示例公司',financials:{'2026Q2':{statementCurrency:'CNY',revenueBn:80,netIncomeBn:8,taxBn:2}}};
  const table = desk.buildTable(snapshot,company,null);
  assert.equal(table.rows[0][1],80); assert.equal(table.rows[0][2],10);
  assert.equal(table.rows.find(row=>row[0]==='毛利润')[1],null);
  assert.equal(table.rows.find(row=>row[0]==='毛利润')[3],'计算 / 对账补齐');
  assert.equal(table.rows.find(row=>row[0]==='所得税')[2],.25);
  assert.match(table.rows.at(-1)[3],/2026Q1.*推算/);
  assert.equal(table.rows.at(-1)[2],6.25);
});
test('source warnings disclose inferred segments, residuals, FX and incomplete historical windows', () => {
  const desk = runtime().EarningsDesk;
  const snapshot = {quarterKey:'2026Q2',businessGroups:[{inferredFromQuarter:'2026Q1',syntheticResidual:true}],usesFxConversion:true,sourceCurrency:'CNY',displayCurrency:'USD',displayScaleFactor:.125};
  const warnings = desk.evidenceWarnings(snapshot,{financials:{}},{imputedQuarterCount:2,missingQuarterCount:1});
  assert.ok(warnings.some(value=>value.includes('邻近报告期')));
  assert.ok(warnings.some(value=>value.includes('差额补齐')));
  assert.ok(warnings.some(value=>value.includes('汇率的日期及类型')));
  assert.ok(warnings.some(value=>value.includes('结构推算')));
  assert.ok(warnings.some(value=>value.includes('缺少可用数据')));
});
test('ordinary PNG click supplies scale one instead of the browser event', () => {
  const ctx = runtime();
  vm.runInContext(`refs.downloadPngBtn = { addEventListener: (event, handler) => { globalThis.pngHandler = handler; } }; exportPng = (scale) => { globalThis.actualScale = scale; }; bindEvents();`,ctx);
  ctx.pngHandler({type:'click'});
  assert.equal(ctx.actualScale,1);
});
test('PNG rasterization always uses finite positive canvas dimensions', async () => {
  const ctx = runtime(); const sizes = [];
  ctx.document.createElement = () => {
    const canvas = { width:0,height:0,getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=>{sizes.push([canvas.width,canvas.height]);return 'data:image/png;base64,AA==';} };
    return canvas;
  };
  ctx.Image = class { set src(_) { this.onload(); } };
  vm.runInContext(`currentSvgText = () => '<svg viewBox="0 0 1600 900"></svg>';`,ctx);
  for (const scale of [{type:'click'},undefined,NaN,-2,3,900]) {ctx.inputScale=scale;await vm.runInContext('currentPngDataUrl(inputScale)',ctx);}
  assert.deepEqual(sizes,[[1600,900],[1600,900],[1600,900],[1600,900],[4800,2700],[4800,2700]]);
});
test('latest-company summaries and financial tables work for every company in the current index', () => {
  const ctx = runtime();
  const dataset = JSON.parse(fs.readFileSync(path.join(ROOT,'data/dataset-index.json'),'utf8'));
  ctx.payload = dataset;
  const result = vm.runInContext(`(() => {
    applyLoadedCompaniesToState(payload.companies, 'latest-only');
    state.logoCatalog = {}; state.supplementalComponents = {};
    return companies().map(company => {
      const snapshot = buildSnapshot(company,company.latestQuarter);
      if (!snapshot) throw new Error(company.id + ': no snapshot');
      const table = EarningsDesk.buildTable(snapshot,company,null);
      const insight = EarningsDesk.insights(snapshot);
      return { id:company.id, columns:table.headers.length, widths:table.rows.map(row=>row.length), nan:JSON.stringify(table).includes('NaN'), insight:insight.length };
    });
  })()`,ctx);
  assert.equal(result.length,dataset.companyCount);
  for (const company of result) {assert.ok(company.widths.every(width=>width===company.columns),company.id);assert.equal(company.nan,false,company.id);}
});
test('undo and redo restore a complete layout operation', () => {
  const ctx = runtime();
  const listeners = {};
  const panel = { setAttribute(){} };
  ctx.document.getElementById = id => id === 'chartPanel' ? panel : null;
  ctx.document.addEventListener = (name,fn) => {listeners[name]=fn;};
  vm.runInContext(`state.selectedCompanyId='nvidia'; state.selectedQuarter='2026Q3'; state.editor.enabled=true; EarningsDesk.init(); EarningsDesk.setBusy(false); EarningsDesk.rememberEdit(); setCurrentEditorNodeOverride('revenue',{dx:20,dy:35});`,ctx);
  const key = {target:{closest:()=>false},ctrlKey:true,key:'z',preventDefault(){},shiftKey:false};
  listeners.keydown(key);
  assert.equal(vm.runInContext('Object.keys(currentEditorOverrides()).length',ctx),0);
  // The real renderer clears the loading state between two user operations.
  ctx.EarningsDesk.setBusy(false);
  listeners.keydown({...key,shiftKey:true});
  assert.equal(vm.runInContext('currentEditorOverrides().revenue.dx',ctx),20);
  assert.equal(vm.runInContext('currentEditorOverrides().revenue.dy',ctx),35);
});
test('optional quarter preservation retains a comparable calendar period on company changes', () => {
  const ctx = runtime();
  ctx.payload = JSON.parse(fs.readFileSync(path.join(ROOT,'data/dataset-index.json'),'utf8'));
  const selected = vm.runInContext(`(() => {
    applyLoadedCompaniesToState(payload.companies,'latest-only'); refs.quarterSelect={value:'2026Q2',innerHTML:''};
    state.selectedCompanyId='microsoft'; state.selectedQuarter='2026Q2'; state.keepQuarterOnCompanySwitch=true;
    selectCompany('nvidia'); return state.selectedQuarter;
  })()`,ctx);
  assert.equal(selected,'2026Q2');
});
test('history loading that changes the available period queues the valid period instead of leaving the chart loading', async () => {
  const ctx = runtime();
  vm.runInContext(`
    state.selectedCompanyId='jpmorgan'; state.selectedQuarter='2026Q2'; refs.quarterSelect={value:'2026Q2'};
    getCompany=()=>({id:'jpmorgan',nameEn:'JPMorgan Chase'});
    syncQuarterNavigation=()=>{};
    companyNeedsHistoricalData=()=>true;
    ensureCompanyHistoricalDataLoaded=async()=>{state.selectedQuarter='2026Q1';return getCompany();};
    requestRenderCurrent=()=>{globalThis.validPeriodQueued=state.selectedQuarter;};
  `,ctx);
  await vm.runInContext('renderCurrent()',ctx);
  assert.equal(ctx.validPeriodQueued,'2026Q1');
});
test('background normalization preserves original artwork when it would erase a monochrome logo', async () => {
  const ctx = runtime();
  ctx.Image = class { constructor(){this.naturalWidth=100;this.naturalHeight=20;} set src(_){this.onload();} };
  ctx.document.createElement = () => ({getContext:()=>({drawImage(){},getImageData:()=>({data:new Uint8ClampedArray(100*20*4)}),clearRect(){},putImageData(){}}),toDataURL:()=> 'data:image/png;base64,EMPTY'});
  ctx.originalAsset = {mime:'image/svg+xml',dataUrl:'data:image/svg+xml;base64,ORIGINAL',width:100,height:20};
  vm.runInContext(`detectLogoBackground=()=>({red:0,green:0,blue:0}); removeEdgeBackground=(data)=>data; opaqueBoundsFromImageData=()=>null;`,ctx);
  const normalized = await vm.runInContext('normalizeBitmapLogoAsset(originalAsset)',ctx);
  assert.equal(normalized.dataUrl,ctx.originalAsset.dataUrl);
  assert.equal(normalized.mime,'image/svg+xml');
});

test('metric history stops at the selection and preserves missing records, currency and margin basis', () => {
  const ctx = runtime();
  const series = vm.runInContext(`(() => {
    const entries = {
      '2025Q1': {revenueBn:10, grossMarginPct:25},
      '2025Q2': {revenueBn:8, displayCurrency:'CNY', grossMarginPct:30},
      '2025Q3': {revenueBn:14, grossProfitLabel:'Other', grossMarginPct:100},
      '2025Q4': {revenueBn:12, chartQuality:{status:'pending'}},
      '2026Q1': {quarterKey:'2026Q1', displayCurrency:'USD', displayScaleFactor:.125, revenueBn:160, netMarginPct:-4},
      '2026Q2': {revenueBn:999}
    };
    buildSnapshot = (c, k) => c.financials[k];
    return EarningsDesk.metricSeries({quarters:Object.keys(entries), financials:entries, dataLoadMode:'latest-only'}, entries['2026Q1']);
  })()`,ctx);
  assert.equal(series.length,5);
  assert.equal(series[0].values.Revenue.value,10,'legacy presets default to the chart currency USD');
  assert.equal(series[1].values.Revenue.value,null);
  assert.equal(series[1].values.GrossMargin.value,30);
  assert.equal(series[2].values.GrossMargin.value,null);
  assert.equal(series[3].available,false);
  assert.equal(series[3].values.Revenue.label,'—');
  assert.equal(series[4].current,true);
  assert.equal(series[4].values.Revenue.label,'$20.0B');
  assert.equal(series[4].values.NetMargin.label,'-4.0%');
});

test('sparklines break at missing observations and do not invent a trend from one point', () => {
  const {sparkline} = runtime().EarningsDesk;
  assert.equal(sparkline([null,2,null],'Revenue'),'');
  assert.doesNotMatch(sparkline([2,2,2],'Revenue'),/NaN|Infinity/);
  const paths = sparkline([2,3,null,4,1],'Revenue');
  assert.equal((paths.match(/stroke="currentColor"/g) || []).length,2);
});

test('preview readouts follow rendered marks without altering the downloadable SVG', () => {
  const ctx = runtime();
  ctx.payload = JSON.parse(fs.readFileSync(path.join(ROOT,'data/cache/apple.json'),'utf8'));
  const result = vm.runInContext(`(() => {
    applyLoadedCompaniesToState([payload], 'full');
    state.logoCatalog = {}; state.supplementalComponents = {};
    const company = getCompany('apple');
    const snapshot = buildSnapshot(company,company.quarters.at(-1));
    const {renderIncomeStatementSvg,renderRevenueSegmentBarsSvg} = EarningsVizRuntime.render;
    const groups = {}, bars = [];
    const diagram = renderIncomeStatementSvg(snapshot, company, {onNodeGroups: items => Object.assign(groups, items)});
    const trend = renderRevenueSegmentBarsSvg(snapshot, company, {maxQuarters:8, onSegment: (q,k,v) => bars.push([q.quarterKey,k,v])});
    return {
      consistent: diagram === renderIncomeStatementSvg(snapshot, company) &&
        trend.svg === renderRevenueSegmentBarsSvg(snapshot, company, {maxQuarters:8}).svg,
      sourceCount: groups.source.length, rendered: (diagram.match(/data-edit-node-visible-id="source-/g) || []).length,
      count: new Set(bars.map(row=>row[0])).size,
      sameValues: bars.every(([key,k,v]) => !k || v === trend.history.quarters.find(q=>q.quarterKey===key).segmentMap[k])
    };
  })()`,ctx);
  assert.ok(result.consistent);
  assert.ok(result.sourceCount > 0);
  assert.equal(result.sourceCount,result.rendered);
  assert.equal(result.count,8);
  assert.ok(result.sameValues);
});
