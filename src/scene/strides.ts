// The cabin's walk (./Castle.tsx), after Howl's moving castle: tapped, it shudders, grows four
// bird's legs out of its floor and stands up on them, lumbers off left along the meadow, has a
// little jig, turns round and lumbers back, and sits down where it was. Pure numbers, worked out on
// the UI thread a frame at a time from how long ago it was tapped (`w`, in ms), so vitest can load
// it (./strides.test.ts). Everything's in the land's units (./geometry.ts).
import * as g from './geometry';

/** How far the body goes in one stride: each leg's step is twice its swing. */
export const STRIDE = 36;
/**
 * How far it walks out, and back: a stride and a half short of the tent. Half a stride over a
 * whole number, so the pair of feet that were behind are in front when it turns round, and its
 * feet don't jump.
 */
export const REACH = 5.5 * STRIDE;
/** How high its floor stands off the ground on its legs. */
export const HIP = 38;
/** Each of a leg's two bones. */
export const BONE = 24;
/** How high a foot lifts as it swings forward. */
export const FOOT_LIFT = 11;

/** When things happen, in ms from the tap. */
export const W = {
  /** It shudders, then its legs grow and it rises on them. */
  riseFrom: 400,
  riseTo: 1_400,
  /** Out to the left. */
  outFrom: 1_400,
  outTo: 5_800,
  /** A jig, turning round halfway through it. */
  turn: 6_500,
  /** Back again. */
  backFrom: 7_200,
  backTo: 11_600,
  /** It sits down, and lands with a bump. */
  sitTo: 12_600,
  end: 12_900,
  /** Once the last puff of smoke it sent up on the way has gone (Scenery.tsx SMOKE_PERIOD). */
  done: 12_900 + 8_000,
} as const;

/** The cabin's middle, along its foot. */
export const CX = g.cabin.x + g.cabin.w / 2;
/** Its foot. (Plain numbers, so the UI thread's copies of these functions don't take all of
 * geometry.ts with them.) */
const CY = g.cabin.y;

