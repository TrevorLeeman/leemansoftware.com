// A flying saucer's visit, from a tap on the moon (./Alien.tsx): it slips out of the moon, swoops
// down, and beams an alien down, who gets up to something (their errand) before being beamed back
// up; then the saucer shoots back up into the moon. The saucer comes nearer as it comes down, so
// it grows from a speck at the moon to its full size over its spot.
//
// Every tap sends another, so a crowd can come down at once: `crew` picks each one's errand, where
// they're set down for it, and who's aboard. Each errand is a little routine, long enough to be
// watched in a crowd:
// - wave: the first one's. A wave at the fire, a hop, a look round at the cabin.
// - dance: a bounce, disco points, a pirouette, a shuffle, and a big spinning finish.
// - flip: limbering up, three backflips (the last a double), a wobbly landing with arms
//   windmilling, and ta-da.
// - spin: like a top, then dizzy with stars round their head, over they go, and up again shaking
//   it off.
// - pogo: a pogo stick: bouncing higher and higher, off across the meadow, a flip, and back.
// - fire: over to the people by the fire to juggle fireballs, backflip, shimmy and bow.
// - douse (only one made of water): onto the fire with a splat, which puts it out; they sizzle
//   away to a puddle of themselves in the steam, shake off, pull themselves back together, and
//   wave at the people. One who finds it out already waits their turn, bouncing with excitement,
//   till it's lit again, then goes on with a huge double front flip.
// - cabin: a knock at the door, a party inside (the windows flash, music comes out), and out
//   again in a shower of confetti, wearing a party hat.
// - peak: the highest summit, a flag slammed in with a burst of sparkles, a victory dance and a
//   pose.
// - splash: dropped into the lake, a cannonball with a great splash; up spouting like a whale, a
//   swim about, a float on their back, and out dripping.
// - van: no one gets out. The saucer comes down over the van and beams it up, swaying, to shrink
//   into its belly, and sags with the weight as it makes off with it. The van is the scene's own
//   (./vanMotion.ts), solid to the fire trucks all the way up: one that smacks it out of the beam
//   sends it flying, and the saucer chases it down (`chase`) and beams it up again. ./Alien.tsx
//   has the van fall back out of the sky once they're gone.
//
// Pure, with no app imports, so vitest can load it. `visit` is a worklet: it's read on the UI
// thread, every frame.
import * as g from './geometry';
import { shoreX } from './moves';
import { FIRESIDE as PERSON, heightAt } from './party';
import { VAN, VAN_FOOT, VAN_PARK_X } from './van';

export interface Point {
  x: number;
  y: number;
}

export type Errand =
  | 'wave'
  | 'dance'
  | 'flip'
  | 'spin'
  | 'pogo'
  | 'fire'
  | 'douse'
  | 'cabin'
  | 'peak'
  | 'splash'
  | 'van';

export interface Route {
  /** Where the saucer slips out, on the moon, in the band's points. */
  moon: Point;
  /** Where the saucer's middle hovers while the alien's out, in the band's points. */
  hover: Point;
  /** Where the alien is set down, under the saucer: the grass, a peak, or the lake's surface. */
  ground: number;
  /** Where the beam leaves the saucer's underside, as it hovers. */
  hatch: number;
  /** The alien's height, in the band's points. */
  tall: number;
  /** How wide the swoop down is either side of the straight line, and to which side first. */
  swing?: number;
  errand?: Errand;
  /** 1 when the fire's to their left (as the alien's drawn, looking left), -1 to their right. */
  face?: number;
  /** Where they walk to (feet), and for the fire's errands, the fire. */
  to?: Point;
  at?: Point;
  /** Walking speed, points a second. */
  speed?: number;
  /** For one come to douse the fire: it's out already (or about to be), so they don't jump. */
  dry?: boolean;
  /** For one come to douse the fire who found it out: how long they wait for their turn, in the
   * visit's seconds, before their front flip onto it. */
  wait?: number;
}

/** The visit's moments, in seconds from the tap, for the first one, who waves at the fire. */
export const T = {
  /** Out of the moon. */
  out: 0.45,
  /** Over the meadow. */
  over: 3.4,
  /** The beam is open; the alien starts down it. */
  beamed: 3.9,
  /** On the grass. */
  down: 5.1,
  /** The beam is shut. */
  shut: 5.4,
  wave: 5.9,
  waved: 8.4,
  hop: 8.7,
  hopped: 9.2,
  /** Looks round at the cabin, and back. */
  look: 9.6,
  looked: 10.8,
  /** The beam opens again, and takes them up. */
  recall: 11.4,
  up: 11.8,
  aboard: 12.8,
  /** The beam shuts, and the saucer leaves for the moon. */
  leaves: 13.1,
  gone: 14.5,
};

/** Each errand's length, in seconds, once they're down (and, for those that go somewhere, there). */
const DANCE = 9.0;
const FLIP = 8.0;
const SPIN = 8.5;
const ACT = 7.0;
const DOUSE = 6.8;
const CABIN = 7.2;
const PEAK = 8.0;
const SWIM = 8.6;
/** One bounce on the pogo stick. */
const BOUNCE = 0.47;
/** When one come to douse the fire decides whether to, from when they're beside it. */
const LOOK = 0.5;
/** One whose turn it is at last: the wind-up and the front flip, in seconds. */
const FLIP_WIND = 0.45;
const FLIP_AIR = 1.15;
/** How much later than an ordinary leap that has them land, beyond the wait. */
export const FLIP_EXTRA = LOOK + FLIP_WIND + FLIP_AIR - 1.3;

/**
 * For one come for the cabin's party: when they're at its door, about to knock, and when they're
 * about to come out again, in seconds from the tap. If the cabin's off on a walk at either (it
 * gets up on legs, ./strides.ts), they wait there till it's back: at the empty spot, or partying
 * on inside it as it goes. ./Alien.tsx holds the visit's time.
 */
export function cabinHolds(route: Route): [number, number] {
  const there = T.down + 0.5 + walking(route);
  return [there, there + CABIN_OUT];
}

/** In the cabin's errand, from the knock: when the party's in full swing, just before they come
 * out of the door. */
const CABIN_OUT = 5.2;

/**
 * Waiting patiently at the cabin's empty spot for it to walk back: arms down and swaying a little,
 * a foot tapping, and now and then a look round for it. `calm` (0 to 1) blends it in and out;
 * `idle` is time that runs on while they wait.
 */
export function patient(f: Visit, idle: number, calm: number): Visit {
  'worklet';
  if (calm <= 0) return f;
  const round = Math.floor(idle / 1.3) % 3 === 2 ? -f.look : f.look;
  return {
    ...f,
    arm: f.arm + (18 + 6 * Math.sin(idle * 2) - f.arm) * calm,
    look: calm > 0.5 ? round : f.look,
    squash: f.squash + calm * 0.08 * Math.max(0, Math.sin(idle * 9)),
  };
}

/** What a moment of the visit looks like. */
export interface Visit extends Pose {
  /** The saucer's middle, in the band's points; its size (1 over its spot); its tilt in degrees. */
  sx: number;
  sy: number;
  scale: number;
  tilt: number;
  saucer: number;
  /** Whether the alien shows in the saucer's dome, 0 to 1. */
  pilot: number;
  /** How far open the beam is, 0 to 1. */
  beam: number;
}

