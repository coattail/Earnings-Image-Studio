# Earnings Image Studio

[中文文档](./README.zh-CN.md)

A standalone earnings visualization studio for building revenue/cost bridge charts and revenue-structure bar charts.

After the merge, the project keeps the original `earnings-image-studio` rendering and layout behavior, while upgrading the parsing layer with a fused multi-adapter extraction engine.

## Highlights

### Web App

- Interactive browser UI (static HTML/CSS/JS) for company and quarter selection
- Search by company name or ticker with `/`. Use `←` and `→` for reporting periods, `T` for the data table, `F` for fullscreen and `?` for the shortcut list.
- Select an indicator to compare up to 12 reporting periods ending at the current selection. Missing or incompatible values leave gaps. Tap a period to open its report.
- Click a bar segment or legend entry to see its revenue across the selected periods. Choose “返回整体营收” to restore the stacked chart. Shared links, tables and exports follow the selected segment.
- Hover over a flow node or bar to inspect its value. Zoom from 100% to 300% without changing the exported artwork. The export menu offers standard or 3× PNG, SVG and CSV.
- Collapse the company list on desktop or open the drawer on mobile. Favorites, sort order and the option to keep a calendar quarter across companies are stored in the browser.
- By default, companies sort by USD market cap, descending, with visible ranks, values and snapshot dates. Market caps refresh automatically at 17:37 New York time on weekdays; missing or invalid values go last
- Sankey-style earnings bridge rendering with stable layout templates
- Revenue segment / detail-group bar visualization
- Microsoft segment bars retain the complete selected history window: FY2025–FY2026 use the official FY2027 restatement, earlier quarters keep their original categories and colors, followed by current disclosures. Switch to “原始披露” to retain the original history and colors; share a selected basis with `basis=recast` or `basis=reported`. Direct SVG rendering accepts `--bar-basis recast`.
- SVG and PNG export directly from the same in-browser renderer
- Manual pixel-replica presets for high-fidelity company-specific layouts

### Skill Capability

- Can be installed as a Codex skill via `SKILL.md`
- Builds and refreshes dataset payloads from official filings and structured fallbacks
- Fuses multiple parsers/adapters into one quarter-level payload
- Emits field-level provenance (`fieldSources`) and quality diagnostics (`extractionDiagnostics`)

## Architecture (Post-Merge)

- Renderer/layout: preserved from `earnings-image-studio`
- Primary parser orchestration: `scripts/universal_parser.py`
- Fused extraction layer: `scripts/extraction_engine.py`
- Adapter registry: `scripts/source_adapters/`
- Generic parsers:
  - `scripts/generic_filing_table_parser.py`
  - `scripts/generic_ir_pdf_parser.py`
- Shared normalization/period logic:
  - `scripts/taxonomy_normalizer.py`
  - `scripts/statement_periods.py`

## Quick Start

### 1. Install dependencies

```bash
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements.txt
```

For frontend development (Node rendering helpers need no npm packages):

```bash
npm ci
npm run build
```

Runtime assumptions:

- Python `3.10+` is required. The scripts use modern type-union syntax such as `str | None`.
- `requirements.txt` is mandatory for first run. A plain system `python3` without `requests` / `beautifulsoup4` will fail before parsing starts.
- `pypdf 6.x` is supported for the checked entrypoints; the dependency range is intentionally `<7`.
- `scripts/run_parser_regression_suite.py` also assumes network access plus macOS OCR tooling (`swiftc` builds `scripts/vision_ocr.swift` on demand).
- The regression suite is not fully hermetic: FedEx cases depend on live remote PDFs / IR pages and can fail when source sites or crawl targets drift, even if local dependencies are installed.

### 2. Build/refresh dataset

Build with local caches:

```bash
python3 scripts/build_dataset.py
```

Force refresh from remote sources:

```bash
python3 scripts/build_dataset.py --refresh
```

Refresh selected companies only:

```bash
python3 scripts/build_dataset.py --refresh --companies nvda,aapl,googl
```

### Audit historical revenue

