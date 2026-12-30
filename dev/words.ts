// The words over the sea by themselves. Address options, with those of stage.ts:
//   show=title|play     the name on the horizon, or a ride with hints, names and captions
//   ahead=16            how much further from the curl she starts, metres; leave=1  the title ends after so many seconds
//   hint=<id>, caption=<words>, place=1   says this now, whatever happens (place: the first island, seen with eye=...)
//   words=large, lens=calm, captions=1, touch=1, device=keys|mouse|touch|pad
import data from '../data/words.json' with { type: 'json' };
import { num, stage } from './stage.ts';
import { params } from '../src/hook.ts';
import type { HandId, HintId } from '../src/ui/hints.ts';
import { Name } from '../src/ui/name.ts';
import { Shade } from '../src/ui/shade.ts';
import { Words } from '../src/ui/words.ts';

const HANDS: Record<string, Record<HandId, string>> = {
  keys: { lean: 'Left and right arrows, or A and D', low: 'Hold Space, then let go', tube: 'Hold Space', menu: 'Escape' }, mouse: { lean: 'Move the mouse left or right', low: 'Hold the button, then let go', tube: 'Hold the button', menu: 'The top right corner' },
  touch: { lean: 'Drag a thumb left or right', low: 'Hold a second thumb, or pull down, then let go', tube: 'Hold a second thumb, or pull down', menu: 'Touch the top right corner' }, pad: { lean: 'Left stick', low: 'Hold A, then let go', tube: 'Hold A', menu: 'Start' },
};
const s = stage(), { game, picture } = s, { settings, flow, lens, board } = game, hands = HANDS[params.get('device') ?? (params.has('touch') ? 'touch' : 'keys')]!, fit = (): void => { lens.aspect = innerWidth / innerHeight; }; fit(); addEventListener('resize', fit);
if (params.get('words') === 'large') settings.now.words = 'large'; if (params.get('lens') === 'calm') settings.now.lens = 'calm'; if (params.has('captions') || params.has('caption')) settings.now.captions = true;
if (params.has('ahead')) board.place(board.x + board.side * num('ahead', 14), board.line, -4, 11, 0.3, board.side); if (params.has('bearing')) game.clock.bearing = num('bearing', 1.33);
if (params.get('show') === 'play') { flow.go('play'); lens.mode = 'play'; } else { flow.stage = 'title'; lens.mode = 'title'; } lens.jump();
const name = new Name(picture.shared), shade = new Shade(picture.view.renderer, picture.shared, () => (picture.view as unknown as { target: { texture: import('three').Texture } | null }).target?.texture ?? null);
const words = new Words(document.body, { settings, handLine: (id) => hands[id], bright: shade.bright, ...(params.has('touch') ? { touch: () => true } : {}) }), force = words as unknown as { hints: { step(): unknown }; names: { step(...a: unknown[]): unknown }; captions: { step(): string } };
const hint = params.get('hint') as HintId | null; if (hint) { const h = data.hints[hint] as { words: string; hand?: HandId }; force.hints.step = () => ({ id: hint, words: h.words.replace('{where}', 'to your left'), hand: h.hand ?? null }); } else if (params.has('place') || params.has('caption')) force.hints.step = () => null;
const caption = params.get('caption'); if (caption) force.captions.step = () => caption;
if (params.has('leave')) game.parts.push({ update(m) { if (m.flow.stage === 'title' && m.t > num('leave', 1)) { m.flow.go('play'); m.lens.mode = 'play'; } } });
picture.world.add(name.group); game.parts.push(shade, name, words);
void name.ready.then(() => { s.start(); Object.assign(window, { ready: true, stage: s, lettering: name, words, shade }); });
