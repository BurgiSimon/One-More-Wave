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
- [ ] A giant reads as a giant from far away and from its face: she is small in the picture, the eye never loses her **Proof, the eye**: `tests/unit/lens/sight.test.ts` rides all five giants; `node tools/probe/sight.mjs --on=giants` (80 rides the lens was not tuned on, measured with the throw of the water along the wave): hidden behind the wave 0.4 to 0.45 s a minute instead of 2.2 to 2.4, the longest time 0.65 s instead of 2.9 (calm lens 0.5 to 0.8 s a minute, longest 0.7 instead of 2.8); a third count on the joined build (seed 97, 90 rides) 0.2 to 0.45 s a minute, the longest 1.2 s lively and 1.6 s calm, both with wild hands, else 0.75; `tests/unit/lens/tube.test.ts` holds the mouth of the closing tube in the picture; before and after in `production/qa/evidence/lens-giants.jpg`. She takes 11% of the picture's height
- [x] The ghost rides every size to the end; hands off is calm on small waves and possible on giants **Proof**: `node tools/probe/reefs.mjs`: all 50 edges, middle ride 36.5 s, no fall, nowhere stuck
- [x] Nobody is dropped onto a giant without having chosen it **Proof**: the goal and the help at the foot of a wave leave giants out (`heights.test.ts`, decision 48)
- [ ] Shader and board still do the same sums (`tests/unit/gfx/mesh.test.ts`); all budgets hold
