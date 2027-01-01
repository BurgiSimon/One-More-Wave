# Story 003: The lens

> **Epic**: Water and lens
> **Status**: Complete
> **Layer**: Core
> **Type**: Visual/Feel
> **Estimate**: M
> **Manifest Version**: 2026-12-30
> **Owner**: lead

## Context
**Design**: Art bible 2
**ADR**: ADR-0002, ADR-0005 · **Rules**: `docs/architecture/control-manifest.md`
**Requirement**: TR-art-002

## Acceptance Criteria
- [x] Never cuts, never tilts, never loses her in 30 minutes of bots **Proof**: `node tools/probe/lens.mjs 30 21 --hands=ghost`: while the ghost rides never all of her outside; a part of her 0.00 s a minute lying and 0.03 upright; clumsy hands `tests/unit/lens/keep.test.ts`; the eye has no tilt at all
- [x] Follows the camera table within 10%, the glide within 12% (lying she is 17% high instead of 19, upright she stands at .46 instead of .52), the few pictures of a jump or a fast run within 13% **Proof**: `node tools/probe/frames.mjs 9 7`, middle values of nine minutes of rides: ride, tube, glide, near the curl, giants (moved 11% nearer: she was smaller than the table allows); upright ride, tube and glide

## Files
- `src/lens/`
- `data/lens.json`

## Test Evidence
Pictures: `production/qa/evidence/lens-giants.jpg` (before and after of a step of 31 December), unit tests under the paths above.

## Completion Notes
Built and in the game. What the eye does when a wave comes between it and her: decisions 73 and 82.
