# ADR-0005: White water is remembered in a map of resting water

## Status
Accepted (autonomous mode; `production/decision-log.md`)

## Date
2026-12-30

## Last Verified
2026-12-30

## Decision Makers
technical-director, lead-programmer

## Summary
Foam has to stay where the water was broken and be stretched by the next wave. It is a texture over the water at rest around her, painted by the broken wave, the board and animals, and it ages.

## Engine Compatibility
| Field | Value |
|-------|-------|
| **Engine** | Web: Vite 8.3.8, TypeScript 7.0.2, three.js 0.186.1 |
| **Domain** | Rendering |
| **Layer** | Core |
| **Knowledge Risk** | LOW |
| **References Consulted** | `docs/engine-reference/web/` |
| **Post-Cutoff APIs Used** | None |
| **Verification Required** | see Validation Criteria |

## ADR Dependencies
| Field | Value |
|-------|-------|
| **Depends On** | ADR-0002 |

## Context
In the old game foam looked like a ruler or like torn paper: it was noise that slid over the water.

## Decision
A 1024 map covers 320 m and follows her; small devices have 512 over 208 m, because at 320 m her track broke into beads there. Red is white foam, green milk under the surface, blue glow at night. Ping-pong ageing, then the wave mesh and up to 512 marks are drawn into it. The water shader reads it at the resting place, so it moves with the water by itself, and turns the amount into lace.

## Alternatives Considered
- Particles for foam: thousands, and no lace.
- Foam from the phase of the wave only: no memory, no wake.

## Consequences
- Good: wake, lace and drifting milk for the price of one pass.
- Bad: half a texel of softness close to the eye, hidden by the lace pattern.
- Neutral: far white water comes from the wave itself.

## Validation Criteria
- Pictures in `production/qa/evidence/`.

## GDD Requirements Addressed
TR-art-001
