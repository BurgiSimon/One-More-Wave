# Story 001: One surface for board and picture

> **Epic**: Water and lens
> **Status**: Complete
> **Layer**: Core
> **Type**: Logic
> **Estimate**: L
> **Manifest Version**: 2026-12-30
> **Owner**: lead

## Context
**Design**: Wave surface
**ADR**: ADR-0002, ADR-0005 · **Rules**: `docs/architecture/control-manifest.md`
**Requirement**: TR-riding-001, TR-sea-001, TR-sea-002, TR-sea-003

## Acceptance Criteria
- [x] No NaN, no fold outside the throw; `heightAt` within 3 cm for 99 of 100 places (1 cm at first; ADR-0002 says why); the torus joins without a step **Proof**: `tests/unit/sea/surface.test.ts`, `shape.test.ts`, `tests/unit/gfx/mesh.test.ts`

## Files
- `src/sea/`
- `tests/unit/sea/`

## Test Evidence
Tests: unit tests under the paths above, and `tests/unit/gfx/mesh.test.ts`, which runs the shader's own text beside the board's sums.

## Completion Notes
Built and in the game.
