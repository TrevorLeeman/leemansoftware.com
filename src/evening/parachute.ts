// A copy of the Wallyt app's src/features/scenery/parachute.ts, kept in step by hand; ./visitors.ts draws it on the site.
//
// A skydiver's jump from the balloon (the app's Parachuter.tsx), worked out as physics when the balloon is
// tapped: a step off the basket's rim into a short fall, the canopy streaming out on its lines and
// snapping open, the jolt swinging the jumper out under it like a pendulum, a slow drift down on
// the wind with the swing dying away, and a landing on the hills' crest, where the canopy sinks
// downwind onto the grass.
//
// Two points joined by the lines: the jumper, heavy and nearly dragless, and the canopy, light and
// all drag. The lines only pull (they go slack when the canopy is closer than their length), so
// the canopy streams out before the jolt, and the swing comes out of the two points' different
// drag rather than being drawn on. It runs at true scale (a jumper 1.8 m tall, in metres and
// seconds), so the fall and the swing have the timing of a real one; the scene only says how many
// points a metre is.
//
// Pure, with no DOM.

/** The jumper's height, in metres: the drawing's figure is this tall. */
export const BODY_M = 1.8;
/** The lines, from the canopy's skirt to the harness, in metres. */
export const LINES_M = 3.8;
/** The canopy across, open, in metres. */
export const CANOPY_M = 5.2;
/** From the harness (the shoulders) down to the feet, in metres. */
export const LEGS_M = 1.35;

const G = 9.8;
/** The jumper's drag, per kilogram of the pair's units: a body falling at about 50 m/s at most. */
const DRAG_JUMPER = 0.004;
/** The canopy's mass beside the jumper's 1, with the air it carries along inside it. */
const CANOPY_MASS = 0.3;
/** Its drag, open: the pair comes down at about 3.8 m/s. */
const DRAG_OPEN = ((1 + CANOPY_MASS) * G) / 3.8 ** 2 - DRAG_JUMPER;
/** Its drag still bagged, streaming out on its lines. */
const DRAG_STREAMING = 0.3;
/**
 * Its drag sideways, across its lines, beside its drag along them. A round canopy slips sideways
 * easily, which is why it swings: the jumper pendulums under it rather than being held still.
 */
const SIDEWAYS = 0.6;
/**
 * How fast the static line (tied to the basket) draws the canopy up off the jumper's back, in
 * m/s. It draws it back toward the balloon too, so the lines come taut slanting and the jolt
 * swings the jumper out.
 */
const THROWN = 7;
const DRAWN_BACK = 4;

/** How long after the step off the pack opens (a static line, as balloon jumps use). */
const PACK_OPENS = 0.25;
/** How long the canopy takes to fill once the lines are taut. */
const FILLS = 0.5;
/** How long it takes to sink once the jumper's down. */
const SINKS = 0.9;
/** How long the canopy lies there before fading, and how long the fade takes. */
const STANDS = 1.6;
/** How long the jumper stands, getting out of the harness, before walking off (./party.ts). */
const UNCLIPS = 1.1;
const FADES = 0.6;

/** The track's frames per second. */
export const FPS = 60;
/** What each frame holds, in order. */
export const STRIDE = 9;
/**
 * Jumper (shoulders) x and y, canopy (the skirt's middle) x and y, all in metres from the step
 * off, y down; how open the canopy is (0 packed, 1 open); the body's lean and the canopy's turn in
 * degrees (0 upright, clockwise positive); how far the legs fold on landing (0 to 1); how much
 * shows (0 to 1).
 */
export interface Frame {
  jx: number;
  jy: number;
  cx: number;
  cy: number;
  open: number;
  lean: number;
  turn: number;
  crouch: number;
  shows: number;
}

export interface Jump {
  /** STRIDE numbers a frame, FPS frames a second. */
  track: number[];
  /** Seconds, from the step off to gone. */
  seconds: number;
  /** Seconds from the step off to touching down. */
  lands: number;
  /** Seconds from the step off to walking away from the canopy. */
  walks: number;
}

export interface JumpInput {
  /**
   * Where the ground is under x: the depth, in metres below the step off, of the ground at x
   * metres along from it.
   */
  floor: (x: number) => number;
  /** The wind, in m/s, positive to the right. */
  wind?: number;
  /** Which way the jumper steps off: 1 right, -1 left. */
  side?: 1 | -1;
  /** Seconds the whole jump may take before it simply fades, wherever it is. */
  limit?: number;
}

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Degrees a hanging thing at (bx, by) leans from straight below (ax, ay), clockwise positive. */
function hangs(ax: number, ay: number, bx: number, by: number) {
  return (Math.atan2(-(bx - ax), by - ay) * 180) / Math.PI;
}

