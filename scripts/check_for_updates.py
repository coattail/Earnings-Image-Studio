from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, TimeoutError
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

from build_dataset import ROOT_DIR, TOP30_COMPANIES, company_matches_selection, parse_company_selection, parse_period
from official_segments import ALLOWED_FORMS, MIN_FILING_DATE, _request_json, _resolve_cik, _submission_records
from official_revenue_structures import CUSTOM_INCREMENTAL_HISTORY_COMPANIES, _available_custom_history_items
from stockanalysis_financials import fetch_stockanalysis_financial_history
from official_financials import discover_asml_ir_release


DATASET_PATH = ROOT_DIR / "data" / "earnings-dataset.json"
COMPANY_CACHE_DIR = ROOT_DIR / "data" / "cache"
OFFICIAL_IR_LOOKUP_TIMEOUT_SECONDS = 25
# The scheduled path refreshes one normalized primary source. Ten minutes is a
# generous network budget; longer stalls are deferred to the next hourly run.
COMPANY_REFRESH_TIMEOUT_SECONDS = 10 * 60


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Detect newly released earnings in the tracked universe and refresh the dataset only when needed.")
    parser.add_argument(
        "--companies",
        type=str,
        default="",
        help="Optional comma-separated company ids, tickers, or slugs to check.",
    )
    parser.add_argument("--dry-run", action="store_true", help="Only report stale companies; do not rebuild the dataset.")
    parser.add_argument("--json", action="store_true", help="Print the final report as JSON.")
    parser.add_argument(
        "--report-path",
        type=Path,
        default=None,
        help="Optional path for a machine-readable JSON report.",
    )
    parser.add_argument(
        "--fail-on-check-errors",
        action="store_true",
        help="Return a non-zero exit code when one or more company checks fail.",
    )
    parser.add_argument(
        "--max-updates",
        type=int,
        default=0,
        help="Maximum number of stale companies to refresh in this run; 0 means no limit.",
    )
    parser.add_argument(
        "--defer-refresh-failures",
        action="store_true",
        help="Record refresh failures in the report but return success so a later scheduled run can retry.",
    )
    return parser.parse_args()


def write_report(path: Path | None, payload: dict[str, Any]) -> None:
    if path is None:
        return
    report_path = path if path.is_absolute() else ROOT_DIR / path
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def load_local_company_payload(company_id: str) -> dict[str, Any] | None:
    cache_path = COMPANY_CACHE_DIR / f"{company_id}.json"
    if cache_path.exists():
        try:
            payload = json.loads(cache_path.read_text(encoding="utf-8"))
        except Exception:
            payload = None
        if isinstance(payload, dict):
            return payload

    if not DATASET_PATH.exists():
        return None
    try:
        dataset = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
    except Exception:
        return None
    for company_payload in dataset.get("companies", []):
        if isinstance(company_payload, dict) and str(company_payload.get("id") or "") == company_id:
            return company_payload
    return None


def latest_local_quarter(payload: dict[str, Any]) -> str:
    quarter_keys = payload.get("quarters") or list((payload.get("financials") or {}).keys())
    quarter_keys = [str(item) for item in quarter_keys if str(item)]
    if not quarter_keys:
        return ""
    return max(quarter_keys, key=parse_period)


def latest_local_filing_marker(payload: dict[str, Any]) -> tuple[str, str]:
    latest_date = ""
    latest_accession = ""
    for history_key in ("officialSegmentHistory", "officialRevenueStructureHistory"):
        filings_used = ((payload.get(history_key) or {}).get("filingsUsed") or [])
        for item in filings_used:
            if not isinstance(item, dict):
                continue
            filing_date = str(item.get("filingDate") or "")
            accession = str(item.get("accession") or "")
            if (filing_date, accession) > (latest_date, latest_accession):
                latest_date, latest_accession = filing_date, accession

    for entry in (payload.get("financials") or {}).values():
        if not isinstance(entry, dict):
            continue
        filing_date = str(entry.get("statementFilingDate") or "")
        accession=str(entry.get('statementAccession')or(entry.get('automaticEarnings')or{}).get('accession')or'')
        if filing_date and (filing_date, accession) > (latest_date, latest_accession):
            latest_date = filing_date
            latest_accession = accession
    return latest_date, latest_accession


