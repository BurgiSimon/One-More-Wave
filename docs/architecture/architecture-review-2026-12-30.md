# Architecture Review Report

Date: 2026-12-30
Mode: full
Workflow: standard
Engine: Web (Vite 8.3.8 in `package.json` and lockfile, 8.3.4 still in `node_modules`; TypeScript 7.0.2; three.js 0.186.1)
GDDs Reviewed: 5, and the art bible, the sound bible and the UX documents
ADRs Reviewed: 7
State of the code: commit c618984 and the working tree of 17:20 UTC, while other teams were writing

Reviewed-Content-Hash: docs/architecture/adr-0001-one-page.md bfec735ec4a7804b26155443c31d1baec3c2d1b2321c253d96b6336fc5aeba17
Reviewed-Content-Hash: docs/architecture/adr-0002-wave-surface.md d3d72e6017e8aadbf429a042177a84bfa1464c0c9d86c0e61620caf0ffd5cad3
Reviewed-Content-Hash: docs/architecture/adr-0003-sea-without-edges.md bea5be4900e93625776de7fdd7e82b8e2f338e0a62c8faff3ea1b907c14cdc83
Reviewed-Content-Hash: docs/architecture/adr-0004-one-clock.md 751970a391852ecfd3fbfc695e741d228a2e694164a91c4124e83af92a00ebc4
Reviewed-Content-Hash: docs/architecture/adr-0005-foam-map.md c26a9c258c97d688bc5040f85c2af8f1f508c20e72178cd1046983ce3af7c605
Reviewed-Content-Hash: docs/architecture/adr-0006-parts-and-moment.md 15e6d95fe1ee95a49c0f93207aba74a24695a6b9c86f43801e163a81a311688b
Reviewed-Content-Hash: docs/architecture/adr-0007-sound-by-code.md dad7e429b9483eb371ddc97a2665250481f57a950a92db60c7bb1fdcbf9bf456
Reviewed-Content-Hash: design/gdd/beach-and-print.md 9b078571c49ca52ab84ff89e72361bfdbd6dedf0aba0e52384a354208371321a
Reviewed-Content-Hash: design/gdd/clock-and-light.md 34ba2adc433411d75b896bed444def184819a26cccce4ffb6eb9f110fb50985e
Reviewed-Content-Hash: design/gdd/game-concept.md f4dbfc204d7831449e4865262be39d4d69f57d12a49ec995d9a522a74ad13dcf
Reviewed-Content-Hash: design/gdd/riding.md 99da68718c024845341f791b1e73de3af5dc428af4b4157b3c8d9a55ea7a951a
Reviewed-Content-Hash: design/gdd/systems-index.md b1206632de0cfb295eefb4f1587ce7b3042acc0597ca90bb75765688b4edab99
Reviewed-Content-Hash: docs/architecture/tr-registry.yaml 5ebd828974e3033ac7d69551593c788347cd533c0cc0d3f51b55d9efd5bd62bd
Reviewed-Content-Hash: docs/architecture/architecture.md 8f65d931fb2dcfd660d5659743db9ae96ca34f2697f789f95ae569650f5fe7a2
Reviewed-Content-Hash: docs/engine-reference/web/VERSION.md fc29687f01a091123ef9cff37e4ffcf08de21bb56adc895ea4e29adbb2cc0436
Reviewed-Content-Hash: docs/engine-reference/web/breaking-changes.md 3c8716df09aee3badc775f84ac3fbb7e93edb73751e3deb4ddebe434ad4311eb
Reviewed-Content-Hash: docs/engine-reference/web/current-best-practices.md ec6251ca61c35fa19409d8faf552610ecc9bb82e9e9d81823fc40ee4297150df
Reviewed-Content-Hash: docs/engine-reference/web/deprecated-apis.md cb404ca3ac650139af032516ac6dd30913c89ab7209114410d4efb599116d494
Reviewed-Content-Hash: docs/engine-reference/web/phaser.md 07089fdde6a30117d842994cb6364584f0c34e7d11b98adf3bd6668c895a0168
Reviewed-Content-Hash: docs/engine-reference/web/pixijs.md c7e857735e75b068e2ea2b3639eff66a397daca0309b194c95adaf72df476e7d
Reviewed-Content-Hash: docs/engine-reference/web/threejs.md 7154ee46e2bad025d1d14b6bbf9fc46565f13b6d036bff834a10907202e0e52e
Reviewed-Content-Hash: project.yaml 96f3030ee2983f658ab6c83ef60d0446e4e4f3ef44e0c3d508a740aedcb61ad8
Reviewed-Content-Hash: .claude/docs/technical-preferences.md 4c115d4c3a0b8ddf6e3a925799e152abf6b175041786e51e55add5402caf35d9
Reviewed-Content-Hash: .claude/skills/architecture-review/SKILL.md ea513228a7747f987372c1c6cfc33ce489e6539e200141864ab4fa543f5577c8
Reviewed-Content-Hash: .claude/skills/architecture-review/references/1-load.md 079da570712edc4b06155c9c96517fee4e58bff2a9633921a3dc68fd2b30aa1c
Reviewed-Content-Hash: .claude/skills/architecture-review/references/2-extract-requirements.md ab96a40205b68fe9239db5a298a1c23841db243d01adb938b23dc75dd092729a
Reviewed-Content-Hash: .claude/skills/architecture-review/references/3-traceability.md 4d59bfd2fa5bf78070f3d54ec9ff3ec8c877e7042e22021edf35e11b7eeb0715
Reviewed-Content-Hash: .claude/skills/architecture-review/references/4-conflicts.md 9f6a124c74f24db059390e9f4aa53fb82e27b50c0a098ed3c1d3ea8e63da0aee
Reviewed-Content-Hash: .claude/skills/architecture-review/references/5-engine.md 7a2c938e370ca0f432b48206d66ec5f6f5c9b663be20f6d1e5a4ad7d5076911c
Reviewed-Content-Hash: .claude/skills/architecture-review/references/6-document-coverage.md 08a580075e9370535e1b0128169c6e77e1ea5c2c5ee24aa3fb5ee4951204e0e9
Reviewed-Content-Hash: .claude/skills/architecture-review/references/7-report.md 204fdb58add910949e35bb6564d2c4f1e3eb7a41975b8e6860f50a30b885ac59
Reviewed-Content-Hash: .claude/skills/architecture-review/references/8-write.md e3f920340c96f1bcc2abc4d040ebfdb0ae4ea6f657f993036502954a1a8c68a1
Reviewed-Content-Hash: .claude/skills/architecture-review/references/9-handoff.md 8e3e595c7ca48001c41fe70ec265676e0c9ffc58a7c4391e49eae9b079288ee0
Reviewed-Content-Hash: .claude/skills/architecture-review/references/lens-engine.md 5765841e3e2c8fe3e870c886ebdea344a823480273d23a018ae7bd1d610eeb0f

