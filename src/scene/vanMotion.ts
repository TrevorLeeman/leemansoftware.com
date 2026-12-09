// The van moving by itself (./Scenery.tsx Van): held in a hand, flying free and tumbling, backing
// out of the fire trucks' way and waiting there, driving back to its spot or on its way, and going
// up a thief's beam (./ufo.ts `chase`), with the fire trucks solid all the while (./brigade.ts `knock`). One frame at a time on the UI
// thread, in the same frame the trucks are drawn in, so it's never drawn where a truck is: run
// from the JS thread, it read the fire's time from the UI thread every frame (which held the JS
// thread, and everything else on it, up while the woods burned), and was drawn a frame or more
// after the trucks it had dodged had moved on.
//
// Pure, with no app imports, so vitest can load it (./vanMotion.test.ts).
import { ALL_GONE, STOPS, TRUCK, VAN_ASIDE, knock, roofUnder } from './brigade';
import { landedStill, sunk, tumble, type Room, type Thrown } from './moves';
import { VAN } from './van';

/** What it's doing: in a hand, flying free, backing out of the trucks' way, going back to its
 * spot (or on its way, driving by), pulling into its spot for a thief, going up their beam, in
 * their saucer, or nothing (where the scene puts it). */
export type VanMode = 'held' | 'free' | 'aside' | 'home' | 'pull' | 'beamed' | 'aboard' | null;

/** Where it is, from where it was taken, and how it's moving, in the land's units. */
export const AT_SPOT: Thrown = { x: 0, y: 0, vx: 0, vy: 0, turn: 0, spin: 0 };

export interface VanState {
  mode: VanMode;
  at: Thrown;
  /** How many frames it's lain still, flying free. */
  still: number;
}

/** What's round it this frame, in the land's units. */
export interface VanWorld {
  /** Where it was taken from: its drawing's left edge. */
  base: number;
  /** How far it can go from there: the band's edges and top. */
  room: Room;
  /** The fire's time in this frame (./brigade.ts), or -1. */
  fire: number;
  /** Where the hand has it, while it's held. */
  hand: { x: number; y: number } | null;
  /** Driving by, rather than parked. */
  driving: boolean;
  /** Its spot, from where it was taken. */
  home: number;
  /** How far it drives in a frame. */
  drive: number;
  /** Where it's out of the band on the right, driving on, from where it was taken. */
  gone: number;
  /** A thief's after it: it waits where it comes to rest for their saucer, rather than going back
   * to its spot or out of the trucks' way. */
  thief?: boolean;
  /** A thief's beam on it, open: where it takes it, from where it was taken (its left edge, for its
   * middle under the saucer) and up to (into the saucer's belly); null if there's none. */
  beam?: { x: number; y: number } | null;
}

/** How fast it goes up a beam, in the land's units a frame, and how fast it gets up to that. */
export const LIFT = 0.55;
const LIFT_PICKUP = 0.03;
/** How far either side of being under a beam it's caught by it, in the land's units. */
const CAUGHT = VAN.w * 0.35;

/** How far up a beam it is, 0 (on the road) to 1 (in the saucer). */
export function upBeam(y: number, beamY: number): number {
  'worklet';
  return beamY < 0 ? Math.min(1, Math.max(0, y / beamY)) : 1;
}

export interface VanStep {
  state: VanState;
  /** How hard it hit something, for a squash on its springs (0 if it didn't). */
  thud: number;
  /** Knocked out of the hand by a truck. */
  dropped: boolean;
  /** Done: back in its spot, out of the band driving on, or up a thief's beam into their
   * saucer. */
  done: 'home' | 'out' | 'aboard' | null;
}

/** Whether the fire trucks are about at `fire` (coming, stopped or going). */
export function trucksOut(fire: number): boolean {
  'worklet';
  return fire >= 0 && fire < ALL_GONE;
}

/**
 * Whether it's out of sight past either of the band's edges. Shoved there by a truck, it stays
 * there, out of the trucks' way, rather than coming back through them.
 */
export function pastEdge(x: number, room: Room): boolean {
  'worklet';
  return x <= room.left - VAN.w + 0.5 || x >= room.right + VAN.w - 0.5;
}

