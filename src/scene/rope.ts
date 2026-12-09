// Back up to the balloon (./Climber.tsx): a tap on the tent and a skydiver ducks out of it, walks
// round the lake's end and along the hills to under the balloon, where the balloonist leans out
// over the rim and drops a rope; they climb it hand over hand and over the rim into the basket.
// Once the last one's in, the rope's hauled back up. Taps close together send several, who share
// one rope, a little apart on it.
//
// Pure, with no app imports, so vitest can load it. `anchorAt` is a worklet: it reads where the
// rope's tied on the UI thread, every frame.
import { ground, hill } from './geometry';
import { DOOR, LAKE_END, heightAt, walk, type Place, type Walk } from './party';

/** Ducking out of the tent's door, in seconds. */
export const OUT = 0.5;
/** The balloonist leaning out over the rim before the rope goes down, and the rope's fall. */
export const LEANS = 0.6;
export const DROP = 0.9;
/** From reaching the rope (or the rope reaching them) to setting off up it. */
export const GRAB = 0.3;
/** The least time between two setting off up the rope, so each has the rope to themselves for a
 * body's length. */
export const GAP = 0.9;
/** From their hands on the rim to in the basket. */
export const OVER = 0.7;
/** Hauling the rope back up, hand over hand, once the last one's in, and the wait before. */
export const HAUL = 1.4;
const HAULS_AFTER = 0.3;
/** How many may be out of the tent and on their way up at once. */
export const MOST = 16;
/** How far down the hills' face from their crest they walk, in the land's units. */
const ON_HILLS = 8;
/** Where they walk along the hills, a waypoint every so far, so they follow the crest's rise and
 * fall rather than cutting across the sky. */
const ALONG = 40;

/** A climb, up the rope, covers this share of their height a second. */
const CLIMB = 1.4;
/** Each pull hand over hand lifts them this share of their height. */
export const PULL = 0.35;

/**
 * Where the rope comes down for an anchor over the land's x: on the hills' face beyond the lake,
 * or, past the lake's end, on the meadow.
 */
export function ropeFoot(x: number): Place {
  if (x >= LAKE_END) return { x, y: ground(x) - 4 };
  return { x, y: hill(x) + ON_HILLS };
}

/**
 * The way from the tent's door to the rope's foot, round the lake's end and along the hills,
 * arriving `tall` (the size of the skydivers up by the balloon, so they're that size on the rope).
 * Smaller with the distance across the meadow, then a steady size along the hills: by the land's
 * depth alone, the hills over the lake's middle are so near the horizon that anyone there was a
 * dot.
 */
export function toRope(foot: Place, tall: number, most = 12): Walk {
  if (foot.x >= LAKE_END) {
    const off = tall - heightAt(foot);
    return walk(DOOR, heightAt(DOOR), [foot], most, (p, done, total) => {
      return heightAt(p) + (off * done) / Math.max(1, total);
    });
  }
  const legs: Place[] = [{ x: LAKE_END, y: hill(LAKE_END) + ON_HILLS }];
  for (let x = LAKE_END - ALONG; x > foot.x + ALONG / 2; x -= ALONG) {
    legs.push({ x, y: hill(x) + ON_HILLS });
  }
  legs.push(foot);
  // Across the meadow to the lake's end, by the land's depth; along the hills, steadily on to
  // their size on the rope.
  const there = heightAt(legs[0]);
  const meadow = Math.hypot(legs[0].x - DOOR.x, legs[0].y - DOOR.y);
  return walk(DOOR, heightAt(DOOR), legs, most, (p, done, total) => {
    if (done <= meadow) return heightAt(p);
    return there + ((tall - there) * (done - meadow)) / Math.max(1, total - meadow);
  });
}

/** How long a climb takes up `span` points of rope for someone `tall` points tall. */
export function climbSeconds(span: number, tall: number) {
  return Math.min(6, Math.max(1.8, span / (CLIMB * Math.max(1, tall))));
}

/** The rope while it's down (or on its way down), in seconds on one clock. */
export interface Session {
  /** When the balloonist leans out, the rope starts down, and it's all the way down. */
  leans: number;
  drops: number;
  down: number;
  /** When it starts being hauled up: after the last one's in. */
  hauls: number;
  /** When the last one set off up it. */
  last: number;
}

