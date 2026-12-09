// The fire crew (./FireCrew.tsx draws it): when the woods catch fire (./blaze.ts), three fire
// trucks come zooming along the road from the right, the first knocking the parked van flying
// (`knock`: the van bounces off whatever truck runs into it, coming or going), and pull up below
// the cabin. A bear, their chief, gets down and directs them through a megaphone, and the crew,
// bears in turnout coats and ranger hats like the chief's, lope up the meadow and hose the pines
// about the cabin out one after another. The pines they put out stand charred
// instead of burning down (`SAVED`, ./blaze.ts `treeAt`), but the far ridge is out of their reach:
// they all look up at it worried (`fret`) till the rain puts it out, then cheer, climb back
// aboard, and the trucks drive off to the left.
//
// Pure numbers, worked out on the UI thread a frame at a time from the fire's time (`t`, ms since
// the woods caught), so vitest can load it (./brigade.test.ts).
import { T, ease } from './blaze';
import * as g from './geometry';
import { VAN, VAN_FOOT, VAN_PARK_X } from './van';

/** The road the trucks drive along, and where the crew get down onto it, in the land's units. */
export const ROAD = g.H - VAN_FOOT;

/** A fire truck's drawing, facing left: its length and height, in the land's units; and how high
 * its roof is, the top of the ladder along it (its cab's roof is a unit under that), which is what
 * the van lands on. */
export const TRUCK = { w: 140, h: 64, roof: 57 };

/** Where they all come in from, the trucks' fronts, off the land's right edge. */
const FROM = g.W + 150;

/** The parked van's front, which the first truck's front bops. */
export const VAN_FRONT = VAN_PARK_X + VAN.front;

/** When things happen, in ms from the woods catching. */
export const C = {
  /** The first truck comes in at full tilt, braking into the van, and on to a stop. */
  firstIn: 300,
  bop: 800,
  firstStops: 1_650,
  /** The others come in after it and pull up behind. */
  nextIn: 650,
  nextStep: 350,
  pullIn: 1_000,
  /** The bear gets down and calls the crew on, and gets back in after they've all cheered. */
  chiefOut: 1_700,
  chiefDown: 2_000,
  chiefIn: 10_400,
  chiefAboard: 10_900,
  /** Everyone cheers once the rain has put the ridge out. */
  cheers: T.rainedOut,
  /** Running up the meadow, and back down to the trucks. */
  run: 700,
  /** Each pine hosed for this long; it goes out this long after the water first reaches it. */
  hose: 800,
  takes: 400,
  /** The crew go back to their trucks, then the trucks drive off, one after another. */
  back: 10_200,
  leave: 11_300,
  leaveStep: 300,
  away: 1_700,
} as const;

/** Each truck's front when it's pulled up, first (leftmost) to last. */
export const STOPS = [1_000, 1_150, 1_300];

/** Where truck i's front is at t, and whether it's moving. */
export function truckAt(t: number, i: number): { x: number; moving: number } {
  'worklet';
  const stop = STOPS[i];
  const leaves = C.leave + i * C.leaveStep;
  if (t >= leaves) {
    const p = Math.min(1, (t - leaves) / C.away);
    // Off to the left, gathering speed, well out of the band.
    return { x: stop - p * p * (stop + TRUCK.w + 900), moving: p < 1 ? 1 : 0 };
  }
  if (i === 0) {
    if (t < C.firstIn) return { x: FROM, moving: 0 };
    // Flat out, braking hard as it gets to the van, and on at the same speed after, slowing.
    if (t < C.bop) {
      const p = (t - C.firstIn) / (C.bop - C.firstIn);
      return { x: FROM + (VAN_FRONT - FROM) * (p + 0.4 * p * (1 - p)), moving: 1 };
    }
    const p = Math.min(1, (t - C.bop) / (C.firstStops - C.bop));
    const q = 1 - (1 - p) ** 2;
    return { x: VAN_FRONT + (stop - VAN_FRONT) * q, moving: p < 1 ? 1 : 0 };
  }
  const enters = C.nextIn + (i - 1) * C.nextStep;
  if (t < enters) return { x: FROM, moving: 0 };
  const p = Math.min(1, (t - enters) / C.pullIn);
  return { x: FROM + (stop - FROM) * (1 - (1 - p) ** 3), moving: p < 1 ? 1 : 0 };
}

