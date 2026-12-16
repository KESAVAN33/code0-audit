# Test Plan — Code0 Extension (Juice Shop as test environment)

## Objective and scope
Evaluate Code0's functionality, accuracy, reliability and usability
using OWASP Juice Shop purely as the test environment (1350+ files,
baseline `5ffd89342` on upstream `9fdb1f8f0…`). In scope: installation,
onboarding/authentication/configuration, repository understanding,
file/function/cross-file/dependency/Git-graph investigation, repeated
and follow-up questions, AI accuracy/consistency with independent
source verification, error handling/recovery, product exploration/
usability, reliability, automation feasibility, defects, conditional
retesting/regression, reflection and final submission.
Out of scope: Juice Shop QA/vulnerability reporting, fixes to either
product, private/undocumented APIs, credential handling.

## Phase roadmap (50 planned functional cases)
| Phase | Activity | Target test cases |
|---|---|---:|
| 00 | Framework initialization and evidence setup | Setup checks (SETUP-001..010, not counted in the 50) |
| 01 | Installation and environment verification | 4 |
| 02 | Onboarding, authentication and configuration | 4 |
| 03 | Product exploration and usability | 5 |
| 04 | Repository understanding | 5 |
| 05 | File and function investigation | 6 |
| 06 | Cross-file and module investigation | 5 |
| 07 | Dependency, Git Tree and Graph investigation | 5 |
| 08 | AI accuracy and independent verification | 5 |
| 09 | Reliability and repeated or follow-up questions | 5 |
| 10 | Error handling and recovery | 6 |
| 11 | Automation feasibility and execution | Existing cases |
| 12 | Defect reproduction and classification | As discovered |
| 13 | Retesting and regression | As applicable |
| 14 | AI usage reflection and scenario coverage | Documentation |
| 15 | Final submission and quality validation | Documentation |

**Total planned functional test cases: 50** (requirement: ≥25).
Additional cases may be added from actual findings, with new IDs.

## Standard procedure for every phase (no step skipped)
1. Verify environment + repository baseline (`verify_repository.py`).
2. Define test cases; establish expected behaviour **before** execution.
3. Capture pre-execution evidence (initial state).
4. Execute through the Code0 UI; record exact prompt, date/time,
   provider, model, commit SHA.
5. Capture actual behaviour (screenshots §Evidence Policy + raw text).
6. Save raw Code0 response verbatim.
7. Independently verify every factual claim against checked-out source
   (paths, symbols, signatures, imports/exports, relationships, refs).
8. Classify claims: Correct / Partially Correct / Incorrect /
   Unsupported / Not Verifiable. Assign Pass/Fail/Blocked.
9. Investigate potential defects; attempt reproduction; classify
   (Confirmed / Suspected / Usability / Feature Request / Environment /
   External Provider / Expected Behaviour) and update the tracker.
10. Update coverage matrix + progress tracker.
11. Validate evidence (`validate_evidence.py` must PASS).
12. Re-verify repository integrity; write the phase report.

## Test-case workbook
`02-test-design/test_cases.xlsx` (Test Cases / Execution Summary /
Status Definitions / Evidence References) is the master record.
Detailed cases are authored in their own phase — Phase 0 contains the
50 planned skeletons, all `Not Executed` with Actual Result blank.
No result is ever fabricated; a case is Pass only after execution
through Code0 **and** independent source verification.

## Entry / exit criteria
Entry (per phase): baseline verified, cases+expected defined,
evidence tooling working. Exit: all planned cases executed and
classified, defects reproduced or marked suspected, evidence indexed
and validated, repo integrity verified, phase report + progress updated.

## Evaluation alignment
Bug significance 25% → Phase 12 rigor. Test quality/coverage 20% →
Phases 02–10 + coverage matrix. Workflow coverage 15% → roadmap above.
Reproduction/evidence 15% → `06-evidence/` + SHA-256 index.
Analysis 15% → claim-level verification (Phase 08) + reflection (14).
Documentation 10% → phase reports + final pack (15).
