# Story 001: Company

> **Epic**: Animals
> **Status**: Complete
> **Layer**: Feature
> **Type**: Visual/Feel
> **Estimate**: M
> **Manifest Version**: 2026-12-30
> **Owner**: ai-programmer + technical-artist

## Context
**Design**: Art bible 7, clock rule 9, sound bible 6
**ADR**: ADR-0006 · **Rules**: `docs/architecture/control-manifest.md`
**Requirement**: TR-art-002 (she stays the clearest thing beside them)

## Acceptance Criteria
- [x] Pelicans in lines of 5 to 9 gliding 1 m over a standing lip, terns over shallow water, dolphins that ride along, a whale far off with back, blow and fluke
- [x] They keep the hours of the clock's rule 9, finish their flight, none appears or goes inside the picture
- [x] They fly and swim on the real surface (`Sea.at`), and never through her or the lens
- [x] They write `heard`, `splashes` and `mark`
- [x] Seeded; 0.3 ms, at most 6 draw calls (instanced)

## Files
- `src/life/`
- `data/life.json`
- `tests/unit/life/`
- `dev/life.*`

## Test Evidence
Pictures: `production/qa/evidence/life-*.png`, unit tests under the paths above.

## Completion Notes
- 18 unit tests (seven kinds of flaws: hours, pops, jumps, distance to her and lens, seed, restart, slow frames), on both layouts, 10 to 60 pictures a second.
- Simulation cost in Node: median 0.04 ms, 95 % under 0.13 ms on a crowded machine; at most 6 draw calls, 17 600 triangles with everybody there. Not measured on a real graphics card.
- Pictures: `life-wave`, `life-upright`, `life-whale`, `life-reef-open-night` (.jpg), all from `dev/life.html`; in the game itself only the title was photographed.
- `design/gdd/sea-and-places.md` was not there yet: where animals live follows the reefs and the clock, to be checked against it.
- Pelicans do not sleep on rocks or posts; at night the whale is only heard.
