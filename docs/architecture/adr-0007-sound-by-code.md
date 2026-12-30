# ADR-0007: Sound is baked once and mixed live

## Status
Accepted (autonomous mode; `production/decision-log.md`)

## Date
2026-12-30

## Last Verified
2026-12-30

## Decision Makers
technical-director, lead-programmer

## Summary
Surf, music and board must answer the moment without sound files. Loops and notes are computed at the start into buffers, and a small Web Audio graph mixes them.

## Engine Compatibility
| Field | Value |
|-------|-------|
| **Engine** | Web: Vite 8.3.4, TypeScript 7.0.2, three.js 0.186.1 |
| **Domain** | Audio |
| **Layer** | Presentation |
| **Knowledge Risk** | LOW |
| **References Consulted** | `docs/engine-reference/web/` |
| **Post-Cutoff APIs Used** | None |
| **Verification Required** | see Validation Criteria |

## ADR Dependencies
| Field | Value |
|-------|-------|
| **Depends On** | ADR-0006 |

## Context
Sound carries news here (load, the curl, the next wave). Files would be larger than the game.

## Decision
Recipes in plain TypeScript fill buffers in short slices while the title is up. The live graph is built on any `BaseAudioContext`, so `tools/listen.mjs` can render scenes offline and measure loudness, seams and levels.

## Alternatives Considered
- Recorded loops: size, rights, repeats that the ear learns.
- AudioWorklet synthesis: heavier on phones.

## Consequences
- Good: tests can hear.
- Bad: 1.5 s of baking on a phone, spread over the title.
- Neutral: node counts are limited per device.

## Validation Criteria
- Section 8 of `design/audio/sound-bible.md`.

## GDD Requirements Addressed
TR-sound-001
