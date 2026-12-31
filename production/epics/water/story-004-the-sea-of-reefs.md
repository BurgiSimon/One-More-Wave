# Story 004: The sea of reefs

> **Epic**: Water and lens
> **Status**: In Progress
> **Layer**: Core
> **Type**: Config/Data
> **Estimate**: M
> **Manifest Version**: 2026-12-30
> **Owner**: lead

## Context
**Design**: Sea and places
**ADR**: ADR-0002, ADR-0005 · **Rules**: `docs/architecture/control-manifest.md`
**Requirement**: TR-sea-001, TR-sea-004, TR-sea-005

## Acceptance Criteria
- [ ] Median wait under 12 s, worst under 25 s, from random spots
- [x] Every reef ridden by a bot both ways it runs: 50 of 50 edges, median ride 35 s, none too short or stuck (`node tools/probe/reefs.mjs`, 31 December, commit 4f097fb)

## Files
- `data/sea.json`
- `src/world/`

## Test Evidence
Tests: `production/qa/evidence/water-*.png`, unit tests under the paths above.

## Completion Notes
_Filled in by the owner._
