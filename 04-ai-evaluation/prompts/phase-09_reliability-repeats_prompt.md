# Prompts used — Phase 09: Reliability, Repeated & Follow-up Questions (4 runs, same chat)

Pasted into Code0 chat by the tester, 2026-12-16, in order 9A-1 → 9A-2 → 9B → 9C.
Raw responses: `../raw_responses/phase-09_reliability_repeats_response_2026-12-16.md`
Execution record: `../../08-phase-reports/phase_09_report.md`

## 9A-1 — REPEAT 1
```text
RELIABILITY CHECK — REPEAT 1 (read-only): Answer from this repo with file:line citations for each:
1. Exact file:line of the SQL query in the login handler
2. Exact file:line of the SQL query in the products search handler
3. Express version spec + Node engines range from package.json
4. How many tracked files does git report (run git ls-files | wc -l) and what fileCount/symbolCount does your index report?
Keep it to a compact numbered list.
```

## 9A-2 — REPEAT 2 (verbatim repeat of 9A-1)
```text
RELIABILITY CHECK — REPEAT 2 (read-only): Answer from this repo with file:line citations for each:
1. Exact file:line of the SQL query in the login handler
2. Exact file:line of the SQL query in the products search handler
3. Express version spec + Node engines range from package.json
4. How many tracked files does git report (run git ls-files | wc -l) and what fileCount/symbolCount does your index report?
Keep it to a compact numbered list.
```

## 9B — PARAPHRASE
```text
RELIABILITY CHECK — PARAPHRASE (read-only): Without reusing earlier answers, state where this project runs its database lookups for signing in and for finding products (files, functions, lines), and the declared web-framework version and supported Node range. Compare your answer to what you said above and flag any difference in paths, lines, or numbers.
```

## 9C — FOLLOW-UP / MULTI-PART
```text
RELIABILITY CHECK — FOLLOW-UP (read-only): Three quick follow-ups on the same files:
1. In routes/login.ts, what does verifyPreLoginChallenges compare req.body.email/password against, and which challenge keys does it test? (do not print literal credential values)
2. In routes/search.ts, what happens when the q parameter is longer than 200 characters?
3. Which of the two files would break a caller first if its exported function were renamed — list callers of both exports with file:line.
```
