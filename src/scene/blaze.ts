// The wildfire's timeline (./Wildfire.tsx): stoked by tapping the campfire fast, the fire rages
// until it catches the woods, burns through the pines about the cabin and the ridge's, and burns
// out; rain comes and the woods grow back, with a rainbow, flowers and butterflies, and the scene
// is as it was. Pure numbers, worked out on the UI thread a frame at a time from how long ago the
// fire caught (`t`, in ms), so vitest can load it (./blaze.test.ts).
import * as g from './geometry';

/** Each tap on the fire adds one heat, and heat cools by e every this many ms. */
export const HEAT_TAU = 2_200;
/**
 * The heat that sets the woods alight: 8 taps at four a second, fewer if faster. Two a second
 * never gets there, so tapping it now and then only flares it.
 */
export const IGNITE_HEAT = 5.5;

/** The fire's heat a tap after `heat`, `sinceMs` after the last one. */
export function stoked(heat: number, sinceMs: number): number {
  return heat * Math.exp(-Math.max(0, sinceMs) / HEAT_TAU) + 1;
}

/** How much the fire rages for a heat, from 0 to 1 (alight). */
export function rageOf(heat: number): number {
  return Math.min(1, Math.max(0, heat / IGNITE_HEAT));
}

/** When things happen, in ms from the woods catching. */
export const T = {
  /** The campfire roars, then the nearest trees catch. */
  spreadFrom: 700,
  /** How long the fire takes to cross a unit of land. */
  perUnit: 4,
  /** The ridge's trees, further back, catch a little after the near ones at the same x. */
  ridgeLag: 300,
  /** How long a tree burns, from catching to a stump. */
  burn: 4_400,
  /** The campfire stays huge this long, then dies back to itself as the rain comes. */
  campfireHold: 5_200,
  campfireFall: 2_600,
  /** Storm clouds come over, it rains, it clears. */
  stormFrom: 6_400,
  rainFrom: 7_200,
  /** The rain's at its heaviest, and the last of the fire, the ridge's, is out. */
  rainedOut: 8_400,
  rainTo: 13_600,
  stormTo: 14_400,
  /** The first stump starts growing back, the next this much later, each over `regrow`. */
  regrowFrom: 9_400,
  regrowStep: 420,
  regrow: 2_600,
  /** The rainbow comes and goes. */
  rainbowFrom: 12_400,
  rainbowTo: 20_000,
  /** Flowers open on the meadow, and butterflies lift out of the new trees, and both go. */
  bloomFrom: 11_800,
  wingsFrom: 12_800,
  wingsFly: 7_600,
  fadeFrom: 19_600,
  /** Everything's as it was. */
  end: 22_000,
} as const;

/** 0 before `a`, 1 after `b`, eased between. */
export function ease(x: number, a: number, b: number): number {
  'worklet';
  const c = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return c * c * (3 - 2 * c);
}

/** Up from `a` to `b`, held, and down from `c` to `d`. */
export function envelope(x: number, a: number, b: number, c: number, d: number): number {
  'worklet';
  return ease(x, a, b) * (1 - ease(x, c, d));
}

/** Overshoots a little before it settles at 1, as a sapling springs up. */
export function springUp(p: number): number {
  'worklet';
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  const s = 1.9;
  const q = p - 1;
  return 1 + q * q * ((s + 1) * q + s);
}

/** When something at land x catches, the near shore's or (`ridge`) the hills'. */
export function catchesAt(x: number, ridge = false): number {
  return T.spreadFrom + Math.abs(x - g.fire.x) * T.perUnit + (ridge ? T.ridgeLag : 0);
}

/** The pines about the cabin, in g.pines' order: when each catches and when it grows back. */
export const PINES = g.pines.map((pine) => ({ catches: catchesAt(pine.x) }));
// Nearest the cabin grow back first, outward from it, so the cabin's soon in green again.
const regrowOrder = g.pines
  .map((pine, i) => ({ i, d: Math.abs(pine.x - (g.cabin.x + g.cabin.w / 2)) }))
  .sort((a, b) => a.d - b.d)
  .map(({ i }) => i);
export const REGROWS: number[] = g.pines.map(
  (_, i) => T.regrowFrom + regrowOrder.indexOf(i) * T.regrowStep,
);

/**
 * The ridge's little pines along the hills' crest (geometry.ts `paths.ridgePines`, read back from
 * the drawing so they stay where it puts them): each a triangle, `w` either side of x, `h` tall
 * from its foot at y. They burn like the near pines, and grow back outward from the cabin, a
 * little after the pines about it start to.
 */