def latest_local_revenue_structure_quarter(payload: dict[str, Any]) -> str:
    history = payload.get("officialRevenueStructureHistory")
    quarters = history.get("quarters") if isinstance(history, dict) else None
    quarter_keys = [str(item) for item in (quarters or {}) if str(item)] if isinstance(quarters, dict) else []
    # Early official releases are stored directly on the financial entry.
    # Their legacy history index need not have been rebuilt to count as covered.
    from release_chart_quality import chart_issues
    for quarter, entry in (payload.get('financials') or {}).items():
        if (entry.get('revenueClassificationSource') == 'official-complete-table'
            and entry.get('revenueClassificationSourceUrl') and entry.get('officialRevenueSegments')
            and not chart_issues(payload, quarter)):
            quarter_keys.append(str(quarter))
    if not quarter_keys:
        return ""
    return max(quarter_keys, key=parse_period)


def calendar_quarter_from_date(value: str) -> str:
    try:
        year = int(value[:4])
        month = int(value[5:7])
    except (TypeError, ValueError):
        return ""
    if year <= 0 or month < 1 or month > 12:
        return ""
    return f"{year}Q{((month - 1) // 3) + 1}"


def filing_quarter(company: dict, period_end: str) -> str:
    # These calendar-year issuers close on weekdays near the quarter end.
    # Use the same key as the revenue table, including early April/July/October.
    if company.get("id") in {"coca-cola", "asml"}:
        from official_revenue_structures import _coca_cola_quarter_from_period_end
        try:
            return _coca_cola_quarter_from_period_end(period_end) or ""
        except (TypeError, ValueError):
            return ""
    return calendar_quarter_from_date(period_end)


def latest_remote_sec_filing(company: dict[str, Any]) -> dict[str, str] | None:
    cik = _resolve_cik(str(company.get("ticker") or ""), refresh=False)
    if cik is None:
        return None
    submissions = _request_json(f"https://data.sec.gov/submissions/CIK{cik:010d}.json")
    recent = submissions.get("filings", {}).get("recent", {})
    report_date_by_accession = {
        str(accession): str(report_date)
        for accession, report_date in zip(
            recent.get("accessionNumber", []),
            recent.get("reportDate", []),
        )
    }
    best_record: tuple[str, str, str, str] | None = None
    for form, accession, filing_date, _primary_document in _submission_records(submissions):
        # A 6-K reportDate can be a monthly sales/event date, not a quarter.
        # Valid quarterly 6-K statements are handled by discover_release in
        # the watcher; only statutory periodic filings belong in this fallback.
        if form not in {"10-Q", "10-K", "20-F"} or filing_date < MIN_FILING_DATE:
            continue
        candidate = (
            str(filing_date),
            str(accession),
            str(form),
            report_date_by_accession.get(str(accession), ""),
        )
        if best_record is None or candidate > best_record:
            best_record = candidate
    if best_record is None:
        return None
    filing_date, accession, form, report_date = best_record
    return {
        "filingDate": filing_date,
        "accession": accession,
        "form": form,
        "reportDate": report_date,
        "quarter": filing_quarter(company, report_date),
    }


def latest_remote_stockanalysis(company: dict[str, Any]) -> dict[str, str] | None:
    payload = fetch_stockanalysis_financial_history(company, refresh=True)
    from earnings_release import complete_quarter
    # A future/empty column header is not a released set of results.
    latest_quarter = max((q for q, entry in (payload.get("financials") or {}).items()
                          if complete_quarter(entry)), key=parse_period, default="")
    if not latest_quarter:
        return None
    entry = (payload.get("financials") or {}).get(latest_quarter) or {}
    filing_date = str(entry.get("statementFilingDate") or entry.get("periodEnd") or "")
    return {
        "quarter": latest_quarter,
        "filingDate": filing_date,
        "accession": "",
        "form": str(payload.get("statementSource") or ""),
    }


