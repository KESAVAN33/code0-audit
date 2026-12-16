# Status & Classification Definitions

## Test-case status (workbook dropdown)
| Status | Meaning |
|---|---|
| Not Executed | Planned only (internal planning state). Must not survive into final executed reporting. |
| Pass | Executed through Code0 and every material claim independently verified against source. |
| Fail | Executed through Code0; verified mismatch/defect in Code0 behaviour, with evidence. |
| Blocked | Cannot execute (feature unavailable on this account, UI unreachable, prerequisite missing). Blocker reason recorded in Remarks; never use Blocked to hide a failure. |

Setup checks `SETUP-001..010` are infrastructure checks from Phase 00
and are **not** counted in the 50 functional cases.

## AI claim classification (per factual claim inside a response)
Correct · Partially Correct · Incorrect · Unsupported · Not Verifiable.
A case can Pass overall with minor Partially Correct wording; any
Incorrect material claim (wrong file, wrong function, invented
behaviour) makes the case Fail and feeds defect analysis.

## Defect classification
Confirmed Defect (reproduced, verified) · Suspected Defect (observed
once / not yet reproduced) · Usability Improvement · Feature Request ·
Environment Issue · External Provider Issue · Expected Behaviour.

## Severity (impact-based)
Critical — Code0 unusable or data-destroying for the workflow.
High — core workflow wrong/misleading (e.g. fabricated code references).
Medium — workflow degraded, workaround exists.
Low — cosmetic/minor inaccuracy with no material impact.

## Priority (urgency-based, independent of severity)
P0 — fix immediately (blocks assessment/core use).
P1 — fix before final submission if possible.
P2 — schedule; workaround acceptable.
P3 — backlog/onboarding polish.
