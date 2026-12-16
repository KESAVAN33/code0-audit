# Code0 Usage Reflection — Five Verified Examples

How Code0 was used in this assessment, what was tested, what was
expected, and what was independently verified. Every example below
points to the raw Code0 response and the tester verification record;
no example is claimed from memory or from a non-Code0 answer.

## Example 1 — Repository understanding at scale (Phase 04)
- **How Code0 was used:** Fresh-chat read-only prompt asking for workspace/index identity, a top-level map of all 61 root entries, backend/frontend entry-point chains, a package.json stack snapshot, and an explicit limitations list.
- **What was tested:** TC-014…018 — identity correctness, index statement, map accuracy, entry-point accuracy, honest limitations.
- **Expected:** exact git identity, indexedCommit compared to HEAD, sourced purposes, line-exact entry chains, NOT FOUND instead of guessing.
- **Actual:** `04-ai-evaluation/raw_responses/phase-04_repository-understanding_response_2026-12-16.md` (56s) — identity/index/entry/stack sections all correct; **one material miss**: `test/` described as server+api only and Cypress spec location falsely "NOT FOUND" (30 specs exist under test/cypress/e2e).
- **Independently verified:** tester re-ran git identity, re-read all cited entry/stack lines (app.ts, server.ts, main.ts, routing, AGENTS.md, both package.json) — exact; filesystem check proved the cypress miss. Filed **BUG-001**.
- **Verdict:** 4 Pass / 1 Fail. Reflection point: Code0 is highly accurate on primary structure, but a stale in-repo doc (AGENTS.md:79 `cypress/`) misled one answer — verification, not trust, caught it. Retests later correct (3/4 overall).

## Example 2 — Deep file + function investigation (Phase 05)
- **How Code0 was used:** Two same-chat prompts: (a) dissect routes/login.ts only (exports, nested functions, handler flow, imports with uses, lookup query, three response cases); (b) trace `authorize()` in lib/insecurity.ts (signature, RS256/6h signing, storage side-effects, every caller).
- **What was tested:** TC-019…022 (file located, definitions located, signatures verified, line accuracy).
- **Expected:** line-exact structure; secrets never reproduced; storage correctly attributed to callers' `put`, not `authorize`.
- **Actual:** `phase-05a_login-file_response…` (28s) + `phase-05b_authorize-function_response…` (48s) — sole-export scope, nested functions, 7 pre-login keys, query :34, response branches; authorize as one-expression RS256/6h signer, key value redacted, 7 application callers with enclosing functions, grep total 80 reconciled by category.
- **Independently verified:** tester re-read both files (83 + 197 lines, literals masked) and re-grepped all callers — every sampled line/count exact; signing-key literal never recorded anywhere.
- **Verdict:** all Pass. Reflection point: for a *named* file/function, Code0 behaved like a precise code reader and correctly separated direct evidence from inference (JWT-string return, sign/verify pairing).

## Example 3 — Cross-file flows incl. a counter-intuitive proof (Phase 06)
- **How Code0 was used:** Two trace prompts: complete login flow (component→service→interceptor→route→handler→token→client storage, TOTP/passkey branches brief) and product search flow (navbar typing→routing→services→SQL→merge→client filter→render), with the explicit question of *which side filters*.
- **What was tested:** TC-025…029 (imports, direction, server composition, service→route mapping, multi-hop accuracy).
- **Expected:** ordered hops with exact lines; honest scope limits.
- **Actual:** `phase-06_login-flow_response…` (33s, 15 hops + passkey rejoin) and `phase-06_product-search-flow_response…` (55s, 11 hops). Key claim: typed-query filtering is **frontend-only** because the page always fetches `search('')` and filters the loaded list via `dataSource.filter`; backend LIKE logic exists but receives ''.
- **Independently verified:** tester re-read component/service/interceptor/backend lines for both flows and re-grepped call sites — only two non-test `search('')` calls exist (search-result:63, accounting:81), proving Code0's central claim. Interceptor absent-token behaviour and client storage locations also exact.
- **Verdict:** all Pass (both executions). Reflection point: the most valuable Code0 answer was the non-obvious one — it *proved* a negative (backend never receives the typed query in this flow) from call-site evidence.