/** One climber's turn on the rope, in seconds on the same clock. */
export interface Turn {
  /** When the rope's down for them to take. */
  reaches: number;
  climbs: number;
  /** Hands on the rim, and in the basket. */
  top: number;
  aboard: number;
}

/**
 * Someone arriving at the rope's foot at `arrives` (`now` being when they set off), to climb for
 * `climb` seconds: their turn, and the rope's session with them in it. A rope that'll still be
 * down when they get there waits for them too; otherwise the balloonist drops it afresh as they
 * come.
 */
export function onto(
  session: Session | null,
  now: number,
  arrives: number,
  climb: number,
): { session: Session; turn: Turn; fresh: boolean } {
  const fresh = !session || arrives >= session.hauls;
  let s: Session;
  if (fresh) {
    // As they come up under the balloon, the balloonist sees them and leans out; the rope's
    // down a moment after they're there (and if it's only just being hauled up, it goes back
    // down once that's begun).
    const drops = Math.max(now + LEANS, arrives - 0.2, session ? session.hauls + 0.1 : -Infinity);
    s = { leans: drops - LEANS, drops, down: drops + DROP, hauls: Infinity, last: -Infinity };
  } else {
    s = session;
  }
  const climbs = Math.max(arrives + GRAB, s.down + GRAB, s.last + GAP);
  const top = climbs + climb;
  const aboard = top + OVER;
  const hauls = Math.max(fresh ? -Infinity : s.hauls, aboard + HAULS_AFTER);
  return {
    session: { ...s, hauls, last: climbs },
    turn: { reaches: s.down, climbs, top, aboard },
    fresh,
  };
}

/** A climb's progress up the rope at `u` (0 to 1 of its time): a surge with each pull. */
export function climbed(u: number, pulls: number) {
  'worklet';
  const n = Math.max(1, pulls);
  const at = Math.min(1, Math.max(0, u)) * n;
  const i = Math.min(n - 1, Math.floor(at));
  const f = at - i;
  return (i + f * f * (3 - 2 * f)) / n;
}

/** The balloon's drawing, as ./Scenery.tsx Balloon lays it out: its box and its float. */
export interface BalloonBox {
  left: number;
  top: number;
  /** Points to the drawing's unit (it's 80 by 120). */
  k: number;
  /** How far it rises when lightened, in points. */
  lift: number;
}

/** The balloon's box for its drawing `size` points across at `left`, `top`. */
export function boxFor(left: number, top: number, size: number): BalloonBox {
  return { left, top, k: size / 80, lift: size * 0.3 };
}

/** Where the rope's tied: the basket rim's right-hand end, in the drawing's units. */
const TIED = { x: 48, y: 100 };
/** The balloon's float, its period in ms, and the drawing's middle, which it turns about. */
const FLOAT = 12_000;
const MIDDLE = { x: 40, y: 60 };

/**
 * Where the rope's tied, in the band's points, as the balloon floats on the scene's `clock`,
 * rocked `rock` degrees and lightened `lighter` (./Scenery.tsx Balloon's float).
 */
export function anchorAt(clock: number, rock: number, lighter: number, b: BalloonBox) {
  'worklet';
  const c = ((clock % FLOAT) + FLOAT) % FLOAT;
  const t = 0.5 - 0.5 * Math.cos((c / FLOAT) * Math.PI * 2);
  const turn = ((-2 + t * 4 + rock) * Math.PI) / 180;
  const ox = (TIED.x - MIDDLE.x) * b.k;
  const oy = (TIED.y - MIDDLE.y) * b.k;
  return {
    x: b.left + MIDDLE.x * b.k + t * 8 + ox * Math.cos(turn) - oy * Math.sin(turn),
    y:
      b.top +
      MIDDLE.y * b.k -
      t * 12 -
      lighter * b.lift +
      ox * Math.sin(turn) +
      oy * Math.cos(turn),
  };
}

/** Where the rope's tied at rest: the balloon halfway up its float, upright. */
export function anchorAtRest(b: BalloonBox) {
  return anchorAt(FLOAT / 4, 0, 0, b);
}
