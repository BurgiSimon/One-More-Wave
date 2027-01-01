# Security Audit Report

**Date**: 2026-12-30
**Scope**: full
**Engine**: Web: Vite 8.3.4, TypeScript 7.0.2, three.js 0.186.1
**Audited by**: security-engineer (called by a workflow with its own brief, not by `/security-audit`)
**Files scanned**: 119 TypeScript files in `src/`, 12 in `data/`, both workflows, the lockfile, the built page, all tracked files for secrets and personal data
**Second reading**: 2026-12-30, by a second reviewer who tried to refute every finding. SEC-002 and SEC-003 have corrected fixes, SEC-006 is withdrawn, SEC-008 to SEC-010 are new.
**State**: commit `3bc3565` plus the uncommitted work in the tree (`src/sound`, `src/places`, `src/ui/words.ts`, `data/words.json` were still changing)

**At release** (1 January 2027, read on commit fd492ba, not on what came after it): all nine findings are closed, each read again in the code. SEC-001: Vite 8.3.8 in all five places. SEC-002, SEC-008 and SEC-010 were tried in Node: of four kept rides, two of them unreadable, the two good ones stay; picture level 2.5 is refused, 5 and 6 are kept; a ride with one crest point is drawn. SEC-003: a page opened with such an address no longer writes over the evening (`host.keeper.off` in `src/main.ts`). SEC-004 and SEC-009: five notices at the end of both builds, David Hoskins's among them. SEC-005: the README names the fonts the game has. SEC-007: `pages.yml` runs the browser tests before it publishes. The page was opened with every request logged: it asks only for its own files. `npm audit` on the lockfile found nothing. **Read once more for the final state**, only what changed since fd492ba in `src/`, `data/`, `index.html` and the lockfile: no new package, no new request, nothing new from the address, and no text that reaches the page as HTML. One thing goes into storage that did not before: the ride she is still on, in the same form as the finished ones, and it comes back through the same checks. `index.html` has the card for shared links; the address in it is the game's own, and the game does not load it. `npm audit` again found nothing. Below is the audit as written on 30 December.

---

## Executive Summary

| Severity | Count | Must Fix Before Release |
|----------|-------|------------------------|
| CRITICAL | 0 | Yes, all |
| HIGH | 1 | Yes, all |
| MEDIUM | 1 | Recommended |
| LOW | 7 | Optional, except SEC-004 with SEC-009: licence duties |

**Release recommendation**: on 30 December FIX BEFORE SHIPPING; at release nothing is open, see "At release" above

The published game has a very small attack surface. It makes no network call, takes no text from anybody, and nothing from the address, the browser's storage or a key name reaches HTML, CSS or code. No secrets and no personal data were found. What is open: the known Vite advisory (tools only, never in the page), kept entries that can stop the game or be overwritten, and licence notices missing from the published page.

**Categories**
- Category 2, network and multiplayer: skipped. `platform.multiplayer` and `platform.online` are unset in `project.yaml`; the brief for this audit states a static page without accounts or network calls, and the code agrees.
- Categories 1 and 3, saves and input: the skill's pattern table has no row for the Web engine, and `docs/engine-reference/web/` does not name the storage or HTML interfaces. The names searched were chosen by the auditor: `localStorage`, `sessionStorage`, `indexedDB`, `cookie`, `JSON.parse`, `atob`, `innerHTML`, `outerHTML`, `insertAdjacent`, `document.write`, `eval`, `new Function`, `cssText`, `setProperty`, `setAttribute`, `location`, `URLSearchParams`, `getLayoutMap`. Every hit was read and followed. By the letter of the skill these two are still **NOT ASSESSED** (no sourced pattern set for Web), so CLEAR TO SHIP stays out of reach until the table gets a Web row.

**Not checked**: no browser was opened, so "no external request" is read from the built files, not watched on the wire. The full text of the Vite advisory was not read, only its title and range from `npm audit`.

---

## HIGH Findings

