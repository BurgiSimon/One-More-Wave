# Systems Index: One More Wave

> **Status**: Approved (autonomous)
> **Created**: 2026-12-30 · **Last Updated**: 2026-12-30
> **Source Concept**: `design/gdd/game-concept.md`, `design/game-brief.md`

## Overview
One verb, riding, on one moving thing, the swell; everything else listens. The wave surface is the only shared truth: the board, the lens, the foam, the animals and the sound all ask it where the water is. The clock listens to the ride, the light listens to the clock, the beach ends the day. There is no economy, no progression and no score, so those categories are empty on purpose.

## Systems Enumeration

| # | System | Category | Priority | Status | Design Doc | Code | Depends On |
|---|---|---|---|---|---|---|---|
| 1 | The sea and its places | Core | MVP | In Design | `sea-and-places.md` | `src/sea/`, `src/world/`, `data/sea.json` | none |
| 2 | Riding | Core | MVP | Implemented | `riding.md` | `src/ride/`, `data/ride.json` | 1 |
| 3 | Lens | Core | MVP | Implemented | `../art/art-bible.md`, section 2 | `src/lens/`, `data/lens.json` | 1, 2 |
| 4 | Clock and light | Gameplay | MVP | Implemented | `clock-and-light.md` | `src/light/`, `data/light.json` | 2 |
| 5 | Beach and print | Gameplay | Vertical Slice | In Review | `beach-and-print.md` | `src/beach/`, `src/print/` | 1, 2, 4 |
| 6 | The picture: sky, water, foam, spray | Core | MVP | In Review | `../art/art-bible.md` | `src/gfx/` | 1, 4 |
| 7 | The surfer | Core | MVP | In Review | `../art/art-bible.md`, section 6 | `src/surfer/` | 2 |
| 8 | Islands and marks | Gameplay | Vertical Slice | In Review | `sea-and-places.md`; `../art/art-bible.md`, section 7 | `src/places/` | 1, 4 |
| 9 | Life | Narrative | Alpha | In Review | `../art/art-bible.md`, section 7 | `src/life/` | 1, 4 |
| 10 | Sound | Audio | Vertical Slice | In Review | `../audio/sound-bible.md` | `src/sound/` | 1, 2, 4 |
| 11 | Screens and words | UI | Vertical Slice | In Review | `../ux/screens-and-words.md`, `../ux/interaction-patterns.md` | `src/ui/` | 2, 5 |
| 12 | Keeping: settings, day, shelf | Persistence | Vertical Slice | Implemented | `beach-and-print.md`, rule 7; `../ux/screens-and-words.md` | `src/game/{keep,settings,host}.ts` | 4, 5 |
| 13 | Speed governor (inferred) | Meta | Alpha | Implemented | `../../docs/architecture/architecture.md`, Budgets | `src/gfx/governor.ts` | 6 |

## Dependency Map
**Foundation.** 1 the sea. **Core.** 2 riding, then 3 lens and 4 clock and light. **Feature.** 5 beach and print, 8 islands and marks, 9 life. **Presentation.** 6 the picture, 7 the surfer, 10 sound, 11 screens, 12 keeping, 13 governor.

No circles: the clock reads the ride and never writes it; the parts of the presentation write only what `docs/architecture/control-manifest.md` lists.

## High-Risk Systems

| System | Risk | What was done |
|---|---|---|
| Riding | a curl that outruns her, or a tube that punishes | the curl's speed is tied to time and tested on every reef; low and still is always breathed out |
| The sea | long waits between waves | every edge is ridden by a bot from the start to the next ride (`npm run ride`) |
| The picture | too slow on small machines | governor with saved level; budgets in `docs/architecture/architecture.md` |
