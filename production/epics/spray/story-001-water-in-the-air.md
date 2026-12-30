# Story 001: Water in the air

> **Epic**: Spray
> **Status**: Complete
> **Layer**: Feature
> **Type**: Visual/Feel
> **Estimate**: L
> **Manifest Version**: 2026-12-30
> **Owner**: technical-artist

## Context
**Design**: Art bible 5 (spray, white water), riding rules 3, 4, 5, 7, 9, 10
**ADR**: ADR-0006 · **Rules**: `docs/architecture/control-manifest.md`
**Requirement**: TR-art-001

## Acceptance Criteria
- [x] Lip feathers in 2 to 4 places first, blown back off the lip, brighter before the light
- [x] Where the falling lip lands it throws a curtain; white water has jumping crowns
- [x] Rail spray follows `rail`, `railSide`, speed; a surge is seen by its size
- [x] Off the lip, landing, fall, coming up, duck, spit out of the tube
- [x] `m.splashes` from animals and buoys
- [x] Drops have a direction and a size, mist is at most 25% opaque; no square, no hard clip where it meets the water
- [x] At night drops glow like the water
- [x] 0.5 ms CPU, five draw calls, pools with a limit

## Files
- `src/gfx/spray.ts`
- `data/spray.json`
- `tests/unit/gfx/spray.test.ts`
- `dev/spray.*`

## Test Evidence
Pictures: `production/qa/evidence/spray-*.jpg`, unit tests under the paths above.

## Completion Notes
- 2800 drops, 300 puffs, two veils and her fan in five draw calls; a phone gets half (`new Spray(shared, 11, 0.5)`). Processor time median 0.35 ms, mean 0.44 to 0.57 ms, measured in Node on a crowded machine. New files since the second version: `veil.ts`, `fan.ts`.
- 42 unit tests; seven deliberate breakages are caught, the weaker surge only after its test was made stricter. Look judged by eye in the pictures below: gold, noon, night, phone, calm.
- Not measured: time on a real graphics card, only software drawing was at hand. Landing and duck were seen from sent events, launch and one landing also in a real ride.
- Who throws a splash also leaves its foam (`mark`); the spray only draws the water in the air.
- Pictures: `spray-1-wave.jpg`, `spray-2-rider.jpg`, `spray-3-tube.jpg`, `spray-4-edges.jpg` in `production/qa/evidence/`.
