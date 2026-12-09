// Where the skydivers go once they're down (./Partier.tsx): off the hills where they landed, round
// the lake's end if they came down beyond it, and down the meadow to the campfire (or, from a
// splashdown in the lake, a swim to the dock's end, out onto it and along it to the shore), each to a spot
// of their own round it, where they dance on the spot; after a while they turn in, into the tent.
// They come closer as they come down the hills, so they grow from the size they landed at to the
// size their spot's depth gives them, a little smaller the further back from the fire it is.
//
// Pure, with no app imports, so vitest can load it. `step` is a worklet: it reads a walk back on
// the UI thread, every frame.
import { ground, hill, tent } from './geometry';

/** A person standing by the fire, in the land's units. */
export const FIRESIDE = 46;

/**
 * How far back from the shore line the land's horizon is, in the land's units: someone that far
 * back would be a dot. Height shrinks in a straight line toward it, which puts a skydiver landing
 * on the hills' crest (about 120 back) at the 14 to 16 units ./Scenery.tsx draws them at.
 */
const HORIZON = 170;

/** How tall someone standing at `p` is: a person's height on the shore line, less further back. */
export function heightAt(p: Place) {
  const back = Math.max(0, ground(p.x) - p.y);
  return FIRESIDE * Math.max(0.1, 1 - back / HORIZON);
}

/** Where the land past the lake's right shore starts, so a walk from beyond the lake goes round. */
export const LAKE_END = 850;

/**
 * The spots round the fire, in the order they're taken, as an x and how far back from the shore
 * line there. A crowd behind the friends sitting round it, in shallow rows a little apart, each
 * row's people between those of the row in front, so heads show over shoulders and everyone's
 * feet are on the same stretch of ground rather than climbing the meadow. The front row leaves
 * the fire's own place clear. All of them left of the tent, so no one's drawn dancing over it,
 * and right of the lake's end.
 */
export const SPOTS: readonly [number, number][] = [
  [896, 4],
  [944, 4],
  [872, 4],
  [968, 4],
  [848, 4],
  [824, 4],
  [908, 15],
  [932, 15],
  [884, 15],
  [956, 15],
  [860, 15],
  [980, 15],
  [836, 15],
  [812, 15],
  [920, 26],
  [896, 26],
  [944, 26],
  [872, 26],
  [968, 26],
  [848, 26],
  [824, 26],
  [800, 26],
  [908, 37],
  [932, 37],
];

/** How long each dances before turning in, in seconds. */
export const DANCES = 12;

/** The walks' frames per second, and what each frame holds: x, y, height, the stride, and how
 * far into swimming they are (0 walking, 1 swimming). */
export const WALK_FPS = 30;
export const WALK_STRIDE = 5;

/**
 * The dock (geometry.ts `paths.dock`), reaching out into the lake from the near shore: a swimmer
 * comes in to its far end, climbs out, and walks back along it to the shore.
 */
const DOCK_END: Place = { x: 621, y: 413 };
const DOCK_TOP: Place = { x: 621, y: 421 };
const DOCK_FOOT: Place = { x: 606, y: 451 };
/** Where someone the boat brought in steps up onto the dock, and how tall they are there. */
export const ASHORE: Place = { x: 612, y: 428 };
export const ASHORE_HEIGHT = 13;

/** A swim covers this share of their height a second, beside a stroll's 0.85. */
const SWIM = 0.4;

export interface Walk {
  track: number[];
  seconds: number;
  /** How much faster than a stroll: above about 1.6, it's a run. */
  pace: number;
}

export interface Place {
  x: number;
  y: number;
}

/** A stretch of the way: where it goes to, and whether it's swum. */
export interface Leg extends Place {
  swim?: boolean;
}

/** A spot's place on the land. */
export function spotAt(i: number): Place {
  const [x, back] = SPOTS[i % SPOTS.length];
  return { x, y: ground(x) - back };
}

/** The tent's door, where they turn in. */
export const DOOR: Place = { x: tent.x, y: tent.y - 1 };

/**
 * A walk from `from` (where they stand, `height` tall there) to `to`, round the lake's end if
 * it's in the way, or along a route of legs, some of them swum, taking no longer than `most`
 * seconds: past that, they run (or swim flat out). `sized` says how tall they are instead, at
 * each place along the way, `done` of `total` into it.
 */
