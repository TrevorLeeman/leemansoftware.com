// What the scene's things do when they're tapped (./Toys.tsx, ./Scenery.tsx), as on Wallyt's page
// on leemansoftware.com (public/site.js and Scenery.astro's keyframes there): the van hops, or
// leaps when it's held, the fire throws sparks, and the boat can be sailed round the lake.
//
// Pure, with no app imports, so vitest can load it. The functions marked 'worklet' also run on
// the UI thread, inside animated styles.
import { H } from './geometry';
import { VAN } from './van';

/** A CSS cubic-bezier easing at t, solved for x by Newton's method then bisection. */
export function bezier(x1: number, y1: number, x2: number, y2: number, t: number): number {
  'worklet';
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const x = (s: number) => ((ax * s + bx) * s + cx) * s;
  let s = t;
  for (let i = 0; i < 6; i++) {
    const dx = (3 * ax * s + 2 * bx) * s + cx;
    if (Math.abs(dx) < 1e-6) break;
    const next = s - (x(s) - t) / dx;
    if (next < 0 || next > 1) break;
    s = next;
  }
  if (Math.abs(x(s) - t) > 1e-4) {
    let lo = 0;
    let hi = 1;
    s = t;
    for (let i = 0; i < 30; i++) {
      if (x(s) < t) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
  }
  return ((ay * s + by) * s + cy) * s;
}

type Ease = readonly [number, number, number, number];

export interface Frame {
  /** Where in the move, 0 to 1. */
  at: number;
  /** Up and down, as a share of the thing's height (negative is up). */
  y: number;
  /** Degrees, positive clockwise. */
  rotate: number;
  scaleX: number;
  scaleY: number;
  /** The easing from this frame to the next. */
  ease: Ease;
}

export interface Pose {
  y: number;
  rotate: number;
  scaleX: number;
  scaleY: number;
}

const EASE: Ease = [0.25, 0.1, 0.25, 1];
const EASE_OUT: Ease = [0, 0, 0.58, 1];
/** Off the springs: fast, slowing to a hang. */
const PUSH: Ease = [0.25, 0.6, 0.45, 1];
/** A fall that gathers speed all the way down. */
const FALL: Ease = [0.55, 0, 0.85, 0.4];

/** The pose at p (0 to 1) through a list of frames. Past the end, the last frame. */
export function pose(frames: readonly Frame[], p: number): Pose {
  'worklet';
  const last = frames[frames.length - 1];
  if (p >= 1) return { y: last.y, rotate: last.rotate, scaleX: last.scaleX, scaleY: last.scaleY };
  let i = 0;
  while (i < frames.length - 2 && p >= frames[i + 1].at) i++;
  const a = frames[i];
  const b = frames[i + 1];
  const t = Math.max(0, (p - a.at) / (b.at - a.at));
  const e = bezier(a.ease[0], a.ease[1], a.ease[2], a.ease[3], t);
  return {
    y: a.y + (b.y - a.y) * e,
    rotate: a.rotate + (b.rotate - a.rotate) * e,
    scaleX: a.scaleX + (b.scaleX - a.scaleX) * e,
    scaleY: a.scaleY + (b.scaleY - a.scaleY) * e,
  };
}

/** A tap on the van: one quick hop, a little stretched going up and squashed landing. */
export const HOP: readonly Frame[] = [
  { at: 0, y: 0, rotate: 0, scaleX: 1, scaleY: 1, ease: PUSH },
  { at: 0.42, y: -0.13, rotate: 0, scaleX: 0.97, scaleY: 1.04, ease: FALL },
  { at: 0.82, y: 0, rotate: 0, scaleX: 1.05, scaleY: 0.93, ease: EASE_OUT },
  { at: 1, y: 0, rotate: 0, scaleX: 1, scaleY: 1, ease: EASE },
];
export const HOP_MS = 360;

/** Held, the van squats on its springs (this far) and trembles, winding up. */
export const CHARGED = { scaleX: 1.07, scaleY: 0.84 };
/** A press shorter than this is a tap, a hop; longer, it's a hold, a leap. */
export const HOLD_MS = 220;

/**
 * Let go after a hold: a leap from the squat, as high as the hold was long (`height`, a share of
 * the van's own height), with a little wheelie at the top and a squash on landing.
 */
export function leapFrames(height: number): Frame[] {
  'worklet';
  return [
    {
      at: 0,
      y: 0,
      rotate: 0,
      scaleX: CHARGED.scaleX,
      scaleY: CHARGED.scaleY,
      ease: [0.2, 0, 0.4, 1],
    },
    { at: 0.09, y: -0.28 * height, rotate: -2, scaleX: 0.92, scaleY: 1.14, ease: PUSH },
    { at: 0.44, y: -height, rotate: -6, scaleX: 1, scaleY: 1, ease: FALL },
    { at: 0.78, y: 0, rotate: 1, scaleX: 1.1, scaleY: 0.86, ease: EASE_OUT },
    { at: 0.9, y: 0, rotate: 0.5, scaleX: 0.97, scaleY: 1.04, ease: EASE },
    { at: 1, y: 0, rotate: 0, scaleX: 1, scaleY: 1, ease: EASE },
  ];
}
export const LEAP_MS = 900;

/** How high a hold of `heldMs` leaps, as a share of the van's height: 0.4, up to 1.4 at about a
 * second. */
export function leapHeight(heldMs: number): number {
  const power = Math.min(1, Math.max(0, (heldMs - HOLD_MS) / 900));
  return 0.4 + power;
}

// The lake (geometry.ts `paths.lake`): level along the far shore at 366, out to 560, then its
// right shore curves down to the land's foot at 818.
const SHORE = [
  [560, 366, 650, 366, 718, 380, 768, 410],
  [768, 410, 796, 427, 812, 446, 818, H],
] as const;

/** How far right the lake reaches at height y in the land. */
export function shoreX(y: number): number {
  for (const [x0, y0, x1, y1, x2, y2, x3, y3] of SHORE) {
    if (y > y3) continue;
    // y rises with t along each curve, so bisect for it.
    const at = (t: number, a: number, b: number, c: number, d: number) =>
      (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (at(mid, y0, y1, y2, y3) < y) lo = mid;
      else hi = mid;
    }
    return at((lo + hi) / 2, x0, x1, x2, x3);
  }
  return SHORE[1][6];
}

const LAKE_TOP = 366;

function inLake(x: number, y: number) {
  return y >= LAKE_TOP && y <= H && x >= 0 && x <= shoreX(y);
}

/** The dock (geometry.ts `paths.dock`), a quadrilateral reaching into the lake. */
const DOCK: readonly [number, number][] = [
  [584, 454],
  [612, 418],
  [630, 418],
  [626, 454],
];

function inDock(x: number, y: number) {
  let inside = false;
  for (let i = 0, j = DOCK.length - 1; i < DOCK.length; j = i++) {
    const [xi, yi] = DOCK[i];
    const [xj, yj] = DOCK[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The boat's waterline at its usual place: geometry.ts `boat` is its drawing's top, 40 above. */
export const KEEL = 40;
/** The band of water the boat sails in: below the far shore's reflections, above the near bank. */
const NEAR = 446;
const FAR = 372;

/** Whether the boat, its waterline's middle at (x, y), is afloat: bow, middle and stern on the
 * water, and its hull clear of the dock. */
export function afloat(x: number, y: number): boolean {
  return (
    y > FAR &&
    y < NEAR &&
    [-16, 0, 16].every((dx) => inLake(x + dx, y + 1)) &&
    ![-15, -7, 0, 7, 15].some((dx) => inDock(x + dx, y))
  );
}

/** How much bigger than the site's the app draws the boat (and the reach it catches with). */
export const BOAT_SIZE = 1.2;

/** The boat is smaller toward the far shore. */
export function boatScale(y: number): number {
  'worklet';
  return 0.78 + ((y - FAR) / (NEAR - FAR)) * 0.42;
}

const TURNS = [20, 40, 60, 80, 100, 120].map((deg) => (deg * Math.PI) / 180);

export interface Sailing {
  x: number;
  y: number;
  /** Which way it last turned aside, to keep working round the same side of what's in the way. */
  side: number;
}

/**
 * Sails toward (x, y) as far as the water allows, a few units at a time so it can't jump the
 * dock. Where the way straight on is blocked it turns aside, and keeps turning the same way, so it
 * works round the dock's end and slides along a shore; it never travels much further than the
 * straight distance. Returns where it got to.
 */
export function sail(from: Sailing, x: number, y: number): Sailing {
  let { x: hx, y: hy, side } = from;
  const budget = Math.hypot(x - hx, y - hy) * 1.6 + 24;
  let travelled = 0;
  while (travelled < budget) {
    const left = Math.hypot(x - hx, y - hy);
    if (left < 0.5) break;
    const len = Math.min(4, left);
    const heading = Math.atan2(y - hy, x - hx);
    const step = (turn: number): [number, number] => [
      hx + Math.cos(heading + turn) * len,
      hy + Math.sin(heading + turn) * len,
    ];
    let way: number | undefined = afloat(...step(0)) ? 0 : undefined;
    if (way === undefined) {
      for (const sign of side ? [side, -side] : [1, -1]) {
        way = TURNS.map((turn) => turn * sign).find((turn) => afloat(...step(turn)));
        if (way !== undefined) break;
      }
    }
    if (way === undefined) break;
    side = way === 0 ? 0 : Math.sign(way);
    [hx, hy] = step(way);
    travelled += len;
  }
  return { x: hx, y: hy, side };
}

/** A tap on the campfire (./Wildfire.tsx): the `n`th, how much it rages after it, and whether it
 * set the woods alight. What answers it on the UI thread (sparks, a wave of heat) picks it up from
 * `n` changing. */
export interface Stoke {
  n: number;
  rage: number;
  ignites: boolean;
}

/** Each tap's sparks are one of this many volleys, reused in turn, so spamming the fire never
 * mounts anything: a volley thrown again starts over. */
export const SPARK_VOLLEYS = 4;
/** The most sparks in a volley, thrown when it rages most. */
export const SPARKS_PER_VOLLEY = 10;
/** How long a volley flies: its slowest spark's life. */
export const SPARK_MS = 1_300;

/** How many of a volley's sparks fly, from 4 at a tap on the quiet fire to all 10 raging. */
export function sparkCount(rage: number): number {
  'worklet';
  return Math.round(4 + (SPARKS_PER_VOLLEY - 4) * Math.min(1, Math.max(0, rage)));
}

/** Not random, but no pattern to the eye: from 0 to 1 for any number. */
function hash(n: number): number {
  'worklet';
  const s = Math.sin(n * 12.9898 + 78.233) * 43_758.5453;
  return s - Math.floor(s);
}

export interface SparkPose {
  /** From the fire, in the land's units. */
  dx: number;
  dy: number;
  scale: number;
  opacity: number;
}

/**
 * Spark `i` of a volley thrown `ms` ago (`seed` tells one volley's from another's), or null while
 * it isn't flying. Mostly upward, each its own way and speed; the more the fire rages, the higher
 * and straighter they shoot, a column more than a spray.
 */
export function sparkAt(seed: number, i: number, rage: number, ms: number): SparkPose | null {
  'worklet';
  if (i >= sparkCount(rage) || ms < 0) return null;
  const life = 700 + hash(seed + i * 3.1) * 600;
  const t = ms / life;
  if (t >= 1) return null;
  const spread = 110 - 50 * rage;
  const angle = ((-90 + (hash(seed + i * 7.7) - 0.5) * spread) * Math.PI) / 180;
  const reach = (40 + hash(seed + i * 5.3) * 70) * (1 + 1.2 * rage);
  // Fast out of the fire, slowing as it rises, and drifting a little on the air.
  const e = 1 - (1 - t) * (1 - t) * (1 - t);
  return {
    dx: Math.cos(angle) * reach * e + (hash(seed + i * 9.9) - 0.5) * 16 * t,
    dy: Math.sin(angle) * reach * e,
    scale: 1 - 0.7 * t,
    opacity: 1 - t,
  };
}

/** How long a tap's wave of heat takes to spread and fade, and the one that sets the woods alight. */
export const HEAT_WAVE_MS = 650;
export const IGNITION_WAVE_MS = 1_200;

/**
 * A wave of heat across the ground from the fire, `p` (0 to 1) of the way through: how big (its
 * drawing's scale) and how bright. A tap on the quiet fire sends a small, faint one; raging, a wide,
 * bright one; the tap that sets the woods alight, one that rolls out to the trees.
 */
export function heatWave(
  p: number,
  rage: number,
  ignites: boolean,
): { scale: number; opacity: number } {
  'worklet';
  const e = 1 - (1 - p) * (1 - p) * (1 - p);
  if (ignites) return { scale: 0.3 + 6.2 * e, opacity: 1 - p };
  return {
    scale: 0.25 + (0.5 + 1.1 * rage) * e,
    opacity: (0.35 + 0.65 * rage) * (1 - p) * (1 - p),
  };
}

/**
 * Where each bird of the flock flies in the flock's drawing (120 by 50 units), how far behind the
 * leader it flaps (ms), and where it breaks to when the flock scatters.
 */
export interface FlockBird {
  x: number;
  y: number;
  offset: number;
  spread: readonly [number, number];
}

/** The flock as it first crosses the sky. */
export const FLOCK: readonly FlockBird[] = [
  { x: 22, y: 30, offset: 0, spread: [-14, 6] },
  { x: 44, y: 20, offset: 260, spread: [-6, -12] },
  { x: 64, y: 10, offset: 90, spread: [8, -18] },
  { x: 46, y: 36, offset: 430, spread: [-4, 14] },
  { x: 70, y: 30, offset: 570, spread: [16, 4] },
];

/** The middle of the flock's drawing, which a wheeling flock turns about. */
export const FLOCK_MIDDLE = { x: 50, y: 22 };

/** The most birds the trees send up to join the flock. */
export const JOINERS_MAX = 40;

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Whether two birds fly far enough apart that their wings don't cross. */
const clear = (a: FlockBird, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) >= 20 || Math.abs(a.y - b.y) >= 7;

/**
 * Where each bird the trees send up flies in the flock, in the order they join: round the flock on
 * a widening, flattened spiral, each a golden angle on from the last, so however many have joined
 * they're spread evenly, skipping any spot too close to a bird already there.
 */
export const JOINERS: readonly FlockBird[] = (() => {
  const placed: FlockBird[] = [...FLOCK];
  for (let i = 1; placed.length < FLOCK.length + JOINERS_MAX; i++) {
    const a = i * GOLDEN_ANGLE;
    // A little give in each ring, so they don't fly in a pattern.
    const ring = Math.sqrt(i) * 11 * (1 + (((i * 37) % 11) / 11 - 0.5) * 0.16);
    const spot = {
      x: Math.round(FLOCK_MIDDLE.x + Math.cos(a) * ring),
      y: Math.round(FLOCK_MIDDLE.y + Math.sin(a) * ring * 0.5),
    };
    if (!placed.every((bird) => clear(bird, spot))) continue;
    const out = 14 + (i % 5) * 1.5;
    placed.push({
      ...spot,
      offset: (i * 173) % 800,
      spread: [Math.round(Math.cos(a) * out), Math.round(Math.sin(a) * out * 0.8)],
    });
  }
  return placed.slice(FLOCK.length);
})();

/**
 * How far the full flock reaches either side of its drawing's left edge, wings and all, so it can
 * start its crossing wholly off the band's left edge and end it wholly off its right.
 */
export const FLOCK_REACH = (() => {
  const all = [...FLOCK, ...JOINERS];
  return {
    left: Math.min(...all.map((b) => b.x)) - 13,
    right: Math.max(...all.map((b) => b.x)) + 13,
  };
})();

/**
 * Where the boat ties up to land whoever it caught (./Partier.tsx): its waterline's middle, just
 * off the dock's side near its far end.
 */
export const BERTH = { x: 578, y: 431 };

export interface Skid {
  to: Sailing;
  vx: number;
  vy: number;
  /** Whether it hit the shore or the dock this frame. */
  bumped: boolean;
}

/**
 * One frame of the boat sliding free on the water after it's flung: on at its speed (vx, vy, in
 * the land's units a frame), a few units at a time, and where the shore or the dock stops it,
 * bouncing off at half the speed, along whichever way was blocked.
 */
export function skid(from: Sailing, vx: number, vy: number): Skid {
  let { x, y } = from;
  let bumped = false;
  const steps = Math.max(1, Math.ceil(Math.hypot(vx, vy) / 3));
  const sx = vx / steps;
  const sy = vy / steps;
  for (let i = 0; i < steps; i++) {
    if (afloat(x + sx, y + sy)) {
      x += sx;
      y += sy;
      continue;
    }
    bumped = true;
    const alongX = afloat(x + sx, y);
    const alongY = afloat(x, y + sy);
    if (alongX && !alongY) vy = -vy * 0.5;
    else if (alongY && !alongX) vx = -vx * 0.5;
    else {
      vx = -vx * 0.5;
      vy = -vy * 0.5;
    }
    break;
  }
  return { to: { x, y, side: from.side }, vx, vy, bumped };
}

/**
 * The van thrown (./Scenery.tsx): where it is from its parking spot, in the land's units (y up is
 * negative, 0 is on the road), how fast it's going a frame, and how far it has turned over
 * (degrees) and how fast it's turning.
 */
export interface Thrown {
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
}

/** How far it can go from its parking spot: the band's edges and top, in the land's units. */
export interface Room {
  left: number;
  right: number;
  top: number;
}

/** Pulls a thrown van down, in the land's units a frame a frame. */
export const VAN_GRAVITY = 0.9;
/** The fastest a flick throws it, in the land's units a frame. */
export const VAN_THROW = 34;

/** What a flick at the hand's speed (vx, vy) sends the van off with: a little more than the hand,
 * so a flick feels like a throw, and turning over the way it's thrown. */
export function throwVan(vx: number, vy: number): { vx: number; vy: number; spin: number } {
  let tx = vx * 1.35;
  let ty = vy * 1.35;
  const speed = Math.hypot(tx, ty);
  if (speed > VAN_THROW) {
    tx *= VAN_THROW / speed;
    ty *= VAN_THROW / speed;
  }
  return { vx: tx, vy: ty, spin: Math.max(-16, Math.min(16, tx * 0.9)) };
}

/** The van drawing's outline (./VanArt.tsx), from the middle of its drawing, which it turns
 * about: its body's and roof rack's corners, then its wheels (their middles, and how big). */
const HULL = [
  [6, 67],
  [123, 67],
  [123, 46],
  [6, 24],
  [16, 9],
  [100, 9],
].map(([x, y]) => [x - VAN.w / 2, y - VAN.h / 2]);
const WHEELS = [30, 102].map((x) => [x - VAN.w / 2, 68 - VAN.h / 2]);
const WHEEL = 9;

/** How far the turned van's lowest point is below its foot unturned, in the land's units (never
 * above it). It stands that much higher, on that point: turned about its middle, its back's
 * corner would otherwise swing down into the road as it lands tilted, or rocks back upright. */
function lowest(turn: number) {
  'worklet';
  const a = (turn * Math.PI) / 180;
  const sin = Math.sin(a);
  const cos = Math.cos(a);
  let most = -Infinity;
  for (let i = 0; i < HULL.length; i++) {
    most = Math.max(most, HULL[i][0] * sin + HULL[i][1] * cos);
  }
  for (let i = 0; i < WHEELS.length; i++) {
    most = Math.max(most, WHEELS[i][0] * sin + WHEELS[i][1] * cos + WHEEL);
  }
  return most;
}
const LOWEST_UPRIGHT = lowest(0);

export function sunk(turn: number): number {
  'worklet';
  // Exactly 0 the right way up, which is how it's known to be at rest on the road.
  return Math.max(0, lowest(turn) - LOWEST_UPRIGHT);
}

/** The nearest whole turn to `turn`: which way up it lands. */
function upright(turn: number) {
  'worklet';
  return Math.round(turn / 360) * 360;
}

/**
 * One frame (`f` of them, at 60 a second) of the van flying free: it falls, bounces off the band's
 * edges and top, and off the road, less each time, then rolls to a stop and rights itself. Returns
 * where it got to and how hard it hit the road this frame (0 if it didn't).
 */
export function tumble(from: Thrown, room: Room, frames?: number): { to: Thrown; landed: number } {
  'worklet';
  // Defaulted here, not in the parameters: a worklet's defaults run before what it holds is
  // unpacked on a phone's UI thread.
  const f = frames ?? 1;
  let { x, y, vx, vy, turn, spin } = from;
  vy += VAN_GRAVITY * f;
  x += vx * f;
  y += vy * f;
  turn += spin * f;
  let landed = 0;
  if (x < room.left) {
    x = room.left;
    vx = Math.abs(vx) * 0.55;
    spin = -spin * 0.6;
  } else if (x > room.right) {
    x = room.right;
    vx = -Math.abs(vx) * 0.55;
    spin = -spin * 0.6;
  }
  if (y < room.top) {
    y = room.top;
    vy = Math.abs(vy) * 0.5;
  }
  // The road, under whichever of its corners or wheels is lowest as it's turned.
  const floor = -sunk(turn);
  if (y > floor && vy < 0) {
    // On its way up, a corner turning down into the road only lifts it.
    y = floor;
  } else if (y >= floor) {
    y = floor;
    landed = Math.max(0, vy);
    // A hard landing bounces; a soft one stays down and rolls.
    vy = vy > 3 ? -vy * 0.42 : 0;
    vx *= 0.8;
    spin *= 0.5;
  }
  if (y === floor && vy === 0) {
    // On the road: rolling to a stop and rocking back the right way up, onto its wheels.
    vx *= 0.93 ** f;
    if (Math.abs(vx) < 0.05) vx = 0;
    spin = 0;
    const up = upright(turn);
    turn = Math.abs(up - turn) < 0.5 ? 0 : (turn - up) * 0.75 ** f;
    y = -sunk(turn);
  } else {
    spin *= 0.995 ** f;
  }
  return { to: { x, y, vx, vy, turn, spin }, landed };
}

/** Whether a thrown van has come to rest: on the road, stopped, the right way up. */
export function landedStill(t: Thrown): boolean {
  'worklet';
  return t.y === 0 && t.vy === 0 && t.vx === 0 && t.turn === 0;
}

/**
 * A bird the van hits (./Scenery.tsx), in the flock's units (its drawing is 120 by 50) and ms:
 * when on the scene's clock, where it was from its place in the flock and how far it had turned
 * (degrees) when it was hit, and how it was sent off: its speed (units a ms) and spin (degrees a
 * ms).
 */
export interface Knock {
  at: number;
  x: number;
  y: number;
  turn: number;
  vx: number;
  vy: number;
  spin: number;
}

/** How long a knocked bird tumbles, and how long it takes to fly back to its place after. */
export const KNOCK_MS = 1300;
export const KNOCK_BACK_MS = 1600;
/** How quickly the air slows a knocked bird's flight and its spin (ms). */
const KNOCK_DRAG = 320;
const KNOCK_SPIN_DRAG = 480;
/** How far a knocked bird sinks as it tumbles, dazed, before it gets its wings going. */
const KNOCK_DROP = 16;
/** The fastest the van sends a bird off (units a ms): about two flocks' widths, all told. */
const KNOCK_FASTEST = 0.75;
/** How long after a hit the same bird can be hit again, so one pass of the van is one hit. */
export const KNOCK_AGAIN_MS = 260;

/**
 * Where a knocked bird is `t` ms after it was hit, from its place in the flock, and how far it has
 * turned; `dazed` is how hard it's flapping to right itself, from 1 to 0 as it gets back. Sent off
 * at the van's speed and spinning, it slows and sinks; then it flies back to its place and turns
 * the nearest way upright.
 */
export function knocked(
  knock: Knock,
  t: number,
): { x: number; y: number; turn: number; dazed: number } {
  'worklet';
  const end = KNOCK_MS + KNOCK_BACK_MS;
  if (t >= end) return { x: 0, y: 0, turn: 0, dazed: 0 };
  const s = Math.min(t, KNOCK_MS);
  const go = KNOCK_DRAG * (1 - Math.exp(-s / KNOCK_DRAG));
  const fall = (s / KNOCK_MS) ** 2 * KNOCK_DROP;
  const x = knock.x + knock.vx * go;
  const y = knock.y + knock.vy * go + fall;
  const turn = knock.turn + knock.spin * KNOCK_SPIN_DRAG * (1 - Math.exp(-s / KNOCK_SPIN_DRAG));
  if (t <= KNOCK_MS) return { x, y, turn, dazed: 1 };
  const p = (t - KNOCK_MS) / KNOCK_BACK_MS;
  const back = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
  const up = Math.round(turn / 360) * 360;
  return {
    x: x * (1 - back),
    y: y * (1 - back),
    turn: (turn - up) * (1 - Math.min(1, p * 1.6)),
    dazed: 1 - p,
  };
}

/**
 * How the van, going (vx, vy) units a ms, sends off a bird it hits `dx`, `dy` units from its
 * middle: most of the van's own speed and a shove straight out from it, spinning the way the van
 * sweeps past it, never faster than KNOCK_FASTEST.
 */
export function knockOff(
  vx: number,
  vy: number,
  dx: number,
  dy: number,
): { vx: number; vy: number; spin: number } {
  const d = Math.hypot(dx, dy) || 1;
  let ox = vx * 0.9 + (dx / d) * 0.22;
  let oy = vy * 0.9 + (dy / d) * 0.22;
  const speed = Math.hypot(ox, oy);
  if (speed > KNOCK_FASTEST) {
    ox *= KNOCK_FASTEST / speed;
    oy *= KNOCK_FASTEST / speed;
  }
  // Which way round the van's sweep turns it: the van's motion across the line to the bird.
  const sweep = (vx * dy - vy * dx) / d;
  const spin = (sweep >= 0 ? 1 : -1) * Math.min(1.6, 0.7 + Math.hypot(vx, vy) * 1.2);
  return { vx: ox, vy: oy, spin };
}

/**
 * The van's body as it flies (./Scenery.tsx), in the band's points: the middle it turns about, how
 * far it has turned (degrees), and its body's edges from that middle, unturned.
 */
export interface VanBody {
  cx: number;
  cy: number;
  turn: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Whether a point (in the band's points) is within `pad` of the van's body, however it's turned. */
export function inVan(body: VanBody, x: number, y: number, pad: number): boolean {
  const a = (-body.turn * Math.PI) / 180;
  const dx = x - body.cx;
  const dy = y - body.cy;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  return (
    lx >= body.left - pad &&
    lx <= body.right + pad &&
    ly >= body.top - pad &&
    ly <= body.bottom + pad
  );
}