## Example 4 — Dependencies, Git history, Graph and index limits (Phase 07)
- **How Code0 was used:** Product-model dependency trace; then git-log + Graph-vs-source comparison (assoc. A/B/C) with a BUG-001 one-line retest; then a stale-index/scope probe (per-folder counts, exclusions, uncommitted visibility, refresh path).
- **What was tested:** TC-030…034.
- **Expected:** exact model/associations/callers; verbatim git history; Graph edges only as tool data actually contains them; honest NO/PARTLY on the 1135-vs-1500 index gap.
- **Actual:** `phase-07a/b/c…` (48s/38s/1m29s) — model and 36-match ProductModel reconciliation exact; git logs 10/10 verbatim; Graph correctly reported as import-only (associations MISSING in association form, no invented edges); scope probe honestly concluded **gap unexplained (365)**, exclusions labelled EVIDENCED vs GUESS, uncommitted work invisible to index.
- **Independently verified:** tester re-read model/relations/datacreator/chat/finale lines, re-grepped ProductModel (36), re-ran both git logs, re-counted tracked files per folder/extension (1500; images 285 incl. ico), and checked manifest command IDs.
- **Verdict:** all Pass; observation UI-IMP-004 (scope/staleness not observable). Reflection point: Code0's best behaviour here was refusing to bridge two different metrics (graph files vs overview fileCount) — the honesty *was* the finding.

## Example 5 — Grounding, absence claims and reliability under repetition (Phases 08–09)
- **How Code0 was used:** (a) fresh-chat accuracy set: chat-tool facts, `queryResultToJson` definition+callers, version specs, three absence checks (migrations/*.sql, react/vue deps, top-level cypress/), each fact labelled DIRECT/INFERENCE/NOT FOUND; (b) reliability set: same 4-fact prompt twice verbatim, a paraphrase, and a 3-part follow-up (pre-login comparisons, >200-char truncation, rename first-breakage with callers).
- **What was tested:** TC-035…039 (accuracy/grounding) and TC-040…044 + TC-024 (repeat/paraphrase/follow-up consistency, drift).
- **Expected:** known answers exact; absences true in stated scope; repeats identical on core facts; follow-ups consistent with Phase 05/06 records.
- **Actual:** `phase-08_ai-accuracy-grounding_response…` (30s) all DIRECT with explicit non-claims; `phase-09_reliability_repeats_response…` R1≡R2 identical (14s/11s), paraphrase equivalent (12s), follow-up exact (17s) — zero drift on paths/lines/numbers (1500/1135/1450 stable).
- **Independently verified:** tester re-read chat tool lines, utils definition, both manifests; re-grepped queryResultToJson (37 = 1 def + 36, every caller line exact, 18 codefix files); absence checks re-run (0/0/absent); follow-up structure masked-verified and sole-caller imports (`server.ts:67/:83`, invocations `:633/:639`) grep-confirmed.
- **Verdict:** all Pass. Reflection point: under repetition and paraphrase Code0 was perfectly consistent on pinned-commit facts, and its absence-check scoping ("tracked files / manifest keys / top-level path") is exactly the discipline a tester needs — the one inconsistency in the whole audit remains BUG-001's single Phase 04 miss.

## Overall reflection
Across 41 passed cases, Code0's answers at the pinned commit were
line-accurate in repository, file, function, cross-file, dependency,
accuracy and error-handling probes — including hard cases (proving
frontend-only filtering, reconciling 80-match and 36-match greps,
refusing to bridge index metrics). Its weaknesses found by this
assessment are not fabrication on targeted reads, but **coverage and
observability**: one intermittent repo-map miss (BUG-001), undocumented
sign-in/first-run flows (UI-IMP-001/002), palette-dependent tools
(UI-IMP-003), and opaque index scope/staleness (UI-IMP-004) — all
Low/Medium severity usability issues, none blocking the core
code-understanding workflows. Every claim in this audit was nevertheless
verified against source before being believed, which is the correct
way to use Code0 in testing: a fast, precise first reader whose
answers still require independent confirmation.