### SEC-001: Vite 8.3.4 has a critical advisory, and it is pinned in five places
**Category**: Dependency
**File**: `package.json` line 31; `.claude/engines/web/scaffold/package.json` line 21; `.claude/engines/web/starters/{phaser,pixi}/package.json` line 24; `.claude/engines/web/starters/three/package.json` line 25; and the lockfile beside each
**Description**: GHSA-p4f5-76q4-ffq7, "Network-exposed development server permits remote code execution", Vite 8.3.0 to 8.3.6. The move to 8.3.8 at release is decided for the root; the four templates carry the same pin and are not part of that plan. HIGH is for the root until it is upgraded; for the templates alone it would be LOW, because nobody runs them here.
**Attack scenario**: someone runs `vite --host` in a shared network. No script, config or workflow here does that, and the dev server is never part of the page. That is why this is HIGH and not CRITICAL.
**Remediation**: 8.3.8 (published 2026-11-11, so older than the two weeks the pin rule asks for) in all five `package.json` files and lockfiles; the same number in `docs/engine-reference/web/VERSION.md`, `project.yaml`, `CLAUDE.md` and the examples in `.claude/skills/setup-engine/references/web.md` (lines 147, 150, 167). The registry's advisory service lists nothing for 8.3.8. `npm audit` offers 8.4.6; that is not needed.
**Effort**: Low

---

## MEDIUM Findings

### SEC-002: One unreadable ride in `omw.day` keeps the game from ever starting
**Category**: Save
**File**: `src/print/recorder.ts` line 48; the check that lets it through is `src/game/keep.ts` line 14
**Description**: `evening()` accepts any text as a ride's `data`. `restore()` hands it to `atob()`, which throws on text that is not base64. The throw is inside `begin()`, so nothing starts, and the entry is not put aside because `load()` had already accepted it. The shelf checks the same field properly (`src/print/shelf.ts`, `ride`).
**Attack scenario**: every page under `burgisimon.github.io` shares one storage. Another page there, an extension, or a hand edit writes a bad ride; from then on each visit stays on "The sea is filling up." until the player clears the site's data. Shown in Node: `InvalidCharacterError` on the first and on every later visit, the entry still in place. A ride that is good base64 but about 2 MB long throws too: `Math.max(...a)` gets too many arguments. `design/ux/interaction-patterns.md` promises "never a crash" for a broken entry.
**Remediation**: in `restore()` put the whole body of the loop into the `try`, not only `unpack`: `for (const line of rides) try { const list = unpack(line.data); if (list.length < 2) continue; ... this.kept.push(...); } catch { /* cannot be read: the others stay */ }`. Tried: of four rides, two of them unreadable in these two ways, the two good ones stay.
**Effort**: Low

---

## LOW Findings

### SEC-003: The address options for checks overwrite the player's evening
**Category**: Input
**File**: `src/main.ts` lines 46 to 49; `src/game/keep.ts` line 26
**Description**: `?fresh`, `?hour` and `?at` work on the published page, and leaving the page always writes `omw.day`. `?hour` is not checked either.
**Attack scenario**: somebody follows a link with `?fresh=1` and closes the tab: hour, place and the day's rides are gone. With `?hour=99` or `?hour=abc` the next visit refuses the entry, and the rides are gone as well. Shown in Node. No such link is published anywhere, and the prints on the shelf are not touched: LOW.
**Remediation**: `off = false` in `Keeper`, `if (!this.off) save(...)` in `now()`, and in `main.ts` directly after the host is made `host.keeper.off = !manual && ['fresh', 'hour', 'at'].some((k) => params.has(k));`. The first version of this fix also named `manual`, `seed` and `level`. It must not: `tests/integration/boot.spec.ts`, "the next visit goes on with the same evening", opens the page with `?manual=1&fresh=1&seed=7` and expects the evening to be kept, and whoever plays with `?level=3` would never have an evening kept. Both shown in Node, and both right with this version.
**Effort**: Low