/** One frame (`f` of them, at 60 a second) of it moving by itself. */
export function stepVan(s: VanState, w: VanWorld, f: number): VanStep {
  'worklet';
  let { mode, at, still } = s;
  let thud = 0;
  let dropped = false;
  let done: VanStep['done'] = null;
  const out = trucksOut(w.fire);
  const { room, base } = w;
  // The band's sides hold it, and it bounces off them, back into the trucks to be slammed again,
  // till they've stopped and it's lost its speed. Pinned against one by a truck and shoved out past
  // it, it carries on out of sight and stays there till they've gone.
  const reach: Room = {
    left: at.x < room.left ? -Infinity : room.left,
    right: at.x > room.right ? Infinity : room.right,
    top: room.top,
  };

  /** The trucks are solid: if one's where `t` is (`was` its height a frame ago), it's knocked out
   * of the way, or off its roof, and how it moves after; null if none is. */
  const knocked = (t: Thrown, was: number): Thrown | null => {
    if (!out || pastEdge(t.x, room)) return null;
    const hit = knock({ left: base + t.x, y: t.y, was, vx: t.vx, vy: t.vy }, w.fire);
    if (!hit) return null;
    if (Math.abs(hit.vx - t.vx) > 4) thud = Math.max(thud, 18);
    return { ...t, x: hit.left - base, y: hit.y, vx: hit.vx, vy: hit.vy, spin: hit.spin };
  };
  // Where it waits for them: a good way off from them, or, stopped partly past the band's edge,
  // the rest of the way past it, out of sight.
  const asideAt =
    at.x < room.left
      ? room.left - VAN.w
      : at.x > room.right
        ? room.right + VAN.w
        : Math.min(room.right, Math.max(room.left, VAN_ASIDE - base));
  /** The truck it's on the roof of, or over. */
  const deck = (t: Thrown) =>
    out && !pastEdge(t.x, room) ? roofUnder(base + t.x, t.y, w.fire) : null;

  // Under a thief's open beam, whatever it's doing, it's caught by it (a hand's grip is firmer).
  const beam = w.beam ?? null;
  if (
    beam &&
    mode !== 'beamed' &&
    mode !== 'aboard' &&
    mode !== 'held' &&
    Math.abs(at.x - beam.x) < CAUGHT
  ) {
    mode = 'beamed';
    still = 0;
  }

  // On its way home or driving off when the fire trucks come: it doesn't go where they'll stop.
  // Short of them it backs off out of their way; past them, it's where they'll hit it.
  if (mode === 'home' && out) {
    const nearSide = base + at.x + VAN.front < STOPS[0] - 40;
    mode = nearSide && !w.driving ? 'aside' : 'free';
    if (!w.driving) at = { ...at, vx: 0 };
    still = 0;
  }

  if (mode === 'held') {
    if (w.hand) {
      const gx = Math.max(room.left, Math.min(room.right, w.hand.x));
      const gy = Math.max(room.top, Math.min(0, w.hand.y));
      const pull = 1 - 0.6 ** f;
      const x = at.x + (gx - at.x) * pull;
      // Over a truck, its roof holds it up.
      const floor = deck(at) ? -TRUCK.roof : 0;
      const y = Math.min(floor, at.y + (gy - at.y) * pull);
      const vx = (x - at.x) / f;
      const tilt = Math.max(-28, Math.min(28, vx * 2.4));
      const turn = at.turn + (tilt - at.turn) * (1 - 0.7 ** f);
      // Swung along the road, tilted, it's lifted clear of it on its lowest corner.
      const lifted = Math.min(y, floor - sunk(turn));
      const moved = { x, y: lifted, vx, vy: (lifted - at.y) / f, turn, spin: 0 };
      // A fire truck running into it knocks it out of the hand.
      const struck = knocked(moved, at.y);
      if (struck) {
        dropped = true;
        mode = 'free';
      }
      at = struck ?? moved;
    }
  } else if (mode === 'free') {
    // On a truck's roof, or over it, it lands and rolls on it as on the road, going along with it.
    const on = deck(at);
    let next = tumble(at, reach, f);
    if (on) {
      const rel = tumble({ ...at, y: at.y + TRUCK.roof, vx: at.vx - on.tvx }, reach, f);
      const to = rel.to;
      next = {
        to: { ...to, x: to.x + on.tvx * f, y: to.y - TRUCK.roof, vx: to.vx + on.tvx },
        landed: rel.landed,
      };
    }
    const struck = knocked(next.to, at.y);
    const was = at;
    at = struck ?? next.to;
    if (!struck && next.landed > 5) thud = Math.max(thud, next.landed);
    // Off a side of the band, hard.
    const wall = next.to.x === reach.left || next.to.x === reach.right;
    if (!struck && wall && Math.abs(was.vx) > 4) thud = Math.max(thud, Math.abs(was.vx) * 0.8);
    still = !struck && landedStill(next.to) ? still + f : 0;
    // A moment's pause where it landed, then home; or, while the fire trucks are about, back out
    // of their way (if it's nearer them than its spot to wait in, and on their near side) and wait
    // there; past the band's edge, it waits there.
    if (still > 36 && !w.thief) {
      const nearSide = base + was.x < STOPS[0];
      if (!out) {
        mode = 'home';
        // From out of sight, it comes back from just past the band's edge.
        if (pastEdge(at.x, room)) {
          const edge = at.x < room.left ? room.left - VAN.w : room.right + VAN.w;
          at = { ...at, x: edge };
        }
      } else if (pastEdge(at.x, room)) {
        // Out of sight: it waits there.
      } else if (at.x < room.left || at.x > room.right || (nearSide && at.x > asideAt + 0.5)) {
        mode = 'aside';
      }
    }
  } else if (mode === 'aside') {
    // To its spot to wait in, out of the fire trucks' way: backing up to it, or driving up to it
    // from where it was, slowing as it gets there; unless a truck hits it on the way.
    const d = asideAt - at.x;
    const cruise = d > 0 ? Math.max(3, w.drive) : 3;
    const step =
      Math.sign(d) * Math.min(Math.abs(d), Math.min(cruise, 0.6 + Math.abs(d) * 0.03) * f);
    const moving = { ...at, x: at.x + step, vx: step / f };
    const struck = knocked(moving, at.y);
    at = struck ?? { ...moving, vx: 0 };
    if (struck || moving.x === asideAt) {
      still = 0;
      mode = 'free';
    }
  } else if (mode === 'home' && w.driving) {
    // On its way again at its driving speed, out of the band, and back on the road when it next
    // comes round.
    const x = at.x + w.drive * f;
    at = { ...at, x };
    if (x >= w.gone) {
      mode = null;
      done = 'out';
    }
  } else if (mode === 'beamed') {
    if (!beam) {
      // The beam's shut on it: it falls.
      mode = 'free';
      still = 0;
    } else {
      // Drawn in under the saucer, and up, swaying, at a steady pace; but still as solid to the
      // trucks as ever, and one that runs into it knocks it out of the beam.
      still += f;
      const sway = Math.sin(still * 0.07);
      const x = at.x + (beam.x + sway * 4 - at.x) * (1 - 0.92 ** f);
      const vy = Math.max(-LIFT, Math.min(at.vy, 2) - LIFT_PICKUP * f);
      const y = Math.max(beam.y, at.y + vy * f);
      const turn = at.turn + (sway * 7 - at.turn) * (1 - 0.94 ** f);
      const moving = { x, y, vx: (x - at.x) / f, vy: (y - at.y) / f, turn, spin: 0 };
      const struck = knocked(moving, at.y);
      if (struck) {
        dropped = true;
        mode = 'free';
        still = 0;
        at = struck;
      } else if (y <= beam.y + 0.5) {
        at = { ...moving, vx: 0, vy: 0 };
        mode = 'aboard';
        done = 'aboard';
      } else at = moving;
    }
  } else if (mode === 'home' || mode === 'pull') {
    // Pulling over for a thief, it hurries, and waits in its spot once it's there.
    const pulling = mode === 'pull';
    const d = w.home - at.x;
    const speed = pulling
      ? Math.min(7, 0.6 + Math.abs(d) * 0.04)
      : Math.min(4, 0.8 + Math.abs(d) * 0.03);
    const x = at.x + Math.sign(d) * Math.min(Math.abs(d), speed * f);
    // Pulling over for a thief as the fire trucks come, it's kept clear of them.
    const struck = knocked({ ...at, x, vx: (x - at.x) / f }, at.y);
    if (struck) at = { ...struck, y: 0, vy: 0, spin: 0 };
    else {
      at = { ...at, x };
      if (x === w.home) {
        if (pulling) {
          mode = 'free';
          still = 0;
        } else {
          mode = null;
          done = 'home';
        }
      }
    }
  }
  return { state: { mode, at, still }, thud, dropped, done };
}