/** What the alien's doing, and what's going on round them. Amounts are 0 to 1 unless noted. */
export interface Pose {
  /** Their feet, and the ground (or water) under them, in the band's points. */
  ax: number;
  ay: number;
  gy: number;
  /** How much of them shows; how squashed (negative, stretched); their size, times their own. */
  alien: number;
  squash: number;
  size: number;
  /** 1 as drawn, looking left toward the fire; -1 mirrored, looking right. */
  look: number;
  /** The waving arm, in degrees out from hanging down. */
  arm: number;
  /** Tipped over about their feet, and turned head over heels about their middle, in degrees. */
  lean: number;
  spin: number;
  /** Their shadow on the ground (none in the water). */
  shade: number;
  /** Mouth open in an O; stars round their head. */
  gasp: number;
  dizzy: number;
  /** The pogo stick, and how far out its spring is (1 at full length). */
  stick: number;
  spring: number;
  /** Fireballs in the air; the party hat on. */
  juggle: number;
  hat: number;
  /** The peak's flag planted, and its burst of sparkles, 0 to 1 through it. */
  flag: number;
  burst: number;
  /** Through the lake's splash; a spout of water from their head, 0 to 1 through it; dripping. */
  splash: number;
  spout: number;
  drip: number;
  /** Through the fire's steam. */
  steam: number;
  /** The party in the cabin, the music out of it, and the confetti, 0 to 1 through it. */
  disco: number;
  notes: number;
  confetti: number;
  /** The beam widened to take the van. */
  wide: number;
}

export const clamp = (t: number) => {
  'worklet';
  return Math.min(1, Math.max(0, t));
};

const smooth = (t: number) => {
  'worklet';
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};

/** Between `from` and `to` seconds, 0 to 1. */
const span = (t: number, from: number, to: number) => {
  'worklet';
  return clamp((t - from) / (to - from));
};

/** Up and back down over `from` to `to`, 0 at either end and 1 in the middle. */
const hump = (t: number, from: number, to: number) => {
  'worklet';
  return Math.sin(span(t, from, to) * Math.PI);
};

/** Where the saucer is on its way down, p from 0 (just out of the moon) to 1 (over its spot). */
function descent(route: Route, p: number): Point {
  'worklet';
  const start = { x: route.moon.x, y: route.moon.y - (route.hover.y - route.moon.y) * 0.08 };
  const dx = route.hover.x - start.x;
  const dy = route.hover.y - start.y;
  const far = Math.hypot(dx, dy);
  // A swoop either side of the straight line, as a saucer zigzags down in a cartoon.
  const swing = Math.sin(p * Math.PI * 2) * (route.swing ?? 0.16) * far * (1 - p * 0.4);
  const e = smooth(p);
  return { x: start.x + dx * e + swing, y: start.y + dy * (p * p * (3 - 2 * p)) };
}

/** How much longer one come to douse the fire is at it for having waited their turn. */
function turned(route: Route): number {
  'worklet';
  return route.wait ? route.wait + FLIP_EXTRA : 0;
}

/** Seconds to walk from where they're set down to `to`. */
function walking(route: Route): number {
  'worklet';
  if (!route.to) return 0;
  const far = Math.hypot(route.to.x - route.hover.x, route.to.y - route.ground);
  return far / (route.speed ?? 60);
}

/** Seconds of bouncing on the pogo stick from where they're set down to `to`. */
function bounding(route: Route): number {
  'worklet';
  return Math.max(2, Math.round(walking(route) / 1.1 / BOUNCE)) * BOUNCE;
}

/** Seconds from touching down to the beam's coming back for them. */
export function busy(route: Route): number {
  'worklet';
  const walk = walking(route);
  switch (route.errand ?? 'wave') {
    case 'dance':
      return DANCE;
    case 'flip':
      return FLIP;
    case 'spin':
      return SPIN;
    case 'pogo':
      return 0.8 + 3 * BOUNCE + 2 * bounding(route) + 2 * BOUNCE + 0.9;
    case 'fire':
      return 0.5 + 2 * walk + ACT + 0.3;
    case 'douse':
      return 0.5 + 2 * walk + DOUSE + 0.3 + turned(route);
    case 'cabin':
      return 0.5 + 2 * walk + CABIN + 0.3;
    case 'peak':
      return PEAK;
    case 'splash':
      return SWIM;
    default:
      return T.recall - T.down;
  }
}

/** When, in seconds from the tap, the beam comes back for them where they were set down, starts
 * taking them up, and has them aboard: for anyone going up with them. */
export function pickup(route: Route): { recall: number; up: number; aboard: number } {
  const later = T.down + busy(route) - T.recall;
  return { recall: T.recall + later, up: T.up + later, aboard: T.aboard + later };
}

/** How long the whole visit lasts, in seconds. */
export function length(route: Route): number {
  return T.gone + (T.down + busy(route) - T.recall);
}

/**
 * When, in seconds from the tap, the people by the fire laugh, and the fire goes out. One come to
 * douse it looks first, at `look`, a moment before they'd leap: if it's out already, or someone
 * else is about to put it out, they wait their turn (`Route.wait`), which puts the rest off; or if
 * the wait's too long, they don't jump (`Route.dry`), and none of the rest happens.
 */
export function cues(route: Route): { laugh: number[]; douse?: number; look?: number } {
  const there = T.down + 0.5 + walking(route);
  if (route.errand === 'fire') return { laugh: [there + 2.0, there + 4.6] };
  if (route.errand === 'douse') {
    const lands = there + 1.3 + turned(route);
    return { look: there + LOOK, douse: lands, laugh: [lands + 0.4, lands + 4.3] };
  }
  return { laugh: [] };
}

/** Walking from a to b, p of the way, in little bouncing steps. */
function stroll(P: Pose, a: Point, b: Point, p: number, dur: number, tall: number) {
  'worklet';
  const steps = Math.max(2, Math.round(dur * 3.4));
  const s = Math.abs(Math.sin(p * steps * Math.PI));
  P.ax = a.x + (b.x - a.x) * p;
  P.gy = a.y + (b.y - a.y) * p;
  P.ay = P.gy - s * tall * 0.1;
  if (Math.abs(b.x - a.x) > 0.5) P.look = b.x < a.x ? 1 : -1;
  P.arm = 18 + 24 * Math.sin(p * steps * Math.PI);
  P.lean = 4 * Math.sin(p * steps * Math.PI * 2) * (b.x < a.x ? -1 : 1);
}

/** A leap from a to b, p of the way, `h` above the line between them. */
function arc(P: Pose, a: Point, b: Point, p: number, h: number) {
  'worklet';
  P.ax = a.x + (b.x - a.x) * p;
  P.gy = a.y + (b.y - a.y) * p;
  P.ay = P.gy - Math.sin(p * Math.PI) * h;
}

/** A jump on the spot at `at`, `air` long and `h` high, with a crouch before and a landing after. */
function jump(P: Pose, τ: number, at: number, air: number, h: number, base: number) {
  'worklet';
  if (τ < at - 0.2 || τ >= at + air + 0.3) return -1;
  const p = span(τ, at, at + air);
  if (τ < at) P.squash = Math.sin(span(τ, at - 0.2, at) * Math.PI * 0.5) * 0.5;
  else if (p < 1) {
    P.ay = base - Math.sin(p * Math.PI) * h;
    P.squash = -0.25 * Math.sin(p * Math.PI);
  } else P.squash = hump(τ, at + air, at + air + 0.3) * 0.5;
  return τ >= at && p < 1 ? p : -1;
}

/**
 * On the pogo stick, s seconds into `n` bounces from a to b (or on the spot), the i-th `heights[i]`
 * high; with a flip on the `flip`-th.
 */
