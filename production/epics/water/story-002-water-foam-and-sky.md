# Story 002: Water, foam and sky

> **Epic**: Water and lens
> **Status**: In Review: won the last blind comparison, 2 January 2027, by 19 of 21 votes of AI judges; no person has judged
> **Layer**: Core
> **Type**: Visual/Feel
> **Estimate**: L
> **Manifest Version**: 2026-12-30
> **Owner**: lead

## Context
**Design**: Art bible 4 and 5
**ADR**: ADR-0002, ADR-0005 · **Rules**: `docs/architecture/control-manifest.md`
**Requirement**: TR-art-001

## Acceptance Criteria
- [x] Beats the old game's pictures in a blind comparison (more than half of the votes; seven pairs, the six of the plan and the tube)

## Files
- `src/gfx/`

## Test Evidence
Pictures: `production/qa/evidence/water-blind-6.jpg` (the last comparison) and `water-blind-4.jpg` (the first one won), unit tests under `tests/unit/gfx/`.

## Completion Notes
Sixth blind comparison, 2 January 2027, build 1f7eb1c: **19 of 21 votes** for the new game.

| Round | 1 | 2 | 3 | 4 (30 December) | 5 (1 January, dad538e) | 6 (2 January, 1f7eb1c) |
|---|---|---|---|---|---|---|
| Votes of 21 | not counted | 7 | 10 | 16 | 16 | **19** |
| Title | | | | 2 of 3 | 3 of 3 | 2 of 3 |
| Gold ride | | | | 3 of 3 | 2 of 3 | 3 of 3 |
| Company | | | | 3 of 3 | 3 of 3 | 3 of 3 |
| Turn at gold | | | | 0 of 3 | 3 of 3 | 2 of 3 |
| Noon | | | | 3 of 3 | 3 of 3 | 3 of 3 |
| Night | | | | 2 of 3 | 2 of 3 | 3 of 3 |
| Tube | | | | 3 of 3 | **0 of 3** | 3 of 3 |

- **The tube**: the repairs against flashing had torn the lip and taken the sheet its landing, so it lost all three votes in round 5. Two repairs were drawn side by side; of 30 blind votes 27 went to the one that was taken, then it got its rings, its landing and a calm edge (decision 94).
- **How far this can be trusted**: the judges of every round were AI agents (art director, player, surf photographer) with shuffled pairs and no word on which game is which. They were not fully blind: the two games have different riders and letters, and in round 6 an automatic reminder showed them a task list that mentions an old game. No person has judged. The old pictures are the old game's own show pictures; for company, noon and night the new game was staged on bigger waves, so part of the gain comes from better moments and not only from better water.
- **What the judges of round 6 still mind**: grey scratches on the dark wall and her track as a flat cream band, both named by all three and repaired after the vote (decision 95, `production/qa/evidence/water-foam.jpg`; not judged again); the gentle wave on the title; at night a soft wave that does not explain the jump; the white water where the sheet lands in the tube is flat.
