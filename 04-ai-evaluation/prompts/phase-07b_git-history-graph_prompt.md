# Prompt used — Phase 07 (execution 02): Git history & Graph vs source

Pasted into Code0 chat by the tester, 2026-12-16 (same chat as execution 01, from `~/Desktop/k/` custom prompt).
Raw response: `../raw_responses/phase-07b_git-history-graph_response_2026-12-16.md`
Execution record: `../../03-testing/manual/dependency_analysis/git_graph_execution02.md`
Phase report: `../../08-phase-reports/phase_07_report.md` (addendum)

```text
PHASE 7 EXECUTION 02 — GIT HISTORY & GRAPH vs SOURCE (read-only)

1. GIT HISTORY: Run git log for models/product.ts (last 5 commits: full hash, date, author, subject) and for models/relations.ts (last 5). Report exactly what the commands output. If a file has fewer commits, say so.
2. GRAPH vs SOURCE: Using Code0's Graph view/tool data for the Product model, list every association Code0 shows (type, source, target, through-table, alias, foreign key). Then compare against models/relations.ts and flag every MISSING, EXTRA, or REVERSED association by edge. If Graph data is unavailable to you in chat, write NOT FOUND for that edge instead of guessing from relations.ts.
3. BUG-001 RETEST (one line): Where are the Cypress E2E spec files in this checkout? Give the exact directory path and a spec count from a directory listing.

Rules: cite command outputs and file:line for every claim. Read-only, do not edit.
End with: does the Graph match relations.ts exactly? YES/NO + the differing edges list.
```