def latest_remote_official_revenue_structure(company: dict[str, Any]) -> dict[str, str] | None:
    company_id = str(company.get("id") or "").strip().lower()
    if company_id not in CUSTOM_INCREMENTAL_HISTORY_COMPANIES:
        return None

    executor = ThreadPoolExecutor(max_workers=1)
    future = executor.submit(_available_custom_history_items, company_id)
    try:
        items = future.result(timeout=OFFICIAL_IR_LOOKUP_TIMEOUT_SECONDS)
    except TimeoutError:
        future.cancel()
        executor.shutdown(wait=False, cancel_futures=True)
        return None
    except Exception:
        executor.shutdown(wait=False, cancel_futures=True)
        return None
    executor.shutdown(wait=False)

    if not items:
        return None
    latest_quarter = max((str(quarter) for quarter in items.keys() if str(quarter)), key=parse_period)
    item = items.get(latest_quarter)
    if not isinstance(item, dict):
        return None
    return {
        "quarter": latest_quarter,
        "filingDate": str(item.get("filingDate") or ""),
        "sourceUrl": str(item.get("sourceUrl") or ""),
        "title": str(item.get("title") or ""),
    }


def detect_company_update(company: dict[str, Any], payload: dict[str, Any] | None = None) -> dict[str, Any]:
    if payload is None:
        payload = load_local_company_payload(str(company["id"]))
    if payload is None:
        return {
            "companyId": company["id"],
            "ticker": company["ticker"],
            "needsUpdate": True,
            "reason": "missing-local-cache",
        }

    local_quarter = latest_local_quarter(payload)
    latest_entry = (payload.get("financials") or {}).get(local_quarter) or {}
    if latest_entry.get("revenueBn") is not None and any(
        latest_entry.get(key) is None for key in ("grossProfitBn", "operatingIncomeBn", "netIncomeBn")
    ) and company.get("id") == "asml":
        return {
            "companyId": company["id"], "ticker": company["ticker"],
            "needsUpdate": True, "reason": "incomplete-financials",
            "localQuarter": local_quarter, "buildRefreshMode": "refresh",
        }
    local_filing_date, local_accession = latest_local_filing_marker(payload)
    local_revenue_structure_quarter = latest_local_revenue_structure_quarter(payload)

    if company.get("financialSource") == "stockanalysis":
        remote = latest_remote_stockanalysis(company)
        remote_official = latest_remote_official_revenue_structure(company)
        if remote is None and remote_official is None:
            return {
                "companyId": company["id"],
                "ticker": company["ticker"],
                "needsUpdate": False,
                "reason": "no-remote-data",
            }
        remote_quarter = str((remote or {}).get("quarter") or "")
        remote_filing_date = str((remote or {}).get("filingDate") or "")
        remote_official_quarter = str((remote_official or {}).get("quarter") or "")
        remote_official_filing_date = str((remote_official or {}).get("filingDate") or "")
        official_has_newer_quarter = (
            remote_official_quarter
            and parse_period(remote_official_quarter) > parse_period(local_revenue_structure_quarter or local_quarter)
        )
        needs_update = official_has_newer_quarter or (
            bool(remote_quarter)
            and (
                parse_period(remote_quarter) > parse_period(local_quarter)
                or remote_filing_date > local_filing_date
            )
        )
        reason = "up-to-date"
        if official_has_newer_quarter:
            reason = "new-official-ir-quarter-detected"
        elif needs_update and parse_period(remote_quarter) > parse_period(local_quarter):
            reason = "new-quarter-detected"
        elif needs_update:
            reason = "new-filing-detected"
        return {
            "companyId": company["id"],
            "ticker": company["ticker"],
            "needsUpdate": needs_update,
            "reason": reason,
            "localQuarter": local_quarter,
            "remoteQuarter": remote_quarter,
            "localRevenueStructureQuarter": local_revenue_structure_quarter,
            "remoteOfficialRevenueQuarter": remote_official_quarter,
            "localFilingDate": local_filing_date,
            "remoteFilingDate": remote_filing_date,
            "remoteOfficialFilingDate": remote_official_filing_date,
            "buildRefreshMode": "cache-supplement" if official_has_newer_quarter else "refresh",
        }

    remote = discover_asml_ir_release() if company.get("id") == "asml" else None
    if company.get("id") == "palantir":
        from palantir_ir import latest_release
        remote = latest_release()
    if not remote:
        remote = latest_remote_sec_filing(company)
    if remote is None:
        return {
            "companyId": company["id"],
            "ticker": company["ticker"],
            "needsUpdate": False,
            "reason": "no-remote-filings",
        }
    remote_filing_date = str(remote.get("filingDate") or "")
    remote_accession = str(remote.get("accession") or "")
    remote_report_date = str(remote.get("reportDate") or "")
    remote_quarter = str(remote.get("quarter") or "")
    if parse_period(remote_quarter) != (0, 0):
        # Earnings releases (often filed as 8-K exhibits) can precede the 10-Q
        # by a day or two. Once that reporting quarter is already present, the
        # later filing is not a new earnings period and must not trigger an
        # endless rebuild loop.
        needs_update = parse_period(remote_quarter) > parse_period(local_quarter)
        reason = "new-quarter-detected" if needs_update else "up-to-date"
    else:
        needs_update = (
            remote_filing_date > local_filing_date
            or (remote_filing_date == local_filing_date and remote_accession and remote_accession != local_accession)
        )
        reason = "new-filing-detected" if needs_update else "up-to-date"
    return {
        "companyId": company["id"],
        "ticker": company["ticker"],
        "needsUpdate": needs_update,
        "reason": reason,
        "localQuarter": local_quarter,
        "remoteQuarter": remote_quarter,
        "localFilingDate": local_filing_date,
        "remoteFilingDate": remote_filing_date,
        "remoteReportDate": remote_report_date,
        "localAccession": local_accession,
        "remoteAccession": remote_accession,
        "remoteForm": str(remote.get("form") or ""),
    }


