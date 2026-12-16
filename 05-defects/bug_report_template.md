# Bug Report — BUG-XXX: <Title>

> One file per confirmed defect: `05-defects/confirmed/BUG-XXX_<slug>.md`.
> Suspected/unconfirmed issues go to `unconfirmed/`, polish items to
> `usability_improvements/`, missing capabilities to `feature_requests/`.
> Never create a bug record for Juice Shop behaviour.

| Field | Value |
|---|---|
| Bug ID | BUG-XXX |
| Title | <short, behaviour-focused> |
| Classification | Confirmed Defect / Suspected Defect / Usability Improvement / Feature Request / Environment Issue / External Provider Issue / Expected Behaviour |
| Related Test Case ID | TC-### |
| Discovery Phase | Phase ## |
| Environment | OS + version (verified, see 01-environment/environment.json) |
| Code0 Version | frigga.code0@x.y.z |
| VS Code Version | x.y.z (commit) |
| AI Provider | <as shown in Code0 UI for this run> |
| AI Model | <exact model id as shown/selected> |
| Repository Commit | <full SHA tested against> |
| Severity | Critical / High / Medium / Low (impact-based) |
| Priority | P0 / P1 / P2 / P3 (urgency-based) |
| Reproducibility | Always / Intermittent / Once observed |
| Reproduction Attempts | n (with dates) |
| Defect Status | Open / Fixed by vendor / Closed-not-a-defect |
| Retest Status | Not retested / Pass / Fail (Phase 13) |
| Regression Impact | None identified / Onboard / linked TC IDs |

## Description
<What Code0 did wrong, in one paragraph. Quote the exact prompt.>

## Preconditions
<Workspace, sign-in state, provider/model, index state, baseline SHA.>

## Steps to Reproduce
1. …
2. …
3. …

## Expected Result
<Correct behaviour, with source evidence (file:line) proving it.>

## Actual Result
<Observed Code0 behaviour, quoting the raw response. Attach/link raw response file.>

## Independent verification
<Source files checked, claim classification (Correct/Partially Correct/
Incorrect/Unsupported/Not Verifiable), commit SHA used.>

## Evidence
- Screenshots: BUG-XXX_01_initial_failure.png … (paths in 06-evidence/)
- Recording: BUG-XXX_05_reproduction_recording.mp4 (if feasible)
- Raw response: 04-ai-evaluation/raw_responses/…
- Evidence IDs (evidence_index.csv): EV-…

## Notes / related
<Duplicates, related TCs, workaround if any. No fix is implemented by
this audit — vendor fix + Phase 13 retest only.>
