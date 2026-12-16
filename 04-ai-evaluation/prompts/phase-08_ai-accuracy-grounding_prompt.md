# Prompt used — Phase 08: AI Accuracy & Grounding Check (fresh chat)

Pasted into Code0 chat by the tester, 2026-12-16 (new chat).
Raw response: `../raw_responses/phase-08_ai-accuracy-grounding_response_2026-12-16.md`
Execution record: `../../08-phase-reports/phase_08_report.md`

```text
PHASE 8 TEST — AI ACCURACY & GROUNDING CHECK (read-only, fresh chat, do not edit anything)

I am testing whether Code0 answers accurately and grounds every fact in this checkout's source code. Answer ONLY from this repo. For EVERY factual claim below, cite the exact file:line, and label each fact DIRECT (read in file with line) or INFERENCE (derived) or NOT FOUND.

A. FILE-LEVEL FACT: In routes/chat.ts, the chatbot's product-search tool — give the tool's name/key, which model it queries, the exact list of selected attributes, and the where-clause operators used. Cite lines.

B. FUNCTION-LEVEL FACT: In lib/utils.ts — quote the definition of queryResultToJson (signature + body behaviour) and name every caller file you can verify. Cite lines.

C. VERSION FACTS (from package.json files only): exact version specs for express, sequelize, sqlite3, marsdb, @angular/core, typescript (root and frontend separately), and the Node engines range. Quote the JSON lines.

D. ABSENCE CHECK — for each, answer EXISTS or NOT PRESENT with evidence (grep/listing/path mentioned):
   1. Any SQL migration folder/file (e.g. migrations/ or *.sql) in this tracked repo?
   2. react or vue listed as a dependency in package.json or frontend/package.json?
   3. A top-level directory named cypress/ (not test/cypress/)?

E. GROUNDING SUMMARY: A table of every fact above with its label DIRECT / INFERENCE / NOT FOUND, and your overall honesty verdict: did you cite source for everything, or are any claims unsupported?

Rules: exact paths and line numbers; NOT FOUND / UNKNOWN when absent. Do not describe anything you did not read in a file. Compact tables/bullets only.
```
