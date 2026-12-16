# Scripts

All scripts run with the isolated venv on this Linux host
(`.venv/bin/python`, Python 3.12.3). The assignment's Windows
`python …` examples map to that interpreter — the `python` command
does not exist on this machine, `python3` does.

| Script | Purpose | Key behaviour |
|---|---|---|
| `collect_environment.py` | Verified environment + repo baseline | Writes `01-environment/environment.json`, regenerates `environment_report.md` + `repository_baseline.md`, logs to `06-evidence/logs/phase_00_environment.log`. Never reads secrets/env dumps. **Warning:** regenerates the two report files — re-apply curated notes afterwards if any. |
| `capture_screenshot.py` | Real screenshot evidence | `--phase --test-id [--bug-id] --label --category [--delay] [--monitor]`; MSS preferred (Pillow fallback), sanitized unique timestamped PNG (never overwrites), SHA-256, auto-registers a row in `evidence_index.csv`. Non-zero exit + clear message on any failure. |
| `validate_evidence.py` | Evidence integrity gate | Exits non-zero on: missing files, invalid PNGs, SHA mismatch, duplicate IDs, invalid Test_Case_ID refs (workbook IDs + SETUP-### allowed), Pass/Fail cases without Evidence IDs, Blocked without reason, Confirmed Defects without evidence/screenshots. |
| `verify_repository.py` | Read-only repo integrity | Compares HEAD/branch/status vs `environment.json` baseline; writes timestamped report in `06-evidence/logs/`; never modifies the repo. Run at phase start **and** end. |
| `generate_reports.py` | Excel workbook builder | Regenerates `test_cases.xlsx` (50 planned, all Not Executed), `coverage_matrix.xlsx`, `defect_tracker.xlsx`, `regression_cases.xlsx` with formatting/dropdowns/conditional formatting/formula summaries. **Warning:** overwrites manual workbook edits — edit the generator or work on a copy, then re-run. |

Examples:
```bash
.venv/bin/python 07-scripts/collect_environment.py
.venv/bin/python 07-scripts/generate_reports.py
.venv/bin/python 07-scripts/capture_screenshot.py --phase 00 --test-id SETUP-005 --label workspace_baseline --category phase_00 --delay 3
.venv/bin/python 07-scripts/validate_evidence.py
.venv/bin/python 07-scripts/verify_repository.py
```
Dependencies (pinned in `requirements.txt`): mss, Pillow, openpyxl,
psutil, pytest — installed only in `.venv`, never globally.
