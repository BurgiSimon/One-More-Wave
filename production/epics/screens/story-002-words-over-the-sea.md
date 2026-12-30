# Story 002: Words over the sea

> **Epic**: Screens and hands
> **Status**: Complete
> **Layer**: Presentation
> **Type**: UI
> **Estimate**: M
> **Manifest Version**: 2026-12-30
> **Owner**: ui-programmer + technical-artist

## Context
**Design**: Screens and words: hints, place names, captions; art bible 8: the name
**ADR**: ADR-0006 · **Rules**: `docs/architecture/control-manifest.md`
**Requirement**: TR-ux-001

## Acceptance Criteria
- [x] The name stands on the horizon as in art bible 8, the light inside the O at gold, and dissolves when the ride begins
- [x] Hints show and retire as in the table, one at a time
- [x] Place names stand over their place; captions name the sounds that carry news
- [x] Every word has its contrast at every hour (interaction patterns: shade)

## Files
- `src/ui/name.ts`
- `src/ui/hints.ts`
- `src/ui/words.ts`
- `src/ui/shade.ts`
- `src/ui/words.css`, `data/words.json`
- `tests/unit/ui/`
- `dev/words.*`

## Test Evidence
Pictures: `production/qa/evidence/screens-name-*.jpg`, `screens-words-*.jpg`, unit tests under the paths above.

## Completion Notes
The light is inside the O at 17.5 h, where the first evening begins; the letters then shrink to 76%. Later than about 17.5 h it is too low and stands under the O. At 17.15 h it would be in the middle, the name larger.
72 unit tests (`name`, `hints`, `words`). Contrast in real pictures: hints and captions 4.7:1 or more for 99% of the pixels behind them (8 hours); the name 3.2:1 or more in the median (dawn to dusk).
Place names were seen over the real islands with `Places` added by hand: `main.ts` did not add them yet.
Changed on the way: high places say their name from further than 220 m, so that it stands in the sky.
Not measured: cost on a real graphics card; a screen reader; a real phone.