export function walk(
  from: Place,
  height: number,
  to: Place | Leg[],
  most: number,
  sized?: (p: Place, done: number, total: number) => number,
): Walk {
  const route = Array.isArray(to);
  const points: Leg[] = [from];
  if (route) points.push(...to);
  else {
    if (from.x < LAKE_END) {
      points.push({ x: LAKE_END, y: Math.max(from.y, hill(LAKE_END) + 14) });
    }
    points.push(to);
  }
  // The whole way's length, which their size catches up along.
  const total = points.reduce(
    (sum, p, i) => (i ? sum + Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0),
    0,
  );
  const end = points[points.length - 1];
  // Nearer is bigger: their size wherever they are on the land (heightAt), starting from their
  // height where they set off and catching up with it by the end, so they reach their spot at
  // the size that spot's depth gives everyone. A route that crosses the water and the dock (not
  // the land's depth) grows them from one to the other as they go.
  const startsOff = height - heightAt(from);
  const tall = (p: Place, done: number) => {
    const share = Math.min(1, done / Math.max(1, total));
    if (sized) return sized(p, done, total);
    if (route) return height + (heightAt(end) - height) * share;
    return heightAt(p) + startsOff * (1 - share);
  };
  const dt = 1 / WALK_FPS;

  const trace = (pace: number) => {
    const track: number[] = [];
    let leg = 1;
    let { x, y } = from;
    let stride = 0;
    let done = 0;
    let swum = points[1]?.swim ? 1 : 0;
    let t = 0;
    for (;;) {
      const h = tall({ x, y }, done);
      track.push(x, y, h, stride, swum);
      if (leg >= points.length) break;
      const swimming = !!points[leg].swim;
      swum += ((swimming ? 1 : 0) - swum) * Math.min(1, 6 * dt);
      // A stroll covers about 0.85 of their height a second, two steps to 1.1 heights; a swim,
      // less, a stroke each arm to about the same.
      let go = (swimming ? SWIM : 0.85) * h * pace * dt;
      stride += (go / (h * (swimming ? 0.6 : 1.1))) * Math.PI * 2;
      done += go;
      while (go > 0 && leg < points.length) {
        const next = points[leg];
        const left = Math.hypot(next.x - x, next.y - y);
        if (left <= go) {
          x = next.x;
          y = next.y;
          go -= left;
          leg++;
        } else {
          x += ((next.x - x) / left) * go;
          y += ((next.y - y) / left) * go;
          go = 0;
        }
      }
      t += dt;
    }
    return { track, seconds: t };
  };

  const stroll1 = trace(1);
  if (stroll1.seconds <= most) return { ...stroll1, pace: 1 };
  const pace = stroll1.seconds / most;
  return { ...trace(pace), pace };
}

export interface Step {
  x: number;
  y: number;
  height: number;
  stride: number;
  swim: number;
}

/** Whether a walk has any of the way swum. */
export function swims(w: Walk): boolean {
  for (let i = 4; i < w.track.length; i += WALK_STRIDE) if (w.track[i] > 0) return true;
  return false;
}

/** Where a walk is at `seconds`, between its frames. */
export function step(track: readonly number[], seconds: number): Step {
  'worklet';
  const frames = track.length / WALK_STRIDE;
  const f = Math.min(Math.max(0, seconds * WALK_FPS), frames - 1);
  const i = Math.max(0, Math.min(Math.floor(f), frames - 2));
  const s = frames < 2 ? 0 : Math.max(0, Math.min(1, f - i));
  const a = i * WALK_STRIDE;
  const b = frames < 2 ? a : a + WALK_STRIDE;
  const mix = (n: number) => track[a + n] + (track[b + n] - track[a + n]) * s;
  return { x: mix(0), y: mix(1), height: mix(2), stride: mix(3), swim: mix(4) };
}

/** Everything one skydiver does once they're down, in seconds from the step off the basket. */
export interface Evening {
  /** When they set off from where they landed. */
  sets: number;
  in: Walk;
  /** When they reach their spot by the fire and start dancing. */
  arrives: number;
  /** When they set off for the tent. */
  leaves: number;
  out: Walk;
  /** When they're in the tent and gone, or in a saucer. */
  gone: number;
  spot: number;
  /** Off with an alien instead of to the tent (`hitched`): from where `out` takes them, up a
   * saucer's beam from `up` to `gone`, to `top` (the land's y). */
  beamed?: { up: number; top: number };
}

/**
 * One dancing at `spot` (`height` tall) goes off with an alien, from now: dancing on till they set
 * off to be at `to` (where the alien's picked up, in the land's units) `by` seconds from now, then
 * up the beam with them from `up` to `aboard`, to `top`.
 */
export function hitched(
  spot: number,
  height: number,
  to: Place,
  by: number,
  up: number,
  aboard: number,
  top: number,
): Evening {
  const there = spotAt(spot);
  const out = walk(there, height, to, Math.max(2, by - 0.5));
  const leaves = Math.max(0.2, by - out.seconds);
  return {
    sets: 0,
    in: { track: [there.x, there.y, height, 0, 0], seconds: 0, pace: 1 },
    arrives: 0,
    leaves,
    out,
    gone: Math.max(aboard, leaves + out.seconds + 0.2),
    spot,
    beamed: { up: Math.max(up, leaves + out.seconds), top },
  };
}

/**
 * A landed skydiver's evening, from where they came down (`height` tall there): on the hills, in
 * the lake (then they swim to the dock first), or stepping off the boat onto the dock. `dock` is
 * how far right of where it's drawn the dock stands (a narrow band's, ./framing.ts).
 */
export function evening(
  landed: Place,
  height: number,
  sets: number,
  spot: number,
  from: 'hills' | 'lake' | 'boat' = 'hills',
  dock = 0,
): Evening {
  const there = spotAt(spot);
  const along = (p: Place) => ({ x: p.x + dock, y: p.y });
  const ashore = [along(DOCK_FOOT), { x: LAKE_END, y: ground(LAKE_END) - 3 }, there];
  const walkIn =
    from === 'boat'
      ? walk(landed, height, ashore, 12)
      : from === 'lake'
        ? walk(landed, height, [{ ...along(DOCK_END), swim: true }, along(DOCK_TOP), ...ashore], 16)
        : walk(landed, height, there, 12);
  const arrives = sets + walkIn.seconds;
  const leaves = arrives + DANCES + (spot % 4) * 0.7;
  const out = walk(there, walkIn.track[walkIn.track.length - WALK_STRIDE + 2], DOOR, 6);
  return { sets, in: walkIn, arrives, leaves, out, gone: leaves + out.seconds + 0.5, spot };
}
