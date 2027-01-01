# Story 001: She stands, turns and falls

> **Epic**: The surfer
> **Status**: Complete
> **Layer**: Feature
> **Type**: Visual/Feel
> **Estimate**: L
> **Manifest Version**: 2026-12-30
> **Owner**: gameplay-programmer + technical-artist

## Context
**Design**: Art bible 6; riding rules 3, 4, 5, 9, 10; beach rule 3
**ADR**: ADR-0006 · **Rules**: `docs/architecture/control-manifest.md`
**Requirement**: TR-art-002

## Acceptance Criteria
- [x] Twelve poses, blended, readable at 90 px at every hour of the light table
- [x] Hips twist against shoulders, knees and arms leave air, cloth and braid follow late
- [x] Feet stay on the deck within 2 cm in every pose, also in the air and turning
- [x] Three boards; spin, flip, tail landing and grab follow the board's numbers
- [x] In a fall she vanishes under water, the hat floats up at 1.6 s and she rises under it
- [x] `m.seat`: she sits on the sand, knees up, turning her head now and then; board upright beside her
- [x] Shadow and touch of the board on the water, so she never floats
- [x] 0.5 ms a picture, at most 6 draw calls, 12,000 triangles

## Files
- `src/surfer/`
- `data/surfer.json`
- `tests/unit/surfer/`
- `dev/surfer.*`

## Test Evidence
Pictures: `production/qa/evidence/surfer-*.jpg`, unit tests under the paths above. The pictures are of 30 December; the white water has changed since.

## Completion Notes
Twenty-three poses in layers, springs from hips to hands, braid and hems with their own weight; one skinned mesh, one board, one shadow: 3 draw calls, at most 11,950 triangles, 0.09 ms a picture (median, 95% under 0.36 ms, measured in Node on a busy machine).
63 unit tests: soles within 3.7 mm of the deck over a scripted minute with air, flips, tail landings, tube and falls.
Pictures: `surfer-poses.jpg`, `surfer-hours.jpg`, `surfer-flip.jpg`, `surfer-fall-boards-seat.jpg`.
Small leftovers: close up, a sliver of skin at the waist in one hard turn; hands have no fingers. Not measured on a real graphics card.