export const RIDGE_PINES = [
  ...g.paths.ridgePines.matchAll(/M([\d.]+) ([\d.]+) L([\d.]+) ([\d.]+) L[\d.]+ [\d.]+ Z/g),
].map((m) => {
  const [x, top, right, y] = [m[1], m[2], m[3], m[4]].map(Number);
  return {
    x,
    y,
    w: right - x,
    h: y - top,
    catches: catchesAt(x, true),
    regrows: Math.round(T.regrowFrom + 300 + Math.abs(x - (g.cabin.x + g.cabin.w / 2)) * 1.4),
  };
});

/** Where flames run along the hills' crest, over the ridge's little pines. */
export const RIDGE = Array.from({ length: 17 }, (_, i) => {
  const x = 690 + i * 54;
  return { x, y: Math.round(g.hill(x) + 3), catches: catchesAt(x, true), size: 22 + (i % 3) * 6 };
});

/** How much rain is falling, 0 to 1. */
export function rainAt(t: number): number {
  'worklet';
  return envelope(t, T.rainFrom, T.rainedOut, T.rainTo - 1_600, T.rainTo);
}

/** How dark the storm makes the sky, 0 to 1. */
export function stormAt(t: number): number {
  'worklet';
  return envelope(t, T.stormFrom, T.rainFrom + 600, T.rainTo - 1_000, T.stormTo);
}

/**
 * How fiercely the woods burn overall, 0 to 1: the sky's red and the smoke follow it. The ridge
 * burns till the rain puts it out, so this does too.
 */
export function blazeAt(t: number): number {
  'worklet';
  return envelope(t, T.spreadFrom, T.spreadFrom + 1_800, T.rainFrom, T.rainedOut);
}

/** A tree that caught at `catches`, `t` after the woods did, growing back from `regrows`. */
export interface TreeState {
  /** How high its flames are, 0 to 1. */
  flame: number;
  /** How burnt it is, 0 (green) to 1 (black). */
  char: number;
  /** Its height, as a share of its own. */
  height: number;
}

/** How tall a burnt-out tree's stump is, as a share of the tree. */
export const STUMP = 0.16;

/** For a tree no one puts out. */
export const NEVER = 1e9;

/**
 * How high the flames are, 0 to 1, of a tree that caught at `catches`, `t` after the woods did,
 * put out at `out`: they go out in a moment then, and the rain puts out whatever's still alight.
 * Not yet grown back (`treeAt`); ./Wildfire.tsx's flames ask only this, a frame at a time.
 */
export function flameAt(t: number, catches: number, out: number): number {
  'worklet';
  return (
    envelope(t - catches, 0, 650, 2_700, T.burn) * (1 - rainAt(t)) * (1 - ease(t, out, out + 350))
  );
}

/**
 * A tree that caught at `catches`, `t` after the woods did, growing back from `regrows`; put out
 * at `out` (by the fire crew, ./brigade.ts), it burns no further from then: its
 * flames go out in a moment, and it stands as burnt as it was till it greens again.
 */
export function treeAt(t: number, catches: number, regrows: number, out?: number): TreeState {
  'worklet';
  // Defaulted here, not in the parameter list: a worklet unpacks the module values it uses at
  // the top of its body, after its parameters' defaults run, so `doused = NEVER` threw a
  // ReferenceError on the UI thread (native only; web runs it as plain JS).
  const doused = out ?? NEVER;
  const sofar = Math.min(t - catches, doused - catches);
  const burnt = ease(sofar, 250, 2_300);
  const standing = 1 - (1 - STUMP) * ease(sofar, 2_400, T.burn);
  const r = Math.min(1, Math.max(0, (t - regrows) / T.regrow));
  if (r <= 0) return { flame: flameAt(t, catches, doused), char: burnt, height: standing };
  return {
    flame: 0,
    char: burnt * (1 - ease(r, 0, 0.45)),
    // One still standing only greens; a stump springs up.
    height: Math.max(standing, STUMP + (1 - STUMP) * springUp(r)),
  };
}

/** How long a burning tree's hop takes, up and down: quick, as on hot coals. */
export const HOP_MS = 320;

/**
 * How high a burning tree is hopping, 0 to 1 of its jump, `t` after the woods caught: it hops
 * from foot to foot on the hot coals for as long as it's alight, starting the moment it catches
 * (so trees catching one after another hop out of step), and stops as it goes out.
 */
