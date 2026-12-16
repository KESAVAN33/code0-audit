# Test Strategy

## Approach
Risk-based functional testing of Code0 against Juice Shop at a frozen
baseline (`5ffd89342` on upstream `9fdb1f8f0…`). Code0 is exercised
only through its real VS Code UI (chat, views, Git Tree/Graph,
settings) with the provider/model recorded per case. Automation is
evaluated in Phase 11; until then execution is manual with scripted
evidence capture — automation never replaces the Code0 UI path being
tested.

## Independent AI-response verification (every executed case)
1. Expected behaviour written **before** execution.
2. Exact prompt submitted through Code0; actual response captured
   (screenshot) and saved raw (verbatim text).
3. Factual claims extracted one by one.
4. Each claim checked in the checked-out source: file paths exist,
   function/component names, signatures, imports/exports, module
   relationships, line references, counts/versions vs package files.
5. Claim classified Correct / Partially Correct / Incorrect /
   Unsupported / Not Verifiable; omissions and contradictions noted.
   Ordinary wording differences are not defects.
6. Case status assigned (Pass/Fail/Blocked), evidence linked, defects
   raised only for verified mismatches (reproduced where applicable).
Verification relies on source code, never on another AI answer.
Repository commit SHA is recorded with every verification.

## Coverage strategy
Cases are planned per workflow area (roadmap in TEST_PLAN.md, 50
total) so installation, onboarding, exploration, understanding,
file/function, cross-file, dependency/graph, accuracy, reliability/
repetition and error handling are each covered by multiple cases,
including negative/edge prompts (non-existent symbols, ambiguous
prompts, unavailable features such as Vör). `coverage_matrix.xlsx`
tracks planned vs executed separately — planned coverage is never
reported as executed coverage.

## Evidence & defects
Per-test 5-shot pattern + raw text (see EVIDENCE_POLICY.md); defects
classified and tracked in `defect_tracker.xlsx` with individual
reports. Retest/regression (Phase 13) runs only when a fix or an
environment change actually occurs; setup-only changes (scripts,
workbooks) are regression-checked as framework changes, not product fixes.
