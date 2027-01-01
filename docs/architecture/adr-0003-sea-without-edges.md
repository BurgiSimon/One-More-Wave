# ADR-0003: The sea repeats, the picture has a moving origin

## Status
Accepted (autonomous mode; `production/decision-log.md`)

## Date
2026-12-30

## Last Verified
2026-12-30

## Decision Makers
technical-director, lead-programmer

## Summary
An open sea without walls is needed on a machine with little memory. The world is a torus of 2496 m, and everything is drawn relative to an origin that jumps in steps of 64 m.

## Engine Compatibility
| Field | Value |
|-------|-------|
| **Engine** | Web: Vite 8.3.8, TypeScript 7.0.2, three.js 0.186.1 |
| **Domain** | Core |
| **Layer** | Foundation |
| **Knowledge Risk** | LOW |
| **References Consulted** | `docs/engine-reference/web/` |
| **Post-Cutoff APIs Used** | None |
| **Verification Required** | see Validation Criteria |

## ADR Dependencies
| Field | Value |
|-------|-------|
| **Depends On** | ADR-0002 |

## Context
Players ride in any direction for as long as they like. Far from zero, 32 bit floats shake.

## Decision
All ground is stored once in periodic fields (`field.ts`). `World.settle` keeps copies of the reefs near her. Parts draw the nearest copy (`shortest`). The origin is rounded to 64 m, and every texture laid over the world repeats in 64 m or a whole fraction of it (noise worked out in the shader need not). The place kept between visits is brought back to one copy of the sea, so nobody drifts away from it over the months.

## Alternatives Considered
- Endless random ground: places cannot be learnt (pillar 2).
- Walls or a current that turns you back: against the anti-pillars.

## Consequences
- Good: no edges, small, every place has a name.
- Bad: textures must divide 64 m.
- Neutral: nobody can see that it repeats: the view ends at about 1 km.

## Validation Criteria
- Ghost rides an hour in one direction without a jump in height, foam or light. Not run; the seam is checked in `tests/unit/sea/surface.test.ts` and `tests/unit/world/terrain.test.ts`.

## GDD Requirements Addressed
TR-sea-003, TR-sea-004
