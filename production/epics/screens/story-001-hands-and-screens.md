# Story 001: Hands and screens

> **Epic**: Screens and hands
> **Status**: In Progress: built and in the game; criterion 3 waits for two checks by people: a screen reader by hand (row 9) and testers for the colours (row 16)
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
- [ ] Accessibility rows 4 to 11 and 14 to 18 **Not reached**: two checks need people and were not done, row 9 by hand with NVDA and VoiceOver, row 16 with testers

## Files
- `src/input/`
- src/ui/ (not name.ts, hints.ts, words.ts, shade.ts)
- `index.html`
- `tests/unit/input/`
- `tests/unit/ui/`
- `dev/screens.*`

## Test Evidence
Pictures: `production/qa/evidence/screens-*.jpg`, unit tests under the paths above. The pictures are of 30 December; menu and name have changed since.

## Completion Notes
- Proven: 50 unit tests of the hands, 189 of screens and words, 25 browser tests on `dev/screens.html` (`tests/integration/screens.spec.ts`, needs `npm run dev`, skipped without it), pictures `screens-*.jpg`. Pad only with a made-up one, touch only in the browser's phone mode.
- Accessibility, row by row: 4 `hands.test.ts`, `screens.spec.ts` and six scripted runs without a picture, one half of a device each, from the wave to the print, with jumps and landings also for A, D, S, W alone and for each half of the pad; 5 and 7 `hands.test.ts`; 6 `hands.test.ts` and a bot with 2 presses a second at most (turn, surge, off the lip, jump, flip, tube); 8 `rules.test.ts`, `host.test.ts` (0.75 and 1.2, standing and low); 9 `screens.spec.ts`; 10 and 15 `screens.spec.ts`; 11 `tools/listen.mjs hush silence` (80 dB down after 0.1 s); 14 `words.spec.ts`, `screens.spec.ts`; 16 `rip.test.ts` and pictures looked at by AI agents; 17 `hints.test.ts`; 18 `stop.test.ts`, `ashore.test.ts`.
- Not done: 9 by hand with NVDA and VoiceOver, 16 with testers. The scripts for rows 4 and 6 were run once for the release and are not kept. Row 11: that the other volumes stay and nothing clicks was read out of the numbers of 30 December, not measured again. Row 6: riding over the foam with 2 presses a second was not tried.
- Contrast of the lines over the sea: 4.5:1 or more even over pure white.