/** The whole jump, frame by frame. */
export function jump({ floor, wind = 1.4, side = 1, limit = 30 }: JumpInput): Jump {
  const dt = 1 / 240;
  const perFrame = 240 / FPS;
  // The jumper: a step up and out over the rim, carried along at the wind's speed.
  let jx = 0;
  let jy = 0;
  let vx = wind + side * 2.2;
  let vy = -1.6;
  // The canopy, packed on the jumper's back until the pack opens.
  let cx = 0;
  let cy = 0;
  let ux = 0;
  let uy = 0;
  let out = false;
  let taut = -1;
  let landed = -1;
  let lean = 0;
  const track: number[] = [];

  for (let step = 0; ; step++) {
    const t = step * dt;
    // The air, gusting a little.
    const air = wind * (1 + 0.3 * Math.sin(t * 0.8) + 0.1 * Math.sin(t * 2.9 + 1));

    if (!out && t >= PACK_OPENS) {
      out = true;
      cx = jx;
      cy = jy - 0.3;
      ux = air - side * DRAWN_BACK;
      uy = vy - THROWN;
    }
    const filling = taut < 0 ? 0 : smooth((t - taut) / FILLS);
    const sinking = landed < 0 ? 0 : smooth((t - landed) / SINKS);
    const open = out ? filling * (1 - 0.85 * sinking) : 0;

    if (landed < 0) {
      // The jumper: gravity, a little drag, and the lines.
      const rx = vx - air;
      const ry = vy;
      const rs = Math.hypot(rx, ry);
      vx -= DRAG_JUMPER * rs * rx * dt;
      vy += (G - DRAG_JUMPER * rs * ry) * dt;
      jx += vx * dt;
      jy += vy * dt;
    }
    if (out) {
      // The canopy: its own weight and a great deal of drag, more as it fills, and less across
      // its lines than along them.
      // Once it's spilling its air on the ground, hardly any, so it falls onto the grass.
      const drag =
        (DRAG_STREAMING + (DRAG_OPEN - DRAG_STREAMING) * open * open) * (1 - 0.92 * sinking);
      const rx = ux - air;
      const ry = uy;
      const rs = Math.hypot(rx, ry);
      const d0 = Math.hypot(jx - cx, jy - cy) || 1;
      const ax = (jx - cx) / d0;
      const ay = (jy - cy) / d0;
      const along = rx * ax + ry * ay;
      const fx = drag * rs * (along * ax + (rx - along * ax) * SIDEWAYS);
      const fy = drag * rs * (along * ay + (ry - along * ay) * SIDEWAYS);
      ux -= (fx / CANOPY_MASS) * dt;
      uy += (G - fy / CANOPY_MASS) * dt;
      cx += ux * dt;
      cy += uy * dt;
      // On the ground it lies on the grass, a heap a little up off the crest line.
      const ground = floor(cx) - 0.4;
      if (landed >= 0 && cy > ground) {
        cy = ground;
        uy = Math.min(0, uy);
        ux *= 0.98;
      }
      // The lines only pull: once they're taut, the two are pulled together by their masses.
      const dx = jx - cx;
      const dy = jy - cy;
      const d = Math.hypot(dx, dy);
      if (d > LINES_M) {
        if (taut < 0) taut = t;
        const nx = dx / d;
        const ny = dy / d;
        const over = d - LINES_M;
        // On the ground the jumper holds still and only the canopy gives.
        const jShare = landed >= 0 ? 0 : CANOPY_MASS / (1 + CANOPY_MASS);
        const cShare = 1 - jShare;
        jx -= nx * over * jShare;
        jy -= ny * over * jShare;
        cx += nx * over * cShare;
        cy += ny * over * cShare;
        // And their speeds along the lines match, as a taut line's would.
        const along = (vx - ux) * nx + (vy - uy) * ny;
        if (along > 0) {
          vx -= nx * along * jShare;
          vy -= ny * along * jShare;
          ux += nx * along * cShare;
          uy += ny * along * cShare;
        }
      }
    }

    // The body: tipping forward into the fall, then hanging from the lines as they take it.
    const falling = Math.min(70, Math.max(0, (vy - 1) * 9)) * side;
    const hanging = out ? hangs(cx, cy, jx, jy) : 0;
    const takes = out ? smooth((Math.hypot(jx - cx, jy - cy) / LINES_M - 0.7) / 0.3) : 0;
    // Turning with a body's weight, not snapping.
    const toward = landed < 0 ? falling + (hanging - falling) * takes : 0;
    lean += (toward - lean) * Math.min(1, (landed < 0 ? 9 : 6) * dt);

    if (landed < 0 && jy + LEGS_M >= floor(jx)) {
      landed = t;
      jy = floor(jx) - LEGS_M;
      vx = 0;
      vy = 0;
    }
    if (landed < 0 && t > limit) landed = t;

    const gone = landed < 0 ? 0 : (t - landed - STANDS) / FADES;
    const crouch = landed < 0 ? 0 : Math.sin(Math.min(1, (t - landed) / 0.45) * Math.PI);
    const appears = Math.min(1, t / 0.12);
    // The canopy turns with its lines, and once it's down, lies over flat, its top downwind.
    const turn = hanging + (90 * Math.sign(air || side) - hanging) * sinking;
    if (step % perFrame === 0) {
      track.push(jx, jy, cx, cy, open, lean, turn, crouch * 0.5, appears * (1 - smooth(gone)));
    }
    if (gone >= 1) {
      return { track, seconds: t, lands: landed, walks: landed + UNCLIPS };
    }
  }
}

/** The jump at `seconds`, between its frames. */
export function at(track: readonly number[], seconds: number): Frame {
  const frames = track.length / STRIDE;
  const f = Math.min(Math.max(0, seconds * FPS), frames - 1);
  const i = Math.min(Math.floor(f), frames - 2);
  const s = Math.max(0, Math.min(1, f - i));
  const a = i * STRIDE;
  const b = a + STRIDE;
  const mix = (n: number) => track[a + n] + (track[b + n] - track[a + n]) * s;
  return {
    jx: mix(0),
    jy: mix(1),
    cx: mix(2),
    cy: mix(3),
    open: mix(4),
    lean: mix(5),
    turn: mix(6),
    crouch: mix(7),
    shows: mix(8),
  };
}