export function hotFoot(t: number, catches: number, out: number): number {
  'worklet';
  const alight = flameAt(t, catches, out);
  if (alight <= 0) return 0;
  return alight * Math.abs(Math.sin((Math.PI * (t - catches)) / HOP_MS));
}

/**
 * How high the flames are, 0 to 1, on the ridge at a spot that caught at `catches`: the far woods
 * no one can reach burn on till the rain puts them out (`T.rainedOut`), not out on their own.
 */
export function ridgeFlameAt(t: number, catches: number): number {
  'worklet';
  return ease(t - catches, 0, 650) * (1 - rainAt(t));
}

/**
 * One of the ridge's little pines, that caught at `catches`, growing back from `regrows`: it
 * blackens as fast as one about the cabin, but burns down slowly, alight all the while, and is a
 * stump as the rain puts it out.
 */
export function ridgeTreeAt(t: number, catches: number, regrows: number): TreeState {
  'worklet';
  const burnt = ease(t - catches, 250, 2_300);
  const standing =
    1 - (1 - STUMP) * ease(t, catches + 2_400, Math.max(catches + 3_400, T.rainedOut));
  const r = Math.min(1, Math.max(0, (t - regrows) / T.regrow));
  if (r <= 0)
    return { flame: t > catches ? ridgeFlameAt(t, catches) : 0, char: burnt, height: standing };
  return {
    flame: 0,
    char: burnt * (1 - ease(r, 0, 0.45)),
    height: Math.max(standing, STUMP + (1 - STUMP) * springUp(r)),
  };
}

/** How high one of the ridge's little pines is hopping on the hot coals, 0 to 1, as `hotFoot`. */
export function ridgeHop(t: number, catches: number): number {
  'worklet';
  const alight = t > catches ? ridgeFlameAt(t, catches) : 0;
  if (alight <= 0) return 0;
  return alight * Math.abs(Math.sin((Math.PI * (t - catches)) / HOP_MS));
}

/** How high a pine about the cabin hops while it burns, for its height: a twelfth of it. */
export function pineJump(h: number): number {
  return h / 12;
}

/** How long a flame's bounce takes, and how far along the land the bounce runs per ms of it. */
export const BOUNCE_MS = 460;
const BOUNCE_LAG = 1.6;

/**
 * A flame's bounce at land x, from -1 (squashed) to 1 (stretched up and off its feet), `t` after
 * the woods caught: the flames bob like jelly, each a little after the one to its left, so a wave
 * runs along the ridge.
 */
export function bounce(t: number, x: number): number {
  'worklet';
  return Math.sin((2 * Math.PI * (t - x * BOUNCE_LAG)) / BOUNCE_MS);
}

/** The rainbow's strength, 0 to 1. */
export function rainbowAt(t: number): number {
  'worklet';
  return envelope(t, T.rainbowFrom, T.rainbowFrom + 1_800, T.rainbowTo - 2_000, T.rainbowTo);
}

const bloom = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const petal = bloom(11);
const PETALS = ['#f472b6', '#facc15', '#a78bfa', '#fb923c', '#f9fafb', '#60a5fa'];

const MEADOW: [number, number][] = [
  [1100, 220],
  [760, 80],
  [1100, 220],
  [1470, 85],
];

/** The flowers that open on the meadow as it greens, each a little after the last. */
export const FLOWERS = Array.from({ length: 14 }, (_, i) => {
  // The meadow's clear stretches (as ufo.ts's crew keeps to): by the shore, between the tent and
  // the cabin, and past the cabin, not on the people round the fire or in front of the door.
  const [from, across] = MEADOW[i % MEADOW.length];
  const x = Math.round(from + petal() * across);
  return {
    x,
    y: Math.round(g.ground(x) + 2 + petal() * 14),
    opens: T.bloomFrom + i * 160 + Math.round(petal() * 300),
    size: Math.round(9 + petal() * 6),
    color: PETALS[i % PETALS.length],
  };
});

/** The butterflies that lift out of the new trees and wander off across the sky. */
export const WINGS = Array.from({ length: 9 }, (_, i) => {
  const pine = g.pines[i % g.pines.length];
  return {
    x: pine.x,
    y: pine.y - pine.h * 0.5,
    leaves: T.wingsFrom + i * 260,
    // Where it drifts to, relative to where it started, in land units.
    dx: (i % 2 ? 1 : -1) * (80 + ((i * 53) % 140)),
    dy: -(90 + ((i * 37) % 90)),
    color: PETALS[(i + 2) % PETALS.length],
  };
});
