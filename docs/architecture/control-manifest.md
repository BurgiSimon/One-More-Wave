# Control manifest

> Manifest Version: 2026-12-30 · One page of rules for everyone who writes code. Why: the ADRs.

**Always**
- One moment in, nothing kept from it but numbers. Write only to `heard`, `splashes`, `mark`, `seat`, `lens.held`, `flow`, `settings`. (ADR-0006)
- Numbers that shape feel or look live in `data/*.json` or in one block at the top of the file, named after their design document.
- World places through `shortest()` and the origin. Patterns fixed to the world repeat in 64 m or a whole fraction. (ADR-0003)
- Materials from `Shared.material`; colours from the art bible, converted by `Color`. (ADR-0004)
- Doc comment on everything public. Plain words: say what it is for.
- Seeded randomness (`makeRng`, `hash2`). Same input, same picture.
- Respect `settings.now.lens === 'calm'`.
- `npx tsc --noEmit` and `npx vitest run` are clean before a story is done; a picture or a rendered sound proves it.

**Never**
- Import another feature folder. (ADR-0006)
- Touch the hour, the sea or the board from a part. (ADR-0004)
- Load a file at run time, except the two fonts that are bundled. (ADR-0001)
- `Math.random()` or `Date.now()` in the simulation; enums, parameter properties, namespaces (types must be erasable).
- Allocate in every step in a hot path. Unlimited pools.
- Backticks inside GLSL comments: they end the template string.
- White that is not broken water, vermilion that is not her or the setting sun. (Art bible)
- Scores, totals, names of moves, badges. (Pillar 4)
