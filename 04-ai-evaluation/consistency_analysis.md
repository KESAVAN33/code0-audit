# Consistency Analysis (Phases 08–09 + cross-phase repeats)

## Repeated-question evidence
| Check | Runs | Core facts compared | Result |
|---|---|---|---|
| Verbatim repeat (TC-040) | R1 14s vs R2 11s, same chat | login SQL :34, search SQL :23, express ^4.22.1 :107, engines 22-26 :195, tracked 1500, index 1135/1450 | **Identical** (byte-identical core facts) |
| Paraphrase (TC-042) | 12s reworded prompt | Same 3 areas + enclosing factories login()/searchProducts() | **Equivalent** — wording differs, zero fact drift; self-comparison accurate |
| Follow-up context (TC-041/024) | 17s multi-part on login/search | Pre-login keys/order, truncation :22, sole-caller lines :67/:83/:633/:639 | **Consistent** with Phase 05/06 records, no contradictions |
| Multi-part completeness (TC-043) | 9C 3 parts + 9B comparison | All parts addressed | **Complete** |
| Long-term stability (Phases 01→04→07→08) | Index totals across independent runs | fileCount 1135 / symbolCount 1450 / indexedAt 2026-12-16T04:13:58Z | **Stable** in every reading; lastEditorCheckAt advances (observed, UI-IMP-004) |
| BUG-001 cypress location | 4 runs: preliminary ✓, Phase 04 ✗, Phase 07 exec02 ✓, Phase 12 ✓ | test/cypress/e2e + 30 specs + config:17 | **Intermittent** — the single inconsistency in the audit (see BUG-001) |

## Drift assessment (TC-044)
Zero drift on numbers/paths/lines/specs across the 4 Phase 09 runs
(54s total) and no drift vs Phase 05/06/08 ground truth for the same
facts. The only observed variability in the whole assessment is
BUG-001's 1-of-4 miss, which is a coverage/synthesis failure, not
numeric drift. Token-tip: Code0 re-verified facts fresh each turn
(search/shell/index calls shown in chat), which likely supports the
observed stability at a pinned commit.

## Caveats
Single provider (Cursor slot via OpenCode shim, Muse Ember 1.1 Free),
single machine/session family, pinned commit with indexedCommit==HEAD
in all formal runs. Consistency claims are therefore scoped to those
conditions; Phase 07 exec03 (UI-IMP-004) documents why they would not
automatically hold for uncommitted work (stale index, no warning field).
