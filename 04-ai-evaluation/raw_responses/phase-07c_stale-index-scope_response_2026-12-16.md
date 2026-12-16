# Code0 Raw Response — Phase 07 (execution 03) Stale index & index scope probe (saved as received)

- Saved: 2026-12-16
- Prompt used: `../prompts/phase-07c_stale-index-scope_prompt.md`
- Response time shown: 1m 29s (89s). Tester screenshot of the response (§2 table + §3 + verdict) provided in chat; exact image file not accessible on disk — see execution record.
- Status: Raw response. Independent verification in `../../03-testing/manual/dependency_analysis/stale_index_execution03.md`.

---

PHASE 7 EXECUTION 03 — Stale index & index scope probe (read-only)

## 1. INDEX SCOPE

### Tracked baseline (git, this turn)
git ls-files | wc -l = 1500; per-top-folder awk over git ls-files sums to 1500. The awk bucket "frontend (2)" is two quoted JPG paths under frontend/…/uploads/ (shell grep output), so effective frontend tracked = 816.

Tracked counts: frontend 816, data 232, test 161, routes 63, root files 29, .ai 29, lib 26, models 24, .github 24, screenshots 17, config 14, .well-known 13, ftp 13, infrastructure 7, views 5, rsn 5, terraform 4, vagrant 3, scripts 2, .junie 2, encryptionkeys 2, .claude 2, uploads 1, monitoring 1, i18n 1, .dependabot 1, .cursor 1, .continue 1, .codeium 1.

Extension counts (shell patterns): TS/JS/MJS/MTS = 683; images (avif/jpg/jpeg/png/svg/gif) = 285; *.md = 51.

git check-ignore node_modules build frontend/dist listed all three (exit 0): untracked/ignored, so they cannot explain any part of the tracked gap.

### Indexed breakdown — what the tools actually give

| Tool | Per-folder breakdown? | Numbers |
|---|---|---|
| list_repositories / get_repo_overview(view=index) | NOT FOUND — totals only | This repo: fileCount 1135, symbolCount 1450 (identical totals also reported for juice-shop/juice-shop) |
| get_repo_overview(view=tree, depth=2) | Tree structure only, no counts in output | — |
| get_graph(level=file, path=<folder>) | Per-path repositories[].files — but this is the graph-file metric, not fileCount | frontend 160, routes 62, models 23, data 51, lib 13, rsn 3, scripts 1, .ai 2; whole-repo query: 321 files, 943 imports |

### Graph-vs-tracked comparison (major folders)

| Top-level | Tracked (git ls-files) | Graph files for path | Graph noEdgeReason |
|---|---|---|---|
| frontend | 816 | 160 (frontend/src alone: 159) | — |
| routes | 63 | 62 | — |
| models | 24 | 23 | — |
| data | 232 | 51 | — |
| lib | 26 | 13 | — |
| rsn | 5 | 3 | — |
| scripts | 2 | 1 | filtered-out-by-path (yet 1 file/node shown) |
| .ai | 29 | 2 | filtered-out-by-path (yet 2 files/node shown) |
| test | 161 | 0 | filtered-out-by-path |
| config | 14 | 0 | filtered-out-by-path |
| views | 5 | 0 | filtered-out-by-path |
| infrastructure | 7 | 0 | filtered-out-by-path |
| i18n | 1 | 0 | filtered-out-by-path |
| ftp | 13 | 0 | filtered-out-by-path |
| terraform | 4 | 0 | filtered-out-by-path |
| node_modules | 0 tracked | 0 | filtered-out-by-path |

Sum check: NO. Queried graph paths sum to 160+62+23+51+13+3+1+2 = 315; whole-repo graph = 321 (remainder 6 in unqueried/root areas, allocation NOT FOUND). Neither 315 nor 321 sums to the reported fileCount 1135 — the graph files metric and overview fileCount are different counts (semantics of each beyond the field names: NOT FOUND in tool outputs).

### Excluded-area classification