/** The pines about the cabin, in g.pines' order (see ./geometry.ts). */
const PINE = g.pines.map((pine) => ({ x: pine.x, flames: pine.y - pine.h * 0.45 }));

/**
 * The crew: which truck each rides in and when they get down; where they stand to hose, in front
 * of and to the left of their pines; and the pines they hose (indices into g.pines), in turn,
 * from when.
 */
const CREW_PLAN = [
  { truck: 0, out: 1_750, x: 1_080, pines: [6, 5], from: 2_600 },
  { truck: 1, out: 1_850, x: 1_245, pines: [0, 1], from: 2_700 },
  { truck: 2, out: 2_100, x: 1_428, pines: [2, 3], from: 2_950 },
  { truck: 2, out: 2_250, x: 1_536, pines: [4], from: 3_300 },
];

export const CREW = CREW_PLAN.map((c) => ({
  ...c,
  /** Where they stand, feet, in front of the pines. */
  y: g.ground(c.x) + 16,
  /** Where they get down from their truck: by its cab door. */
  door: STOPS[c.truck] + 30,
  /** What they aim at: each pine's flames, and from when to when. */
  aims: c.pines.map((pine, j) => ({
    pine,
    x: PINE[pine].x,
    y: PINE[pine].flames,
    from: c.from + j * C.hose,
    to: c.from + (j + 1) * C.hose,
  })),
}));

/** When each pine about the cabin is put out by the crew (./blaze.ts `treeAt`'s `doused`). */
export const SAVED: number[] = g.pines.map((_, i) => {
  for (const c of CREW) for (const a of c.aims) if (a.pine === i) return a.from + C.takes;
  return 1e9;
});

/** Where one of the crew is and what they're doing, in the land's units. */
export interface CrewState {
  x: number;
  y: number;
  /** 1 looking right, -1 left. */
  face: number;
  /** Whether they're out of the truck. */
  shown: number;
  /** Running, 0 or 1, and how far through their stride. */
  running: number;
  stride: number;
  /** Up off the ground, as a share of their height (hops for joy, and the lope). */
  hop: number;
  /** Hosing: which of their aims (index), or -1; and how far into it, in ms. */
  aim: number;
  into: number;
  /** Arms up, cheering, 0 to 1. */
  cheer: number;
  /** Rocking from foot to foot, worried, in degrees. */
  sway: number;
}

/**
 * A worried rocking from foot to foot, in degrees, for one done with their own work from `from`
 * while the ridge still burns: it comes on gently, and stops as the rain puts it out.
 */
function fret(t: number, from: number, seed: number): number {
  'worklet';
  if (t < from || t >= C.cheers) return 0;
  return ease(t, from, from + 400) * Math.sin(t / 130 + seed * 1.7) * 3.5;
}