## Verdict: CONCERNS

The decisions are sound, agree with each other and are mostly kept by the code. No requirement is without code. What is missing is proof in five places, two promises of the design that the sea and the board do not keep, and a few lines of the documents. Nothing here asks for another structure.

| | count |
|---|---|
| requirements | 16 |
| named by an accepted ADR | 9 |
| reached only by "All presentation requirements" (ADR-0006) | 4 |
| named by no ADR | 3: TR-riding-003, TR-sea-005, TR-clock-003 |

The three are rules of design or data, not open choices of structure; at `standard` they need no ADR of their own. One line in ADR-0006 or 0004 about what `Keeper` stores would close TR-clock-003. The full table: `requirements-traceability.md`.

## What to do, in this order

1. **Honey, left side, cannot be ridden** (`data/sea.json`). It starts in the lee of Gull Island: the wave there has a size of 0.06 where 0.70 is meant. `npm run ride` ends with an error, so both workflows stop and the page is not published. With `x` 724 instead of 644 the left ride lasts 36 s and the right one 34 s.
2. **The wait for a wave** (TR-sea-005). From random places on the real sea the ghost needs 18 to 19 s (median of 145, 107 and 98 places), over 25 s in a third of them, 48 to 118 s at worst. The story asks 12 and 25. Even the best possible way takes 13.3 s (median) and 30.7 s (worst). The sea needs more reefs in the empty parts, or the coming sea document names numbers this sea can keep. No test looks at the real sea.
3. **The beach owns the board** (ADR-0006). `Ashore` moves board and sea, puts the game to sleep and swaps `board.step` for its own. One director from sand to sea is a good choice; the documents forbid it. Write the exception down and replace the swapped method by a flag.
4. **Riding criteria 2 and 6** do not hold with the design's numbers; the tests ask less than the design and the story says "1 to 10" done. Hands off she slows to 5.5 m/s (design: never under 7, although its own formula has a floor at 5.5); pumping covers 234 m of 250; on a 9.5 m/s curl she is covered after 3.9 s, not 3.5. The document should change, the tests then use its numbers.
5. **The drawn surface has no test** (ADR-0002, criterion 10). It is a second copy by hand of `Sea.lift`. Measured with a script: 0.7 cm at most on the face, 2.3 cm in the tube. With every second column (slow devices) up to 3.6 cm on a laptop and 8.9 cm on a phone, in the tube. "No folds" and "`heightAt` within 1 cm" are promised as tests and do not exist (the test allows 3 cm, and 70 cm at worst).
6. **Places grow without end** (ADR-0003). `omw.day` keeps x and z as they are, and the water patterns add `uOrigin` in 32 bit. At 150 km from the start the lace moves in steps of 16 mm, 3.5 of its texels. Wrapping x and z by `SIZE` when a visit begins costs nothing.
7. **Small things in the documents**: see the next two tables.

