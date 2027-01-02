# Security Audit Report

**Date**: 2027-01-02
**Scope**: full
**Engine**: Web: Vite 8.3.8, TypeScript 7.0.2, three.js 0.186.1
**Audited by**: security-engineer, an AI (called by a workflow with its own brief, not by `/security-audit`)
**Files scanned**: 136 TypeScript and 2 CSS files in `src/`, 14 JSON files in `data/`, `index.html`, `vite.config.ts`, both workflows, 5 lockfiles, the live page and its script; 26 files in `tools/` and all other tracked files for secrets only
**State**: commit `86024dc1e`, the live build. I built it again in an empty folder: page and script are the same as the live ones, byte for byte.

---

## Executive Summary

| Severity | Count | Must Fix Before Release |
|----------|-------|------------------------|
| CRITICAL | 0 | Yes, all |
| HIGH | 0 | Yes, all |
| MEDIUM | 1 | Recommended |
| LOW | 2 | Optional |

**Release recommendation**: CLEAR TO SHIP

This means: no open CRITICAL and no open HIGH, and every category was run or left out for a stated reason. It does not mean the game cannot be attacked. Three smaller findings are open and new: SEC-011, SEC-012, SEC-013.

The game has little to attack. It asks only for its own files. It has no account, no score list and no shop. No text from outside becomes HTML or code. What is left is the player's own evening and prints in the browser: one kind of link can still wipe the evening, and an oversized kept entry can stop the page.

| Category | State |
|---|---|
| 1. Saves and serialization | **Assessed.** Patterns from `docs/engine-reference/web/security-patterns.md`. One LOW (SEC-011) |
| 2. Network and multiplayer | **Skipped**: `platform.multiplayer` and `platform.online` are both false in `project.yaml` (set today). I checked that this is true, see below |
| 3. Input validation | **Assessed.** Same source. One MEDIUM (SEC-012), one LOW (SEC-013) |
| 4. Data exposure | **Assessed.** The skill's own list. Nothing found |
| 5. Cheating | **Assessed.** Nothing to win by it |
| 6. Dependencies and supply chain | **Assessed.** Nothing open |

**What changed since 30 December.** The older report could say no more than NOT ASSESSED, because saves and input had no sourced list for a web game. That list now exists, with 32 pages named and read today. I wrote it and used it on the same day; nobody else has checked it. The table in the skill itself still has no column for Web.

**Not checked**
- No browser was opened. "It asks only for its own files" is read from the built files, not watched on the wire.
- Nothing was tried on a real phone.
- This is no penetration test.

---

## CRITICAL Findings

None.

## HIGH Findings

None.

---

## MEDIUM Findings

### SEC-012: A link with `?manual=1&fresh=1` still wipes the player's evening
**Category**: Input
**File**: `src/main.ts` line 50 (and line 55, where leaving the page writes)
**Description**: This is the rest of SEC-003. Since then `?fresh`, `?hour` and `?at` no longer write over the kept evening, but the line makes an exception for `?manual=1`, because one browser test needs it. The older report called SEC-003 closed. For this pair it is not.
**Attack scenario**: Somebody sends a player this link. The loop does not run, so the page stays on its first picture. The player closes the tab, and leaving writes a new evening: hour 17.15, the first place, no rides. The hour, the place and the day's rides are gone. `?manual=1&hour=3` changes the hour only. Prints on the shelf are not touched. Shown in Node with the real lines of `main.ts`. No such link is published anywhere.
**Why MEDIUM**: a stranger's link is enough, so the table's LOW ("no direct exploit exists") does not fit. The older report rated SEC-003 LOW.
**Remediation**: give the test a switch no link can set, as `GAME_AUDIO` is today: `host.keeper.off = !window.GAME_KEEPS && ['fresh', 'hour', 'at'].some((k) => params.has(k));`, the name added to `Window` in `src/hook.ts`, and `window.GAME_KEEPS = true` through `addInitScript` in the test "the next visit goes on with the same evening" (`tests/integration/boot.spec.ts`). Tried in Node: all four links with `manual` leave the evening alone. The browser test was not run.
**Effort**: Low

---

## LOW Findings

### SEC-011: A very long kept ride stops the page when it is drawn
**Category**: Save
**File**: `src/print/shelf.ts` line 11 and `src/game/keep.ts` line 14 (no limit on the length of `data`); the work is done in `src/print/shapes.ts` lines 40 to 51
**Description**: Both checks look at the form of a ride, not at its size. The longest ride the game can write has 22,400 letters. A kept one may have millions. `evening()` limits `n`, but nobody compares `n` with the text.
**Attack scenario**: Something writes a huge ride into `omw.shelf` or `omw.day`: another page of the same `github.io` address, an extension, or a hand edit. The shelf then stops the page each time it is opened, and the day cannot be taken off it, because that is done on the shelf. The game itself still starts. Measured in Node here:

