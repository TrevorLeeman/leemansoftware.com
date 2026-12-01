// A copy of the Wallyt app's src/features/scenery/ufo.ts, kept in step by hand; ./visitors.ts draws it on the site.
//
// A flying saucer's visit, from a tap on the moon (the app's Alien.tsx): it slips out of the moon, swoops
// down over the meadow past the tent, and beams a little alien down onto the grass, who looks over
// at the campfire, waves, hops, and glances round at the cabin before being beamed back up; then
// the saucer shoots back up into the moon. The saucer comes nearer as it comes down, so it grows
// from a speck at the moon to its full size over the meadow.
//
// Pure, with no DOM.

export interface Point {
  x: number;
  y: number;
}

export interface Route {
  /** Where the saucer slips out, on the moon, in the band's points. */
  moon: Point;
  /** Where the saucer's middle hovers over the meadow, in the band's points. */
  hover: Point;
  /** Where the alien stands on the grass, under the saucer, in the band's points. */
  ground: number;
  /** Where the beam leaves the saucer's underside, as it hovers. */
  hatch: number;
  /** The alien's height, in the band's points. */
  tall: number;
}

/** The visit's moments, in seconds from the tap. */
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
  waved: 7.9,
  hop: 8.1,
  hopped: 8.6,
  /** Looks round at the cabin, and back. */
  look: 8.9,
  looked: 9.8,
  /** The beam opens again, and takes them up. */
  recall: 10.0,
  up: 10.4,
  aboard: 11.4,
  /** The beam shuts, and the saucer leaves for the moon. */
  leaves: 11.7,
  gone: 13.1,
};

/** What a moment of the visit looks like. */
export interface Visit {
  /** The saucer's middle, in the band's points; its size (1 over the meadow); its tilt in degrees. */
  sx: number;
  sy: number;
  scale: number;
  tilt: number;
  saucer: number;
  /** Whether the alien shows in the saucer's dome, 0 to 1. */
  pilot: number;
  /** How far open the beam is, 0 to 1. */
  beam: number;
  /** The alien's feet, in the band's points; how much shows; how squashed (0 to 1). */
  ay: number;
  alien: number;
  squash: number;
  /** 1 as drawn, looking left toward the fire; -1 mirrored, looking right. */
  look: number;
  /** The waving arm, in degrees out from hanging down. */
  arm: number;
}

const clamp = (t: number) => {
  return Math.min(1, Math.max(0, t));
};

const smooth = (t: number) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};

/** Between `from` and `to` seconds, 0 to 1. */
const span = (t: number, from: number, to: number) => {
  return clamp((t - from) / (to - from));
};

/** Where the saucer is on its way down, p from 0 (just out of the moon) to 1 (over the meadow). */
function descent(route: Route, p: number): Point {
  const start = { x: route.moon.x, y: route.moon.y - (route.hover.y - route.moon.y) * 0.08 };
  const dx = route.hover.x - start.x;
  const dy = route.hover.y - start.y;
  const far = Math.hypot(dx, dy);
  // A swoop either side of the straight line, as a saucer zigzags down in a cartoon.
  const swing = Math.sin(p * Math.PI * 2) * 0.16 * far * (1 - p * 0.4);
  const e = smooth(p);
  return { x: start.x + dx * e + swing, y: start.y + dy * (p * p * (3 - 2 * p)) };
}