| Area | Classification | Evidence |
|---|---|---|
| test/ (161), config/ (14), views/ (5), infrastructure/ (7), i18n/ (1), ftp/ (13), terraform/ (4) | EXCLUDED-EVIDENCED (from graph path queries only) | Each query returned files:0, noEdgeReason:"filtered-out-by-path", 0 nodes/edges. Sum = 205 tracked files. Whether these are also excluded from overview fileCount:1135: UNKNOWN (no tool output bridges the two metrics; cf. scripts/.ai showing files>0 despite the same filter label) |
| node_modules/, build/, frontend/dist | EXCLUDED-EVIDENCED (from tracked set) | git check-ignore exit 0 for all three; 0 tracked files, so they contribute 0 to the 1500-vs-1135 gap |
| Binary/image assets (285 tracked by extension patterns) | GUESS | No tool output states an extension/binary filter for fileCount; count is git-side only |
| Markdown/docs (51 tracked *.md) | GUESS | Same — no indexer-scope statement in tool outputs |
| Frontend non-TS assets (816 tracked vs 160 graph files) | GUESS | Arithmetic difference only; graph eligibility rules NOT FOUND |

## 2. UNCOMMITTED VISIBILITY (hypothetical — nothing modified)

Answer: NO — index-based answers would not include a new uncommitted exported function in models/product.ts.

| Field (this turn, get_repo_overview(view=index), this repo) | Exact value | What can/cannot be concluded |
|---|---|---|
| indexedCommit / observedCommit | both 5ffd89342491e382e21826b0cf51be55cdeabaeb | Inference from names+values: the snapshot is pinned to a commit hash; an uncommitted edit is not that commit. Explicit field definitions: NOT FOUND in tool output |
| indexedAt | 2026-12-16T04:13:58.327Z (unchanged across this session's checks) | Snapshot timestamp |
| lastEditorCheckAt | 2026-12-16T06:08:04.317Z this turn (was 05:48:04, 05:13:04 in earlier phases) | Advances without indexedAt/indexedCommit changing ⇒ editor checks occur independently of re-indexing (inference from repeated outputs) |
| status / refreshing / lastError / lastCheckError | ready / false / null / null | No error reported for the indexed snapshot |
| Dirty-tree / stale-snapshot warning field | NOT FOUND — no such field appears in the index record | Absence of evidence: nothing in the output warns that the working tree differs from indexedCommit |

Caveat (direct, from tool behaviour this session): local checkout reads (read/grep on files) see the working tree, whereas index-backed tools (get_graph, search/symbol tools) serve the indexed snapshot — the two can disagree after an uncommitted edit.

## 3. REFRESH PATH

| Action | Exact command / path | Source |
|---|---|---|
| Re-index this single repository | Command Palette → Code Zero: Re-index a Repository (ID code0.reindexRepository; also a Files-view item context-menu entry) | Manifest package.json:150 (command ID), :202, :212 (menu entries); title from manifest contributes.commands extraction earlier this session. Help tool today did not return this command |
| Check indexing status afterwards | Command Palette → Code Zero: Show Indexing Status (ID code0.indexStatus), or read the state beside the repo name in CodeZero view → Files (e.g. "Indexing") | Manifest package.json:155 (ID); help today (title + Files-state wording, verbatim) |
| Not a re-index | CodeZero: Refresh Files only "redraws the list" | Help today (verbatim) |

Expected change in indexedAt/indexedCommit after refreshing a dirty tree: NOT FOUND in help/tool outputs (and re-index was not executed, per rules). Inference only: indexedAt would advance; indexedCommit, being a commit hash (5ffd89342…), cannot include uncommitted work unless the indexer snapshots the working tree under the same commit label — UNKNOWN.

## Verdict

1. **Is the 1135-vs-1500 gap explained? NO.** Gap = 1500 − 1135 = 365 unexplained files on strict evidence (no tool output proves any tracked file is excluded from fileCount). Even if the 205 graph-filtered tracked files (test/config/views/infrastructure/i18n/ftp/terraform) were credited as exclusions — unproven for fileCount — 160 would remain unexplained (365 − 205). Binary/markdown exclusions are GUESS only.
2. **Stale-index risk for testers: HIGH for uncommitted work, LOW for verified committed state.** Index answers are frozen at indexedCommit with no dirty/stale warning field, while lastEditorCheckAt keeps advancing (false freshness signal); conversely, when indexedCommit is re-checked against git rev-parse HEAD in the same turn and they match (as in Phase 4), committed-code answers are trustworthy.

1m 29s
