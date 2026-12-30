# ADR-0004: One clock, one table of light

## Status
Accepted (autonomous mode; `production/decision-log.md`)

## Date
2026-12-30

## Last Verified
2026-12-30

## Decision Makers
technical-director, lead-programmer

## Summary
Everything that answers the hour must agree, and the hour may only move while a wave carries her. `DayClock` is the only place that changes it; `Light` turns it into colours from one table, blended in OKLab.

## Engine Compatibility
| Field | Value |
|-------|-------|
| **Engine** | Web: Vite 8.3.4, TypeScript 7.0.2, three.js 0.186.1 |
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
Pillar 1. Twelve key hours have hand-picked colours in the art bible.

## Decision
`tools/light-table.mjs` reads the art bible and the clock design and writes `data/light.json`. Colours blend in OKLab so that the way between two hours is never grey. All materials share one set of uniforms (`Shared`).

## Alternatives Considered
- Physical sky: beautiful noon, little say over the look.
- Blending in sRGB: mud between gold and dusk.

## Consequences
- Good: the look is data; designers change a table.
- Bad: a new material must use the shared uniforms.
- Neutral: screens pick ink or paper from the same light.

## Validation Criteria
- Clock criteria 1, 2, 4, 10 as unit tests.

## GDD Requirements Addressed
TR-clock-001, TR-clock-002