Run `node scripts/audit_bar_taxonomy.js` after a refresh. Add `--json` for company and period details. The publication checks use the chart runtime to verify the segment keys, amounts, reconciliation, legend and colors across reporting windows. A change confined to one quarter is flagged for review. It can be a genuine change in disclosures.

Periods without business disclosures show only the revenue total. A positive difference is shown as unclassified revenue. When business sales exceed consolidated revenue, the table reports the signed difference. The bars retain the original amounts. Visa uses gross revenue before client incentives. BYD's second half uses annual revenue less the first half in the original currency, converted once.

Keep documented, period-specific corrections in `scripts/historical_revenue.py` or the issuer modules it calls. For an annual amount less nine months, verify the same currency and categories and retain both source references. Test a second refresh and the adjacent periods.

### 3. Run the web app locally

```bash
python3 -m http.server 9036
```

Open: `http://127.0.0.1:9036`

## Data & Automation

- Output dataset: `data/earnings-dataset.json`
- Cached parser artifacts: `data/cache/`
- Optional incremental release check:

```bash
python3 scripts/check_for_updates.py
```

Dry-run only:

```bash
python3 scripts/check_for_updates.py --dry-run
```

GitHub Actions refresh policy:

- Uses the `America/New_York` timezone to avoid DST conversion and exact-hour scheduling issues.
- Polls hourly from 16:17 through 21:17 on weekdays during earnings-heavy months (Jan, Feb, Apr, May, Jul, Aug, Oct, Nov).
- Polls once at 17:17 on weekdays during the remaining months.
- Stores an `update-report.json` diagnostic artifact and fails visibly when any company check errors.

Run a strict local check with a saved report:

```bash
python3 scripts/check_for_updates.py \
  --fail-on-check-errors \
  --report-path output/update-report.json
```

## Install as a Codex Skill

`SKILL.md` is the skill entrypoint.

Symlink install (recommended):

```bash
CODEX_HOME="${CODEX_HOME:-$HOME/.codex}"
mkdir -p "$CODEX_HOME/skills/earnings-image-studio"
ln -sfn "$(pwd)/SKILL.md" \
  "$CODEX_HOME/skills/earnings-image-studio/SKILL.md"
```

Copy install:

```bash
CODEX_HOME="${CODEX_HOME:-$HOME/.codex}"
mkdir -p "$CODEX_HOME/skills/earnings-image-studio"
cp "SKILL.md" "$CODEX_HOME/skills/earnings-image-studio/SKILL.md"
```

## Project Structure

- `index.html`, `style.css`, `js/`: web app shell and readable renderer modules
- `js/runtime-files.json`: shared source order for Node, browser builds and tests
- `assets/`: content-hashed production bundle and source-integrity manifest
- `data/`: generated dataset, presets, and caches
- `scripts/build_dataset.py`: end-to-end dataset build pipeline
- `scripts/universal_parser.py`: source orchestration and fallback selection
- `scripts/extraction_engine.py`: field-level multi-adapter fusion
- `scripts/source_adapters/`: adapter implementations
- `SKILL.md`: skill entry metadata and workflow

## Notes

- This repository is path-agnostic: all commands use relative paths.
- For CI/CD deployment, use your own repository settings and pages URL.
- Cloudflare currently serves the repository root; GitHub Pages serves `dist/`.
  After changing browser scripts, styles, or `data/logo-catalog.json`, run
  `npm ci` once, then `npm run build`. Commit the generated `assets/`, `index.html`,
  `data/logo-index.json`, and `data/logos/` changes along with source changes.
  Both hosts use the same compressed, content-hashed bundle. Pages preparation
  verifies every source and bundle hash before publishing, so changing a source
  without rebuilding cannot silently deploy stale browser code.
- `python3 scripts/prepare_pages_artifact.py` copies the validated bundle into
  `dist/` and regenerates current financial data. Data-only automated runs require
  Python and Node, with no npm install or frontend rebuild. Tiny logos share a
  bounded inline budget; larger assets load only when referenced by the chart.
- Run `node --test tests/test_built_runtime_parity.cjs` after renderer/build changes
  to compare modular and production SVGs for all companies, both languages,
  historical periods, and editable layouts.
