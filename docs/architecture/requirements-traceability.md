# Requirements traceability

> Last updated: 2027-01-01 · Mode: `/architecture-review full` · Source: `docs/architecture/tr-registry.yaml` (16 active requirements)
> Report: `docs/architecture/architecture-review-2026-12-30.md`

How to read the last column. **Covered**: an accepted ADR or a design document decides it, the code does it, a test or a kept picture proves it. **Partly**: the code does it, but a part of the proof is missing. **Open**: what the document asks is not reached. **Not assessed**: needs an eye or an ear this review did not have.

The stories name their requirement ids since commit 9b2d6a0. Tests are paths under `tests/`.

| requirement | document | ADR | story | code | test or evidence | state |
|---|---|---|---|---|---|---|
| TR-riding-001 the board rides the surface that is drawn | `riding.md` rule 1, criterion 10 | 0002 | riding-001, water-001 | `src/ride/board.ts`, `src/sea/sea.ts`, `src/gfx/water.ts` (`WAVE.lift`), `src/gfx/sheet.ts` | `unit/ride/sea.test.ts` (board against `Sea.at`, 2 cm), `unit/gfx/mesh.test.ts` (the grid, with the shader's own text) | Covered |
| TR-riding-002 two hands, lean and low, same rules everywhere | `riding.md` rule 12, `interaction-patterns.md` | 0006 (as a whole) | screens-001 | `src/input/`, `src/game/host.ts` | `unit/input/hands.test.ts`, `unit/game/host.test.ts`, `integration/boot.spec.ts`, `integration/screens.spec.ts` | Covered |
| TR-riding-003 speed from height and pumping; hands off she never falls | `riding.md` formulas, criteria 1 to 9 | none (rules of design, no choice of structure) | riding-001 | `src/ride/`, `data/ride.json` | `unit/ride/{face,sea,air,tube}.test.ts`. Criteria 1 to 10 ridden once on fd492ba with the document's numbers: they hold, 1 but for curls of 12 m/s, 6 only on open swell; the tests allow more than the document | Partly |
| TR-sea-001 waves break at reefs, curls run along the edges | `sea-and-places.md` | 0002 | water-001, water-004 | `src/sea/{reef,breaks,sea}.ts`, `data/sea.json` | `unit/world/sea.test.ts` (each edge: speed, shallow water), `npm run ride`: 50 of 50 edges | Covered |
| TR-sea-002 lip throws, lands, closes a tube; no jump | `sea-and-places.md` | 0002 | water-001 | `src/sea/profile.ts`, `src/sea/sea.ts` | `unit/sea/surface.test.ts` (whole on every reef, also where one curl is missing), `unit/ride/tube.test.ts` (six real tubes) | Covered |
| TR-sea-003 no edge, no seam | `sea-and-places.md` | 0003 | water-001 | `src/sea/field.ts` (`SIZE`, `shortest`), `src/world/world.ts` (`settle`), origin in `src/game/game.ts` | `unit/sea/surface.test.ts`, `unit/world/terrain.test.ts`, `unit/sound/scene.test.ts`, `unit/beach/ashore.test.ts` (across the seam). "An hour in one direction" has no run; between two lines of swell the step is under 2 cm | Partly |
| TR-sea-004 islands stop the swell, reefs bend it | `sea-and-places.md` | 0003 | water-004, places-001 | `src/sea/ground.ts`, `src/world/` | `unit/world/world.test.ts` (quiet behind an island), `unit/world/sea.test.ts`, `unit/world/terrain.test.ts` | Covered |
| TR-sea-005 the next wave within the time the document gives | `sea-and-places.md`; `game-concept.md`: median under 12 s | none | water-004 | `World.meet`, `src/ride/ghost.ts`, `data/sea.json` | `unit/world/sea.test.ts` on the real sea, the best possible way at 8.5 m/s: half within 13 s, 98.5% within 27 s, none over 36 s. Played by a bot on fd492ba: pushing 11 to 13 s in the middle, only steering about 14. The concept's 12 s is reached at best with a push | Open |
| TR-clock-001 the hour moves only on a breaking wave | `clock-and-light.md` rules 1 to 6 | 0004 | light-001 | `src/light/clock.ts`, `data/clock.json` | `unit/light/clock.test.ts` (criteria 1, 2, 5, 7, 10). Criteria 3 and 4 measured in this review, both hold; 6 needs a picture | Partly |
| TR-clock-002 light of any hour is a blend, no steps | `clock-and-light.md`, art bible 3 | 0004 | light-001 | `src/light/light.ts`, `tools/light-table.mjs`, `data/light.json` | `unit/light/clock.test.ts` (24 h with midnight); largest step 0.26/255 a picture; the table is what the tool writes today | Covered |
| TR-clock-003 hour, bearing, place and rides are kept | `clock-and-light.md` rule 11, `beach-and-print.md` rule 7 | none (one line in 0006 would do) | screens-001, beach-001 | `src/game/keep.ts`, `src/game/host.ts`, `src/core/store.ts`, `src/print/{recorder,shelf}.ts` | `unit/game/{keep,host}.test.ts`, `unit/core/store.test.ts`, `unit/print/recorder.test.ts`, `integration/boot.spec.ts` | Covered |
| TR-beach-001 the day ends on sand and becomes a print | `beach-and-print.md` | 0006 (as a whole) | beach-001 | `src/beach/`, `src/print/`, `src/ui/prints.ts` | `unit/beach/`, `unit/print/`, `integration/boot.spec.ts`; `production/qa/evidence/beach-*.jpg`. Story: time to draw on a phone open | Covered |
| TR-art-001 foam tears into lace, white is broken water | `art-bible.md` 4, 5 | 0005 | water-002, spray-001 | `src/gfx/{foam,water,textures}.ts`, `src/gfx/spray/` | `evidence/spray-*.jpg`, `unit/gfx/spray.test.ts`, `evidence/water-blind-4.jpg` (30 December; the water has changed since) | Partly |
| TR-art-002 she stays the clearest thing at every hour | `art-bible.md` 2, 6 | 0006 (as a whole) | surfer-001, water-003 | `src/surfer/`, `src/lens/lens.ts` | `evidence/surfer-hours.jpg`, `unit/lens/lens.test.ts` (in the picture), `unit/surfer/` | Not assessed (the eye) |
| TR-sound-001 sound by code, answers within a tenth of a second | `sound-bible.md` | 0007 | sound-001 | `src/sound/`, `data/audio.json` | `unit/sound/`, `tools/listen.mjs`, `evidence/sound-*.jpg`; nobody has listened | Not assessed (`listen.mjs` needs a browser) |
| TR-ux-001 every screen with keys, pad, touch, screen reader, both ways up | `screens-and-words.md`, `accessibility-requirements.md` | 0006 (as a whole) | screens-001, screens-002 | `src/ui/`, `src/input/` | `integration/screens.spec.ts`, `unit/ui/`, `evidence/screens-*.jpg`. Rows 9 (a screen reader by hand) and 16 (testers) are open | Partly |

## Coverage

| | count |
|---|---|
| Covered | 8 |
| Partly | 5 |
| Open | 1 (TR-sea-005) |
| Not assessed | 2 (TR-art-002, TR-sound-001) |
| requirements an accepted ADR names by id | 9 of 16 |
| reached only through "All presentation requirements" in ADR-0006 | 4 (riding-002, beach-001, art-002, ux-001) |
| named by no ADR | 3 (riding-003, sea-005, clock-003) |
| without code | 0 |

## History

| date | requirements | covered | note |
|---|---|---|---|
| 2026-12-30 | 16 | 5 | first table |
| 2026-12-30 | 16 | 5 | second reading on 9b2d6a0: TR-riding-003 from open to partly, TR-sea-002 from partly to open |
| 2027-01-01 | 16 | 8 | on fd492ba: riding-001, sea-001 and sea-002 covered |