function bounce(
  P: Pose,
  a: Point,
  b: Point,
  s: number,
  n: number,
  heights: readonly number[],
  stickL: number,
  flip: number,
  face: number,
) {
  'worklet';
  const i = Math.min(n - 1, Math.floor(s / BOUNCE));
  const p = clamp((s - i * BOUNCE) / BOUNCE);
  const from = i / n;
  const to = (i + 1) / n;
  const f = p < 0.22 ? from : from + (to - from) * ((p - 0.22) / 0.78);
  P.ax = a.x + (b.x - a.x) * f;
  P.gy = a.y + (b.y - a.y) * f;
  if (p < 0.22) {
    // The spring takes them, and throws them.
    P.spring = 1 - 0.4 * Math.sin((p / 0.22) * Math.PI);
    P.ay = P.gy - stickL * P.spring;
    P.squash = 0.3 * Math.sin((p / 0.22) * Math.PI);
    P.arm = 30;
  } else {
    const q = (p - 0.22) / 0.78;
    P.spring = 1;
    P.ay = P.gy - stickL - Math.sin(q * Math.PI) * heights[i % heights.length];
    P.squash = -0.15 * Math.sin(q * Math.PI);
    P.arm = 18 + 130 * Math.sin(q * Math.PI);
    if (i === flip) P.spin = -face * 360 * smooth(q);
  }
  if (Math.abs(b.x - a.x) > 0.5) P.look = b.x < a.x ? 1 : -1;
}

/** A wave, at `up` of the way raised. */
const waving = (τ: number, up: number) => {
  'worklet';
  return 18 + up * (87 + 25 * Math.sin(τ * 11));
};

/** The flip errand's three backflips, the second a front flip, the last a double, higher: when,
 * how long in the air, how high in their heights, and how many turns. */
const FLIPS = [
  { at: 1.7, air: 0.7, h: 0.9, turns: 1 },
  { at: 2.9, air: 0.75, h: 1.1, turns: -1 },
  { at: 4.2, air: 1.0, h: 1.9, turns: 2 },
] as const;
/** The victory hops on the peak, and out of the cabin's door, in seconds. */
const PEAK_HOPS = [2.6, 3.3, 4.0] as const;
const CABIN_HOPS = [5.9, 6.5] as const;

/** What they're up to, τ seconds after touching down. Its lists are hoisted out of it, as it runs
 * every frame. */