export function crewAt(t: number, i: number): CrewState {
  'worklet';
  const c = CREW[i];
  const hidden = {
    x: c.door,
    y: ROAD,
    face: 1,
    shown: 0,
    running: 0,
    stride: 0,
    hop: 0,
    aim: -1,
    into: 0,
    cheer: 0,
    sway: 0,
  };
  if (t < c.out || t >= C.back + C.run) return hidden;
  const lope = (p: number) => Math.abs(Math.sin(p * Math.PI * 5));
  // Down from the truck, and up the meadow to their place.
  if (t < c.out + C.run) {
    const p = (t - c.out) / C.run;
    const e = ease(p, 0, 1);
    return {
      ...hidden,
      x: c.door + (c.x - c.door) * e,
      y: ROAD + (c.y - ROAD) * e,
      shown: 1,
      running: 1,
      stride: p * 5,
      hop: 0.08 * lope(p),
    };
  }
  // Back down to it.
  if (t >= C.back) {
    const p = (t - C.back) / C.run;
    const e = ease(p, 0, 1);
    return {
      ...hidden,
      x: c.x + (c.door - c.x) * e,
      y: c.y + (ROAD - c.y) * e,
      face: -1,
      shown: p < 0.92 ? 1 : 0,
      running: 1,
      stride: p * 5,
      hop: 0.08 * lope(p),
    };
  }
  const there = { ...hidden, x: c.x, y: c.y, shown: 1 };
  for (let j = 0; j < c.aims.length; j++) {
    const a = c.aims[j];
    // Hosing on a moment past each pine's turn, as the water stops.
    if (t >= a.from && t < a.to) return { ...there, aim: j, into: t - a.from };
  }
  if (t >= C.cheers) {
    // The rain's put the woods out: hops for joy, arms up.
    const s = (t - C.cheers) / 1000;
    return {
      ...there,
      cheer: ease(t, C.cheers, C.cheers + 300),
      hop: 0.18 * Math.abs(Math.sin(s * Math.PI * 1.6)),
    };
  }
  // Their pines out, and the ridge still burning out of reach.
  return { ...there, sway: fret(t, c.aims[c.aims.length - 1].to, i) };
}

/** The chief: where, and how much they're pointing the crew on (0 to 1) or cheering. */
export interface ChiefState {
  x: number;
  y: number;
  shown: number;
  /** Walking, and how far through their stride. */
  walking: number;
  stride: number;
  /** Calling the crew on through the megaphone, arm out toward the pines; or waving. */
  calling: number;
  wave: number;
  /** Up off the ground for joy, as a share of their height; rocking, worried, in degrees. */
  hop: number;
  sway: number;
}

/** When the last of the crew stops hosing: the chief stops calling them on, and frets. */
const HOSED = Math.max(...CREW.map((c) => c.aims[c.aims.length - 1].to));

/** Where the chief stands: in front of the first truck's cab, on the road. */
export const CHIEF_X = STOPS[0] - 22;

export function chiefAt(t: number): ChiefState {
  'worklet';
  const door = STOPS[0] + 30;
  const hidden = {
    x: door,
    y: ROAD,
    shown: 0,
    walking: 0,
    stride: 0,
    calling: 0,
    wave: 0,
    hop: 0,
    sway: 0,
  };
  if (t < C.chiefOut || t >= C.chiefAboard) return hidden;
  if (t < C.chiefDown) {
    const p = (t - C.chiefOut) / (C.chiefDown - C.chiefOut);
    return {
      ...hidden,
      x: door + (CHIEF_X - door) * ease(p, 0, 1),
      shown: 1,
      walking: 1,
      stride: p * 3,
    };
  }
  if (t >= C.chiefIn) {
    const p = (t - C.chiefIn) / (C.chiefAboard - C.chiefIn);
    return {
      ...hidden,
      x: CHIEF_X + (door - CHIEF_X) * ease(p, 0, 1),
      shown: p < 0.9 ? 1 : 0,
      walking: 1,
      stride: p * 3,
    };
  }
  const calling = ease(t, C.chiefDown, C.chiefDown + 250) * (1 - ease(t, HOSED, HOSED + 300));
  const wave = ease(t, C.cheers, C.cheers + 300);
  const hop = wave > 0 ? 0.12 * Math.abs(Math.sin(((t - C.cheers) / 1000) * Math.PI * 1.6)) : 0;
  return { ...hidden, x: CHIEF_X, shown: 1, calling, wave, hop, sway: fret(t, HOSED, 5) };
}

/** When the trucks are all gone, and the van can go back to its spot. */
export const ALL_GONE = C.leave + (STOPS.length - 1) * C.leaveStep + C.away;

/** A frame, in ms: the van's own physics (./Scenery.tsx Van) runs a frame at a time. */
const FRAME = 1000 / 60;
/** How much of their closing speed the van bounces back with, off a truck. */
export const BOUNCE_BACK = 0.45;
/** How much of a moving truck's own speed it's slammed on with as well, over and above that:
 * a truck driving into it sends it flying, one standing still only bounces it back. */
export const SLAM = 1.1;

