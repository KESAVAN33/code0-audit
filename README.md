# Code0 Audit — Frigga Careers QA Assessment

Professional QA assessment of the **Code0 (CodeZero) VS Code extension**
by Frigga, performed as a job-application assessment. Code0 is the
product under test; OWASP Juice Shop is only the public repository
used as the test environment. Juice Shop's intentional vulnerabilities
are never reported as Code0 defects, and neither product is fixed
during this assessment — defects are reported with evidence.

- Product: Code0 VS Code Extension — https://marketplace.visualstudio.com/items?itemName=frigga.code0
- Careers task: https://www.frigga.cloud/careers/6b1677a68f79c39c3ad2dc53
- Test environment: OWASP Juice Shop — https://github.com/juice-shop/juice-shop
  (local clone `../juice-shop`, baseline in `01-environment/repository_baseline.md`)
- This audit repo GitHub remote: https://github.com/KESAVAN33/code0-audit

## Status
**Final (Phase 15 complete).** Phases 00–15 executed phase-by-phase, each on its own branch merged to `main` (see `TEST_PROGRESS.md`).
50 test cases: **Pass 42 · Fail 3 · Blocked 5** (Blocked = manual UI screenshot evidence pending, disclosed in `09-final-submission/README.md`).
Defects: BUG-001 (Confirmed, intermittent, Medium/P2, Open) + UI-IMP-001…004 (Usability, Low/P2).
Phase reports: `08-phase-reports/phase_00_report.md` … `phase_15_report.md`. Final pack: `09-final-submission/`.

## Layout
| Folder | Purpose |
|---|---|
| `01-environment/` | Verified environment, installation, configuration, repo baseline (`environment.json` is machine-readable source of truth) |
| `02-test-design/` | Test strategy, master test-case workbook (50 planned), coverage matrix, expected-results/status definitions |
| `03-testing/` | Manual execution records, automation feasibility/reports, regression |
| `04-ai-evaluation/` | Exact prompts, raw Code0 responses, independent source verification, accuracy/consistency/performance analysis, usage reflection |
| `05-defects/` | Confirmed / suspected / usability / feature-request reports + defect tracker workbook |
| `06-evidence/` | Screenshots, recordings, logs, traces + evidence index (SHA-256) and policy |
| `07-scripts/` | Environment collection, screenshot capture, evidence validation, repo verification, workbook generation |
| `08-phase-reports/` | One report per phase (Phase 00 complete; template for later phases) |
| `09-final-submission/` | Final submission pack (Phase 15) |

## Running the framework tools
Use the isolated venv (Linux host: `python3`; the brief's Windows
`python` examples map to `.venv/bin/python` here):

```bash
.venv/bin/python 07-scripts/collect_environment.py
.venv/bin/python 07-scripts/generate_reports.py   # regenerates xlsx workbooks (Warning: overwrites manual workbook edits)
.venv/bin/python 07-scripts/capture_screenshot.py --phase 00 --test-id SETUP-005 --label workspace_baseline --category phase_00 --delay 3
.venv/bin/python 07-scripts/validate_evidence.py
.venv/bin/python 07-scripts/verify_repository.py
```

## Branch strategy
One branch per phase (`phase/00-framework-initialization`,
`phase/01-installation-environment`, …), merged to `main` after the
phase report is complete. Real commit dates only — no date rewriting.

Start with `TESTING_RULES.md`, then `TEST_PLAN.md` / `TEST_PROGRESS.md`.