function errand(route: Route, τ: number, P: Pose) {
  'worklet';
  const { tall, ground } = route;
  const face = route.face ?? 1;
  const home = { x: route.hover.x, y: ground };
  P.look = face;
  // Landing on their feet, and a little settle.
  P.squash = hump(τ, 0, 0.35) * 0.6;
  const walk = walking(route);
  const to = route.to ?? home;
  const at = route.at ?? to;

  switch (route.errand ?? 'wave') {
    case 'wave': {
      // The first one's: a wave at the fire, a hop, and a look round at the cabin.
      const t = τ + T.down;
      if (t >= T.wave && t < T.waved) {
        const p = span(t, T.wave, T.waved);
        P.arm = waving(t - T.wave, smooth(p / 0.12) * (1 - smooth((p - 0.88) / 0.12)));
      }
      const air = jump(P, t, T.hop, T.hopped - T.hop, tall * 0.55, ground);
      if (air >= 0) P.arm = 18 + 90 * Math.sin(air * Math.PI);
      const turn = (from: number) => Math.cos(span(t, from, from + 0.18) * Math.PI);
      if (t >= T.look && t < T.looked) P.look = face * turn(T.look);
      else if (t >= T.looked) P.look = -face * turn(T.looked);
      return;
    }
    case 'dance': {
      if (τ < 0.6) return;
      if (τ < 3.4) {
        // Bouncing and swaying, side to side.
        const b = (τ - 0.6) * 2.4;
        const fade = smooth(span(τ, 0.6, 0.9));
        const hop = Math.abs(Math.sin(b * Math.PI));
        P.ay = ground - hop * tall * 0.2 * fade;
        P.ax = home.x + Math.sin((b * Math.PI) / 2) * tall * 0.4 * fade;
        P.look = Math.cos((b * Math.PI) / 2) >= 0 ? -1 : 1;
        P.arm = 18 + (40 + 110 * hop) * fade;
        P.lean = Math.sin(b * Math.PI) * 12 * fade;
        P.squash = (1 - hop) ** 4 * 0.35 * fade;
      } else if (τ < 4.6) {
        // Disco: pointing up, then down across, on the beat.
        const b = (τ - 3.4) * 2.5;
        const up = Math.floor(b) % 2 === 0;
        P.arm = up ? 165 : 60;
        P.lean = (up ? -8 : 10) * face;
        P.ax = home.x + (up ? -1 : 1) * tall * 0.08 * face;
        P.squash = (1 - Math.abs(Math.sin(b * Math.PI))) ** 4 * 0.25;
      } else if (τ < 5.8) {
        // A pirouette, up on tiptoe.
        const p = span(τ, 4.6, 5.8);
        P.look = face * Math.cos(p * Math.PI * 6);
        P.squash = -0.3 * Math.sin(p * Math.PI);
        P.ay = ground - Math.sin(p * Math.PI) * tall * 0.12;
        P.arm = 18 + 100 * Math.sin(p * Math.PI);
      } else if (τ < 7.6) {
        // A shuffle: quick feet, side to side.
        const d = τ - 5.8;
        P.ax = home.x + Math.sin(d * 9) * tall * 0.18;
        P.lean = Math.sin(d * 9 + 1) * 6;
        P.squash = Math.abs(Math.sin(d * 18)) * 0.15;
        P.arm = 18 + 50 + 40 * Math.sin(d * 9);
        P.look = Math.cos(d * 9) > 0 ? -1 : 1;
      } else {
        // The big finish: a spinning jump with everything out, and ta-da.
        const air = jump(P, τ, 7.8, 0.6, tall * 0.95, ground);
        if (air >= 0) {
          P.arm = 170 * Math.sin(air * Math.PI) + 18;
          P.spin = -face * 360 * smooth(air);
        } else if (τ >= 8.4) P.arm = 140;
      }
      return;
    }
    case 'flip': {
      if (τ >= 0.6 && τ < 1.4) {
        // Limbering up.
        const d = τ - 0.6;
        P.lean = Math.sin(d * 8) * 12;
        P.arm = 18 + 80 * Math.abs(Math.sin(d * 8));
      }
      for (const f of FLIPS) {
        const air = jump(P, τ, f.at, f.air, tall * f.h, ground);
        if (air >= 0) {
          P.spin = -face * 360 * f.turns * smooth(air);
          P.arm = 18 + 150 * Math.sin(air * Math.PI);
        }
      }
      if (τ >= 5.5 && τ < 6.4) {
        // A wobbly landing, arms windmilling.
        const d = span(τ, 5.5, 6.4);
        P.lean = Math.sin(d * Math.PI * 4) * 18 * (1 - d);
        P.arm = 18 + (((τ - 5.5) * 1000) % 360);
        P.gasp = 1 - smooth(d);
      } else if (τ >= 6.4) {
        // Ta-da.
        P.arm = 18 + 125 * smooth(span(τ, 6.4, 6.6)) * (1 - smooth(span(τ, 7.6, 7.9)));
        P.squash = -0.12 * hump(τ, 6.4, 6.8);
      }
      return;
    }
    case 'spin': {
      const ax = home.x + Math.sin(1.8 * 4.5) * tall * 0.28;
      if (τ >= 0.5 && τ < 3.2) {
        // Like a top, faster and faster.
        const u = span(τ, 0.5, 3.2);
        P.look = face * Math.cos(Math.PI * 20 * u * u);
        P.ay = ground - Math.sin(u * Math.PI) * tall * 0.15;
        P.arm = 18 + 80 * Math.sin(u * Math.PI);
        P.squash = -0.12 * Math.sin(u * Math.PI);
      } else if (τ >= 3.2 && τ < 5.0) {
        // Dizzy.
        const d = τ - 3.2;
        P.lean = 16 * Math.sin(d * 8) * (1 - d / 2.4);
        P.ax = home.x + Math.sin(d * 4.5) * tall * 0.28;
        P.arm = 40 + 20 * Math.sin(d * 13);
        P.dizzy = smooth(d / 0.3);
      } else if (τ >= 5.0 && τ < 7.6) {
        // Over they go, a while flat out, and up again, shaking it off.
        P.ax = ax + (home.x - ax) * smooth(span(τ, 6.4, 6.9));
        const fall = smooth(span(τ, 5.0, 5.25));
        const up = smooth(span(τ, 6.4, 6.75));
        P.lean = -face * 88 * fall * (1 - up) + face * 12 * hump(τ, 6.75, 6.95);
        P.squash = hump(τ, 5.25, 5.4) * 0.4 + hump(τ, 6.75, 6.95) * 0.2;
        P.arm = 18 + 60 * fall * (1 - up) + (τ > 5.4 && τ < 6.4 ? 15 * Math.sin(τ * 7) : 0);
        P.dizzy = 1 - smooth(span(τ, 6.6, 7.2));
        if (τ >= 6.95) P.look = face * (Math.sin((τ - 6.95) * 30) >= 0 ? 1 : -1);
      } else if (τ >= 7.6) {
        // A sheepish wave.
        P.arm = waving(τ, hump(τ, 7.6, 8.5) * 0.7);
      }
      return;
    }
    case 'pogo': {
      const L = tall * 0.6;
      const go = bounding(route);
      const t1 = 0.8 + 3 * BOUNCE;
      const t2 = t1 + go;
      const t3 = t2 + 2 * BOUNCE;
      const t4 = t3 + go;
      P.stick = smooth(span(τ, 0.35, 0.55)) * (1 - smooth(span(τ, t4 + 0.45, t4 + 0.6)));
      if (τ < 0.4) return;
      if (τ < 0.8) {
        // Up onto it.
        const p = span(τ, 0.4, 0.8);
        P.ay = ground - L * smooth(p) - Math.sin(p * Math.PI) * tall * 0.3;
        P.spring = clamp((ground - P.ay) / L);
        P.arm = 18 + 100 * Math.sin(p * Math.PI);
      } else if (τ < t1) {
        bounce(P, home, home, τ - 0.8, 3, [tall * 0.35, tall * 0.6, tall * 0.9], L, -1, face);
      } else if (τ < t2) {
        bounce(P, home, to, τ - t1, Math.round(go / BOUNCE), [tall * 0.6], L, -1, face);
      } else if (τ < t3) {
        bounce(P, to, to, τ - t2, 2, [tall * 0.9, tall * 1.5], L, 1, face);
      } else if (τ < t4) {
        bounce(P, to, home, τ - t3, Math.round(go / BOUNCE), [tall * 0.6], L, -1, face);
      } else {
        // And off again.
        const p = span(τ, t4, t4 + 0.5);
        P.ay = ground - L * (1 - smooth(p)) - Math.sin(p * Math.PI) * tall * 0.4;
        P.spring = clamp((ground - P.ay) / L);
        P.squash = hump(τ, t4 + 0.5, t4 + 0.8) * 0.45;
        P.arm = 18 + 100 * Math.sin(p * Math.PI);
      }
      return;
    }
    case 'fire':
    case 'douse':
    case 'cabin': {
      const there = 0.5 + walk;
      const stay =
        route.errand === 'fire' ? ACT : route.errand === 'douse' ? DOUSE + turned(route) : CABIN;
      const back = there + stay;
      const s = τ - there;
      if (route.errand === 'cabin' && s >= 5.4) P.hat = 1;
      if (τ < 0.5) return;
      if (τ < there) return stroll(P, home, to, span(τ, 0.5, there), walk, tall);
      if (τ >= back) {
        if (τ < back + walk) return stroll(P, to, home, span(τ, back, back + walk), walk, tall);
        P.look = face;
        return;
      }
      P.ax = to.x;
      P.ay = to.y;
      P.gy = to.y;
      // Toward the fire.
      const lf = at.x < to.x ? 1 : -1;
      P.look = lf;
      if (route.errand === 'fire') {
        if (s < 0.8) P.arm = waving(s, smooth(s / 0.15));
        else if (s < 3.6) {
          // Juggling fireballs.
          P.juggle = smooth(span(s, 0.8, 1.0)) * (1 - smooth(span(s, 3.4, 3.6)));
          P.arm = 18 + 70 + 35 * Math.sin(s * 12);
          P.ay = to.y - Math.abs(Math.sin(s * 6)) * tall * 0.05;
        } else if (s < 4.8) {
          // A backflip for them.
          const air = jump(P, s, 3.7, 0.8, tall * 1.1, to.y);
          if (air >= 0) {
            P.spin = -lf * 360 * smooth(air);
            P.arm = 18 + 150 * Math.sin(air * Math.PI);
          }
        } else if (s < 5.9) {
          // A shimmy.
          const d = s - 4.8;
          P.lean = 12 * Math.sin(d * 14);
          P.ax = to.x + Math.sin(d * 7) * tall * 0.15;
          P.arm = 18 + 80 + 60 * Math.sin(d * 14);
        } else {
          // And a deep bow.
          P.lean = -lf * 35 * hump(s, 5.9, 7.0);
          P.arm = 18 + 60 * hump(s, 5.9, 7.0);
        }
      } else if (route.errand === 'douse' && route.dry && s >= LOOK) {
        // It's out already. A good look at it, a double take, a shrug, and a wave at the people.
        P.squash = 0.5 * smooth(LOOK / 0.6) * (1 - smooth(span(s, LOOK, 0.8)));
        if (s >= 0.8 && s < 1.8) {
          P.lean = -lf * 18 * hump(s, 0.8, 1.8);
          P.ax = to.x - lf * tall * 0.1 * hump(s, 0.8, 1.8);
        } else if (s >= 1.8 && s < 2.6) {
          P.look = s < 1.95 || (s >= 2.15 && s < 2.3) ? lf : -lf;
        } else if (s >= 2.6 && s < 3.6) {
          P.arm = 18 + 75 * Math.abs(Math.sin((s - 2.6) * Math.PI * 2));
          P.squash = -0.12 * hump(s, 2.6, 3.6);
          P.look = 1;
        } else if (s >= 3.6 && s < 5.5) {
          P.arm = waving(s, smooth(span(s, 3.6, 3.8)) * (1 - smooth(span(s, 5.3, 5.5))));
        } else if (s >= 5.5) {
          P.ay = to.y - Math.abs(Math.sin((s - 5.5) * 5)) * tall * 0.04;
        }
      } else if (route.errand === 'douse' && route.wait && s >= LOOK && s < LOOK + route.wait) {
        // It's out, and it's not their turn yet: a gasp, then bouncing on the spot, arms going,
        // keener and keener, never taking their eyes off it.
        const w = s - LOOK;
        const keen = smooth(span(w, 0.4, route.wait));
        P.gasp = hump(w, 0, 0.7) * 0.8;
        if (w >= 0.5) {
          P.ay =
            to.y - Math.abs(Math.sin((w - 0.5) * (6 + 5 * keen))) * tall * (0.05 + 0.16 * keen);
          P.arm = 18 + (50 + 90 * keen) * Math.abs(Math.sin((w - 0.5) * 7));
          P.squash = -0.1 * keen * Math.abs(Math.sin((w - 0.5) * (6 + 5 * keen)));
        }
      } else if (
        route.errand === 'douse' &&
        route.wait &&
        s >= LOOK + route.wait &&
        s < LOOK + route.wait + FLIP_WIND + FLIP_AIR
      ) {
        // Their turn: a deep crouch, arms flung back, and up, high over it, in a double front
        // flip, tucked tight, stretching out to land on it.
        const f = s - LOOK - route.wait;
        if (f < FLIP_WIND) {
          P.squash = 0.7 * smooth(f / FLIP_WIND);
          P.arm = 18 + 150 * smooth(f / FLIP_WIND);
        } else {
          const p = span(f, FLIP_WIND, FLIP_WIND + FLIP_AIR);
          arc(P, to, at, p, tall * 3.4);
          // Head first toward it: as drawn looking left, that's turning anticlockwise.
          P.spin = -lf * 720 * smooth(span(p, 0.08, 0.9));
          P.squash = p < 0.15 ? -0.35 * (1 - p / 0.15) : 0.3 * hump(p, 0.15, 0.85);
          P.arm = p < 0.15 ? 168 : 18 + 20 * hump(p, 0.15, 0.85) + 140 * span(p, 0.85, 1);
        }
      } else if (route.errand === 'douse') {
        // After a wait for their turn, the rest goes on as it would have.
        const d = route.wait && s >= LOOK ? s - turned(route) : s;
        if (d < 0.6) {
          // Sizing it up, and winding up.
          P.squash = 0.5 * smooth(span(d, 0, 0.6));
          P.arm = 18 + 30 * Math.sin(d * 10);
        } else if (d < 1.3) {
          // Onto it.
          const p = span(d, 0.6, 1.3);
          arc(P, to, at, p, tall * 1.2);
          P.arm = 18 + 150 * Math.sin(p * Math.PI);
          P.squash = -0.25 * Math.sin(p * Math.PI);
        } else if (d < 4.8) {
          // Splat, sizzling away in the steam, a shake, and pulling themselves back together.
          P.ax = at.x;
          P.ay = at.y;
          P.gy = at.y;
          P.squash = 1.0 * (1 - smooth(span(d, 1.3, 1.9)));
          const shrink = smooth(span(d, 1.3, 2.6));
          const regrow = smooth(span(d, 3.4, 4.6));
          P.size = 1 - 0.4 * shrink * (1 - regrow) + 0.1 * hump(d, 4.2, 4.8);
          if (d < 2.6) P.lean = Math.sin(d * 40) * 4 * shrink;
          else if (d < 3.4) P.lean = 14 * Math.sin((d - 2.6) * 30) * (1 - span(d, 2.6, 3.4));
          P.gasp = hump(d, 1.3, 2.4);
        } else if (d < 5.5) {
          const p = span(d, 4.8, 5.5);
          arc(P, at, to, p, tall * 0.7);
          P.look = -lf;
        } else {
          // A wave at the people.
          P.arm = waving(d, smooth(span(d, 5.5, 5.7)) * (1 - smooth(span(d, 6.6, 6.8))));
        }
        P.steam = d >= 1.3 ? span(d, 1.3, 4.8) : 0;
      } else {
        // A knock, in at the door, a party, and out again with a hat on, in a shower of confetti.
        if (s < 0.7) P.arm = 60 + 25 * Math.abs(Math.sin(s * 16));
        P.alien = 1 - span(s, 0.7, 1.2) + span(s, 5.4, 5.8);
        P.size = 1 - 0.15 * span(s, 0.7, 1.2) + 0.15 * span(s, 5.4, 5.8);
        P.shade = P.alien;
        P.disco = smooth(span(s, 1.1, 1.5)) * (1 - smooth(span(s, 5.2, 5.6)));
        P.notes = P.disco;
        P.confetti = s >= 5.4 ? span(s, 5.4, 6.8) : 0;
        if (s >= 5.4) {
          P.look = home.x < to.x ? 1 : -1;
          for (const h of CABIN_HOPS) {
            const air = jump(P, s, h, 0.4, tall * 0.45, to.y);
            if (air >= 0) P.arm = 18 + 140 * Math.sin(air * Math.PI);
          }
        }
      }
      return;
    }
    case 'peak': {
      if (τ >= 0.5 && τ < 1.2) {
        // Taking in the view.
        P.look = τ < 0.85 ? face : -face;
        P.gasp = hump(τ, 0.5, 1.2) * 0.7;
      } else if (τ >= 1.2 && τ < 2.4) {
        // The flag, raised high, and slammed in.
        P.arm =
          τ < 1.7 ? 18 + 140 * smooth(span(τ, 1.2, 1.7)) : 158 - 140 * smooth(span(τ, 1.7, 1.85));
        P.squash = hump(τ, 1.85, 2.1) * 0.45;
      } else if (τ >= 2.4 && τ < 4.6) {
        // Victory: arms up, pumping, and hopping.
        P.arm = 150 + 20 * Math.sin(τ * 10);
        for (const h of PEAK_HOPS) jump(P, τ, h, 0.4, tall * 0.35, ground);
        P.look = Math.floor(τ * 2) % 2 === 0 ? face : -face;
      } else if (τ >= 4.6 && τ < 6.2) {
        // A pose: chest out, looking out over it all.
        P.arm = 40;
        P.squash = -0.15 * smooth(span(τ, 4.6, 4.9)) * (1 - smooth(span(τ, 5.9, 6.2)));
        P.lean = face * 6 * hump(τ, 4.6, 6.2);
        P.look = -face;
      } else if (τ >= 6.2) {
        P.arm = waving(τ, smooth(span(τ, 6.2, 6.4)) * (1 - smooth(span(τ, 7.7, 7.95))));
      }
      P.flag = smooth(span(τ, 1.85, 2.4));
      P.burst = τ >= 1.85 ? span(τ, 1.85, 3.1) : 0;
      return;
    }
    case 'splash': {
      // Under, up again spouting, a swim about, a float on their back, and back.
      const float = ground + tall * 0.5 + Math.sin(τ * 3.2) * tall * 0.05;
      P.squash = 0;
      P.shade = 0;
      if (τ < 0.5) P.ay = ground + tall * 1.15 * Math.sin(span(τ, 0, 0.5) * Math.PI * 0.5);
      else if (τ < 1.3) {
        const p = span(τ, 0.5, 1.3);
        // Up past floating, and settling.
        P.ay =
          ground +
          tall * 1.15 +
          (float - ground - tall * 1.15) * smooth(p) -
          Math.sin(p * Math.PI) * tall * 0.25;
      } else P.ay = float;
      if (τ >= 1.3 && τ < 2.6) P.arm = 18 + 120 * Math.abs(Math.sin(τ * 6));
      else if (τ >= 2.6 && τ < 6.0) {
        const w = ((τ - 2.6) / 3.4) * Math.PI * 2;
        P.ax = home.x + Math.sin(w) * tall * 1.3;
        P.look = Math.cos(w) >= 0 ? -1 : 1;
        P.arm = 18 + 110 * Math.abs(Math.sin(τ * 5));
      } else if (τ >= 6.0 && τ < 7.4) {
        // On their back, spouting again.
        const back = smooth(span(τ, 6.0, 6.3)) * (1 - smooth(span(τ, 7.1, 7.4)));
        P.lean = -face * 80 * back;
        P.ay = float + (ground + tall * 0.12 - float) * back;
        P.arm = 18 + 20 * back;
      } else if (τ >= 7.4) P.arm = waving(τ, hump(τ, 7.4, 8.6));
      P.splash = span(τ, 0, 1.4);
      P.spout =
        τ >= 1.4 && τ < 2.6 ? span(τ, 1.4, 2.6) : τ >= 6.2 && τ < 7.1 ? span(τ, 6.2, 7.1) : 0;
      return;
    }
  }
}

