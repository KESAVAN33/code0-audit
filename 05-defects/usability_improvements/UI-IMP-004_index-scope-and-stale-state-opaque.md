# UI-IMP-004 — Index scope/coverage and dirty-tree staleness are not observable in Code0

| Field | Value |
|---|---|
| Bug ID | UI-IMP-004 |
| Title | No per-folder index coverage breakdown and no stale/dirty-working-tree warning; 365 tracked files unexplained by tool fields |
| Classification | Usability Improvement |
| Related Test Case ID | TC-034 (Phase 07 exec 03) |
| Discovery Phase | Phase 07 |
| Environment | Ubuntu 24.04.3 / VS Code 1.150.0 / Code0 2.3.2 |
| AI Provider / Model | Cursor (OpenCode shim) / Default (opencode-go/muse-ember-1.1-free) |
| Repository Commit | 5ffd89342491e382e21826b0cf51be55cdeabaeb |
| Severity | Low (no wrong answer observed when indexedCommit == HEAD; impact is trust/observability) |
| Priority | P2 |
| Reproducibility | Always (tool output shape) |
| Reproduction Attempts | 1 formal (Phase 07 exec 03) + repeated readings in Phase 01/04/preliminary |
| Evidence IDs | EV-20261216-PH07CRAW |
| Screenshot Paths | Pending manual: phase7-index-scope-fields.png (index fields table + verdict screenshot provided in chat, file not yet stored) |
| Recording Path | — |
| Defect Status | Open (improvement) |
| Retest Status | Not retested |
| Regression Impact | None identified |

## Description
Repo overview reports `fileCount: 1135` while git tracks 1500 files
(365 gap). No index tool supplies a per-folder fileCount breakdown; the
graph per-path file counts (315/321) are a different metric and don't
reconcile. Graph path queries mark test/config/views/infrastructure/
i18n/ftp/terraform as `filtered-out-by-path` (205 tracked files), but no
output bridges that to fileCount; binary/images/markdown exclusions are
only a GUESS. Separately, the index record has no dirty-tree/stale
warning field — `lastEditorCheckAt` advances (06:08 vs 05:48 vs 05:13
observed) while `indexedAt`/`indexedCommit` stay pinned to the snapshot
— and index-backed answers will not include uncommitted work.
Impact: a tester can't verify what the index covers or whether it is
stale without checking `indexedCommit` against `git rev-parse HEAD`
manually (the check this audit applies in every phase; whenever it
matched, sampled answers were correct).

## Steps to Reproduce
1. In Code0, ask for the index fileCount breakdown by top-level folder and exclusions (Phase 07 exec 03 prompt).
2. Read output: fileCount/symbolCount totals only; per-folder breakdown NOT FOUND; graph query shows filtered-out-by-path for 7 areas (205 files); 365 gap unexplained; binary/markdown GUESS only.
3. Read index fields: indexedCommit/observedCommit pinned 5ffd89342…, indexedAt unchanged, lastEditorCheckAt advancing, no stale/dirty field.

## Expected Result
Index coverage transparent (per-folder/extension counts or documented exclusion rules summing to fileCount) and stale/dirty state surfaced when working tree ≠ indexedCommit.

## Actual Result
Totals only (1135/1450); 365-file gap not explained by evidence; EXCLUDED-EVIDENCED only via graph noEdgeReason (205 files, unproven for fileCount); no dirty/stale field; risk HIGH uncommitted / LOW for verified committed state. Raw: `04-ai-evaluation/raw_responses/phase-07c_stale-index-scope_response_2026-12-16.md`.

## Evidence
Raw response above (SHA-registered); screenshot pending (above). Tester
git recounts recorded in `03-testing/manual/dependency_analysis/stale_index_execution03.md`.

## Notes
Usability/observability improvement, not a confirmed defect. Retest in
Phase 13 only if Code0 ships index-scope/coverage reporting or a
staleness indicator.
