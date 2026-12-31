# ADR-0006: Parts read one moment and never each other

## Status
Accepted (autonomous mode; `production/decision-log.md`)

## Date
2026-12-30

## Last Verified
2026-12-30

## Decision Makers
technical-director, lead-programmer

## Summary
Six people build surfer, places, animals, spray, sound and screens at once. Each is a part with one method, `update(moment)`; they meet only in a small typed snapshot.

## Engine Compatibility
| Field | Value |
|-------|-------|
| **Engine** | Web: Vite 8.3.8, TypeScript 7.0.2, three.js 0.186.1 |
| **Domain** | Core |
| **Layer** | Core |
| **Knowledge Risk** | LOW |
| **References Consulted** | `docs/engine-reference/web/` |
| **Post-Cutoff APIs Used** | None |
| **Verification Required** | see Validation Criteria |

## ADR Dependencies
| Field | Value |
|-------|-------|
| **Depends On** | ADR-0001 |

## Context
The old game had grown into one file that knew everything.

## Decision
`Moment` (`src/game/moment.ts`) carries the board, sea, light, clock, lens, stage and settings, plus the few things parts may write; `architecture.md` lists them. One exception: from the last metres to the sand until she steers again, the beach owns board, lens and sleep (`board.deaf`, `game.asleep`, `lens.held`). The order of parts is fixed in one list.
What two parts draw alike (the colour of sand, the trunk on the beach) stands below both, in `src/gfx`.

## Alternatives Considered
- Event bus only: state gets lost between events.
- Entity component system: too much for a dozen things.

## Consequences
- Good: parts can be built and looked at alone (`dev/`).
- Bad: a new need means a new field in the moment.
- Neutral: rides are recorded by the beach from the moment too.

## Validation Criteria
- Every layer uses only what lies below it (same test).
- No import between feature folders (checked in `tests/unit/core/layers.test.ts`).

## GDD Requirements Addressed
All presentation requirements