/** The saucer on its way down, t seconds from the tap, till it's over its spot at T.over: out of
 * the moon a speck, and growing as it swoops down nearer. `bob` and `rock` are its hover's, which
 * it settles into as it gets there. */
function arriving(route: Route, t: number, bob: number, rock: number, P: Visit) {
  'worklet';
  const { moon } = route;
  if (t < T.out) {
    // Out of the moon: a speck growing as it rises off it.
    const p = smooth(t / T.out);
    const start = descent(route, 0);
    P.sx = moon.x + (start.x - moon.x) * p;
    P.sy = moon.y + (start.y - moon.y) * p;
    P.scale = 0.12 + 0.18 * p;
    P.tilt = 0;
    P.saucer = clamp(t / 0.15);
    return;
  }
  const p = (t - T.out) / (T.over - T.out);
  const here = descent(route, p);
  const ahead = descent(route, Math.min(1, p + 0.02));
  P.sx = here.x;
  P.sy = here.y + bob * smooth((p - 0.8) / 0.2);
  // Nearer is bigger.
  P.scale = 0.3 + 0.7 * smooth(p);
  // Banking into the way it's going.
  const vx = ahead.x - here.x;
  P.tilt = Math.max(-20, Math.min(20, vx * 3)) + rock * smooth((p - 0.8) / 0.2);
  P.saucer = 1;
}

