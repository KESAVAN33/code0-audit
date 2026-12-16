# Prompt used — Phase 06 (part 1): Cross-file login flow trace

Pasted into Code0 chat by the tester, 2026-12-16 (same chat as Phase 05 parts).
Raw response: `../raw_responses/phase-06_login-flow_response_2026-12-16.md`
Execution record: `../../08-phase-reports/phase_06_report.md`

```text
Trace the complete USER LOGIN flow across files, in order, from the login screen to a logged-in session.

For every hop give: file path, component/service/function name, HTTP method + path if it crosses the network, and what goes in / what comes out.
Include: login component, frontend user service, HTTP interceptor (what it adds, and when it does NOT add it), backend route registration in server.ts, the login handler, user/basket lookup, token creation, and where the client stores the token and basket id.
Mention the TOTP and passkey branches briefly as branches only — do not expand them fully.

Cite lines for each hop. Read-only, do not edit.
```
