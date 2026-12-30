const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const document = { addEventListener() {}, getElementById() {}, querySelectorAll() { return []; } };
const ctx = vm.createContext({ document, window: { document, addEventListener() {} }, console, URL, URLSearchParams });
for (const name of require('../js/runtime-files.json').shared) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', name), 'utf8'), ctx, { filename: name });
}

function render(language, id, options = {}) {
  const company = require('../data/cache/' + id + '.json');
  ctx.language = language;
  vm.runInContext('state.uiLanguage = language', ctx);
  const { svg, height, width } = ctx.renderRevenueSegmentBarsSvg({ quarterKey: '2026Q3' }, company, options);
  const notes = {};
  const ticks = [...svg.matchAll(/<text [^>]*y="([\d.]+)"[^>]*transform="rotate\(38 /g)];
  assert.ok(ticks.length);
  let bottom = Math.max(...ticks.map(match => Number(match[1]))) + 50;
  for (const match of svg.matchAll(/<g data-bar-taxonomy-break="[^"]+"[^>]*>[\s\S]*?<rect [^>]*y="([\d.]+)"[^>]*height="([\d.]+)"/g)) {
    bottom = Math.max(bottom, Number(match[1]) + Number(match[2]));
  }
  for (const [, key, x, y, size, text] of svg.matchAll(/<text data-bar-basis-note="([^"]+)" x="(\d+)" y="(\d+)" font-size="(\d+)"[^>]*>([^<]+)<\/text>/g)) {
    assert.ok(Number(y) - Number(size) > bottom, id + ' ' + key + ' overlaps previous content');
    bottom = Number(y) + Number(size) * 0.25;
    assert.ok(bottom < height && Number(x) + ctx.approximateTextWidth(text, Number(size)) < width);
    assert.ok(!notes[key]);
    notes[key] = text;
  }
  return notes;
}

for (const language of ['zh', 'en']) {
  const en = language === 'en';
  test(language + ' Visa labels gross revenue in both the full chart and drilldown', () => {
    for (const segmentKey of [undefined, 'servicerevenues']) {
      const notes = render(language, 'visa', { segmentKey });
      assert.deepEqual(Object.keys(notes), ['gross']);
      assert.match(notes.gross, en ? /before client incentives/ : /扣除客户激励前/);
    }
  });

  test(language + ' segment totals, taxonomy changes, FX and recast notes fit below the chart', () => {
    const notes = render(language, 'alibaba');
    assert.match(notes['segment-total'], en ? /exceeds consolidated revenue/ : /高于合并营收/);
    assert.match(notes.bridge, en ? /regrouped/ : /归并/);
    assert.match(notes.fx, en ? /Converted to USD/ : /折算为美元/);
    assert.equal(render(language, 'alibaba', { maxQuarters: 1 }).bridge, undefined);
    const focus = render(language, 'alibaba', { segmentKey: 'ailabsandapplications' });
    assert.deepEqual(Object.keys(focus), ['fx']);
    assert.ok(render(language, 'alibaba', { segmentKey: 'alibabaecommercegroup' }).bridge);
    assert.ok(render(language, 'samsung')['segment-total']);
    assert.ok(render(language, 'microsoft', { basis: 'recast' }).recast);
  });

  test(language + ' residual calculation notice follows the selected periods and segment', () => {
    assert.match(render(language, 'tesla').residual, en ? /subtracting disclosed components/ : /减去已披露分项/);
    assert.ok(render(language, 'tesla', { segmentKey: 'auto' }).residual);
    assert.deepEqual(render(language, 'tesla', { segmentKey: 'services' }), {});
    assert.deepEqual(render(language, 'tesla', { maxQuarters: 1 }), {});
  });
}