/** The saucer off, p of the way (0 to 1), from hovering at `above` back up into the moon,
 * shrinking to a speck. `low` is how far under its hover it was. */
function leaving(route: Route, p: number, above: number, low: number, rock: number, P: Visit) {
  'worklet';
  const { moon, hover, tall } = route;
  // Into the moon a little before the end, then fading there.
  const e = clamp(p / 0.88) ** 3;
  // A little dip first, as it gathers itself.
  const dip = Math.sin(clamp(p * 3) * Math.PI) * tall * 0.25;
  P.sx = above + (moon.x - above) * e;
  P.sy = hover.y + low * (1 - p) + dip + (moon.y - hover.y) * e;
  P.scale = 1 - 0.9 * e;
  // Banking the way it's going.
  P.tilt = rock * (1 - p) + 14 * Math.sin(clamp(p * 1.2) * Math.PI) * Math.sign(moon.x - above);
  P.saucer = 1 - span(p, 0.8, 1);
}

/**
 * A van thief's saucer, from when it's over the van's spot (T.over): where its middle is across
 * the band, in the band's points, and how fast it's going, points a second; its tilt, banking the
 * way it goes, in degrees; how far open its beam is, 0 to 1; whether the van was in the beam last
 * time; and how long the van's been aboard, in seconds, or -1 till it is.
 */
export interface Chase {
  x: number;
  vx: number;
  tilt: number;
  open: number;
  had: boolean;
  aboard: number;
}

/** The van, as its thief's saucer sees it: its body's middle across the band, in the band's
 * points; and whether it's loose (0), going up the beam (1), or aboard (2). */
export interface VanSeen {
  x: number;
  state: 0 | 1 | 2;
}

/** A thief's saucer as it gets over its spot, over the van parked there. */
export function startChase(route: Route): Chase {
  'worklet';
  return { x: route.hover.x, vx: 0, tilt: 0, open: 0, had: false, aboard: -1 };
}

/** With the van aboard: the saucer sags under it and rocks, for this long, in seconds, then is
 * off back up into the moon, for as long as any saucer takes to. */
export const SAG = 0.9;
export const AWAY = SAG + T.gone - T.leaves;
/** The saucer's top speed after the van, and how fast it gets up to it, in the land's units a
 * second, and a second each second; how near over the van's middle, in the land's units, it has
 * to be to open its beam on it; and how long its beam takes to open, and to shut, in seconds. */
const CHASE_TOP = 260;
const CHASE_PICKUP = 520;
const OVER_IT = 14;
const OPENS = 0.35;
const SHUTS = 0.2;

/**
 * A frame of the thief's saucer after the van, `dt` seconds of the visit long, with the land `k`
 * big: it goes to be over the van, and once it's over it, opens its beam on it (./vanMotion.ts
 * takes the van up it once it's open); the van smacked out of the beam, the beam snaps shut, and it
 * goes after it again. With the van aboard, it shuts the beam, slows, and counts the time.
 */
export function chase(c: Chase, van: VanSeen, dt: number, k: number): Chase {
  'worklet';
  if (van.state === 2) {
    const vx = c.vx * 0.05 ** dt;
    return {
      x: c.x + vx * dt,
      vx,
      tilt: c.tilt * 0.05 ** dt,
      open: Math.max(0, c.open - dt / SHUTS),
      had: false,
      aboard: c.aboard < 0 ? 0 : c.aboard + dt,
    };
  }
  const dx = van.x - c.x;
  const top = CHASE_TOP * k;
  const want = Math.max(-top, Math.min(top, dx * 3));
  const most = CHASE_PICKUP * k * dt;
  const vx = c.vx + Math.max(-most, Math.min(most, want - c.vx));
  const x = c.x + vx * dt;
  const over = Math.abs(van.x - x) < OVER_IT * k && Math.abs(vx) < top * 0.3;
  const held = van.state === 1;
  // Knocked out of it: it's let go of, and the beam has to be over it again to open.
  const lost = c.had && !held;
  const open = lost
    ? 0
    : over || held
      ? Math.min(1, c.open + dt / OPENS)
      : Math.max(0, c.open - dt / SHUTS);
  return { x, vx, tilt: Math.max(-16, Math.min(16, vx / k / 14)), open, had: held, aboard: -1 };
}

/** A van thief's visit: down over the van, after it, beaming it up, and off with it. */
function theft(
  route: Route,
  t: number,
  bob: number,
  rock: number,
  chasing: Chase | undefined,
  P: Visit,
): Visit {
  'worklet';
  const c = chasing ?? startChase(route);
  if (t <= 0 || c.aboard >= AWAY) return P;
  // They never get out: in the dome all along.
  P.pilot = 1;
  P.wide = 1;
  if (t < T.over) {
    arriving(route, t, bob, rock, P);
    return P;
  }
  const s = c.aboard;
  // Sagging under the van's weight once it's aboard, and rocking harder.
  const weight = s >= 0 ? smooth(s / 0.4) : 0;
  const low = bob + route.tall * 0.35 * weight;
  P.beam = c.open;
  if (s < SAG) {
    P.sx = c.x;
    P.sy = route.hover.y + low;
    P.scale = 1;
    P.tilt = rock * (1 + 2 * weight) + c.tilt;
    P.saucer = 1;
  } else leaving(route, span(s, SAG, AWAY), c.x, low, rock * 3, P);
  return P;
}

