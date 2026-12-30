# Story 005: Small waves and giants

> **Epic**: Water
> **Status**: In Review: built and in the game; the sizes by eye wait for the evidence pictures and the owner's play
> **Layer**: Core
> **Type**: Logic, Visual/Feel
> **Estimate**: XL
> **Owner**: lead

## Context
**Asked for by the owner**: `production/qa/playtests/2026-12-30-owner-first-play.md`
**Design**: Sea and places, rules 1 to 4; Riding, formulas 1 to 6; art bible, sections 2 and 5
**Comes after**: the work running in pull request 6

## Acceptance Criteria
- [x] A player who rides for ten minutes meets waves of at least three clearly different heights **Proof**: `tests/unit/world/heights.test.ts`: faces of 3.3 to 15.3 m on the ordinary reefs, sets of six uneven lines
- [x] The biggest waves have a face more than 3 times as high as the biggest today: 18 m or more, measured in the running game **Proof**: measured in the running game: 21.7 to 23.2 m on five reefs (owner's build before: 7.1 m)
- [ ] A giant reads as a giant from far away and from its face: she is small in the picture, the eye never loses her
- [x] The ghost rides every size to the end; hands off is calm on small waves and possible on giants **Proof**: `node tools/probe/reefs.mjs`: all 50 edges, middle ride 36.5 s, no fall, nowhere stuck
- [x] Nobody is dropped onto a giant without having chosen it **Proof**: the goal and the help at the foot of a wave leave giants out (`heights.test.ts`, decision 48)
- [ ] Shader and board still do the same sums (`tests/unit/gfx/mesh.test.ts`); all budgets hold