| Points in one ride | Letters | Time to draw | |
|---|---|---|---|
| 20,000 | 0.19 million | 2 s | |
| 100,000 | 0.93 million | 8 s | 2.2 GB of memory |
| 500,000 | 4.67 million | never | out of memory at 8 GB |

These are worst cases, rides that jump to and fro; an even line of 500,000 points takes 2 s. What a browser tab does was not tried.
**Why LOW**: whoever can write there can delete everything anyway, so the flaw gives nobody more power.
**Remediation**: in both checks refuse a longer text: `r.data.length <= 38232`, which is 4,096 points, the limit `keep.ts` already has for `n`. One constant in `src/print/samples.ts` serves both. It ends the crash, not every wait: a hostile day of 24 such rides still takes about 7 s here.
**Effort**: Low

### SEC-013: The page has no Content Security Policy
**Category**: Input
**File**: `index.html`; `vite.config.ts` line 15
**Description**: The live answer carries no security header except `strict-transport-security`, and nothing I read offers a way to add one on GitHub Pages. A policy can stand in the page as a `<meta>`. There is none.
**Attack scenario**: none today: no way was found to bring foreign text into the page. A policy would be a second wall if a later change opens one.
**Remediation**: for the folder build only, before the script:
`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'">`
It follows from what the built page uses: one script file, two inline style blocks, three font files, the icon and one drawing as `data:`, the prints as `blob:`. **It was not tried in a browser.** Try it there first, with a print saved and a phone's share sheet. The one-file build has its script inline and would need a hash; leave it without.
**Effort**: Low

---

## The older findings, read again on this build

| Finding | State on 86024dc1e |
|---|---|
| SEC-001 Vite advisory | Closed. 8.3.8 in all five lockfiles, and the five audits find nothing |
| SEC-002 unreadable ride | Closed. Of three rides, one unreadable, the two good ones stay |
| SEC-003 address options | **Closed in part.** The rest is SEC-012 |
| SEC-004, SEC-009 licence notices | Closed. All five stand at the end of the live page |
| SEC-005 fonts in the README | Closed |
| SEC-006 actions by tag | Withdrawn, and it stays so. GitHub advises a lockfile or full commits, and tags only from a creator you trust. All five actions are GitHub's own |
| SEC-007 publishing without browser tests | Closed. They run before the build in `pages.yml` |
| SEC-008 picture level | Closed. 2.5, 7 and -1 are refused, 6 is kept |
| SEC-010 ride with one crest point | Closed. It is drawn |

---

## Accepted Risk (proposed, nobody has signed it)

- **Any site may show the game in a frame.** GitHub Pages sends no header against it, and a `<meta>` cannot do it. A misled click wins nothing: no account, no purchase. The worst one removes a print, and that takes several clicks in the right order.
- **`window.game` in the live page**, and **kept entries neither signed nor hidden**: as in the older report. Only the page's own console reaches the first. A player who edits the second changes only their own evening.

---

## What was tried and looked at

**Kept entries (Category 1).** There are seven keys: `omw.settings`, `omw.day`, `omw.shelf`, `omw.hints`, `omw.picture`, `omw.visits`, `omw.her`. I gave them 230 broken and hostile entries in Node and ran the real reading code of this commit, and after it the code that uses the values. For three keys the check is not exported; there I ran the text of the line itself.
- The entries: broken JSON, wrong versions, wrong types, endless numbers, lists 100,000 deep, `__proto__`, HTML and path signs in names, rides of no or one point, 1,000 days, 1,000 rides.
- None stopped the code, also not on the second visit. No number was left infinite. Nothing leaked into other objects. What cannot be read is put aside as `<key>.old`.
- Four broken storages (none, null, one that refuses, one that is full) gave no error either.
- These scripts are not in the repository.

**Input (Category 3).**
- HTML: one `innerHTML`, in `drawing()` in `src/ui/kit.ts`. It gets only fixed drawings. Names and dates go through `textContent` or attributes that run no code.
- Code from text, workers, messages between windows: no hit, in the source and in the live script.
- Address: six options (`fresh`, `hour`, `at`, `seed`, `level`, `manual`). `seed`, `level` and `hour` with `abc`, `-1`, `1e999` do no harm. None becomes text on the page.
- Gamepad: numbers no pad should give (none, 5, infinite, 200 buttons) leave her lean between -1 and 1.
- File name of a saved print: only small letters, digits, dots and hyphens, also for `../../etc/passwd`.
- One oddity, no finding: a kept key name such as `constructor` is found in the lookup table of `src/input/keys.ts` (lines 27 and 31), and the menu then shows "Function Object() …". It is only text. `Object.hasOwn` would end it.

