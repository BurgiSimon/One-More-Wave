# Story 001: The day ends on the sand

> **Epic**: Beach and print
> **Status**: Complete, but for the open points below (they need the real sea and a phone)
> **Layer**: Feature
> **Type**: Integration
> **Estimate**: L
> **Manifest Version**: 2026-12-30
> **Owner**: gameplay-programmer

## Context
**Design**: Beach and print, all rules
**ADR**: ADR-0006 · **Rules**: `docs/architecture/control-manifest.md`

## Acceptance Criteria
Criteria 1 to 9 of `design/gdd/beach-and-print.md`:
- [ ] 1: proved on the one beach of the stand-in sea (8 directions, 3 and 12 m/s, seam, 10 steps a second); to repeat on every beach of the real sea
- [x] 2: neither she nor the board is in the picture while the scene changes
- [x] 3: scripted ride draws one almond, one arc with one ring, three dots
- [x] 4: thinned path within 0.15 m, 40 s in 200 samples or fewer
- [x] 5: 1, 6, 18, 24 rides keep 60 px; hours 12 px or taller at 358 px
- [x] 6: every line colour 3:1 or more
- [ ] 7: under 1 MB (24 rides: 937 KB, desktop 101 ms); not measured on a phone
- [x] 8: 24 days of 24 rides survive a reload unchanged
- [ ] 9: 0.9 s, 1.4 s and the hour are proved; "on a wave within 15 s" needs the real reefs

## Files
- `src/beach/`
- `src/print/`
- `data/beach.json`
- `tests/unit/print/`
- `tests/unit/beach/`
- `dev/beach.*`
- `dev/print.*`

## Test Evidence
Tests: `production/qa/evidence/beach-*.png`, unit tests under the paths above.

## Completion Notes
Print: `src/print/` runs in Node but for the canvas. Beach: `ashore.ts` (when), `spot.ts` (where), `sand.ts`, `fire.ts`, `growth.ts`, `runup.ts` (looks), `beach.ts` (the part).
Differs from the GDD: the sky look goes up to 54 to 68 degrees, not 32 (she and the island must be out of the picture); lens 32 degrees, 1.15 m up, slides 0.8 m at most; upright the board stands 1.45 m from her; the print keeps 300 px of sky on top.
Wished for in shared files: the light of the fire on her (`uFire`), the calm dissolve (`view.look.fade`), islands left out under the sand patch.

