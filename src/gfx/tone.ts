// The colour of sand and what low light makes of it, for the beach as it is seen
// from the sea (paint.ts) and for the camp on it (src/beach/sand.ts). One source:
// the sand keeps its colour when she sits down on it.

import data from '../../data/places.json' with { type: 'json' };

const P = data.planes, num = (n: number): string => n.toFixed(4);
/** GLSL: `SAND`, linear; `low(from, to)`: how low the sun stands, 1 at `to` degrees; `plane(...)`: something gives up its share of the one colour of low light and takes back its own hue; `dusk(c)`: the same for lit sand. Whoever takes it sets `uUp`, the height of the sun in degrees. */
export const TONE = /* glsl */ `
uniform float uUp; const vec3 SAND = vec3(.871, .723, .479);
float low(float from, float to) { return smoothstep(from, to, uUp); }
vec3 plane(vec3 c, vec3 hue, float gain, float gainNight, float low) { float k = low * mix(${num(P.share[0]!)}, ${num(P.share[1]!)}, uNight); return mix(c, dot(c, vec3(.2126, .7152, .0722)) * hue, k) * mix(1., mix(gain, gainNight, uNight), low); }
vec3 dusk(vec3 c) { return plane(c, vec3(${P.sand.map(num).join(', ')}), ${num(P.gain[0]!)}, ${num(P.gainNight[0]!)}, low(${num(P.low[0]!)}, ${num(P.low[1]!)})); }
`;
