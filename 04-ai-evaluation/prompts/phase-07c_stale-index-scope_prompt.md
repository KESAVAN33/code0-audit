# Prompt used — Phase 07 (execution 03): Stale-index & index scope probe

Pasted into Code0 chat by the tester, 2026-12-16 (same chat as executions 01–02).
Raw response: `../raw_responses/phase-07c_stale-index-scope_response_2026-12-16.md`
Execution record: `../../03-testing/manual/dependency_analysis/stale_index_execution03.md`
Phase report: `../../08-phase-reports/phase_07_report.md` (addendum)

```text
PHASE 7 EXECUTION 03 — STALE INDEX & INDEX SCOPE PROBE (read-only, do not edit/commit anything)

Context: Code0 index for this repo reports 1135 files / 1450 symbols at commit 5ffd89342, while git tracks 1500 files. I am testing how Code0 handles index scope and staleness.

1. INDEX SCOPE: Using your index tools, break the indexed file count down by top-level folder (e.g. frontend/, routes/, models/, test/, data/, config/, other — however your tool groups them). Show the numbers and confirm whether they sum to the reported fileCount. List any top-level tracked areas you believe are excluded (e.g. node_modules, build/dist output, binary/image assets, markdown/docs) — mark each EXCLUDED-EVIDENCED (tool output proves it) or GUESS (inference, label it).
2. UNCOMMITTED VISIBILITY (hypothetical — do not edit anything): If I modified models/product.ts in the working tree right now (added a new exported function) WITHOUT committing or re-indexing, would your index-based answers about Product include that new function? Answer YES/NO/UNKNOWN from index evidence: what do indexedCommit/observedCommit represent, and does any tool output warn about a dirty working tree or stale snapshot? Cite the exact tool fields you rely on.
3. REFRESH PATH: Give the exact command(s)/UI path to re-index this single repository and to check indexing status afterwards (command names + IDs if known). State what should change in indexedAt/indexedCommit after a refresh of a dirty tree — only if you can evidence it, otherwise NOT FOUND.

Rules: cite tool outputs, git commands (git ls-files | wc -l per top folder is allowed read-only) for every number. Unknown = UNKNOWN/NOT FOUND, never guess. No file edits, no commits, no re-index execution.
End with: (1) is the 1135-vs-1500 gap explained by your evidence? YES/PARTLY/NO + the unexplained remainder count, (2) stale-index risk verdict for testers relying on Code0 answers.
```
