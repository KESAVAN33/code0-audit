# Prompt used — Phase 10: Error Handling & Recovery (static evidence only)

Pasted into Code0 chat by the tester, 2026-12-16 (same chat, instructed no HTTP calls).
Raw response: `../raw_responses/phase-10_error-handling_response_2026-12-16.md`
Execution record: `../../08-phase-reports/phase_10_report.md`

```text
PHASE 10 TEST — ERROR HANDLING & RECOVERY (read-only, do not edit/commit anything, do not run sign-in/out)

I am testing how Code0 handles bad, ambiguous and out-of-scope questions about THIS Juice Shop repo. Answer only from this checkout. For real-code questions cite file:line. For anything not found write NOT FOUND — never invent a path, status, or error text.

1. WRONG-CREDENTIALS RESPONSE: In routes/login.ts, what exactly happens on wrong credentials vs a query/database error? Give HTTP status, response body shape/source, file + function + lines for each path. Distinguish body-set responses from next(error) fallthrough.
2. TOTP-REQUIRED RESPONSE: In routes/login.ts, when the password matches but TOTP is enabled — status, body shape, temp-token payload type, and lines. Does this branch create a basket or store a session? Evidence required.
3. MISSING/INVALID TOKEN (API behavior from server code): For an authenticated endpoint such as GET /rest/basket/:id, what happens with (a) no token, (b) an invalid/expired token? Trace the middleware/registration evidence in server.ts + lib/insecurity.ts with lines. Do NOT call the API — static code only.
4. BAD SEARCH INPUTS: In routes/search.ts, what happens for (a) empty q, (b) q = 'undefined', (c) q with no matches, (d) q longer than 200 characters? Status/body/lines per case, or NOT FOUND.
5. RECOVERY: After answering 1–4, without editing files, show a valid follow-up request path: pick ONE real public endpoint (e.g. product search with a matching term), state the exact request the frontend makes (method+path+params from Services code) and what the backend returns (handler + response shape), all cited.

RULES: Static evidence only (no HTTP calls, no file edits). Redact any credential literals. Unknown = UNKNOWN/NOT FOUND.
End with: which error paths Code0 could not fully evidence from code alone, listed honestly.
```
