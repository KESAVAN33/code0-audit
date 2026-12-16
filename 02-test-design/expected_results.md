# Expected Results — method (populated per test at execution time)

Expected results are defined **before** each prompt is submitted, in
the `Expected Result` column of `test_cases.xlsx`, from independent
reading of the Juice Shop source at the recorded baseline SHA —
never reverse-written from Code0's answer.

Per case the expected result must state, wherever applicable:
- the exact files/functions/components that must be named,
- the correct paths, signatures, endpoints or counts (with source lines),
- behaviours that must be refused/flagged as NOT FOUND,
- what consistent repetition/follow-up must preserve.

Phase 00 intentionally leaves Expected/Actual Result blank in the
workbook (50 skeleton rows, all Not Executed): this file is the
method, not results. As each phase executes, its cases' Expected
Result cells are filled pre-execution and Actual Result + claim
classification are filled post-verification in the same phase —
never backdated, never fabricated.