export function visit(route: Route, t: number): Visit {
  const { moon, hover, ground, hatch, tall } = route;
  const done: Visit = {
    sx: moon.x,
    sy: moon.y,
    scale: 0.1,
    tilt: 0,
    saucer: 0,
    pilot: 0,
    beam: 0,
    ay: ground,
    alien: 0,
    squash: 0,
    look: 1,
    arm: 18,
  };
  if (t <= 0 || t >= T.gone) return done;

  // The saucer.
  let sx = hover.x;
  let sy = hover.y;
  let scale = 1;
  let tilt = 0;
  let saucer = 1;
  // A hovering bob, from the moment it's over the meadow.
  const bob = Math.sin(t * 3.1) * tall * 0.06;
  const rock = Math.sin(t * 2.3) * 3;
  if (t < T.out) {
    // Out of the moon: a speck growing as it rises off it.
    const p = smooth(t / T.out);
    const start = descent(route, 0);
    sx = moon.x + (start.x - moon.x) * p;
    sy = moon.y + (start.y - moon.y) * p;
    scale = 0.12 + 0.18 * p;
    saucer = clamp(t / 0.15);
  } else if (t < T.over) {
    const p = (t - T.out) / (T.over - T.out);
    const here = descent(route, p);
    const ahead = descent(route, Math.min(1, p + 0.02));
    sx = here.x;
    sy = here.y + bob * smooth((p - 0.8) / 0.2);
    // Nearer is bigger.
    scale = 0.3 + 0.7 * smooth(p);
    // Banking into the way it's going.
    const vx = ahead.x - here.x;
    tilt = Math.max(-20, Math.min(20, vx * 3)) + rock * smooth((p - 0.8) / 0.2);
  } else if (t < T.leaves) {
    sy = hover.y + bob;
    tilt = rock;
  } else {
    // Off, quickly, back up into the moon, shrinking to a speck.
    // Into the moon a little before the end, then fading there.
    const p = span(t, T.leaves, T.gone);
    const e = clamp(p / 0.88) ** 3;
    // A little dip first, as it gathers itself.
    const dip = Math.sin(clamp(p * 3) * Math.PI) * tall * 0.25;
    sx = hover.x + (moon.x - hover.x) * e;
    sy = hover.y + bob * (1 - p) + dip + (moon.y - hover.y) * e;
    scale = 1 - 0.9 * e;
    // Banking the way it's going.
    tilt = rock * (1 - p) + 14 * Math.sin(clamp(p * 1.2) * Math.PI) * Math.sign(moon.x - hover.x);
    saucer = 1 - span(p, 0.8, 1);
  }

  // The beam: open while they go down, and again while they come up.
  const beam = Math.max(
    span(t, T.over + 0.1, T.beamed) * (1 - span(t, T.down, T.shut)),
    span(t, T.recall, T.up) * (1 - span(t, T.aboard, T.leaves)),
  );

  // The alien.
  let ay = ground;
  let alien = 0;
  let squash = 0;
  let look = 1;
  let arm = 18;
  const pilot = t < T.beamed ? 1 : t >= T.aboard ? 1 : 0;
  // From the hatch, their head still in the saucer, down to the grass.
  const top = hatch + bob + tall * 0.25;
  if (t >= T.beamed && t < T.down) {
    const p = span(t, T.beamed, T.down);
    ay = top + (ground - top) * smooth(p);
    alien = clamp(p / 0.25);
  } else if (t >= T.down && t < T.up) {
    alien = 1;
    // Landing on their feet, and a little settle.
    squash = Math.sin(span(t, T.down, T.down + 0.35) * Math.PI) * 0.6;
    if (t >= T.wave && t < T.waved) {
      // Up at the campfire, waving.
      const p = span(t, T.wave, T.waved);
      const up = smooth(p / 0.12) * (1 - smooth((p - 0.88) / 0.12));
      // Out to the side and waving to and fro, clear of the head (raised higher, it lies over it).
      arm = 18 + up * (87 + 25 * Math.sin((t - T.wave) * 11));
    }
    if (t >= T.hop - 0.15 && t < T.hopped + 0.2) {
      // A crouch, a hop, and a landing.
      const crouch = Math.sin(span(t, T.hop - 0.15, T.hop) * Math.PI * 0.5);
      const air = span(t, T.hop, T.hopped);
      const land = Math.sin(span(t, T.hopped, T.hopped + 0.2) * Math.PI);
      ay = ground - Math.sin(air * Math.PI) * tall * 0.55;
      squash = t < T.hop ? crouch * 0.5 : air < 1 ? -0.25 * Math.sin(air * Math.PI) : land * 0.4;
      arm = air > 0 && air < 1 ? 18 + 90 * Math.sin(air * Math.PI) : arm;
    }
    // Round to the cabin, and back.
    const turn = (from: number) => Math.cos(span(t, from, from + 0.18) * Math.PI);
    if (t >= T.look && t < T.looked) look = turn(T.look);
    else if (t >= T.looked) look = -turn(T.looked);
  } else if (t >= T.up && t < T.aboard) {
    const p = span(t, T.up, T.aboard);
    ay = ground + (top - ground) * smooth(p);
    alien = 1 - span(p, 0.75, 1);
    arm = 18 + 40 * Math.sin(p * Math.PI);
  }

  return {
    sx,
    sy,
    scale,
    tilt,
    saucer,
    pilot,
    beam,
    ay,
    alien,
    squash,
    look,
    arm,
  };
}
