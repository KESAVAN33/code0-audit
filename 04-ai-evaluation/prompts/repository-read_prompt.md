# Prompt used — Repository read (Code0 raw report)

Purpose: Phase 03 scenario "Repository understanding" (first execution).
Pasted into Code0 chat with the Juice Shop folder open in VS Code.
Response saved raw at:
`04-ai-evaluation/raw_responses/code0_repository_report_2026-12-16.md`

```text
Read and explain this entire repository (OWASP Juice Shop) for a tester who will verify every answer against the actual source code.

READ-ONLY: Do not edit, create, or delete any file. Only read and explain.

Give me a structured report with these sections:

1. Project overview — what is this app, who is it for, main features (from README/docs/code, not guesses)
2. Top-level folder structure — every main folder/file and its purpose, with exact paths
3. Tech stack with versions — frontend framework, backend framework, database/ORM, language, build tools (verify from package.json files, give exact versions)
4. Entry points and startup flow — server entry file, frontend entry file, how the app starts step by step, npm scripts used to run/build/test
5. Backend structure — routes/controllers, services, models, middleware: list each module with file path and what it does (table format)
6. Frontend structure — components, services, routing: list each major part with file path and purpose
7. Database layer — which ORM/models exist, list every model with its file path and main fields/tables
8. End-to-end flow: USER LOGIN — trace it file by file in order (frontend component → service → API route → middleware → controller/service → model), naming every function/class involved
9. End-to-end flow: PRODUCT SEARCH/BROWSE — trace it the same way, file by file, function by function
10. API endpoints — table of main REST endpoints: method, path, file where defined, handler function name
11. Dependencies and relationships — which backend modules import/use which other modules, and which frontend services call which backend routes (cross-file relationships)
12. Configuration — config files and environment variables used, with file paths
13. Tests — what test folders/frameworks exist and what they cover
14. Top 15 files a new tester should read first — path + one-line reason for each

RULES:
- For every claim, give the exact file path and, where relevant, the function/class/component name (line number if you can)
- If something is not found in the code, write "NOT FOUND" — never guess
- Keep answers short and factual, section by section
- Do not analyze vulnerabilities or do security QA of Juice Shop — only explain how the codebase is structured and connected
```