export function visit(route: Route, t: number, idle = t, chasing?: Chase): Visit {
  'worklet';
  const { moon, hover, ground, hatch, tall } = route;
  const face = route.face ?? 1;
  const wet = route.errand === 'splash';
  // The moments after the errand, moved on by however much longer than the first one's it is.
  const end = T.down + busy(route);
  const later = end - T.recall;
  // One object for the whole moment, filled in as it goes: this runs every frame for every saucer
  // out, so it's built once rather than as the saucer's and the alien's halves spread together.
  const P: Visit = {
    sx: moon.x,
    sy: moon.y,
    scale: 0.1,
    tilt: 0,
    saucer: 0,
    pilot: 0,
    beam: 0,
    ax: hover.x,
    ay: ground,
    gy: ground,
    alien: 0,
    squash: 0,
    size: 1,
    look: face,
    arm: 18,
    lean: 0,
    spin: 0,
    shade: 1,
    gasp: 0,
    dizzy: 0,
    stick: 0,
    spring: 1,
    juggle: 0,
    hat: 0,
    flag: 0,
    burst: 0,
    splash: 0,
    spout: 0,
    drip: 0,
    steam: 0,
    disco: 0,
    notes: 0,
    confetti: 0,
    wide: 0,
  };
  // A hovering bob, from the moment it's over its spot; on time that runs on while the visit's held
  // (`idle`), so it still hovers.
  const bob = Math.sin(idle * 3.1) * tall * 0.06;
  const rock = Math.sin(idle * 2.3) * 3;
  if (route.errand === 'van') return theft(route, t, bob, rock, chasing, P);
  if (t <= 0 || t >= T.gone + later) return P;
  // After the errand, on the first one's clock.
  const u = t >= end ? t - later : 0;

  // The saucer.
  if (t < T.over) arriving(route, t, bob, rock, P);
  else if (t < T.leaves + later) {
    P.sx = hover.x;
    P.sy = hover.y + bob;
    P.scale = 1;
    P.tilt = rock;
    P.saucer = 1;
  } else leaving(route, span(u, T.leaves, T.gone), hover.x, bob, rock, P);

  // The beam: open while they go down (only a moment, for one who's dropped), and again while
  // they come up.
  const recall = t >= end ? span(u, T.recall, T.up) * (1 - span(u, T.aboard, T.leaves)) : 0;
  const beam = Math.max(
    wet
      ? span(t, T.over + 0.1, T.beamed) * (1 - span(t, T.beamed + 0.25, T.beamed + 0.45))
      : span(t, T.over + 0.1, T.beamed) * (1 - span(t, T.down, T.shut)),
    recall,
  );

  // The alien.
  const pilot = t < T.beamed ? 1 : t >= end && u >= T.aboard ? 1 : 0;
  // From the hatch, their head still in the saucer, down.
  const top = hatch + bob + tall * 0.25;
  // Where they're picked up from: floating, in the lake.
  const rest = wet ? ground + tall * 0.5 : ground;
  if (t >= T.beamed && t < T.down) {
    if (wet) {
      // Held a moment, then dropped: a cannonball, tucked and turning.
      const p = span(t, T.beamed + 0.3, T.down);
      P.ay = top + (ground - top) * p * p;
      P.alien = clamp((t - T.beamed) / 0.15);
      P.arm = p > 0 ? 40 : 170;
      P.squash = 0.35 * smooth(p / 0.2);
      P.spin = -face * 720 * smooth(p);
      P.gasp = 1;
      P.shade = 0;
    } else {
      const p = span(t, T.beamed, T.down);
      P.ay = top + (ground - top) * smooth(p);
      P.alien = clamp(p / 0.25);
      P.shade = smooth(p);
    }
  } else if (t >= T.down && t < end) {
    P.alien = 1;
    errand(route, t - T.down, P);
  } else if (t >= end && u < T.up) {
    P.alien = 1;
    P.ay = rest;
  } else if (t >= end && u < T.aboard) {
    const p = span(u, T.up, T.aboard);
    P.ay = rest + (top - rest) * smooth(p);
    P.alien = 1 - span(p, 0.75, 1);
    P.arm = 18 + 40 * Math.sin(p * Math.PI);
    P.shade = 1 - p;
  }
  if (wet && t >= end) {
    P.shade = 0;
    P.drip = 1;
    P.splash = 1;
  }
  // The flag stays planted till they've gone; the hat stays on.
  if (route.errand === 'peak' && t >= end) P.flag = 1 - span(u, T.leaves, T.gone - 0.3);
  if (route.errand === 'cabin' && t >= end) P.hat = 1;

  P.pilot = pilot;
  P.beam = beam;
  return P;
}

/** The meadow, in the land's units: from the lake's shore to past the cabin, but not over the
 * fire, the people round it and the tent, nor in front of the cabin; and up to `depth` down onto
 * the near grass. */
export const MEADOW = {
  from: 745,
  to: 1560,
  not: [
    [845, 1090],
    [1325, 1465],
  ] as const,
  depth: 26,
};

/** The stretches of meadow between lo and hi that saucers can come down on. */
export function stretches(lo: number, hi: number): [number, number][] {
  const out: [number, number][] = [];
  let from = lo;
  for (const [a, b] of MEADOW.not) {
    if (a > from) out.push([from, Math.min(a, hi)]);
    from = Math.max(from, b);
  }
  if (hi > from) out.push([from, hi]);
  return out.filter(([a, b]) => b - a > 10);
}
/** The road the van's parked on, and the middle of its body, in the land's units. */
const ROAD_Y = g.H - VAN_FOOT;
const VAN_MID = VAN_PARK_X + (VAN.back + VAN.front) / 2;
/** How far off the summit is, as a scale on whoever's on it. It's past the horizon people shrink
 * toward (./party.ts `heightAt`), so this is only small enough to sit below the hills' pines and
 * skydivers (14 to 16 units) while the flag and the hops still read. */
export const SUMMIT_FAR = 0.35;
/** The most made of water out at once. */
const MOST_WATER = 2;

/** Beside the people round the fire, either side; the cabin's door. */
const FIRESIDE = [832, 1012] as const;
const DOOR = { x: g.cabin.door.x + g.cabin.door.w / 2, y: g.cabin.y };

/** What of the land the scene shows, in the land's units. */
export interface Seen {
  from: number;
  to: number;
  top: number;
  bottom: number;
}

/** Those already out, as far as the next one's choice goes. */
export type Taken = Pick<Crew, 'x' | 'y'> &
  Partial<Pick<Crew, 'errand' | 'kind' | 'color' | 'hull' | 'water'>>;

/** Who comes down: their errand, where they're set down (feet, in the land's units), where they
 * go, who they are (indices into the drawings'), and their pace. */
export interface Crew {
  errand: Errand;
  x: number;
  y: number;
  to?: Point;
  at?: Point;
  kind: number;
  /** Made of water, whatever `kind` says. */
  water: boolean;
  color: number;
  hull: number;
  /** Times the first one's size. */
  size: number;
  /** How far off they are, as a scale on them and their saucer: 1 on the meadow, less in the
   * lake and least on the summit, so they're the size of what's round them. */
  far: number;
  /** Times the first one's speed. */
  pace: number;
  swing: number;
}

