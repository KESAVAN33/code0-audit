# Test Plan — Code0 Extension (Juice Shop as test environment)

## Objective
Evaluate **Code0's** functionality, accuracy, reliability and usability
using a publicly available GitHub repository (OWASP Juice Shop) purely
as the test environment. Juice Shop itself is not under QA.

## Scope
In scope: installation/onboarding, authentication, repository
understanding, file & function investigation, cross-file/module and
dependency investigation, repeated/follow-up questions, response
consistency and accuracy vs source, error handling/recovery, usability,
reliability, different user workflows.
Out of scope: Juice Shop vulnerability/security assessment, Juice Shop
feature testing.

## Phases → submission mapping
| Phase | Deliverable | Submission item |
|---|---|---|
| 01 Environment & setup | Environment/installation/configuration/baseline reports | 1. Environment & setup report; 2. Repo link |
| 02 Test design | ≥25 test cases, coverage matrix, expected results | 3. Test cases; 4. Coverage matrix |
| 03 Functional testing | Manual execution records per scenario area | 3, 6 |
| 04 AI evaluation | Prompts, raw responses, source verification, accuracy/consistency/performance, reflection (3–5 examples) | 7. Usage reflection |
| 05 Defects | Bug reports + tracker (confirmed/unconfirmed/usability/feature requests) | 5. Bug reports |
| 06 Evidence | Screenshots/recordings/logs index | 6. Evidence |
| 07 Regression & submission | Retest, final pack in `09-final-submission/` | 1–7 compiled |

Evaluation weighting (from task): workflow coverage 15%, bug
identification/significance 25%, test-case quality/coverage 20%,
reproduction steps & evidence 15%, analytical skills 15%,
documentation quality 10%.

## Method per test case
Prompt/steps → Code0 raw actual response (saved verbatim) →
independent verification against source (file:line) → Expected vs
Actual → Pass/Fail/Blocked → evidence reference. Repeat key questions
verbatim for consistency checks.

## Entry / exit criteria
Entry: VS Code + Code0 installed, signed in, Juice Shop opened/indexed.
Exit: ≥25 cases executed, defects reproduced or marked unconfirmed,
regression done, evidence indexed, final pack exported.
