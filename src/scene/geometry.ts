// The Wallyt landscape's drawing: a sky over snowy mountains, a lake with a sailboat and a dock, and
// the near shore, where friends sit round a campfire under string lights by their tent, a cabin's
// windows glow, and the road runs along the front. The first-run screens draw it
// (Scenery.tsx), and so does Wallyt's page on leemansoftware.com, from the file this is a copy of
// (leemansoftware.com: src/scenery.ts). Change one, change the other.
//
// Pure numbers and SVG path strings, with no app imports, so it runs anywhere (and vitest can load
// it). Everything is in one drawing space, W by H: a thing at (x, y) sits at x/W and y/H of the
// land, whatever size the land is drawn at. Each colour is a role, so the dark theme paints the land
// as a dusk and the light theme as a day.

export const W = 1600;
export const H = 480;

const r = (n: number) => Math.round(n * 10) / 10;

// A repeatable scatter, so the drawing is the same on every build and every phone.
const scatter = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** A skyline as a filled path down to the bottom of the land. */
const fill = (points: [number, number][]) => `M${points.map(([x, y]) => `${r(x)} ${r(y)}`).join(' L')} L${W} ${H} L0 ${H} Z`;
const sample = (y: (x: number) => number, step = 10) =>
  Array.from({ length: W / step + 1 }, (_, i) => [i * step, y(i * step)] as [number, number]);

// Far mountains: low on the left, where words stand over them, and tall on the right.
export const peaks: [number, number][] = [
  [0, 292], [70, 262], [130, 276], [220, 226], [290, 252], [370, 206], [440, 238], [520, 214],
  [600, 254], [690, 222], [780, 150], [850, 196], [940, 118], [1010, 176], [1080, 138],
  [1160, 204], [1240, 166], [1330, 92], [1410, 160], [1480, 132], [1560, 186], [1600, 176],
];

/** Snow on each high peak, down both slopes, with a ragged lower edge. */
const snowOn = (list: [number, number][]) =>
  list
    .map(([x, y], i) => {
      const a = list[i - 1];
      const b = list[i + 1];
      if (!a || !b || y > 170 || y >= a[1] || y >= b[1]) return '';
      const d = Math.min(30, (a[1] - y) * 0.45, (b[1] - y) * 0.45);
      const lx = x + ((a[0] - x) * d) / (a[1] - y);
      const rx = x + ((b[0] - x) * d) / (b[1] - y);
      const edge = [0.25, 0.5, 0.75].map((t, k) => `${r(rx - (rx - lx) * t)} ${r(y + d + (k % 2 ? -7 : 4))}`);
      return `M${x} ${y} L${r(rx)} ${r(y + d)} L${edge.join(' L')} L${r(lx)} ${r(y + d)} Z`;
    })
    .join(' ');

/** The rolling hills' crest. */
export const hill = (x: number) => 334 - 46 * (x / W) + 15 * Math.sin(x / 150 + 0.5) + 7 * Math.sin(x / 53);

const shore = (x: number) => 452 - 92 * smooth((x - 680) / 620) + 3.5 * Math.sin(x / 70);

/**
 * Where the tent's pitched, the shore is dug in and built up level, as a campsite's is, so the tent
 * stands upright with its whole foot on the ground. Either side, the level blends back into the
 * slope: soon on the fire's side, so those sitting there stay on the slope, and over a longer way
 * uphill, where the cut is deeper.
 */
const pitch = { x: 1040, half: 42, down: 36, up: 70 };
const level = shore(pitch.x);

/** The near shore: low by the lake, rising to the cabin's rise on the right. */
export const ground = (x: number) => {
  const off = Math.abs(x - pitch.x) - pitch.half;
  const flat = 1 - smooth(off / (x < pitch.x ? pitch.down : pitch.up));
  return shore(x) + (level - shore(x)) * flat;
};

