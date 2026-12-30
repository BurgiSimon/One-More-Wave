# ADR-0002: Every drop of water has a resting place

## Status
Accepted (autonomous mode; `production/decision-log.md`)

## Date
2026-12-30

## Last Verified
2026-12-30

## Decision Makers
technical-director, lead-programmer

## Summary
Eye, board, foam and mesh must agree on a bent, throwing surface. The surface is a pure function of a resting place and time, written once in TypeScript and once in GLSL from one table.

## Engine Compatibility
| Field | Value |
|-------|-------|
| **Engine** | Web: Vite 8.3.8, TypeScript 7.0.2, three.js 0.186.1 |
| **Domain** | Rendering |
| **Layer** | Foundation |
| **Knowledge Risk** | LOW |
| **References Consulted** | `docs/engine-reference/web/` |
| **Post-Cutoff APIs Used** | None |
| **Verification Required** | see Validation Criteria |

## ADR Dependencies
| Field | Value |
|-------|-------|
| **Depends On** | ADR-0001 |

## Context
A wave that throws folds over itself: a height map cannot hold it. A fluid simulation costs too much and does not peel the same way twice (pillar 2).

## Decision
Lines of swell travel toward the beach (7 m/s, one every 104 m). A drop is named by (x along, line, s behind the crest). `profile.ts` holds one table: where a drop moves as the wave goes from swell (phase 0) to throw (2 to 4) to white water (5), for two kinds, soft and hollow. Reefs say where the curl is (`reef.ts`), `breaks.ts` moves it, `sea.ts` bends the crest around islands. The CPU answers `Sea.at`; the GPU gets the same table and one row of numbers per column.

## Alternatives Considered
- Height map plus separate lip mesh: seam at the lip, foam and board on two surfaces.
- Particles or shallow water: too slow, not repeatable.

## Consequences
- Good: board and mesh agree within 3 cm at full detail (10 cm on a phone with every second column); foam sticks to the water; everything can be tested without a picture.
- Bad: only shapes that are in the table exist.
- Neutral: the bend of a crest is kept gentle (radius 60 m or more).

## Validation Criteria
- `tests/unit/sea`: no NaN, no step in time, `heightAt` within 3 cm for 99 of 100 places (under the lip there are several heights).
- `tests/unit/gfx/mesh.test.ts`: the shader keeps a second copy of `Sea.lift`; the test does its sums over what the sheet hands to the graphics card and compares the triangle under the board with the board (criterion 10 of riding).

## GDD Requirements Addressed
TR-riding-001, TR-sea-001, TR-sea-002
