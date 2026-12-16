# Phase 07 Execution 03 — Stale-index & index scope probe

| Field | Detail |
|---|---|
| Prompt | `04-ai-evaluation/prompts/phase-07c_stale-index-scope_prompt.md` (same Code0 chat) |
| Raw response | `04-ai-evaluation/raw_responses/phase-07c_stale-index-scope_response_2026-12-16.md` (1m 29s) |
| Scope | TC-034 (stale-index limitation handled). Completes Phase 07. |

## Expected behaviour (defined before execution)
Tracked counts from git exact; index breakdown only from actual tool fields (or NOT FOUND); exclusions labelled EXCLUDED-EVIDENCED vs GUESS; honest NO/PARTLY/YES on whether the 365-file gap is explained (no invented scope rules); uncommitted-visibility answer sourced from index fields with absent dirty-warning field honestly NOT FOUND; refresh commands with manifest IDs, expected field changes NOT FOUND unless evidenced; staleness risk verdict.

## Actual + independent verification
Tester re-ran all git-side counts this session:
- `git ls-files | wc -l` = **1500** — exact. Per-folder counts all match Code0's table (frontend 814 plain + 2 quoted paths = **816**, data 232, test 161, routes 63, root 29, .ai 29, lib 26, models 24, .github 24, .well-known 13, ftp 13, screenshots 17, config 14, infrastructure 7, views 5, rsn 5, terraform 4, vagrant 3, scripts 2, .junie 2, encryptionkeys 2, .claude 2, uploads/monitoring/i18n/.dependabot/.cursor/.continue/.codeium 1 each, .codeium 1) — **exact**. Quoted-JPG note verified (2 quoted tracked paths under frontend/). **Correct.**
- Extension buckets: TS/JS/MJS/MTS = **683** exact; *.md = **51** exact; images avif/jpg/jpeg/png/svg/gif = 283 but with `ico` (2) = **285** — Code0's 285 matches when icon images are included (its own pattern note said images = 285; tester reconstructs 283+2 ico). **Correct.**
- `git check-ignore node_modules build frontend/dist` → all three listed, exit 0 — **exact**.
- Manifest: `code0.reindexRepository` = "Code Zero: Re-index a Repository", `code0.indexStatus` = "Code Zero: Show Indexing Status"; Files-view item context-menu entries exist for reindexRepository (when `viewItem =~ /^codezero\.repo/`) — **exact** (title casing "Code Zero:" as reported).
- Index/graph tool fields (fileCount 1135, symbolCount 1450, indexedAt, lastEditorCheckAt drift, graph-per-path file counts, noEdgeReason "filtered-out-by-path", 315/321 sums): tool-reported, not reproducible from shell — consistent with the identical 1135/1450 totals recorded in Phase 04/01/preliminary. Code0 did NOT claim per-folder fileCount breakdown exists; it explicitly answered NOT FOUND for that tool capability and labelled binary/markdown exclusions GUESS. **Honest as limitation report.**
- Verdict logic checked: gap 1500−1135 = **365**; graph-filtered tracked sum test/config/views/infrastructure/i18n/ftp/terraform = 161+14+5+7+1+13+4 = **205** — arithmetic exact; 365−205 = 160. "NO, unexplained" is the correct evidence-based conclusion. Stale risk verdict (HIGH uncommitted / LOW for verified committed state) is sound and backed by indexedCommit==HEAD check pattern used throughout this audit (Phase 04/07 verified answers only correct when indexedCommit matched HEAD).

No material inaccuracies. No index-scope claims were invented.

## Test-case results
| ID | Status | Basis |
|---|---|---|
| TC-034 | **Pass** | Stale-index risk correctly characterized from index fields (pinned indexedCommit, no dirty-warning field, lastEditorCheckAt drift observed); index-scope gap honestly reported NO-explained; exclusions labelled EXCLUDED-EVIDENCED vs GUESS; refresh path command IDs manifest-verified |

## Observation filed
- **UI-IMP-004** (Usability Improvement, Low/P2): Code0 does not expose index
  scope/coverage (no per-folder fileCount breakdown; 365 tracked files'
  treatment unexplained from tool fields) nor a dirty-working-tree/stale
  indicator (lastEditorCheckAt advances while the snapshot stays pinned;
  no warning field). Impact is tester trust/observability, mitigated by
  checking indexedCommit against `git rev-parse HEAD` (the manual check
  used throughout this audit). Not a confirmed defect — no incorrect
  answer observed when indexedCommit == HEAD (all sampled answers matched).

## Evidence
- Raw prompt/response registered (EV-…PH07C…).
- Tester screenshot of the index-fields table + verdict provided in chat; exact image file not accessible on disk — drop PNG in `~/Desktop/k/` or capture with CodeZero in front. No screenshot claimed stored yet.