const pineAt = (x: number, h: number, y: number) => {
  const w = h * 0.36;
  const tiers = [0, 0.3, 0.56].map((t) => {
    const ty = y - h + h * t;
    const tw = w * (0.55 + t * 0.9);
    return `M${r(x)} ${r(ty)} L${r(x + tw)} ${r(ty + h * 0.42)} L${r(x - tw)} ${r(ty + h * 0.42)} Z`;
  });
  return `${tiers.join(' ')} M${r(x - 3)} ${r(y - h * 0.05)} L${r(x + 3)} ${r(y - h * 0.05)} L${r(x + 3)} ${r(y)} L${r(x - 3)} ${r(y)} Z`;
};

const rand = scatter(7);
const ridgePines = Array.from({ length: 46 }, (_, i) => {
  const x = 660 + i * 20 + rand() * 12;
  const h = 12 + rand() * 16;
  const w = h * 0.42;
  const y = hill(x) + 3;
  return `M${r(x)} ${r(y - h)} L${r(x + w)} ${r(y)} L${r(x - w)} ${r(y)} Z`;
}).join(' ');

// The campfire and who's round it: the friends face it, and the string lights run over it from a
// post to the tent.
export const fire = { x: 920, y: r(ground(920)) };
export const tent = { x: pitch.x, y: r(level + 2), w: 80, h: 48 };
const post = { x: 852, top: r(ground(852) - 70) };
const lightsFrom: [number, number] = [post.x, post.top];
const lightsTo: [number, number] = [tent.x, tent.y - tent.h];
const lightsSag: [number, number] = [(post.x + tent.x) / 2, Math.max(post.top, tent.y - tent.h) + 34];
const onLights = (t: number): [number, number] => {
  const q = (k: 0 | 1) => (1 - t) ** 2 * lightsFrom[k] + 2 * (1 - t) * t * lightsSag[k] + t ** 2 * lightsTo[k];
  return [r(q(0)), r(q(1))];
};

/** A friend sitting by the fire, facing it: head and shoulders. `face` is 1 when the fire is to their right. */
export const sitter = (x: number, face: 1 | -1) => {
  const y = ground(x) + 1;
  const lean = 3 * face;
  return {
    x,
    body: `M${x - 9} ${r(y)} C${x - 10} ${r(y - 18)} ${x - 6 + lean} ${r(y - 24)} ${x + lean} ${r(y - 24)} C${x + 6 + lean} ${r(y - 24)} ${x + 10} ${r(y - 18)} ${x + 9} ${r(y)} Z`,
    head: { cx: r(x + lean * 1.4), cy: r(y - 31), r: 6.5 },
  };
};

/** In the order they join the evening (the app adds them a step at a time). */
export const friends = [sitter(872, 1), sitter(962, -1), sitter(985, -1)];

/** The pines about the cabin: where each stands, how tall it is, and its drawing. */
export const pines = [
  { x: 1290, h: 112 },
  { x: 1316, h: 78 },
  { x: 1474, h: 138 },
  { x: 1520, h: 96 },
  { x: 1572, h: 150 },
  { x: 1196, h: 70 },
  { x: 1128, h: 54 },
].map(({ x, h }) => {
  const y = ground(x) + 2;
  return { x, h, y, d: pineAt(x, h, y) };
});

// The cabin on its rise, with pines about it.
const cx = 1352;
const cw = 92;
const cy = 363;
export const cabin = {
  x: cx,
  w: cw,
  y: cy,
  walls: `M${cx} ${cy} L${cx} ${cy - 46} L${cx + cw} ${cy - 46} L${cx + cw} ${cy} Z`,
  roof: `M${cx - 12} ${cy - 42} L${cx + cw / 2} ${cy - 84} L${cx + cw + 12} ${cy - 42} Z`,
  /** The roof's two top edges, caught by the moon (or the sun) to lift it off the trees behind. */
  ridge: `M${cx - 12} ${cy - 42} L${cx + cw / 2} ${cy - 84} L${cx + cw + 12} ${cy - 42}`,
  chimney: `M${cx + 64} ${cy - 64} L${cx + 64} ${cy - 92} L${cx + 76} ${cy - 92} L${cx + 76} ${cy - 55} Z`,
  windows: [
    { x: cx + 12, y: cy - 36, w: 18, h: 16 },
    { x: cx + 62, y: cy - 36, w: 18, h: 16 },
  ],
  door: { x: cx + 38, y: cy - 30, w: 16, h: 30 },
  smoke: { x: cx + 70, y: cy - 96 },
};

