# Story 005: Small waves and giants

> **Epic**: Water
> **Status**: Ready for design
> **Layer**: Core
> **Type**: Logic, Visual/Feel
> **Estimate**: XL
> **Owner**: lead

## Context
**Asked for by the owner**: `production/qa/playtests/2026-12-30-owner-first-play.md`
**Design**: Sea and places, rules 1 to 4; Riding, formulas 1 to 6; art bible, sections 2 and 5
**Comes after**: the work running in pull request 6

## Acceptance Criteria
- [ ] A player who rides for ten minutes meets waves of at least three clearly different heights
- [ ] The biggest waves have a face more than 3 times as high as the biggest today: 18 m or more, measured in the running game
- [ ] A giant reads as a giant from far away and from its face: she is small in the picture, the eye never loses her
- [ ] The ghost rides every size to the end; hands off is calm on small waves and possible on giants
- [ ] Nobody is dropped onto a giant without having chosen it
- [ ] Shader and board still do the same sums (`tests/unit/gfx/mesh.test.ts`); all budgets hold