/** The mountains' ridge at x, in the land's units. */
export function ridge(x: number): number {
  const ps = g.peaks;
  for (let i = 1; i < ps.length; i++) {
    const [x0, y0] = ps[i - 1];
    const [x1, y1] = ps[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return ps[ps.length - 1][1];
}

/** Sky a peak needs over it for a saucer, clear of the moon, in the land's units. */
export const OVER_PEAK = 140;

/** The highest peak the scene shows with room above it for a saucer, if any. */
export function summit(seen: Seen): Point | null {
  let best: Point | null = null;
  for (let i = 1; i < g.peaks.length - 1; i++) {
    const [x, y] = g.peaks[i];
    // Only the tops, not the dips between them.
    if (y >= g.peaks[i - 1][1] || y >= g.peaks[i + 1][1]) continue;
    if (x < seen.from + 40 || x > seen.to - 40 || y - OVER_PEAK < seen.top) continue;
    if (!best || y < best.y) best = { x, y };
  }
  return best;
}

/** A plain alien's height (size 1, far 1), in the land's units: ./Alien.tsx draws them by it. */
export const ALIEN_H = 30;
/** The tallest kind beside a plain one (./AlienLooks.tsx `tall`). */
const TALLEST_KIND = 1.15;
/** Half the boat across at its biggest, nearest the near shore, in the land's units (./Toys.tsx). */
const BOAT_HALF = 28;
/** How far either way of where they went in one swims about (`errand`, 'splash'), in their
 * heights, and half their width. */
const SWIMS_ABOUT = 1.3;
const HALF_WIDE = 0.5;

/**
 * The stretches of the lake's width (from `lake`) where one `size` big can be dropped without
 * coming down on the boat, its waterline's middle at `boat`, or swimming about into it: on a
 * cannonball's either side, by the boat's half-width and their whole swim's reach. All of it,
 * without a boat.
 */
export function clearOfBoat(
  water: { from: number; to: number; y: number },
  size: number,
  boat?: Point,
): [number, number][] {
  if (!boat) return [[water.from, water.to]];
  // As far off as the nearest they can go in (lake's y and 20 nearer), so the most they'd reach.
  const far = heightAt({ x: boat.x, y: water.y + 20 }) / PERSON;
  const reach = BOAT_HALF + ALIEN_H * size * TALLEST_KIND * far * (SWIMS_ABOUT + HALF_WIDE);
  const out: [number, number][] = [];
  if (boat.x - reach > water.from) out.push([water.from, Math.min(water.to, boat.x - reach)]);
  if (boat.x + reach < water.to) out.push([Math.max(water.from, boat.x + reach), water.to]);
  return out.filter(([a, b]) => b - a >= 1);
}

/** Where in the lake one can be dropped, if the scene shows any of it. */
export function lake(seen: Seen): { from: number; to: number; y: number } | null {
  const y = 405;
  const from = Math.max(70, seen.from + 40);
  const to = Math.min(shoreX(y) - 60, seen.to - 40);
  if (to - from < 40 || seen.bottom < y + 20) return null;
  return { from, to, y };
}

const FIRST: Crew = {
  errand: 'wave',
  x: 1200,
  y: g.ground(1200),
  kind: 0,
  water: false,
  color: 0,
  hull: 0,
  size: 1,
  far: 1,
  pace: 1,
  swing: 0.16,
};

/**
 * The next visitor, clear of those already down where there's room: the first is always the
 * little green one at the meadow's middle, to wave at the fire; after that, anyone, any size,
 * anywhere the scene shows, up to anything, though mostly what's least out already: in a crowd
 * every shape and colour shows, and no more than two made of water. `van` says the van can be
 * taken and no one else is after it.
 */
export function crew(
  taken: readonly Taken[],
  counts: { kinds: number; colors: number; hulls: number },
  seen: Seen = { from: 0, to: g.W, top: 0, bottom: g.H },
  rand: () => number = Math.random,
  { van = false, boat }: { van?: boolean; boat?: Point } = {},
): Crew {
  if (taken.length === 0) return FIRST;
  const pick = (n: number) => Math.min(n - 1, Math.floor(rand() * n));
  /** One of n, of those fewest of the others have. */
  const fresh = (n: number, had: (t: Taken) => number | undefined) => {
    const uses = Array.from({ length: n }, () => 0);
    for (const t of taken) {
      const i = had(t);
      if (i !== undefined && i < n) uses[i]++;
    }
    const least = Math.min(...uses);
    const some = uses.flatMap((u, i) => (u === least ? [i] : []));
    return some[pick(some.length)];
  };
  const out = (e: Errand) => taken.filter((t) => t.errand === e).length;
  // Mostly a good size, now and then a big one, at most about as tall as the people by the fire.
  const size = 0.8 + 0.8 * rand() ** 1.3;
  const peak = summit(seen);
  const water = lake(seen);
  const cabin = seen.to > DOOR.x + 30 && seen.from < DOOR.x - 30;
  const wet = rand() < 0.16 && taken.filter((t) => t.water).length < MOST_WATER;
  // Where in the lake they can go in, clear of the boat.
  const clear = water ? clearOfBoat(water, wet ? Math.min(size, 1.3) : size, boat) : [];

  // The farthest of a few tries on the meadow from everyone there.
  const lo = Math.max(MEADOW.from, seen.from + 30);
  const hi = Math.min(MEADOW.to, seen.to - 30);
  const free = stretches(lo, hi);
  const room = free.reduce((sum, [a, b]) => sum + b - a, 0);
  let x = 1200;
  let y = g.ground(1200);
  let most = -1;
  for (let i = 0; i < 12; i++) {
    let tx = 1200;
    let r = rand() * room;
    for (const [a, b] of free) {
      tx = a + Math.min(r, b - a);
      r -= b - a;
      if (r <= 0) break;
    }
    const ty = g.ground(tx) + rand() * MEADOW.depth;
    const near = Math.min(...taken.map((o) => Math.hypot(o.x - tx, (o.y - ty) * 3)));
    if (near > most) {
      most = near;
      x = tx;
      y = ty;
    }
  }

  // What they'll get up to.
  const can: [Errand, number][] = [
    ['dance', 1],
    ['flip', 1],
    ['spin', 1],
    ['pogo', 1],
    ['wave', 0.5],
    ['fire', 1.4],
  ];
  if (cabin) can.push(['cabin', 1.4]);
  // One summit: one flag on it at a time.
  if (peak && out('peak') === 0) can.push(['peak', 1.2]);
  if (clear.length) can.push(['splash', 3.5]);
  // The van all in view.
  const thief = seen.from < VAN_PARK_X + VAN.back - 10 && seen.to > VAN_PARK_X + VAN.front + 10;
  if (van && thief) can.push(['van', 4]);
  // Less of what's going on already.
  for (const c of can) c[1] /= 1 + 1.5 * out(c[0]);
  let errand: Errand = 'douse';
  if (!wet) {
    let r = rand() * can.reduce((sum, [, w]) => sum + w, 0);
    errand = can[0][0];
    for (const [e, w] of can) {
      r -= w;
      if (r <= 0) {
        errand = e;
        break;
      }
    }
  }

  const who = {
    kind: fresh(counts.kinds, (t) => (t.water ? undefined : t.kind)),
    water: wet,
    color: fresh(counts.colors, (t) => (t.water ? undefined : t.color)),
    hull: fresh(counts.hulls, (t) => t.hull),
    size: wet ? Math.min(size, 1.3) : size,
    far: 1,
    pace: 0.85 + rand() * 0.3,
    swing: (rand() < 0.5 ? -1 : 1) * (0.08 + rand() * 0.14),
  };
  const fire = { x: g.fire.x, y: g.fire.y };
  const side = x < fire.x ? FIRESIDE[0] : FIRESIDE[1];
  switch (errand) {
    case 'peak': {
      const px = peak!.x + (rand() - 0.5) * 16;
      return { ...who, errand, x: px, y: ridge(px), far: SUMMIT_FAR };
    }
    case 'splash': {
      const w = water!;
      let r = rand() * clear.reduce((sum, [a, b]) => sum + b - a, 0);
      let sx = clear[0][0];
      for (const [a, b] of clear) {
        sx = a + Math.min(r, b - a);
        r -= b - a;
        if (r <= 0) break;
      }
      const at = { x: sx, y: w.y + rand() * 20 };
      // Out in the water, as small as someone from the fire swimming there.
      return { ...who, errand, ...at, far: heightAt(at) / PERSON };
    }
    case 'fire':
      return { ...who, errand, x, y, to: { x: side, y: g.ground(side) + 4 }, at: fire };
    case 'douse': {
      const sx = fire.x + (x < fire.x ? -1 : 1) * (32 + rand() * 22);
      return { ...who, errand, x, y, to: { x: sx, y: g.ground(sx) + 3 }, at: fire };
    }
    case 'cabin':
      return { ...who, errand, x, y, to: DOOR };
    case 'van':
      // Over the van's middle, on the road.
      return { ...who, errand, x: VAN_MID, y: ROAD_Y };
    case 'pogo': {
      // Away from the fire if there's room that way, else toward it; never over it.
      const [left, right] = free.find(([a, b]) => x >= a - 1 && x <= b + 1) ?? [x, x];
      const d = 90 + rand() * 70;
      const away = x < fire.x ? -1 : 1;
      let px = Math.min(right, Math.max(left, x + away * d));
      if (Math.abs(px - x) < 50) px = Math.min(right, Math.max(left, x - away * d));
      return { ...who, errand, x, y, to: { x: px, y: y - g.ground(x) + g.ground(px) } };
    }
    default:
      return { ...who, errand, x, y };
  }
}