const reedXs = [70, 84, 92, 236, 248, 470, 482, 494];

const wet = scatter(71);
/**
 * Light lying on the lake: short level strokes, longer and further apart toward the near shore,
 * as still water shows the sky. Drawn clipped to the lake.
 */
const waterLines = Array.from({ length: 40 }, () => {
  const near = Math.pow(wet(), 0.75);
  const y = 371 + near * 76;
  const w = 10 + near * 46 * (0.4 + wet());
  return `M${r(wet() * 760)} ${r(y)} h${r(w)}`;
}).join(' ');

/** A column of broken light across the lake, and the lantern's own, as reflections. */
const glade = (x: number, top: number, bottom: number, spread: number, seed: number) => {
  const rand = scatter(seed);
  const rows = [];
  for (let y = top; y < bottom; y += 4 + rand() * 3) {
    const near = (y - top) / (bottom - top);
    const w = spread * (0.3 + near * 0.7) * (0.4 + rand() * 0.6);
    rows.push(`M${r(x - w / 2 + (rand() - 0.5) * spread * 0.3)} ${r(y)} h${r(w)}`);
  }
  return rows.join(' ');
};

/** Every path, layer by layer, far to near. */
export const paths = {
  far: fill(peaks),
  snow: snowOn(peaks),
  mid: fill(sample(hill)),
  ridgePines,
  // Its far shore bends down into the near one, under the ground, so it never ends in an edge.
  lake: `M0 366 L560 366 C650 366 718 380 768 410 C796 427 812 446 818 ${H} L0 ${H} Z`,
  near: fill(sample(ground, 8)),
  /** Everything above the near shore, which the lake runs on under: with the lake, the water in sight. */
  aboveNear: `M${sample(ground, 8).map(([x, y]) => `${r(x)} ${r(y)}`).join(' L')} L${W} 0 L0 0 Z`,
  reeds: reedXs
    .map((x, i) => {
      const y = ground(x) + 2;
      const h = 14 + (i % 3) * 6;
      return `M${x} ${r(y)} Q${x + 2} ${r(y - h / 2)} ${x + (i % 2 ? 4 : -3)} ${r(y - h)}`;
    })
    .join(' '),
  dock: 'M584 454 L612 418 L630 418 L626 454 Z',
  dockPlanks: [424, 430, 437, 445].map((y) => `M${r(584 + ((454 - y) / 36) * 28)} ${y} L${r(626 + ((454 - y) / 36) * 4)} ${y}`).join(' '),
  dockPosts: 'M612 418 L612 406 M630 418 L630 406',
  /** The far shore's waterline, where the lake catches the light. */
  waterline: 'M0 366.6 L560 366.6 C650 366.6 718 380.6 768 410.6',
  waterLines,
  /** Two sets of the same reflections, shown in turn so they twinkle. */
  glades: [glade(330, 370, 448, 70, 5), glade(330, 371, 448, 70, 9)],
  lanternGlades: [glade(630, 410, 446, 16, 13), glade(630, 411, 446, 16, 17)],
  pines: pines.map((p) => p.d).join(' '),
  tent: `M${tent.x - tent.w / 2} ${tent.y} L${tent.x} ${r(tent.y - tent.h)} L${tent.x + tent.w / 2} ${tent.y} Z`,
  tentDoor: `M${tent.x - 12} ${tent.y} L${tent.x} ${r(tent.y - 30)} L${tent.x + 12} ${tent.y} Z`,
  post: `M${post.x} ${r(ground(post.x) + 2)} L${post.x} ${post.top}`,
  lights: `M${lightsFrom.map(r).join(' ')} Q${lightsSag.map(r).join(' ')} ${lightsTo.map(r).join(' ')}`,
  logs: `M${fire.x - 14} ${r(fire.y + 1)} L${fire.x + 14} ${r(fire.y - 4)} M${fire.x - 14} ${r(fire.y - 4)} L${fire.x + 14} ${r(fire.y + 1)}`,
};

/** The string lights' bulbs, along the wire. */
export const bulbs = Array.from({ length: 9 }, (_, i) => onLights((i + 0.5) / 9));

