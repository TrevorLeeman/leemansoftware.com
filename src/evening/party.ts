// A copy of the Wallyt app's src/features/scenery/party.ts, kept in step by hand; ./visitors.ts draws it on the site.
//
// Where the skydivers go once they're down (the app's Partier.tsx): off the hills where they landed, round
// the lake's end if they came down beyond it, and down the meadow to the campfire, each to a spot
// of their own round it, where they dance; after a while they turn in, into the tent. They come
// closer as they come down the hills, so they grow from the size they landed at to a person's size
// by the fire.
//
// Pure, with no DOM.
import { fire, ground, hill, tent } from '../scenery';

/** A person standing by the fire, in the land's units. */
export const FIRESIDE = 46;

/** Where the land past the lake's right shore starts, so a walk from beyond the lake goes round. */
const LAKE_END = 850;

/**
 * The spots round the fire, in the order they're taken, as an x and how far back from the shore
 * line there: behind the friends sitting round it, either side of the flames, and further back as
 * it fills.
 */
export const SPOTS: readonly [number, number][] = [
  [900, 10],
  [945, 12],
  [880, 18],
  [925, 22],
  [1000, 9],
  [860, 9],
  [965, 21],
  [1022, 15],
  [838, 15],
  [905, 30],
  [985, 30],
  [870, 31],
];

/** How long each dances before turning in, in seconds. */
export const DANCES = 12;

/** The walks' frames per second, and what each frame holds: x, y, height and the stride. */
export const WALK_FPS = 30;
export const WALK_STRIDE = 4;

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

/** A spot's place on the land. */
export function spotAt(i: number): Place {
  const [x, back] = SPOTS[i % SPOTS.length];
  return { x, y: ground(x) - back };
}

/** The tent's door, where they turn in. */
export const DOOR: Place = { x: tent.x, y: tent.y - 1 };

/**
 * A walk from `from` (where they stand, `height` tall there) to `to`, round the lake's end if
 * it's in the way, taking no longer than `most` seconds: past that, they run.
 */
export function walk(from: Place, height: number, to: Place, most: number): Walk {
  const points: Place[] = [from];
  if (from.x < LAKE_END) {
    points.push({ x: LAKE_END, y: Math.max(from.y, hill(LAKE_END) + 14) });
  }
  points.push(to);
  // Nearer is bigger: from their height where they start to a person's by the fire.
  const tall = (y: number) => {
    if (Math.abs(fire.y - from.y) < 1) return height;
    const t = Math.min(1, Math.max(0, (y - from.y) / (fire.y - from.y)));
    return height + (FIRESIDE - height) * t;
  };
  // A stroll covers about 0.85 of their height a second; two steps take 1.1 heights.
  const stroll = (y: number) => 0.85 * tall(y);
  const dt = 1 / WALK_FPS;

  const trace = (pace: number) => {
    const track: number[] = [];
    let leg = 1;
    let { x, y } = from;
    let stride = 0;
    let t = 0;
    for (;;) {
      track.push(x, y, tall(y), stride);
      if (leg >= points.length) break;
      let go = stroll(y) * pace * dt;
      stride += (go / (tall(y) * 1.1)) * Math.PI * 2;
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
}

/** Where a walk is at `seconds`, between its frames. */
export function step(track: readonly number[], seconds: number): Step {
  const frames = track.length / WALK_STRIDE;
  const f = Math.min(Math.max(0, seconds * WALK_FPS), frames - 1);
  const i = Math.max(0, Math.min(Math.floor(f), frames - 2));
  const s = frames < 2 ? 0 : Math.max(0, Math.min(1, f - i));
  const a = i * WALK_STRIDE;
  const b = frames < 2 ? a : a + WALK_STRIDE;
  const mix = (n: number) => track[a + n] + (track[b + n] - track[a + n]) * s;
  return { x: mix(0), y: mix(1), height: mix(2), stride: mix(3) };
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
  /** When they're in the tent and gone. */
  gone: number;
  spot: number;
}

/** A landed skydiver's evening, from where they came down (`height` tall there). */
export function evening(landed: Place, height: number, sets: number, spot: number): Evening {
  const there = spotAt(spot);
  const walkIn = walk(landed, height, there, 12);
  const arrives = sets + walkIn.seconds;
  const leaves = arrives + DANCES + (spot % 4) * 0.7;
  const out = walk(there, walkIn.track[walkIn.track.length - 2], DOOR, 6);
  return { sets, in: walkIn, arrives, leaves, out, gone: leaves + out.seconds + 0.5, spot };
}
