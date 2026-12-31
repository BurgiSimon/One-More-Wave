# Story 001: The day ends on the sand

> **Epic**: Beach and print
> **Status**: Complete, but for criteria 7 (a phone) and 9 (two rip starts in the sea's data)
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
- [x] 1: all three beaches of the sea, 8 directions, 3 and 12 m/s: 48 of 48 seated 3.1 s after contact; unit tests keep 4 directions a beach, the seam and 10 steps a second
- [x] 2: neither she nor the board is in the picture while the scene changes
- [x] 3: scripted ride draws one almond, one arc with one ring, three dots
- [x] 4: thinned path within 0.15 m, 40 s in 200 samples or fewer
- [x] 5: 1, 6, 18, 24 rides keep 60 px; hours 12 px or taller at 358 px
- [x] 6: every line colour 3:1 or more
- [ ] 7: under 1 MB (24 rides: 937 KB, desktop 101 ms); not measured on a phone
- [x] 8: 24 days of 24 rides survive a reload unchanged
- [x] 9: 0.9 s, 1.4 s and the hour are proved. After the return the ghost and somebody who does nothing are on a wave after 3 to 12 s from all three beaches (random hands: 29 of 36 within 18 s), 7 phases of the swell each (`tests/unit/beach/again.test.ts`)

## Files
- `src/beach/`
- `src/print/`
- `data/beach.json`
- `tests/unit/print/`
- `tests/unit/beach/`
- `dev/beach.*`
- `dev/print.*`

## Test Evidence
Tests: `production/qa/evidence/beach-*.jpg`, unit tests under the paths above.

## Completion Notes
Print: `src/print/` runs in Node but for the canvas. Beach: `ashore.ts` (when), `spot.ts` (where), `sand.ts`, `fire.ts`, `growth.ts`, `runup.ts` (looks), `beach.ts` (the part).
Differs from the GDD: the sky look goes up to 54 to 68 degrees, not 32 (she and the island must be out of the picture); lens 32 degrees, 1.15 m up, slides 0.8 m at most; upright the board stands 1.45 m from her; the print keeps 300 px of sky on top.
Wished for in shared files: the light of the fire on her (`uFire` in `src/gfx/shared.ts`, `src/gfx/chunks.ts`, `src/surfer/look.ts`); to see it: `dev/beach.html?sit=5&hour=22.8&warm`.

