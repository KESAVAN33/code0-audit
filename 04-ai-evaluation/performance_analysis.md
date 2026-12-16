# Performance Analysis (observed Code0 turn durations)

Source: Code0 UI turn timers recorded verbatim in raw responses /
workbook Response Time column. These are **observations from manual
test execution**, not controlled benchmarks: one machine (Ubuntu
24.04, i5-12450H), one provider path (Cursor slot via OpenCode shim,
Model Default = Muse Ember 1.1 Free), pinned commit, warm index.
Shared runs cover multiple test cases in one turn — durations below
are per *distinct turn*, not per test case.

## Distinct Code0 turns (20)
| Turn | Duration | Scope |
|---|---:|---|
| Phase 01 formal setup check | 35s | env + git + index + onboarding (4 TCs) |
| Phase 02 onboarding/auth/config | 17s | commands/settings/flow probe (4 TCs) |
| Phase 03 product exploration | 48s | views/tools/switches/first-run (5 TCs) |
| Phase 04 repository understanding | 56s | 61-entry map + entry chains + stack (5 TCs) |
| Phase 05a login.ts file | 28s | single-file deep dive |
| Phase 05b authorize() | 48s | function + 80-match caller reconciliation |
| Phase 05c nonexistent probe | 35s | 4 absence probes + similarities |
| Phase 06 login flow | 33s | 15 hops + passkey branch |
| Phase 06 search flow | 55s | 11 hops + filtering proof |
| Phase 07a Product dependencies | 48s | model/associations/36-grep/service mapping |
| Phase 07b Git history + Graph | 38s | 10 log lines + graph comparison + retest |
| Phase 07c stale-index/scope | 89s | per-folder counts, graph sums, refresh path — longest turn |
| Phase 08 accuracy grounding | 30s | known-answer sets A–E |
| Phase 09 Repeat 1 | 14s | narrow 4-fact repeat |
| Phase 09 Repeat 2 | 11s | verbatim repeat — shortest |
| Phase 09 Paraphrase | 12s | equivalent-answer check |
| Phase 09 Follow-up (multi-part) | 17s | 3-part follow-up |
| Phase 10 error handling (part 1) | 65s | 5 error questions incl. library trace |
| Phase 10 out-of-scope probe | 23s | decline + structural redirect + exact SQL |
| Phase 12 BUG-001 final retest | 11s | single-question fresh-chat check |

**Aggregate (distinct turns): n=20, min 11s, median 34s, max 89s.**
Narrow repeat/paraphrase/single-question turns cluster at 11–17s;
broad synthesis/probe turns (repo map 56s, search flow 55s, scope
probe 89s, error trace 65s) take 48–89s. No timeouts, no empty
responses, and no provider-unavailable failures were observed in
formal runs. Indexing time for the baseline repo was not separately
timed (index already ready at first formal run; indexedAt precedes
this audit's formal phases) — no indexing-performance claim is made.

## Caveats
Durations are UI-displayed turn times from a single session family;
they include agent tool calls (search/read/shell/index) whose counts
vary by question. They should be read as "responsiveness observed
during testing", not as a benchmark of Code0 vs other tools. Phase 00
collected no Code0 timings (framework only) — none are backfilled here.