function smoothAt(t: number): number {
  'worklet';
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

function shoreAt(x: number): number {
  'worklet';
  return 452 - 92 * smoothAt((x - 680) / 620) + 3.5 * Math.sin(x / 70);
}

/** The near shore's line (geometry.ts `ground`, levelled where the tent's pitched), on the UI thread. */
export function groundAt(x: number): number {
  'worklet';
  const off = Math.abs(x - 1040) - 42;
  const flat = 1 - smoothAt(off / (x < 1040 ? 36 : 70));
  const shore = shoreAt(x);
  return shore + (shoreAt(1040) - shore) * flat;
}

/** How far the ground at the cabin's foot is under the foot itself. */
const SINK = groundAt(CX) - CY;

/** 0 before `a`, 1 after `b`, eased between. */
function ease(x: number, a: number, b: number): number {
  'worklet';
  const c = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return c * c * (3 - 2 * c);
}

/** 0 to 1 through [a, b], unclamped. */
function through(x: number, a: number, b: number): number {
  'worklet';
  return (x - a) / (b - a);
}

/**
 * How far along a walk the body is, 0 to 1, for 0 to 1 of its time: it gets going over the first
 * part, keeps a steady pace, and slows to a stop.
 */
function pace(x: number): number {
  'worklet';
  const a = 0.14;
  const c = Math.min(1, Math.max(0, x));
  const top = 1 / (1 - a);
  if (c < a) return (top * c * c) / (2 * a);
  if (c > 1 - a) return 1 - (top * (1 - c) * (1 - c)) / (2 * a);
  return top * (c - a / 2);
}

/** Up past 1 a little as it springs up, and settled at 1. */
function springUp(p: number): number {
  'worklet';
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  const s = 1.6;
  const q = p - 1;
  return 1 + q * q * ((s + 1) * q + s);
}

export interface Body {
  /** How far it's walked from home, and how far its foot is from where it stands at home. */
  dx: number;
  dy: number;
  /** How far it rocks, in degrees, clockwise. */
  roll: number;
  /** The ground under its middle, for its shadow. */
  ground: number;
  /** Squashed on landing. */
  sx: number;
  sy: number;
  /** How grown its legs are, 0 (none) to 1. */
  legs: number;
  /** Strides walked since it last set off, for its feet. */
  phase: number;
  /** Which way it's going: -1 left, 1 right. */
  dir: -1 | 1;
  /** Which side its knees bend to, -1 left to 1 right (behind it as it walks: a bird's). */
  knees: number;
}

const HOME: Body = {
  dx: 0,
  dy: 0,
  roll: 0,
  ground: CY,
  sx: 1,
  sy: 1,
  legs: 0,
  phase: 0,
  dir: -1,
  knees: 1,
};

/** Where the cabin is and how it stands, `w` ms after the tap (or at home, before and after). */
export function bodyAt(w: number): Body {
  'worklet';
  if (!(w >= 0) || w >= W.end) return HOME;
  let dx = 0;
  let lift = 0;
  let roll = 0;
  let phase = 0;
  let dir: -1 | 1 = -1;
  let knees = 1;
  let legs = 0;
  let sx = 1;
  let sy = 1;
  let jitter = 0;
  if (w < W.riseFrom) {
    // A shudder, rattling faster as it goes.
    const s = w / W.riseFrom;
    jitter = Math.sin(w / 18) * 0.9 * Math.sin(Math.PI * s);
    roll = Math.sin(w / 23) * 1.2 * Math.sin(Math.PI * s);
    sy = 1 - 0.05 * Math.sin(Math.PI * s);
    sx = 1 + 0.03 * Math.sin(Math.PI * s);
  } else if (w < W.outFrom) {
    legs = springUp(through(w, W.riseFrom, W.riseTo));
    lift = HIP * legs;
  } else if (w < W.outTo) {
    const p = pace(through(w, W.outFrom, W.outTo));
    dx = -REACH * p;
    phase = (REACH * p) / STRIDE;
  } else if (w < W.backFrom) {
    // A jig: it bobs twice, rocking, and turns its knees about at the bottom of the second.
    const q = through(w, W.outTo, W.backFrom);
    dx = -REACH;
    lift = HIP - 7 * Math.sin(Math.PI * 2 * q) ** 2;
    roll = 4 * Math.sin(Math.PI * 4 * q);
    const turning = ease(w, W.turn - 250, W.turn + 250);
    dir = turning < 0.5 ? -1 : 1;
    // Its steps count afresh from the turn, so each foot is still where it was.
    phase = turning < 0.5 ? REACH / STRIDE : 0;
    knees = 1 - 2 * turning;
  } else if (w < W.backTo) {
    const p = pace(through(w, W.backFrom, W.backTo));
    dx = -REACH * (1 - p);
    phase = (REACH * p) / STRIDE;
    dir = 1;
    knees = -1;
  } else {
    dir = 1;
    knees = -1;
    phase = REACH / STRIDE;
    if (w < W.sitTo) {
      legs = 1 - ease(w, W.backTo, W.sitTo);
      lift = HIP * legs;
    } else {
      // Down with a bump.
      const s = through(w, W.sitTo, W.end);
      sy = 1 - 0.07 * Math.sin(Math.PI * s);
      sx = 1 + 0.05 * Math.sin(Math.PI * s);
    }
  }
  const out = w >= W.outFrom && w < W.outTo;
  if (out || (w >= W.backFrom && w < W.backTo)) {
    // Lumbering: it dips as each pair of feet comes down, and rocks from side to side, more once
    // it's got going.
    const x = out ? through(w, W.outFrom, W.outTo) : through(w, W.backFrom, W.backTo);
    const going = Math.min(1, x / 0.14, (1 - x) / 0.14);
    legs = 1;
    lift = HIP - 2.5 * going * (1 - Math.abs(Math.sin(Math.PI * 2 * phase)));
    roll = 2.5 * Math.sin(Math.PI * 2 * phase);
  }
  if (w >= W.outTo && w < W.backFrom) legs = 1;
  const dy = groundAt(CX + dx) - groundAt(CX) - lift;
  return {
    dx: dx + jitter,
    dy,
    roll,
    ground: groundAt(CX + dx) - SINK,
    sx,
    sy,
    legs,
    phase,
    dir,
    knees,
  };
}

/** Its four legs: where each meets the floor from the foot's middle, and its step's offset. */
export const LEGS = [
  // The far pair, behind the cabin, a little higher and drawn darker.
  { x: -18, y: -3, offset: 0.5, near: false },
  { x: 34, y: -3, offset: 0, near: false },
  { x: -30, y: 0, offset: 0, near: true },
  { x: 26, y: 0, offset: 0.5, near: true },
] as const;

export interface Leg {
  hip: [number, number];
  knee: [number, number];
  foot: [number, number];
}

/** Where one of its legs' joints are, in the land, for the body `b`. */
export function legAt(b: Body, leg: (typeof LEGS)[number]): Leg {
  'worklet';
  const px = CX + b.dx;
  const py = CY + b.dy;
  const r = (b.roll * Math.PI) / 180;
  const hip: [number, number] = [
    px + leg.x * Math.cos(r) - leg.y * Math.sin(r),
    py + leg.x * Math.sin(r) + leg.y * Math.cos(r),
  ];
  // A trot: from where the foot comes down, the ground slides back under it a whole step, and it
  // lifts and swings forward again. Either side of the hip by a quarter stride at most.
  const p = (((b.phase + leg.offset) % 1) + 1) % 1;
  const along = p < 0.5 ? 0.25 - p : p - 0.75;
  const up = p < 0.5 ? 0 : FOOT_LIFT * Math.sin(Math.PI * 2 * (p - 0.5));
  const fx = px + leg.x + b.dir * STRIDE * along * b.legs;
  const foot: [number, number] = [fx, groundAt(fx) - SINK + leg.y - up * b.legs];
  // The knee, either side of the line from hip to foot, as far out as the bones reach.
  const vx = foot[0] - hip[0];
  const vy = foot[1] - hip[1];
  const d = Math.max(0.001, Math.hypot(vx, vy));
  const bone = BONE * b.legs;
  const out = d / 2 >= bone ? 0 : Math.sqrt(bone * bone - (d / 2) * (d / 2));
  const knee: [number, number] = [
    (hip[0] + foot[0]) / 2 + (b.knees * out * vy) / d,
    (hip[1] + foot[1]) / 2 - (b.knees * out * vx) / d,
  ];
  return { hip, knee, foot };
}

/** How long ago the walk started, on the scene's clock, which wraps every `loop` ms; -1 if it hasn't. */
export function since(clock: number, at: number, loop: number): number {
  'worklet';
  if (at < 0) return -1;
  return (((clock - at) % loop) + loop) % loop;
}

/** Whether the cabin's up and off its spot (on its legs, `w` ms after the tap). */
export function away(w: number): boolean {
  'worklet';
  return w >= 0 && w < W.end;
}