## The rules of the control manifest

| rule | holds | how it was checked |
|---|---|---|
| Write only to the seven named things | no: the beach (item 3), and `m.day` and `uFire`, which no list names; ADR-0006 says four, the manifest seven | search for writes to `m.*` |
| Nothing kept from the moment but numbers | in its meaning: life and hints keep the one moment object, which never changes | search |
| Numbers in `data/` or one block | since today also the clock (`data/clock.json`); the lens still has its speeds and limits in the code of `update` | reading |
| World places through `shortest` and the origin | yes, every part | search, tests across the seam |
| Patterns repeat in 64 m | textures yes; noise does not and need not, because `uOrigin` gives it the true place. The rule should say so | reading of the shaders |
| Materials from `Shared.material` | yes, one `ShaderMaterial` in the code | search |
| Doc comment on everything public | 130 of 423 exports have none, most of them classes whose file begins with one. Not worth a finding | script |
| Seeded randomness, no `Date.now` in the simulation | yes; the only date is the one on the print | search |
| Calm | read by lens, life, spray, places, beach, name, print, surfer | search |
| Types and tests clean | 547 of 549 at 16:55 (two in life, mended since); in the open working tree two type errors in `ghost.ts` and one test of places, both being worked on | run |
| No part imports another | yes | test and own script |
| Nobody but the clock moves the hour | yes, besides the menu and a new visit | search |
| No file at run time but the two fonts | yes; one page, 365 KB compressed (budget 700) | build |
| No allocation in every step, no unlimited pool | pools have limits. 213 KB a picture in the simulation, 468 KB with the parts: about 200 collections a minute, 0.5 ms each on this machine | heap profiler |
| White, vermilion, no scores | words: yes. Colours: NOT ASSESSED, needs the eye | search |

## The decisions

| ADR | kept | remark |
|---|---|---|
| 0001 one page | yes | "Simulation code uses no three.js" is not true for `light/light.ts` and `game/game.ts` (`Color`, `Vector3`; both run in Node). Change the sentence |
| 0002 wave surface | not at the reefs with one edge | item 5; second reading, 1 |
| 0003 sea without edges | but for a step in height | item 6; second reading, 2; "an hour in one direction" was never run |
| 0004 one clock | yes | table reproducible; largest colour step 0.26/255 a picture; the first three rides lower the sun by 2.5° or more |
| 0005 foam map | yes | a phone uses 512, not 1024; its only proof, pictures of the water, is not in `production/qa/evidence/` |
| 0006 parts and moment | but for the beach | items 3 and 7 |
| 0007 sound by code | yes | limits per device are in `data/audio.json` and used; levels NOT ASSESSED |

**Conflicts between ADRs**: none. **Order**: 0001, 0002, 0004, 0006, 0003, 0005, 0007; no circle, nothing unresolved.

## GDD Revision Flags

- `riding.md`: criteria 2 and 6 (item 4).
- `art-bible.md`, section 2: the sun swings 1.2 and 6°/s; the clock design and the game say 3 and 14. The lens in the air looks 7° up; `data/lens.json` says 5°.
- `systems-index.md`: the governor points to the control manifest for its rules and budgets; neither is there.

None comes from how the engine behaves.

## Engine Compatibility

