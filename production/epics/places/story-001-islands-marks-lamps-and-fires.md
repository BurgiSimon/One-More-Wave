# Story 001: Islands, marks, lamps and fires

> **Epic**: Islands and marks
> **Status**: Complete
> **Layer**: Feature
> **Type**: Visual/Feel
> **Estimate**: L
> **Manifest Version**: 2026-12-30
> **Owner**: world-builder + technical-artist

## Context
**Design**: Art bible 7; sea and places
**ADR**: ADR-0003 · **Rules**: `docs/architecture/control-manifest.md`
**Requirement**: TR-sea-004

## Acceptance Criteria
- [x] Known by outline at 40 px
- [x] Standing where `data/sea.json` says, on the ground that bends the waves
- [x] Lamps, windows, smoke and fire keep the hours of the clock

## Files
- `src/places/`
- `tests/unit/places/`
- `dev/places.*`

## Test Evidence
Pictures: `production/qa/evidence/places-*.jpg`, unit tests under the paths above.

## Completion Notes
130 unit tests pass; pictures `places-islands`, `places-hours`, `places-sea`, `places-hills-wanted` (.jpg). Most in one picture: 7 draw calls, 23,957 triangles.
Outline: Gull Island and Long Head are the closest pair, 4 px apart on a 40 px skyline; the limit is 3.
Open: first build costs about 290 ms of processor time on the busy test machine (budget 250 ms), later ones about 90-200 ms; not measured on a laptop or a graphics card.
Checked against the final `data/sea.json`.