**Network (Category 2), to check that "false" is true.** In the live script: no `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `EventSource`, `import()`, worker or WebRTC. One `fetch(`: Vite's preload helper, for the page's own files. Six addresses in the page: two are the game's own on the card for shared links, three stand in the licence texts, one is a name space in the icon. Three in the script: two name spaces, and a paper cited in a shader. None is loaded by the game.

**Exposure (Category 4).** No keys, passwords or tokens in the tracked files. In the whole history, 282 commits, I searched for the shapes of known keys only: none. 106 pictures hold no camera data and no folder names. No source map is published. The source writes nothing to the console; five calls in the live script are three.js's own. Commit addresses are no-reply ones. One fact to know: GitHub logs the address of everyone who visits a Pages site. The game itself sends nothing.

**Workflows (Category 6).** Read-only by default; only the deploy job may write to Pages. Pull requests run on `pull_request`, and no text from one reaches a shell line. `npm ci` takes only what the lockfile names.

**Live answer**, one plain request for the page and one for its script: both 200, both with `strict-transport-security` and `access-control-allow-origin: *`. No `content-security-policy`, `x-frame-options`, `x-content-type-options`, `referrer-policy` or `permissions-policy`.

---

## Dependency Inventory

| Plugin / Library | Version | Licence | Ships | Known advisories |
|---|---|---|---|---|
| three | 0.186.1 | MIT | yes | none |
| @fontsource/young-serif | 5.3.1 | OFL-1.1 | yes | none |
| @fontsource/figtree | 5.3.1 | OFL-1.1 | yes | none |
| Claude Code Game Studios (`src/hook.ts`, `.claude/`) | 1.3.0 | MIT | `src/hook.ts` only | not in npm |
| vite | 8.3.8 | MIT | preload helper only | none |
| vite-plugin-singlefile | 2.3.3 | MIT | no | none |
| vitest | 5.0.5 | MIT | no | none |
| @playwright/test | 1.64.1 | Apache-2.0 | no | none |
| typescript | 7.0.2 | Apache-2.0 | no | none |
| @types/three, @types/node | 0.186.0, 22.20.8 | MIT | no | none |

`npm audit` on 2027-01-02, by lockfile: 0 in the project (110 packages), 0 in the template's scaffold (98) and its three starters: Phaser (100), PixiJS (110), three.js (106). Every package comes from registry.npmjs.org with an integrity hash. The only install script is `fsevents`, for macOS. `npm audit signatures`: 61 installed packages with a good signature.

---

## Repaired on the same day, for 2.1.1

Written by the main session after the audit, not by the auditor. The live build 2.1.0 still has all three.

| Finding | What was done | How it was checked |
|---|---|---|
| SEC-012 | As advised: `window.GAME_KEEPS`, which no link can set, takes the place of `?manual=1` in `src/main.ts` | New browser test: `fresh`, `hour` and `at` together with `manual=1` leave a kept evening as it was when the page closes. The older test of the next visit sets the switch itself. Both pass on the folder build |
| SEC-011 | As advised: `LONGEST` in `src/print/samples.ts`, 38,232 letters, asked by the shelf and by the evening | Two new unit tests, red before and green after. On the shelf only the long ride goes, the rest of its day stays; an evening with one comes back without its rides, as with any broken ride |
| SEC-013 | As advised: the policy stands in the folder build, written in by `vite.config.ts` | The 16 browser tests of the finished page pass on the folder build. A print was saved as a file, and handed to a stand-in for a phone's share sheet. The page reported nothing blocked, and it asked only its own address. `pages.yml` opens this build in a browser before it publishes. No real phone |
| The odd word in the menu | `Object.hasOwn` in `src/input/keys.ts` | One new unit test, red before |

---

## Remediation Priority Order

All three are done, see above. In the order of the audit:

1. SEC-012: no link writes over the evening. Effort: Low
2. SEC-011: a limit for the length of a kept ride. Effort: Low
3. SEC-013: a policy in the page, tried in a browser first. Effort: Low

---

## Re-Audit Trigger

The project runs at `standard`, where the Polish to Release gate reads this report and asks for no open CRITICAL or HIGH. Run `/security-audit quick` after a change to what is kept, to the address options, to the packages or to the workflows. Run `full` before any account, score list, shop or server.
