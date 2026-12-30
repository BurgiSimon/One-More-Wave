# Story 001: Hands and screens

> **Epic**: Screens and hands
> **Status**: In Progress: built and in the game; criterion 3 waits for the whole-game checks named below
> **Layer**: Presentation
> **Type**: UI
> **Estimate**: L
> **Manifest Version**: 2026-12-30
> **Owner**: ui-programmer

## Context
**Design**: Screens and words; interaction patterns; accessibility
**ADR**: ADR-0006 · **Rules**: `docs/architecture/control-manifest.md`
**Requirement**: TR-riding-002, TR-ux-001, TR-clock-003

## Acceptance Criteria
- [x] Keys, mouse, touch and pad after the input map and riding rule 12; press or hold; changed keys
- [x] Title, menu and its pages, print, shelf, hidden tab, missing WebGL, first start
- [ ] Accessibility rows 4 to 11 and 14 to 18

## Files
- `src/input/`
- src/ui/ (not name.ts, hints.ts, words.ts, shade.ts)
- `index.html`
- `tests/unit/input/`
- `tests/unit/ui/`
- `dev/screens.*`

## Test Evidence
Pictures: `production/qa/evidence/screens-*.png`, unit tests under the paths above.

## Completion Notes
- Proven: 48 unit tests, 17 browser tests on `dev/screens.html` (`tests/integration/screens.spec.ts`, needs `npm run dev`, skipped without it), pictures `screens-*.jpg`. Pad only with a made-up one, touch only in the browser's phone mode.
- Accessibility proven here: 5, 6 (key repeat), 7, 10, 14, 15; 11 for its sliders; 18 while riding and in the air, in the real game.
- Still open: 4 (one-handed whole rides), 6 (two presses a second), 8 (not wired: `board.quick`; the row says 0.7 / 1.35, riding rule 12 says 0.75 / 1.2), 9 (NVDA and VoiceOver by hand), 11 (each bus silent), 16 (colour-blind pictures), 17 (log of hint times), 18 in the tube, in a fall and on the beach.
- "Board" and "Lean" change the setting, but nothing hands them to the board yet.
- Contrast of the lines over the sea: 4.5:1 or more even over pure white.