/** The van on the road: its drawing's left edge, how far up off the road (negative) now and a
 * frame ago, and how fast it's going, in the land's units a frame. */
export interface VanAt {
  left: number;
  y: number;
  was: number;
  vx: number;
  vy: number;
}

/** The van after a truck's had it: where (its left edge, and up off the road), and moving how. */
export interface Knocked {
  left: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
}

/**
 * The van against the trucks at t, as solid as they are: it's never where one is. A truck that
 * runs into it, or that it runs into, pushes it out of the way to the side it came at it from, and
 * it bounces off: a moving truck slams it on well over twice as fast as it's going, up off its
 * wheels and spinning, to bounce off the band's edge (./vanMotion.ts); or, pinned there, out past
 * it, where it stays out of sight till they've gone. One coming
 * down onto a truck's end, its middle past it, tips off it. Null if no truck is where it is.
 */
export function knock(van: VanAt, t: number): Knocked | null {
  'worklet';
  const roof = -TRUCK.roof;
  for (let i = 0; i < STOPS.length; i++) {
    const front = truckAt(t, i).x;
    if (van.left + VAN.front <= front || van.left + VAN.back >= front + TRUCK.w) continue;
    if (van.y <= roof) continue;
    const tvx = truckAt(t + FRAME, i).x - front;
    // The side it came at it from, by how they're moving against each other: a truck that's got
    // past the van's middle between two frames (they can be 50 ms apart) still shoves it on ahead,
    // not out its back. Only if neither's moving against the other, the side its middle is on.
    const against = van.vx - tvx;
    const side =
      Math.abs(against) > 0.5
        ? against > 0
          ? -1
          : 1
        : van.left + (VAN.back + VAN.front) / 2 < front + TRUCK.w / 2
          ? -1
          : 1;
    // Coming down onto its roof with its middle past its end (its middle over the roof, it lands
    // on it: `roofUnder`): tipped off it, toward that end.
    if (van.was <= roof + 0.5) {
      return {
        left: van.left,
        y: roof,
        vx: tvx + side * 4,
        vy: -Math.max(3, Math.abs(van.vy) * 0.4),
        spin: side * 6,
      };
    }
    const left = side < 0 ? front - VAN.front : front + TRUCK.w - VAN.back;
    // How fast they're coming together; if they're not, it's only pushed clear.
    const closing = side < 0 ? van.vx - tvx : tvx - van.vx;
    // Flying, but never faster than can be followed, unless that's what it takes to stay ahead.
    const most = Math.max(30, Math.abs(tvx) + 4);
    const vx =
      closing > 0
        ? side *
          Math.min(most, side * (tvx + side * (BOUNCE_BACK * closing + SLAM * Math.abs(tvx))))
        : van.vx;
    return {
      left,
      y: van.y,
      vx,
      vy: closing > 1 ? -Math.min(20, 5 + closing * 1.1 + Math.abs(tvx) * 0.4) : van.vy,
      spin: Math.max(-24, Math.min(24, vx * 1.2)),
    };
  }
  return null;
}

/**
 * The truck whose roof the van's on, or over (its left edge at `left`, its height `y`), at t:
 * how fast it's going, in the land's units a frame; null if its middle's over none. It lands on
 * that roof as on the road, and rides along on it (./vanMotion.ts).
 */
export function roofUnder(left: number, y: number, t: number): { tvx: number } | null {
  'worklet';
  if (y > -TRUCK.roof + 0.5) return null;
  const middle = left + (VAN.back + VAN.front) / 2;
  for (let i = 0; i < STOPS.length; i++) {
    const front = truckAt(t, i).x;
    if (middle >= front && middle <= front + TRUCK.w) {
      return { tvx: truckAt(t + FRAME, i).x - front };
    }
  }
  return null;
}

/**
 * Where the van waits once it's come to a stop, while the trucks are there: its drawing's left
 * edge, well clear of the chief in front of the first truck (or further off, if that's where it
 * came to a stop). It backs up to here if it stopped nearer them.
 */
export const VAN_ASIDE = CHIEF_X - 21 - 120 - VAN.front;