/** Where the lake's light catches, as lines that come and go. */
export const ripples = [
  { x: 120, y: 384, w: 70, wait: 0 },
  { x: 330, y: 398, w: 90, wait: -2.2 },
  { x: 200, y: 418, w: 120, wait: -4.1 },
  { x: 460, y: 392, w: 60, wait: -1.3 },
  { x: 410, y: 432, w: 100, wait: -3.4 },
];
export const boat = { x: 64, y: 372 };
export const lantern = { x: 630, y: 404 };

const fly = scatter(31);
/** Fireflies over the near shore. The second half stay home on a small screen. */
export const fireflies = Array.from({ length: 14 }, (_, i) => ({
  x: r(700 + fly() * 860),
  y: r(300 + fly() * 140),
  wait: r(-(fly() * 12)),
  long: r(7 + fly() * 7),
  far: i >= 7,
}));

const sky = scatter(53);
/**
 * Stars, as shares of the sky (x and y in percent), thinner toward the horizon. The first are along
 * the top; the rest stay on the right, clear of words on the left, and `wide` marks those a narrow
 * screen leaves out, where words run the full width.
 */
export const stars = Array.from({ length: 52 }, (_, i) => {
  const high = i < 18;
  const x = high ? sky() * 100 : 58 + sky() * 42;
  const y = high ? sky() * 7 : 7 + Math.pow(sky(), 1.4) * 50;
  const s = sky() < 0.15 ? 3 : sky() < 0.5 ? 2 : 1.5;
  return { x: r(x), y: r(y), s, o: r(0.35 + sky() * 0.5), wide: !high && x < 91 };
});

/** The colours of each part of the land, as a dusk (the site's, and the app's dark theme) and a day. */
export const palettes = {
  dusk: {
    skyTop: '#05100f',
    skyMid: '#071c1b',
    skyLow: '#0e302d',
    skyHorizon: '#173a33',
    sun: 'rgba(246, 196, 83, 0.32)',
    sunSoft: 'rgba(240, 128, 96, 0.16)',
    farTop: '#1d4a45',
    far: '#0e2f2c',
    snow: '#9fc2b9',
    snowOpacity: 0.55,
    mid: '#0a2523',
    lakeTop: '#3f7a80',
    lakeMid: '#1b4a55',
    lakeLow: '#0a1d26',
    shine: '#bfe7ea',
    near: '#06191a',
    dock: '#0b2422',
    plank: '#123430',
    pine: '#041312',
    silhouette: '#041312',
    tent: '#0f2e2b',
    roof: '#1c403c',
    roofEdge: '#6f9d94',
    walls: '#33291f',
    door: '#123430',
    road: '#030d0c',
    roadEdge: '#123430',
    cloud: '#cfe3de',
    cloudOpacity: 0.1,
    bird: '#cfe3de',
    windowsLit: true,
    stars: true,
  },
  day: {
    skyTop: '#9fd8e0',
    skyMid: '#c4e9e6',
    skyLow: '#e8f4ea',
    skyHorizon: '#fbefd6',
    sun: 'rgba(255, 214, 120, 0.55)',
    sunSoft: 'rgba(255, 180, 130, 0.25)',
    farTop: '#8fbfb4',
    far: '#a9cfc4',
    snow: '#ffffff',
    snowOpacity: 0.9,
    mid: '#6fae8f',
    lakeTop: '#e4f6f8',
    lakeMid: '#8fd3dc',
    lakeLow: '#4ea3b4',
    shine: '#ffffff',
    near: '#4f9a6c',
    dock: '#a0764c',
    plank: '#7d5a36',
    pine: '#2f7553',
    silhouette: '#2e4a44',
    tent: '#e07a4f',
    roof: '#9c4f3a',
    roofEdge: '#b9654c',
    walls: '#e8c79a',
    door: '#7d5a36',
    road: '#5c6b66',
    roadEdge: '#8a9a94',
    cloud: '#ffffff',
    cloudOpacity: 0.85,
    bird: '#2e4a44',
    windowsLit: false,
    stars: false,
  },
};
export type Palette = (typeof palettes)['dusk'];
