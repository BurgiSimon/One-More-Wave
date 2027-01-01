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
- [ ] A giant reads as a giant from far away and from its face: she is small in the picture, the eye never loses her **Proof, the eye**: `tests/unit/lens/sight.test.ts` rides all five giants; `node tools/probe/sight.mjs --on=giants`, three counts of 90 rides the lens was not tuned on (seeds 301, 777 and 97, with the throw of the water along the wave): hidden behind the wave 0.2 to 0.5 s a minute instead of 2.2 to 2.4; the longest time 0.75 s in the first count, 0.95 in the second, and in the third, with wild hands, 1.2 lively and 1.6 with the calm lens, instead of 2.9 and 2.8; never wholly outside the picture, upright the edge cuts her for up to 0.24 s a minute; `tests/unit/lens/tube.test.ts` holds the mouth of the closing tube in the picture. She takes 6 to 7% of the picture's height on the face, 12 to 17% over a whole ride. `production/qa/evidence/lens-giants.jpg` shows before and after of an earlier step (31 December); no picture of this build is kept yet. **Open**: to the letter the eye still loses her for up to 1.6 s, and how big a giant looks is for the owner to say
- [x] The ghost rides every size to the end; hands off is calm on small waves and possible on giants **Proof**: `node tools/probe/reefs.mjs`: all 50 edges, middle ride 35 s, no fall, nowhere stuck
- [x] Nobody is dropped onto a giant without having chosen it **Proof**: the goal and the help at the foot of a wave leave giants out (`heights.test.ts`, decision 48); nobody who looked for the next wave after a ride came onto one (0 of 960 searches). From random places on the water 6 of 534 searches ended on one that stood in the way. One can still cross her way: hands off 2 of 253 rides, for 7 s; the rider of "Just watch" 9 of 253
- [ ] Shader and board still do the same sums; all budgets hold **Done**: the same sums (`tests/unit/gfx/mesh.test.ts`); draw calls 46 of 90 (phone 45 of 70), garbage 103 of 200 KB, page 465 of 700 KB, 52,300 of 60,000 triangles on a laptop. **Not reached**: at phone detail up to 45,000 triangles instead of 40,000, in about one picture of five. Milliseconds on a real laptop and phone: not measured
- [ ] A giant reads as a giant from far away and from its face: she is small in the picture, the eye never loses her **Proof, the eye**: `tests/unit/lens/sight.test.ts` rides all five giants; `node tools/probe/sight.mjs --on=giants` (80 rides the lens was not tuned on, measured with the throw of the water along the wave): hidden behind the wave 0.4 to 0.45 s a minute instead of 2.2 to 2.4, the longest time 0.65 s instead of 2.9 (calm lens 0.5 to 0.8 s a minute, longest 0.7 instead of 2.8); a third count on the joined build (seed 97, 90 rides) 0.2 to 0.45 s a minute, the longest 1.2 s lively and 1.6 s calm, both with wild hands, else 0.75; `tests/unit/lens/tube.test.ts` holds the mouth of the closing tube in the picture; before and after in `production/qa/evidence/lens-giants.jpg`. She takes 11% of the picture's height
- [x] The ghost rides every size to the end; hands off is calm on small waves and possible on giants **Proof**: `node tools/probe/reefs.mjs`: all 50 edges, middle ride 36.5 s, no fall, nowhere stuck
- [x] Nobody is dropped onto a giant without having chosen it **Proof**: the goal and the help at the foot of a wave leave giants out (`heights.test.ts`, decision 48)
- [ ] Shader and board still do the same sums (`tests/unit/gfx/mesh.test.ts`); all budgets hold. **Of these** the triangles: at most 34,600 on an upright phone, 38,700 on its side and once 40,400 (budget 40,000), `tests/unit/gfx/load.test.ts`
