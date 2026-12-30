# ADR-0001: One web page, three.js, everything made by code

## Status
Accepted (autonomous mode; `production/decision-log.md`)

## Date
2026-12-30

## Last Verified
2026-12-30

## Decision Makers
technical-director, lead-programmer

## Summary
The game has to open anywhere with one click and stay small. It is one page built with Vite and TypeScript; three.js draws, and no picture, model or sound file is loaded.

## Engine Compatibility
| Field | Value |
|-------|-------|
| **Engine** | Web: Vite 8.3.8, TypeScript 7.0.2, three.js 0.186.1 |
| **Domain** | Core |
| **Layer** | Foundation |
| **Knowledge Risk** | MEDIUM |
| **References Consulted** | `docs/engine-reference/web/` |
| **Post-Cutoff APIs Used** | None |
| **Verification Required** | see Validation Criteria |

## ADR Dependencies
| Field | Value |
|-------|-------|
| **Depends On** | None |

## Context
The game is published on GitHub Pages and as one file. Players come from a link, often on a phone.

## Decision
Vite + TypeScript, three.js as a thin layer over WebGL 2 (geometry, targets, matrices), our own shaders in GLSL 3. Simulation code uses no browser, and of three.js only `Color` and `Vector3`, so Node runs it directly (types that can be erased only, imports with their `.ts` ending).

## Alternatives Considered
- Godot or Unity web export: tens of megabytes, slow start.
- Raw WebGL 2: more code of our own for the same picture.
- WebGPU: not on every phone yet.

## Consequences
- Good: starts fast; simulation tests run in milliseconds.
- Bad: no asset store, every shape is work.
- Neutral: three.js is pinned exactly.

## Validation Criteria
- `npm run build:single` gives one file that runs from disk.
- Page under 700 KB compressed.

## GDD Requirements Addressed
`design/game-brief.md`: platform, budget.
