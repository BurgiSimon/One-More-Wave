# Story 001: The day ends on the sand

> **Epic**: Beach and print
> **Status**: Complete, but for criterion 7 on a phone
> **Layer**: Feature
> **Type**: Integration
> **Estimate**: L
> **Manifest Version**: 2026-12-30
> **Owner**: gameplay-programmer

## Context
**Design**: Beach and print, all rules
**ADR**: ADR-0006 · **Rules**: `docs/architecture/control-manifest.md`
**Requirement**: TR-beach-001, TR-clock-003

## Acceptance Criteria
Criteria 1 to 9 of `design/gdd/beach-and-print.md`:
- [x] 1: all three beaches of the sea, 8 directions, 3 and 12 m/s: 48 of 48 seated 3.1 s after contact, from 34 m (from 45 to 100 m 185 of 192: at one corner of Palm Cay rock stands in the way); unit tests keep 4 directions a beach, the seam and 10 steps a second
- [x] 2: neither she nor the board is in the picture while the scene changes
- [x] 3: scripted ride draws one almond, one arc with one ring, three dots
- [x] 4: thinned path within 0.15 m, 40 s in 200 samples or fewer
- [x] 5: 1, 6, 18, 24 rides keep 60 px; every word 14 px or taller on the print of a phone
- [x] 6: every line colour 3:1 or more
- [ ] 7: under 1 MB (24 rides: 981 KB at most, at twelve times of day). Not measured: ready in 300 ms on a phone; there was none
- [x] 8: 24 days of 24 rides survive a reload unchanged
- [x] 9: 0.9 s, 1.4 s and the hour are proved. After the return the ghost and somebody who does nothing are on a wave after 1 to 11 s from all three beaches (random hands: 29 of 36 within 18 s), 7 phases of the swell each (`tests/unit/beach/again.test.ts`)

## Files
- `src/beach/`
- `src/print/`
- `data/beach.json`
- `tests/unit/print/`
- `tests/unit/beach/`
- `dev/beach.*`
- `dev/print.*`

## Test Evidence
Tests: `production/qa/evidence/beach-*.jpg`, unit tests under the paths above. The pictures are of 30 December; beaches and prints have changed since.

## Completion Notes
Print: `src/print/` runs in Node but for the canvas. Beach: `ashore.ts` (when), `spot.ts` (where), `sand.ts`, `fire.ts`, `growth.ts`, `runup.ts` (looks), `beach.ts` (the part).
What differed from the GDD at first is in it now: the look into the sky, the lens, the board beside her, the sky on the print.