### SEC-004: The published page carries no licence notices
**Category**: Dependency (licences). Do this before release although it is no attack.
**File**: `vite.config.ts` line 15
**Description**: the build drops three.js's `@license` comments: zero copyright lines in `dist-single/index.html`. MIT asks for the notice and the permission text in every copy. The OFL asks for copyright and licence with every copy of Young Serif and Figtree; the font files hold the copyright line and a link in their name table, but packed inside the font, and the licence text is nowhere in the repository. `src/hook.ts` is the studio template's file unchanged (MIT, `.claude/LICENSE`) and ships too.
**Attack scenario**: none; every published copy breaks the terms it is allowed under.
**Remediation** (add the notice of SEC-009 to the same comment): a small plugin that adds the four licence texts as a comment at the end of the page, for both builds:
`const licences = { name: 'licences', transformIndexHtml: (html: string) => html + '<!--\n' + ['node_modules/three', 'node_modules/@fontsource/young-serif', 'node_modules/@fontsource/figtree', '.claude'].map((p) => readFileSync(p + '/LICENSE', 'utf8')).join('\n\n').replace(/-{3,}/g, '') + '\n-->\n' };`
Put it in `plugins` for both modes. Tried in a scratch build: all four notices present in both builds, 2.5 KB more after compression. Vite's own `build.license` lists three.js but not the fonts.
**Effort**: Low

### SEC-005: The README credits fonts the game no longer has
**Category**: Dependency (licences)
**File**: `README.md` line 55
**Description**: it names Kalnia, Jost and Chonburi with licence texts in `src/fonts`. The game uses Young Serif and Figtree, and `src/fonts` does not exist; `CLAUDE.md` line 12 says the same. The three pictures (lines 7 and 11), `DESIGN.md`, `npm run feel` and `tools/sea.mjs` (line 49) are gone too, and line 47 says the build writes one file. The README is still the old game's; a new one is planned for the release.
**Attack scenario**: none; whoever checks the licences finds the wrong fonts and dead links.
**Remediation**: "The typefaces are Young Serif and Figtree, both under the SIL Open Font License; the licence texts are at the end of the page's source." Replace the pictures and the links in the same edit.
**Effort**: Low

### SEC-007: A push to `main` is published even when the browser tests fail
**Category**: Dependency (release path)
**File**: `.github/workflows/pages.yml` line 29
**Description**: "Publish" runs the unit tests and the reef rides, not the browser tests, and does not wait for "Tests". It also publishes the folder build, while the browser tests open the single file.
**Attack scenario**: none from outside; a push straight to `main` that breaks only in a browser goes live while "Tests" turns red. A pull request shows it before the merge.
**Remediation**: before the build step: `- run: npx playwright install chromium-headless-shell && npm run test:e2e`.
**Effort**: Low

### SEC-008: A picture level that is not a whole number stops the game, and levels 5 and 6 are forgotten
**Category**: Save
**File**: `src/main.ts` line 41
**Description**: the check for `omw.picture` is `v >= 0 && v < 5`. It accepts 2.5, and `LEVELS[2.5]` is undefined: `fit()` throws inside `begin()`, on every visit, as in SEC-002. It refuses 5 and 6, which the governor does save on the slowest devices (there are seven levels), so these start at the finest picture on every visit.
**Attack scenario**: for 2.5 a foreign write, as in SEC-002. For 5 and 6 none: a device that needs 80 to 140 ms for the full picture repeats 12 to 15 seconds under 40 pictures a second on each visit (worked out in Node with the real governor).
**Remediation**: `Number.isInteger(v) && v >= 0 && v < LEVELS.length`, with `LEVELS` from `./gfx/governor.ts`.
**Effort**: Low