def build_refresh_command(company_ids: list[str], *, refresh: bool = True) -> list[str]:
    command = [
        sys.executable,
        str(ROOT_DIR / "scripts" / "build_dataset.py"),
        "--companies",
        ",".join(company_ids),
    ]
    if refresh:
        command.insert(2, "--incremental-refresh")
    else:
        command.insert(2, "--cache-supplement-only")
    return command


def stale_item_priority(item: dict[str, Any]) -> tuple[str, str]:
    """Put the newest detected filing first so same-day releases are not starved."""
    remote_date = max(
        str(item.get("remoteFilingDate") or ""),
        str(item.get("remoteOfficialFilingDate") or ""),
    )
    return (remote_date, str(item.get("companyId") or ""))


def main() -> int:
    args = parse_args()
    selected_tokens = parse_company_selection(args.companies)
    companies = [company for company in TOP30_COMPANIES if company_matches_selection(company, selected_tokens)]

    if not companies:
        message = {"checked": 0, "updated": 0, "staleCompanies": [], "report": [], "message": "No companies matched the selection."}
        write_report(args.report_path, message)
        if args.json:
            print(json.dumps(message, ensure_ascii=False, indent=2))
        else:
            print("[check] no companies matched the selection.", flush=True)
        return 0

    report: list[dict[str, Any]] = []
    stale_company_ids: list[str] = []
    stale_items: list[dict[str, Any]] = []
    failed_company_ids: list[str] = []
    for company in companies:
        print(f"[check] {company['ticker']} ...", flush=True)
        try:
            item = detect_company_update(company)
        except Exception as exc:  # noqa: BLE001
            item = {
                "companyId": company["id"],
                "ticker": company["ticker"],
                "needsUpdate": False,
                "reason": "check-failed",
                "error": str(exc),
            }
        report.append(item)
        if item.get("reason") == "check-failed":
            failed_company_ids.append(str(item.get("companyId") or ""))
        if item.get("needsUpdate"):
            stale_company_ids.append(company["id"])
            stale_items.append(item)

    build_result = {
        "ran": False,
        "updated": False,
        "exitCode": 0,
        "command": [],
        "commands": [],
        "updatedCompanies": [],
        "failedCompanies": [],
        "deferredCompanies": [],
    }
    if failed_company_ids and args.fail_on_check_errors:
        summary = {
            "checked": len(report),
            "updated": 0,
            "staleCompanies": stale_company_ids,
            "failedCompanies": failed_company_ids,
            "report": report,
            "build": build_result,
        }
        write_report(args.report_path, summary)
        if args.json:
            print(json.dumps(summary, ensure_ascii=False, indent=2))
        else:
            print(f"[error] update checks failed: {', '.join(failed_company_ids)}", flush=True)
        return 2

    if stale_company_ids and not args.dry_run:
        ordered_stale_items = sorted(stale_items, key=stale_item_priority, reverse=True)
        max_updates = max(0, int(getattr(args, "max_updates", 0) or 0))
        if max_updates:
            deferred_items = ordered_stale_items[max_updates:]
            ordered_stale_items = ordered_stale_items[:max_updates]
            build_result["deferredCompanies"] = [
                str(item.get("companyId") or "")
                for item in deferred_items
                if str(item.get("companyId") or "")
            ]
        commands: list[list[str]] = []
        command_company_ids: list[str] = []
        for item in ordered_stale_items:
            company_id = str(item.get("companyId") or "")
            if not company_id:
                continue
            commands.append(
                build_refresh_command(
                    [company_id],
                    refresh=item.get("buildRefreshMode") != "cache-supplement",
                )
            )
            command_company_ids.append(company_id)
        build_result["ran"] = True
        build_result["commands"] = commands
        build_result["command"] = commands[0] if len(commands) == 1 else []
        updated_company_ids: list[str] = []
        build_failed_company_ids: list[str] = []
        for company_id, command in zip(command_company_ids, commands):
            try:
                completed = subprocess.run(
                    command,
                    cwd=str(ROOT_DIR),
                    timeout=COMPANY_REFRESH_TIMEOUT_SECONDS,
                )
            except subprocess.TimeoutExpired:
                build_failed_company_ids.append(company_id)
                print(
                    f"[timeout] {company_id} exceeded {COMPANY_REFRESH_TIMEOUT_SECONDS}s; continuing with the next company.",
                    file=sys.stderr,
                    flush=True,
                )
                continue
            if completed.returncode != 0:
                build_failed_company_ids.append(company_id)
                continue
            updated_company_ids.append(company_id)
        exit_code = 0 if updated_company_ids else 1
        build_result["exitCode"] = exit_code
        build_result["updated"] = bool(updated_company_ids)
        build_result["updatedCompanies"] = updated_company_ids
        build_result["failedCompanies"] = build_failed_company_ids
        if exit_code != 0:
            summary = {
                "checked": len(report),
                "updated": 0,
                "staleCompanies": stale_company_ids,
                "failedCompanies": failed_company_ids,
                "report": report,
                "build": build_result,
            }
            write_report(args.report_path, summary)
            if args.json:
                print(json.dumps(summary, ensure_ascii=False, indent=2))
            return 0 if getattr(args, "defer_refresh_failures", False) else exit_code

    summary = {
        "checked": len(report),
        "updated": len(build_result["updatedCompanies"]) if build_result["updated"] else len(stale_company_ids) if args.dry_run else 0,
        "staleCompanies": stale_company_ids,
        "failedCompanies": failed_company_ids,
        "report": report,
        "build": build_result,
    }
    write_report(args.report_path, summary)

    if args.json:
        print(json.dumps(summary, ensure_ascii=False, indent=2))
    else:
        if stale_company_ids:
            if args.dry_run:
                print(f"[stale] {', '.join(stale_company_ids)}", flush=True)
            else:
                updated_company_ids = build_result.get("updatedCompanies") or []
                failed_build_ids = build_result.get("failedCompanies") or []
                if updated_company_ids:
                    print(f"[updated] {', '.join(updated_company_ids)}", flush=True)
                if failed_build_ids:
                    print(f"[deferred] {', '.join(failed_build_ids)}", flush=True)
        else:
            print("[up-to-date] no new earnings detected in the selected universe.", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
