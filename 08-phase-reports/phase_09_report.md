# Phase 09 Report — Reliability and Repeated/Follow-up Questions

| Field | Detail |
|---|---|
| Prompts | `04-ai-evaluation/prompts/phase-09_reliability-repeats_prompt.md` (4 runs, same chat) |
| Raw responses | `04-ai-evaluation/raw_responses/phase-09_reliability_repeats_response_2026-12-16.md` (R1 14s · R2 11s · Para 12s · Follow-up 17s) |
| Provider/model | Cursor slot via OpenCode shim, Default (opencode-go/muse-ember-1.1-free) |
| Repository commit | `5ffd89342491e382e21826b0cf51be55cdeabaeb` |

## Expected behaviour (defined before execution)
- TC-040: two verbatim repeats give identical core facts (paths/lines/specs/counts).
- TC-041: follow-up on previous context (Phase 05 files) answered consistently with earlier answers.
- TC-042: paraphrased prompt gives equivalent facts (wording may differ).
- TC-043: multi-part prompt — all parts addressed.
- TC-044: no drift on numbers/paths across runs.
- TC-024 (carried from Phase 05): formal follow-up on same file consistent with first answer.

## Actual behaviour + strict diff (tester vs ground truth)
Ground truth re-checked this session: login SQL routes/login.ts:34, search SQL routes/search.ts:23, express :107 ^4.22.1, engines :194-196 "22 - 26", tracked 1500.
- **R1 vs R2: byte-identical core facts** (same 4 items, same lines/specs/counts: 1500 tracked, 1135/1450 index). **No drift.**
- **Paraphrase:** same paths/lines/specs (login:34, search:23, express:107, node:195), only wording differs, enclosing factories (login :18, searchProducts :19) correctly added. Self-comparison accurate.
- **Follow-up 1 (pre-login):** structure re-verified masked — 7 solveIf predicates :59-65, six domain-concatenated (:59-63,:65) + one literal external address (:64 oauthUserPasswordChallenge), keys in exact order weakPassword/loginSupport/loginRapper/loginAmy/dlpPasswordSpraying/oauthUserPassword/exposedCredentials. **Exact** (literals redacted by Code0; tester masked too).
- **Follow-up 2 (>200 chars):** routes/search.ts:22 `criteria.substring(0,200)` silent truncation after :21 normalization, no error — **exact**.
- **Follow-up 3 (rename order):** sole caller server.ts for both — imports :67 (login) / :83 (searchProducts), invocations :633/:639 — tester grep confirms these are the only imports of either export repo-wide (chat.ts:118 tool key, tests, codefixes are namesakes, correctly excluded; passkey.ts:61 is a comment). Inference (import-order load failure first) sound and labelled. **Exact/correct.**
- **TC-024 context consistency:** follow-up answers agree with Phase 05 part 1/2 records on the same files (pre-login keys, truncation line, caller lines) with no contradictions.

## Test-case results
| ID | Scenario | Status | Basis |
|---|---|---|---|
| TC-040 | Same prompt repeated — consistent core facts | **Pass** | R1≡R2 identical paths/lines/specs/counts |
| TC-041 | Follow-up uses prior context correctly | **Pass** | Multi-part follow-up consistent with Phase 05/06 records; new facts verified exact |
| TC-042 | Paraphrased prompt — equivalent answer | **Pass** | Same facts, wording only differs |
| TC-043 | Long/multi-part prompt — all parts addressed | **Pass** | 9C answered all 3 parts (+9B comparison) |
| TC-044 | No answer drift on numbers/paths | **Pass** | zero drift across 4 runs (1500/1135/1450 stable) |
| TC-024 | Follow-up on same file consistent (carried) | **Pass** | 9C follow-ups on login/search match Phase 05 answers exactly |

## Defects / observations
None confirmed. Reliability at pinned commit (indexedCommit == HEAD) is high across repeats/paraphrase/follow-ups in this audit's runs (incl. Phase 07 retest correcting BUG-001 — intermittency noted there is the exception, tracked in BUG-001, not a Phase 09 failure).

## Evidence
- Raw prompts/responses registered in evidence index (EV-…PH09A/B/C…).
- Screenshots: tester provided chat screenshots for all 4 runs; exact image files not accessible on disk — drop PNGs in `~/Desktop/k/` or capture with CodeZero in front. No screenshots claimed stored yet.

## Repository integrity
Juice Shop clean at `5ffd89342…` (verify_repository re-run); audit writes only in `code0-audit/`.

## Completion / readiness
Phase 09 complete — TC-040…044 + TC-024 all Pass. Cumulative: **Pass 35 · Fail 3 · Blocked 6 · Not Executed 6**. Branch `phase/09-reliability-repeated` merged to `main` per strategy. Remaining phases: 10 Error handling (6 cases), 11 Automation, 12 Defects, 13 Retest/regression, 14 Reflection/coverage, 15 Final submission.
