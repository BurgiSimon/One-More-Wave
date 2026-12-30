# Story 001: One surface for board and picture

> **Epic**: Water and lens
> **Status**: In Review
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
- [ ] No NaN, no fold outside the throw; `heightAt` within 1 cm; the torus joins without a step

## Files
- `src/sea/`
- `tests/unit/sea/`

## Test Evidence
Tests: `production/qa/evidence/water-*.png`, unit tests under the paths above.

## Completion Notes
_Filled in by the owner._
