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
- [ ] Median wait under 12 s, worst under 25 s, from random spots **Not reached**: a bot that pushes rides after 11 to 13 s in the middle, 95 of 100 within 24 to 27 s, the slowest after 34 to 81 s; one start of 1,620 met nothing in 150 s (five draws of 180 to 720 random spots, 1 January 2027, commit fd492ba). The best possible way takes 13 and 34 s gliding, 9 to 9.5 and 27 to 30 s pushing. More reefs: the owner decides (decision 50)
- [x] Every reef ridden by a bot both ways it runs: 50 of 50 edges, median ride 35 s, none too short or stuck (`node tools/probe/reefs.mjs`, 31 December, commit 4f097fb)

## Files
- `data/sea.json`
- `src/world/`

## Test Evidence
Tests: unit tests in `tests/unit/world/`, and `node tools/probe/reefs.mjs`.

## Completion Notes
Built and in the game. The tips of the five giants came with story 005.
