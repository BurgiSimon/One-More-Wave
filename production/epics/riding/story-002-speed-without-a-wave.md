# Story 002: Speed without a wave, and onto the wave sooner

> **Epic**: Riding
> **Status**: In Review: built and in the game; criterion 2 waits for a person, criterion 3 is not reached and is put to the owner after they have played
> **Layer**: Core
> **Type**: Logic, Visual/Feel
> **Estimate**: L
> **Owner**: lead

## Context
**Asked for by the owner**: `production/qa/playtests/2026-12-30-owner-first-play.md`
**Design**: Riding, rules 8 and 11, formula 1; Sea and places, rule 1
**Comes after**: the work running in pull request 6

## Acceptance Criteria
- [x] On open water the player can make clearly more speed than today by something they do, with the hands the game already has (lean and low) **Proof**: low, then up, like a skater: 12.7 to 13.2 m/s in a calm rhythm on flat water, about 12 for a bot on its way to a wave, 8.5 hands off, about 6 before (`tests/unit/ride/sea.test.ts`)
- [ ] It is found without reading: at least one way works for somebody who only plays around **Not shown**: pressing low at random is always faster than hands off (160 of 160 tries, 9 to 13 m/s instead of 8.5), leaning alone gives nothing; no person has tried it without the hint
- [ ] From random places a player who uses it is on a wave within 10 s (middle) and 20 s (95 of 100) **Not reached**: 11 to 13 s (middle) and 24 to 27 s (95 of 100) with a push, from five sets of random places; 23.4 and 41.4 s before. More reefs would close the gap and make the sea fuller: the owner decides after playing (decision 50)
- [x] Getting onto a wave from open water works at the first try for a bot with slow human hands in 9 of 10 cases **Proof**: 94% at the first try with a push, 97% only steering; 77% before
- [x] Sitting still stays possible, and still keeps the light **Proof**: `tests/unit/ride/sit.test.ts`
