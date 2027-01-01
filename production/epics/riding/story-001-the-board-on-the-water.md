# Story 001: The board on the water

> **Epic**: Riding
> **Status**: Complete
> **Layer**: Core
> **Type**: Logic
> **Estimate**: L
> **Manifest Version**: 2026-12-30
> **Owner**: lead

## Context
**Design**: Riding, all rules
**ADR**: ADR-0002 · **Rules**: `docs/architecture/control-manifest.md`
**Requirement**: TR-riding-001, TR-riding-003

## Acceptance Criteria
- [x] Criteria 1 to 10 of `design/gdd/riding.md` as tests in `tests/unit/ride/` **Proof**: all pass; they leave more room than the document. Ridden once with the document's own numbers on 1 January 2027: 2 to 5 and 7 to 10 hold. 1 holds but for curls close to 12 m/s: started 4 to 8 m ahead she is 1 to 2.5 m ahead after 15 s instead of 3, without a fall. 6 holds on open swell; where a wave stands up under her, hands off, she drops under 8 m/s, in 13 of 106 to 39 of 124 starts, lowest 4.6. Three more draws, which also count the starts where foam catches her and holds her at 5.5: 125 of 263

## Files
- `src/ride/board.ts`
- `data/ride.json`
- `tests/unit/ride/`

## Test Evidence
Tests: unit tests under the paths above.

## Completion Notes
Built and in the game. Rules that came after the first build: decisions 27, 31, 34, 42, 54, 61 to 67, 75 and 78 (49 and 50 are in story 002).