7 of 7 ADRs have the section, the same versions and no API newer than the cutoff. The calls in use (`compileAsync` and `readRenderTargetPixelsAsync` of `WebGLRenderer`, instanced geometry, data textures) are in none of the tables of `deprecated-apis.md`. `node_modules` still holds Vite 8.3.4: run `npm ci` before the next build.
Engine specialist: NOT ASSESSED. The project names none for the web, and this review may not start one; the findings above are the technical director's own.

## Architecture Document Coverage

All 13 systems of the index have a place in `architecture.md`, except the speed governor (its seven levels are written nowhere). `src/print`, `src/main.ts` and `src/hook.ts` are missing in the list of layers. One import went up a layer until today (`game/host.ts` to `input/reader.ts`); no test noticed, because `layers.test.ts` knows parts and pages but not the order.

## Budgets

| | budget (laptop / phone) | found |
|---|---|---|
| page | 700 KB | 365 KB |
| triangles without water | 60,000 / 40,000 | 36,300 / 31,000 at most, without beach and name, in 6 minutes past every island |
| simulation and parts | 3 / 6 ms | about 1.7 ms in Node with a busy machine, without sound and screens |
| draw calls, a picture in ms | 90 / 70, 16 ms | NOT ASSESSED: no browser in this job. 13 calls for places, life, surfer and spray |
| start to first picture | 1.5 / 3 s | NOT ASSESSED in a browser. The making of the parts alone takes 1.0 s of processor time in Node on this machine, before the shaders are compiled |

## Not looked at, and why

- `design/gdd/sea-and-places.md` is being written. Its five requirements were judged by the stories and `game-concept.md`.
- Pictures, sound levels, a real phone, screen readers: no browser and no device in this job.
- The registry, the systems index and the session state were not touched: this job may write two files.

## Blocking Issues

None for the architecture. Item 1 blocks publishing.

## Required ADRs

None. Changes to ADR-0001, 0002, 0003, 0005 and 0006 as named above, a sentence each.

## What was done about it (same day)

| finding | done |
|---|---|
| 1 Honey left, 2 waits | wait for the sea of the level designer, see `design/gdd/sea-and-places.md` |
| 3 the beach and the board | written down in ADR-0006 and the manifest; `board.deaf` instead of a swapped method |
| 4 riding criteria | the document has numbers the board keeps, all measured again; the tests still allow more than it does, and rule 8 still says 250 m in 30 s |
| 5 drawn water | `tests/unit/gfx/mesh.test.ts`; ADR-0002 says what is true. The test holds a third copy of the sums and never reads the shader: with the shader's wave 15% taller and 40 cm higher it still passes |
| 6 place of the evening | brought back to one copy of the sea in `Host.begin`, tested |
| 7 what parts may write | one list, in `architecture.md` |
| 8 order of the layers | third test in `layers.test.ts` |
| 9 governor | described in `architecture.md`, Budgets |
| 10 requirement ids | one line in every story; states of the epics corrected |
| 11 garbage | 241 to 133 KB a picture; limit 200, measured by `tools/probe/heap.mjs`, by hand only: no workflow runs it |
| 12 first hour | removed from what is kept |
| 13 speeds in the art bible | it points to the clock's rule |

## Second reading (same day, commit 9b2d6a0)

All findings were tried again and stand; 1 and 2 are still open. New:

1. **Water tears at reefs with one edge** (`Sea.state`, ADR-0002). Halfway between the two curls `hollow` changes at once from one edge's value to the other's, and an edge that does not exist has 0. On 15 of 30 reefs the surface has a cliff of 0.7 to 4.6 m there while the wave is young, and it jumps by up to 2.5 m in one picture. Mixed the way `size` already is, the cliff is gone (2 cm), all 142 tests of sea, world, ride and mesh pass and every edge rides the same. `surface.test.ts` cannot see it: every reef of its small sea has two edges.
2. **A step between two lines of swell** (`Sea.lift`, ADR-0003). In the trough where one line's water ends and the next begins the heights differ by 7 cm (median), 21 cm (one in twenty), 45 cm at worst; the board climbs it in one picture. Measuring the long swell from the trough instead of from the middle closes it (1 mm); 292 tests pass.
3. **No test for `climb`** in `data/clock.json`: set to 0, all 660 tests pass.

### What was done about the second reading

1 and 2 are closed as proposed, the power of the curls is mixed the same way, and `tests/unit/sea/surface.test.ts` looks between the curls of all 30 reefs and at 1500 places where two lines meet. 3 has its test. The test of the mesh now runs the shader's text instead of a copy. `Honey left` closes with the final layout of the sea (story water-004).
