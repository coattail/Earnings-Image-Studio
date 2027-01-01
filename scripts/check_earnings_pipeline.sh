#!/usr/bin/env bash
set -euo pipefail

# The same offline contracts guard pull requests and scheduled publication.
"${EARNINGS_TEST_PYTHON:-python}" -m unittest \
  tests.test_release_chart_quality tests.test_release_chart_completion \
  tests.test_earnings_windows tests.test_publish_earnings_data \
  tests.test_all_company_chart_contract tests.test_margin_metrics \
  tests.test_release_parser_comparatives tests.test_official_ir_fallbacks \
  tests.test_generic_filing_table_cache_version tests.test_pages_dataset_index \
  tests.test_public_assets tests.test_earnings_watch_failures \
  tests.test_earnings_watch tests.test_check_for_updates_official_ir \
  tests.test_stockanalysis_financials_contracts tests.test_stockanalysis_financials_adapter \
  tests.test_earnings_pipeline_guardrails tests.test_scheduled_failure_replays \
  tests.test_nvidia_release_completion tests.test_latest_nvidia_update \
  tests.test_micron_ir_parser tests.test_latest_micron_update \
  tests.test_universal_earnings_disclosures \
  tests.test_alphabet_history tests.test_asml_history tests.test_berkshire_history \
  tests.test_ko_lly_history tests.test_meituan_history tests.test_samsung_history \
  tests.test_netflix_history tests.test_oil_history \
  tests.test_revenue_history_corrections tests.test_historical_revenue

node --test tests/test_release_chart_render.cjs tests/test_cost_stage_clearance.cjs \
  tests/test_startup_assets.cjs tests/test_balanced_expense_fan.cjs tests/test_built_runtime_parity.cjs \
  tests/test_attached_branch_clearance.cjs tests/test_bar_table_basis.cjs \
  tests/test_bar_export_notes.cjs tests/test_historical_revenue.cjs tests/test_revenue_labels.cjs

node scripts/audit_bar_taxonomy.js
