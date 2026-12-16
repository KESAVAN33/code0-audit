# Accuracy Analysis (Phases 04–10 executed evidence)

Method: every factual Code0 claim in executed cases was independently
checked against the checked-out source at `5ffd89342…` (file reads,
git commands, greps, manifest reads). Claims classified Correct /
Partially Correct / Incorrect / Unsupported / Not Verifiable.
Counts below are **verified claim groups** (tables/sections), not a
fabricated per-sentence denominator.

| Area (phase) | Verified groups | Outcome |
|---|---|---|
| Repository understanding (04) | Identity/index, 61-entry map, entry chains, stack, limitations | Entry/stack/identity **Correct**; map **Incorrect in one item** (test/cypress omission → BUG-001); denominators/purposes otherwise correct or honest NOT FOUND |
| File/function (05) | login.ts exports/flows/imports/query/responses; authorize def/keys/storage/callers (80-grep) | **Correct** throughout (secrets masked) |
| Cross-file (06) | Login 15 hops + passkey P1–P5; search 11 hops + frontend-only proof + edges | **Correct** throughout |
| Dependencies/Git/Graph (07) | Product model/associations/callers (36-grep); git logs 10 lines; graph import edges; index scope counts | **Correct**; graph-association absence correctly reported (limitation, not error); index gap honestly unexplained |
| Accuracy/grounding (08) | Chat tool facts; queryResultToJson + 37-grep callers; 8 version specs; D1–D3 absences | **Correct** throughout; absence scopes exact |
| Reliability (09) | R1/R2/paraphrase/follow-up facts | **Correct + consistent** (see consistency_analysis) |
| Error handling (10) | Login/TOTP branches; token middleware (app + installed library lines); search edge inputs; recovery path; out-of-scope redirect | **Correct** throughout; final renderings/localized text honestly NOT FOUND |

## Classification summary (material claims)
- **Correct:** the overwhelming majority — every line-cited claim in
  Phases 05–10 sampled by the tester verified exact, and Phase 04
  except the single cypress item.
- **Partially Correct:** signed-in inference from tool access
  (TC-003, Blocked for UI evidence); abbreviated setting descriptions
  in Phase 02 (existence/types exact, prose shortened); Phase 03
  in-extension switch effects (labels sourced, effects/defaults
  UNKNOWN); Phase 04 confidence verdict (cypress item belongs in the
  unverified column).
- **Incorrect:** 1 material cluster — BUG-001 (Phase 04 cypress
  location NOT FOUND). Intermittent: correct in preliminary, Phase 07
  retest, and Phase 12 final runs.
- **Unsupported presented as fact:** none found in executed cases.
  Inferences (deletedAt from paranoid:true, finale method semantics,
  JWT-string return, import-order rename failure) were consistently
  labelled inference by Code0 and by this audit.
- **Not Verifiable (from shell):** Code0-internal index counts
  (1135/1450 — stable across 4+ readings, tool-reported only),
  Graph view *rendering* (tool data verified; pixels pending manual
  screenshot), account identity in-session (UNKNOWN — honestly reported).

## Interpretation
Accuracy is high for targeted, line-cited reads at a pinned commit.
The single material error came from a broad synthesis prompt relying
on a stale in-repo doc (AGENTS.md:79) — precisely the failure mode
independent verification exists to catch. No Juice Shop vulnerability
was ever reported as a Code0 defect (scope rule enforced in all phases).
