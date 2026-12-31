# Story 003: The lens

> **Epic**: Water and lens
> **Status**: In Review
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
- [ ] Never cuts, never tilts, never loses her in 30 minutes of bots
- [x] Follows the camera table within 10% **Proof**: `node tools/probe/frames.mjs 9 7`, middle values of nine minutes of rides: ride, tube, glide, near the curl, giants (moved 11% nearer: she was smaller than the table allows); upright ride, tube and glide

## Files
- `src/lens/`
- `data/lens.json`

## Test Evidence
Pictures: `production/qa/evidence/water-*.png`, unit tests under the paths above.

## Completion Notes
_Filled in by the owner._
