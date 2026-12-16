# Phase 07 Execution 02 — Git history & Graph vs source (+ BUG-001 retest)

| Field | Detail |
|---|---|
| Prompt | `04-ai-evaluation/prompts/phase-07b_git-history-graph_prompt.md` (same Code0 chat) |
| Raw response | `04-ai-evaluation/raw_responses/phase-07b_git-history-graph_response_2026-12-16.md` (38s) |
| Scope | TC-032 (Git history), TC-033 (Graph vs imports), BUG-001 retest item. TC-034 (stale-index) remains Blocked for execution 03. |

## Expected behaviour (defined before execution)
Git log -5 per file verbatim (hash/date/author/subject); Graph associations listed only if graph tool data actually contains type/through/alias/FK, else NOT FOUND per edge with MISSING/EXTRA/REVERSED flags vs relations.ts A–C; BUG-001 one-liner with exact dir + spec count + config line.

## Actual + independent verification
Tester re-ran all git commands and import greps this session:
- **Git history 10/10 lines exact** for both files (product.ts e538d11…→623fc01…, relations.ts 0536c8d…→2b3d2e4…, dates/authors/subjects identical). **Correct.**
- **Graph edges consistent with source imports:** basket.ts:15 type-only import → basket→product; index.ts:21 ProductModelInit import → index→product; relations.ts imports basket:4/basketitem:5/product:15/quantity:16 → relations→product (+ separate edges as Code0 noted); product.ts:16 BasketItem type import → product→basketitem (only models-internal out-edge; lib/data imports are outside the models-scoped graph). Node symbols=3 (Product, ProductModelInit, AlternateImage) consistent with product.ts exports. Association attributes correctly reported absent in graph tool objects (from/to/kind/weight only).
- **Verdict NO-match is the correct conclusion:** graph is an import graph; Sequelize associations A/B/C have no association-typed representation in it. Code0 did not invent edges or reverse directions — it flagged MISSING/EXTRA/NOT FOUND accurately. (Limitation, not wrong data: the VS Code Graph *view rendering* was not accessed in chat — tool data only.)
- **BUG-001 retest CORRECT this run:** `test/cypress/e2e/` 30 specs, pattern at cypress.config.ts:17 (tester re-read config: specPattern line 17 exact), no root cypress/. Intermittency confirmed (Phase 04 missed it, preliminary + this run correct) — BUG-001 stays Open, retest again Phase 09/13.

## Test-case results (workbook)
| ID | Status | Basis |
|---|---|---|
| TC-032 | **Pass** | 10/10 git log lines verbatim vs tester re-run |
| TC-033 | **Pass** | Graph import edges match source imports; association absence correctly reported (view rendering pending manual screenshot, noted in remarks) |
| TC-034 | **Blocked** | Stale-index probe is execution 03 (next prompt) |

## Evidence
- Raw prompt/response registered (EV-…PH07B…).
- Tester screenshot of the graph comparison tables provided in chat; exact image file not accessible on disk — drop PNG in `~/Desktop/k/` or capture via script with CodeZero Graph view in front. No screenshot claimed stored yet.
- Tracker: BUG-001 Retest Status updated (Phase 07 exec02 CORRECT, remains Open-intermittent).