### SEC-009: One shader function is David Hoskins's, without his notice
**Category**: Dependency (licences)
**File**: `src/places/paint.ts` line 34 (`hash3`), and a shorter form in `src/gfx/chunks.ts` line 15 and `src/sea/boil.ts` line 7
**Description**: `hash3` is `hash33` of "Hash without Sine" (https://www.shadertoy.com/view/4djSRW, Copyright (c) 2014 David Hoskins, MIT), line for line and with the same constants. It ships inside the page.
**Attack scenario**: none; the notice MIT asks for is missing, and the project says its shaders are its own.
**Remediation**: name the source in a comment above the function and add "Hash without Sine, Copyright (c) 2014 David Hoskins, MIT" to the notices of SEC-004.
**Effort**: Low

### SEC-010: A ride that never gets past its first point cannot be painted
**Category**: Save
**File**: `src/print/shapes.ts` line 61
**Description**: `lipAt` needs two points of the wave's crest. A ride whose first sample is its furthest one (40 m, 0 m, 40 m) has one, and `q.lip` throws. `soundDay()` and `evening()` both let such a ride through.
**Attack scenario**: a foreign write, or a ride that ends within 5 cm of where it began, which will hardly ever happen. The sheet on the shelf stays empty; when the day ends with such a ride, the throw is inside the picture loop and the game stands still until the page is loaded again.
**Remediation**: `const p = crest[k - 1]!, q = crest[k] ?? p;`
**Effort**: Low

---

## Withdrawn

- **SEC-006, actions pinned to tags.** True, but not worth a change: all five actions belong to GitHub, which also hosts the repository, runs the job and serves the page, so a pinned commit removes no party from the trust. Without a Dependabot file pinned commits would only grow old, and GitHub has switched off old versions of the artifact actions before.

---

## Accepted Risk (proposed, for the team to confirm)

- **`window.game` in the published page.** It reads the state of the game and presses its keys. Only the page's own console can reach it, there is no score or purchase to forge, and the tests of the finished page need it.
- **Kept entries are neither signed nor hidden.** There is no progression to protect: a player who edits them changes only their own evening.

## Looked at and found sound

- **HTML**: the only `innerHTML` is in `drawing()` (`src/ui/kit.ts`); all four callers pass fixed drawings. Everything else goes through `textContent`, `append` or `setAttribute`. A place name made of HTML in `omw.shelf` comes out as text.
- **File names**: `fileName()` keeps only letters, digits and hyphens of the place, and `soundDay()` accepts only a date of the form 2026-12-30.
- **Address options**: numbers, a name looked up in a list, or a flag. None becomes text on the page.
- **Settings and shelf**: values are checked one by one; broken entries are put aside (but see SEC-008 and SEC-010).
- **Requests**: the page loads nothing from other hosts. The addresses in the built files are SVG and XHTML names and one paper cited in a shader. The one `fetch(` is Vite's preload helper, for the page's own files.
- **Privacy**: kept in the browser only: settings, picture level, evening, prints with their dates, number of visits, her looks, hints already told. The saved picture is made by a canvas; its file name holds the date.
- **Workflows**: read-only by default; only the deploy job may write to Pages. Pull requests run on `pull_request`, so one from a fork gets a read-only token, no secrets, and a cache `main` does not read. No text from a pull request reaches a shell.
- **Repository**: no keys, no private addresses, no home folders; commit addresses are GitHub's no-reply ones; the evidence pictures hold no camera data; session logs and session state are ignored by git.
- **Lockfile**: every package from registry.npmjs.org with an integrity hash; the only install script belongs to `fsevents` (macOS).

One question for the owner, not a finding: the game itself has no licence file at the root, so by default nobody else may reuse it.

---

## Dependency Inventory

| Plugin / Library | Version | Licence | Ships | Known advisories |
|---|---|---|---|---|
| three | 0.186.1 | MIT | yes | none |
| @fontsource/young-serif | 5.3.1 | OFL-1.1 | yes | none |
| @fontsource/figtree | 5.3.1 | OFL-1.1 | yes | none |
| Claude Code Game Studios (`src/hook.ts`, `.claude/`) | 1.3.0 | MIT | `src/hook.ts` only | not in npm |
| vite | 8.3.4 | MIT | preload helper only | GHSA-p4f5-76q4-ffq7, critical |
| vite-plugin-singlefile | 2.3.3 | MIT | no | none |
| vitest | 5.0.5 | MIT | no | none |
| @playwright/test | 1.64.1 | Apache-2.0 | no | none |
| typescript | 7.0.2 | Apache-2.0 | no | none |
| @types/three, @types/node | 0.186.0, 22.20.8 | MIT | no | none |

`npm audit` on 2026-12-30: 1 critical (vite), 0 others in 103 packages; 0 among those that ship.

---

## Remediation Priority Order

1. SEC-001: Vite 8.3.8 in all five places. Effort: Low
2. SEC-004 and SEC-009: licence notices into the page. Effort: Low
3. SEC-002, SEC-008, SEC-010: no kept entry stops the game. Effort: Low
4. SEC-003: a look with an address option leaves the kept evening alone. Effort: Low
5. SEC-005: right credits in the README. Effort: Low
6. SEC-007: browser tests before publishing. Effort: Low

---

## Re-Audit Trigger

Run `/security-audit quick` after SEC-001 is fixed: the project runs at `standard`, where the Polish to Release gate asks for no open HIGH. Look again at `src/sound`, `src/places` and the words once those teams are done.
