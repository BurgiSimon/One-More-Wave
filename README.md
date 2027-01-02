# One More Wave

A calm surfing game for the browser. The sun only moves while a breaking wave carries you: sit on the water and the gold stays, ride and the evening goes on. There is nothing to win and nothing to lose. The day ends when you ride up onto a beach where a fire is burning.

**[Play it here](https://burgisimon.github.io/One-More-Wave/)**

![The title: the name stands on the horizon with the sun inside its O, a surfer trims along a wave below it](docs/title.jpg)

| Under the lip | Coming ashore |
|---|---|
| ![Inside the tube, looking out at the light](docs/tube.jpg) | ![Riding up to a beach with huts, palms and a fire](docs/fire.jpg) |

## How to ride

Two things to do: lean, and get low.

| | Keyboard | Mouse | Touch | Gamepad |
|---|---|---|---|---|
| Lean | ← → or A D | move left, right | drag a thumb left, right | left stick |
| Low | Space | hold a button | second thumb, or pull down | A or a trigger |
| Flip in the air | ↑ ↓ | | | stick up, down |
| Menu | Esc | top right corner | top right corner | Start |

Lean toward the wave to climb, away from it to drop. Everything else is one rule: **get low while the water presses you down, let go, and you are thrown forward.**

- **Speed:** low at the bottom of the wave, let go as you climb.
- **Tube:** low and still under the lip, and the wave closes over you.
- **Air:** climb fast and straight at the lip. Lean to spin, low to grab the board.
- **Out at sea** the same rule makes speed: low, let go, low, like pushing a skateboard. Every swell is a hill: ride down its front, let go near its top and you hop off its back.
- **Giants:** waves come in sets of different heights, faces of 3 to 15 metres. On five reefs the tallest line of a set stands up to more than 20. No hint and no help leads you onto one; you see the hill coming and choose.

Falls last three seconds and cost nothing. Reefs, islands and beaches always stand in the same place, and their waves always break the same way, so the sea can be learnt. Smoke by day and lamps at night show where to go. Each day with a ride in it that you end on the sand leaves a print on the shelf, drawn from your rides; the last 24 stay.

The menu can hold the light where you like it, let the sea surf by itself ("Just watch"), and has boards, captions, a calm lens, larger words and free choice of keys. The game remembers your evening in the browser and sends nothing anywhere.

It needs a browser with WebGL 2. Sound starts with your first press.

In tubes, falls and landings, and close beside white water, bright foam rushes past the eye. The game softens what flickers, but a small part of the picture can still flash once or twice too often for a moment, and nobody who is sensitive to flashing light has tried it. If you are, take care.

## Working on it

```bash
npm install
```

```bash
npm run dev
```

| | |
|---|---|
| `npm run build` | the published page, in `dist/` |
| `npm run build:single` | one file with everything in it, `dist-single/index.html`; opens straight from disk |
| `npm run test:unit` | the rules of sea, board, light, sound and screens |
| `npm run test:e2e` | the finished page in a real browser |
| `npm run ride` | rides every reef without a screen and prints how each wave went |
| `node tools/play.mjs` | plays the real page step by step from the command line, while `npm run dev` is running |
| `node tools/portraits.mjs` | takes the three pictures of this page anew, from the same running page |
| `node tools/evidence.mjs` | takes one picture of every promise of the release, for `production/qa/evidence/` |

There are no picture, model or sound files: sea, islands, surfer, sounds and music are made by the code when the page opens. Only the picture on the card of a shared link lies beside the published page, and the game never loads it. The numbers that shape the game are in [data](data).

| Read | For |
|---|---|
| [design/gdd/game-concept.md](design/gdd/game-concept.md) | the idea and its five pillars |
| [design/gdd](design/gdd) | the rules of sea, riding, light, beach |
| [design/art](design/art), [design/ux](design/ux) | how it looks, and what it says |
| [docs/architecture](docs/architecture) | how the code is built, and why |
| [production/decision-log.md](production/decision-log.md) | every larger choice, with what was not chosen |

This is the second version, written again from an empty folder with [Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios): its agents, rules and templates are in [.claude](.claude). Every push to `main` is tested and published ([workflow](.github/workflows/pages.yml)).

## Made with

[three.js](https://threejs.org) (MIT), [Young Serif](https://github.com/noirblancrouge/YoungSerif) and [Figtree](https://github.com/erikdkennedy/figtree) (SIL Open Font License). The full licence texts are at the end of the published page's source.
