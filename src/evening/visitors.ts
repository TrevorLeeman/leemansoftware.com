// The evening's visitors on Wallyt's page, as on the app's sign-in screen (the app's Parachuter.tsx,
// Partier.tsx and Alien.tsx, whose timing and physics are copied here as ./parachute.ts, ./party.ts
// and ./ufo.ts):
//
// - A click on the balloon sends someone off its basket's rim: a short fall, the canopy streaming
//   out and opening with a jolt that swings them under it, a slow drift down onto the hills, and
//   a landing. Out of the harness, they walk down to the campfire (running if it's far), dance
//   there to the beat with music rising off them, and after a while turn in, into the tent. The
//   fire flares as each arrives. The basket rocks as they step off, and the balloon, lighter,
//   rises a little and sinks back. Once every spot by the fire is taken, the balloon waits.
// - A click on the moon sends down a flying saucer, which swoops to the meadow past the tent and
//   beams a little green alien onto the grass to wave at the campfire, hop and look round at the
//   cabin before it's beamed back up and the saucer shoots home to the moon. One visit at a time.
//
// Everything is drawn in the land's own units (1600 by 480), in two SVGs laid over the land's near
// layer (Scenery.astro): the dancers behind the friends round the fire, the skydivers and the
// saucer in front. So they move with the land as the view comes in to the fire. Decoration, like
// the rest of the scene, and nothing at all with reduced motion.
import { ground, hill } from '../scenery';
import { BODY_M, CANOPY_M, LEGS_M, at, jump, type Frame } from './parachute';
import { FIRESIDE, SPOTS, evening, spotAt, step, type Evening } from './party';
import { T, visit, type Route } from './ufo';

const W = 1600;
const H = 480;
const NS = 'http://www.w3.org/2000/svg';
const SILHOUETTE = '#041312';
const NOTE_INK = '#cfe3de';
const JUMPSUIT = '#e07a4f';

type Attrs = Record<string, string | number>;
const svg = (name: string, attrs: Attrs = {}, parent?: Element) => {
  const el = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  parent?.append(el);
  return el;
};
const set = (el: Element, attrs: Attrs) => {
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
};
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
const n = (x: number) => +x.toFixed(2);

const scene = document.querySelector<HTMLElement>('[data-scenery]');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (scene && !calm) start(scene);

function start(scene: HTMLElement) {
  const land = scene.querySelector<HTMLElement>('.land')!;
  const behind = scene.querySelector<SVGSVGElement>('[data-party]')!;
  const front = scene.querySelector<SVGSVGElement>('[data-visitors]')!;
  const balloon = scene.querySelector<HTMLElement>('.balloon')!;
  const moon = scene.querySelector<HTMLElement>('.moon')!;
  const fire = scene.querySelector<HTMLElement>('.fire')!;
  let ids = 0;

  /** A point on the screen, in the land's units (the land may be zoomed in, Scenery.astro). */
  const toLand = (x: number, y: number) => {
    const box = land.getBoundingClientRect();
    return { x: ((x - box.left) * W) / box.width, y: ((y - box.top) * H) / box.height, per: W / box.width };
  };

  // One clock for everything on the move; it stops when nothing is.
  const actors = new Set<(now: number) => boolean>();
  let running = false;
  const tick = (now: number) => {
    for (const actor of actors) if (!actor(now)) actors.delete(actor);
    running = actors.size > 0;
    if (running) requestAnimationFrame(tick);
  };
  const play = (actor: (now: number) => boolean) => {
    actors.add(actor);
    if (!running) {
      running = true;
      requestAnimationFrame(tick);
    }
  };

  // ---- The balloon's skydivers, and the party by the fire ----

  const taken = new Set<number>();

  balloon.addEventListener('click', () => {
    const spot = SPOTS.findIndex((_, i) => !taken.has(i));
    if (spot < 0) return;
    const art = balloon.querySelector('svg')!;
    const box = art.getBoundingClientRect();
    // Stepping off the rim on the wind's side, the basket's top 99 units down its 80 by 120 drawing.
    const rim = toLand(box.left + (45 / 80) * box.width, box.top + (99 / 120) * box.height);
    const k = (box.width * rim.per) / 80;
    // A figure about as tall as the basket is deep.
    const perM = (16 * k) / BODY_M;
    const x = rim.x;
    const y = rim.y - LEGS_M * perM;
    const flight = jump({ floor: (m) => (hill(x + m * perM) - y) / perM, side: 1, limit: 45 });
    taken.add(spot);

    // Where they stand once down, and how tall they are there.
    const down = at(flight.track, flight.walks);
    const landed = { x: x + down.jx * perM, y: y + (down.jy + LEGS_M) * perM };
    const plan = evening(landed, BODY_M * perM, flight.walks, spot);

    const jumper = drawJumper(++ids, x, y, perM);
    const dancer = drawDancer(spot);
    const began = performance.now();
    let cheered = false;
    play((now) => {
      const t = (now - began) / 1000;
      if (t < flight.seconds) jumper.at(at(flight.track, t), t, t >= flight.walks);
      else jumper.remove();
      if (t >= plan.sets) dancer.at(plan, t, now);
      if (!cheered && t >= plan.arrives) {
        cheered = true;
        fire.dispatchEvent(new MouseEvent('click'));
      }
      // Their spot is free once they head for the tent, so the balloon can send someone else.
      if (t >= plan.leaves) taken.delete(spot);
      if (t >= plan.gone) {
        dancer.remove();
        return false;
      }
      return true;
    });

    // Whoever steps off pushes the basket back, so it rocks and settles; and the balloon, lighter,
    // rises a little and sinks back as it cools.
    art.animate(
      [
        { rotate: '0deg' },
        { rotate: '5deg', offset: 0.06, easing: 'ease-in-out' },
        { rotate: '-3deg', offset: 0.3, easing: 'ease-in-out' },
        { rotate: '1.4deg', offset: 0.54, easing: 'ease-in-out' },
        { rotate: '-0.5deg', offset: 0.78, easing: 'ease-in-out' },
        { rotate: '0deg' },
      ],
      { duration: 4200, composite: 'add' },
    );
    art.animate(
      [
        { translate: '0 0', easing: 'ease-in-out' },
        { translate: `0 ${-0.3 * box.width}px`, offset: 0.3, easing: 'ease-in-out' },
        { translate: '0 0' },
      ],
      { duration: 8600, composite: 'add' },
    );
  });

  /** A skydiver in the air, and the canopy on its lines. */
  function drawJumper(id: number, x: number, y: number, perM: number) {
    const body = BODY_M * perM;
    const legs = LEGS_M * perM;
    const dome = CANOPY_M * perM;
    const half = dome / 2;
    const group = svg('g', { class: 'jumper' }, front);
    const lines = [-1, -0.45, 0.45, 1].map((share) => ({
      share,
      el: svg('line', { stroke: NOTE_INK, 'stroke-width': n(Math.max(0.7, perM * 0.05)), opacity: 0 }, group),
    }));
    const clip = `scenery-dome-${id}`;
    const defs = svg('defs', {}, group);
    svg(
      'path',
      { d: 'M0 44 C0 15 22 0 50 0 C78 0 100 15 100 44 Q87.5 37 75 44 Q62.5 37 50 44 Q37.5 37 25 44 Q12.5 37 0 44 Z' },
      svg('clipPath', { id: clip }, defs),
    );
    const canopy = svg('g', { opacity: 0 }, group);
    const cloth = svg('g', { 'clip-path': `url(#${clip})` }, canopy);
    svg('rect', { width: 100, height: 44, fill: '#f6c453' }, cloth);
    // The gores: teal at the edges, cream down the middle, as the balloon's.
    svg('path', { d: 'M0 0 L20 0 C12 14 10 30 12 44 L0 44 Z M80 0 L100 0 L100 44 L88 44 C90 30 88 14 80 0 Z', fill: '#2dd4bf' }, cloth);
    svg('path', { d: 'M40 0 L60 0 C64 14 65 30 63 44 L37 44 C35 30 36 14 40 0 Z', fill: '#fbf3dc' }, cloth);
    svg('rect', { width: 100, height: 44, fill: '#000', opacity: 0.12, x: 60 }, cloth);
    const figure = svg('g', {}, group);
    const limbs = svg('g', { stroke: SILHOUETTE, 'stroke-width': 1.6, 'stroke-linecap': 'round' }, figure);
    // Arms up to the risers, legs, the jumpsuit, and the head, on a 12 by 20 drawing.
    for (const [x1, y1, x2, y2] of [[4.6, 5.6, 3, 1.6], [7.4, 5.6, 9, 1.6], [5.1, 12, 4.6, 19.2], [6.9, 12, 7.4, 19.2]]) {
      svg('line', { x1, y1, x2, y2 }, limbs);
    }
    svg('rect', { x: 3.8, y: 4.6, width: 4.4, height: 8.6, rx: 1.6, fill: JUMPSUIT }, figure);
    svg('circle', { cx: 6, cy: 2.6, r: 2.1, fill: SILHOUETTE }, figure);

    return {
      at(f: Frame, t: number, walkedOff: boolean) {
        const out = Math.hypot(f.jx - f.cx, f.jy - f.cy) > 0.35 || f.open > 0;
        // The canopy breathes as it holds the air: a thin streamer, filling out to its full round.
        const wide = (0.14 + 0.86 * f.open) * (1 + 0.035 * f.open * Math.sin(t * 5.2));
        const tall = 1.5 - 0.5 * Math.min(1, f.open * 1.4);
        const cx = x + f.cx * perM;
        const cy = y + f.cy * perM;
        const s = dome / 100;
        set(canopy, {
          opacity: out ? n(f.shows) : 0,
          transform: `translate(${n(cx)} ${n(cy)}) rotate(${n(f.turn)}) scale(${n(s * wide)} ${n(s * tall)}) translate(-50 -44)`,
        });
        const jx = x + f.jx * perM;
        const jy = y + f.jy * perM;
        const turn = (f.turn * Math.PI) / 180;
        for (const line of lines) {
          const along = line.share * half * wide;
          set(line.el, {
            x1: n(cx + along * Math.cos(turn)),
            y1: n(cy + along * Math.sin(turn)),
            x2: n(jx),
            y2: n(jy),
            opacity: out ? n(f.shows * 0.75) : 0,
          });
        }
        const squat = 1 - 0.28 * f.crouch;
        const u = body / 20;
        set(figure, {
          opacity: walkedOff ? 0 : n(f.shows),
          transform: `translate(${n(jx)} ${n(jy + (1 - squat) * legs)}) rotate(${n(f.lean)}) scale(${n(u)} ${n(u * squat)}) translate(-6 -5)`,
        });
      },
      remove: () => group.remove(),
    };
  }

  /** A skydiver once they're down: walking to the fire, dancing, and off to the tent. */
  function drawDancer(spot: number) {
    const group = svg('g', { class: 'dancer', opacity: 0 }, behind);
    const limb = (x: number, y: number, length: number) =>
      svg('line', { x1: x, y1: y, x2: x, y2: y + length, stroke: SILHOUETTE, 'stroke-width': 1.6, 'stroke-linecap': 'round' }, group);
    const legL = limb(5.1, 12, 7.6);
    const legR = limb(6.9, 12, 7.6);
    const armL = limb(4.6, 5.6, 4.6);
    const armR = limb(7.4, 5.6, 4.6);
    svg('rect', { x: 3.8, y: 4.6, width: 4.4, height: 8.6, rx: 1.6, fill: JUMPSUIT }, group);
    svg('circle', { cx: 6, cy: 2.6, r: 2.1, fill: SILHOUETTE }, group);
    const note = svg('g', { opacity: 0 }, behind);
    svg('path', { d: 'M7.2 13 L7.2 1.5 C8.5 3.5 11.5 4.5 10.8 8.5', stroke: NOTE_INK, 'stroke-width': 1.4, 'stroke-linecap': 'round', fill: 'none' }, note);
    svg('ellipse', { cx: 4.8, cy: 13, rx: 2.9, ry: 2.1, fill: NOTE_INK, transform: 'rotate(-20 4.8 13)' }, note);
    const there = spotAt(spot);
    const turn = (el: Element, deg: number, x: number, y: number) => el.setAttribute('transform', `rotate(${n(deg)} ${x} ${y})`);

    return {
      at(e: Evening, t: number, now: number) {
        const p = pose(e, t, now, there);
        const u = p.height / 20;
        set(group, {
          opacity: n(p.shows),
          transform: `translate(${n(p.x)} ${n(p.y - p.lift * p.height)}) rotate(${n(p.sway)}) scale(${n(u)}) translate(-6 -20)`,
        });
        turn(legL, p.legL, 5.1, 12);
        turn(legR, p.legR, 6.9, 12);
        turn(armL, p.armL, 4.6, 5.6);
        turn(armR, p.armR, 7.4, 5.6);
        if (p.note < 0) return note.setAttribute('opacity', '0');
        // Its foot, rising from beside their head and drifting out to one side.
        const nx = p.x + p.noteSide * (0.25 + 0.3 * p.note) * p.height;
        const ny = p.y - p.height * (1.05 + 0.65 * p.note);
        const size = ((0.4 * p.height) / FIRESIDE) * ((FIRESIDE * 0.8) / 16);
        set(note, {
          opacity: n(Math.sin(Math.PI * p.note) * 0.9),
          transform: `translate(${n(nx)} ${n(ny)}) rotate(${n(p.noteSide * 10 * p.note)}) scale(${n(size)}) translate(-6 -16)`,
        });
      },
      remove() {
        group.remove();
        note.remove();
      },
    };
  }

  // ---- The moon's visitor ----

  /** Where on the meadow the saucer comes down: past the tent, short of the cabin. */
  const LANDS_X = 1200;
  const SAUCER_W = 64;
  const ALIEN_H = 26;
  const GREEN = '#86e08a';
  const EYES = '#06191a';
  const LIGHT = '#ffd166';
  let visiting = false;

  moon.addEventListener('click', () => {
    if (visiting) return;
    visiting = true;
    const box = moon.getBoundingClientRect();
    // The crescent's thick part, low on its left.
    const from = toLand(box.left + box.width * 0.38, box.top + box.height * 0.58);
    const sh = (SAUCER_W * 28) / 60;
    const floor = ground(LANDS_X);
    const hatch = floor - ALIEN_H - 24;
    const route: Route = {
      moon: { x: from.x, y: from.y },
      hover: { x: LANDS_X, y: hatch - sh * 0.15 },
      ground: floor,
      hatch,
      tall: ALIEN_H,
    };
    const drawn = drawVisit(route);
    const began = performance.now();
    play((now) => {
      const ms = now - began;
      if (ms / 1000 >= T.gone) {
        drawn.remove();
        visiting = false;
        return false;
      }
      drawn.at(ms);
      return true;
    });
  });

  function drawVisit(route: Route) {
    const group = svg('g', { class: 'visit' }, front);
    const defs = svg('defs', {}, group);
    const gradient = svg('linearGradient', { id: 'scenery-beam-light', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    svg('stop', { offset: 0, 'stop-color': '#c8ffd2', 'stop-opacity': 0.6 }, gradient);
    svg('stop', { offset: 1, 'stop-color': '#c8ffd2', 'stop-opacity': 0.18 }, gradient);
    const beam = svg('path', { d: 'M12 0 L28 0 L40 100 L0 100 Z', fill: 'url(#scenery-beam-light)', opacity: 0 }, group);

    // The alien, 16 by 26, feet at the bottom middle, looking left toward the fire as drawn.
    const alien = svg('g', { opacity: 0 }, group);
    svg('path', { d: 'M6 6 L4.2 1.8 M10 6 L11.8 1.8 M6.8 20.5 L6.4 25.2 M9.2 20.5 L9.6 25.2 M10.6 14.6 L12.4 18.6', stroke: GREEN, 'stroke-width': 1.5, 'stroke-linecap': 'round' }, alien);
    svg('circle', { cx: 4.2, cy: 1.8, r: 1.2, fill: LIGHT }, alien);
    svg('circle', { cx: 11.8, cy: 1.8, r: 1.2, fill: LIGHT }, alien);
    svg('path', { d: 'M5.2 13.2 C4.6 16 4.6 19 5.4 21 L10.6 21 C11.4 19 11.4 16 10.8 13.2 Z', fill: GREEN }, alien);
    svg('ellipse', { cx: 8, cy: 9, rx: 6.2, ry: 5, fill: GREEN }, alien);
    svg('ellipse', { cx: 4.9, cy: 9.3, rx: 1.6, ry: 2.1, fill: EYES }, alien);
    svg('ellipse', { cx: 8.9, cy: 9.3, rx: 1.6, ry: 2.1, fill: EYES }, alien);
    svg('circle', { cx: 4.5, cy: 8.6, r: 0.5, fill: '#fff' }, alien);
    svg('circle', { cx: 8.5, cy: 8.6, r: 0.5, fill: '#fff' }, alien);
    // The waving arm, from the shoulder on the fire's side.
    const arm = svg('line', { x1: 5.4, y1: 14.6, x2: 5.4, y2: 20.2, stroke: GREEN, 'stroke-width': 1.5, 'stroke-linecap': 'round' }, alien);

    // The saucer, 60 by 28: the dome, the hull, its rim and its dark underside; who's aboard; and
    // three lights round the rim, lit in turn.
    const saucer = svg('g', { opacity: 0 }, group);
    svg('path', { d: 'M17 14 C17 3.5 43 3.5 43 14 Z', fill: '#bfe7ea', opacity: 0.85 }, saucer);
    const pilot = svg('g', { transform: 'translate(26 6)' }, saucer);
    svg('ellipse', { cx: 4, cy: 5, rx: 3.6, ry: 3, fill: GREEN }, pilot);
    svg('circle', { cx: 2.6, cy: 5, r: 0.9, fill: EYES }, pilot);
    svg('circle', { cx: 5, cy: 5, r: 0.9, fill: EYES }, pilot);
    svg('path', { d: 'M21 10 C22 7 25 5.6 28 5.4', stroke: '#fff', 'stroke-width': 1.2, 'stroke-linecap': 'round', opacity: 0.7, fill: 'none' }, saucer);
    svg('ellipse', { cx: 30, cy: 16.5, rx: 29, ry: 6.5, fill: '#a9c4bf' }, saucer);
    svg('ellipse', { cx: 30, cy: 14.6, rx: 27, ry: 2.4, fill: '#dbe8e5' }, saucer);
    svg('ellipse', { cx: 30, cy: 20, rx: 15, ry: 3.2, fill: '#5f7a75' }, saucer);
    const lights = [0, 1, 2].map((i) => svg('circle', { cx: 14 + i * 16, cy: 17.2, r: 2.1, fill: LIGHT }, saucer));

    const beamH = route.ground - route.hatch + 2;
    return {
      at(ms: number) {
        const v = visit(route, ms / 1000);
        set(beam, {
          opacity: v.beam > 0 ? n(0.35 + 0.65 * v.beam) : 0,
          transform: `translate(${n(v.sx - 20)} ${n(v.sy - route.hover.y + route.hatch)}) scale(1 ${n((v.beam * beamH) / 100)})`,
        });
        set(alien, {
          opacity: n(v.alien),
          transform: `translate(${route.hover.x} ${n(v.ay)}) scale(${n(v.look * (1 + 0.18 * v.squash))} ${n(1 - 0.22 * v.squash)}) translate(-8 -26)`,
        });
        arm.setAttribute('transform', `rotate(${n(v.arm)} 5.4 14.6)`);
        set(saucer, {
          opacity: n(v.saucer),
          transform: `translate(${n(v.sx)} ${n(v.sy)}) rotate(${n(v.tilt)}) scale(${n((v.scale * SAUCER_W) / 60)}) translate(-30 -14)`,
        });
        pilot.setAttribute('opacity', String(v.pilot));
        lights.forEach((light, i) => light.setAttribute('opacity', Math.floor(ms / 160) % 3 === i ? '1' : '0.25'));
      },
      remove: () => group.remove(),
    };
  }
}

// ---- How a dancer stands, from the app's Partier.tsx ----

/** One beat of the music, in ms. */
const BEAT = 520;
/** Arms up on the risers, as they hung under the canopy, in degrees from hanging down. */
const RISERS = 158;
/** How long a note takes to rise, and how often one does, in seconds. */
const NOTE = { rises: 1.6, every: 2.3 };

interface Pose {
  x: number;
  y: number;
  height: number;
  shows: number;
  lift: number;
  sway: number;
  armL: number;
  armR: number;
  legL: number;
  legR: number;
  note: number;
  noteSide: number;
}

function walking(track: number[], pace: number, seconds: number, from: number) {
  const s = step(track, seconds);
  const swing = Math.sin(s.stride);
  const reach = 22 + 14 * Math.min(1, Math.max(0, pace - 1));
  // Lowering the arms from the risers as they set off.
  const up = from > 0 ? 1 - smooth(seconds / from) : 0;
  const armL = 6 - 0.8 * reach * swing;
  const armR = -6 + 0.8 * reach * swing;
  return {
    x: s.x,
    y: s.y,
    height: s.height,
    lift: 0.025 * Math.abs(Math.cos(s.stride)) * Math.min(2, pace),
    sway: 0,
    armL: armL + (RISERS - armL) * up,
    armR: armR + (-RISERS - armR) * up,
    legL: reach * swing,
    legR: -reach * swing,
  };
}

/** The dances, one per spot in turn: arms up waving, pumping one then the other, and a twist. */
function dancing(style: number, beat: number) {
  const b = Math.sin(beat);
  const lift = 0.05 * Math.abs(b);
  if (style === 0) {
    return { lift, sway: 5 * Math.sin(beat / 2), armL: 145 + 25 * b, armR: -145 + 25 * b, legL: 10 * Math.max(0, b), legR: 10 * Math.min(0, b) };
  }
  if (style === 1) {
    return { lift, sway: 4 * b, armL: 30 + 130 * Math.max(0, b), armR: -30 - 130 * Math.max(0, -b), legL: 8 * b, legR: 8 * b };
  }
  return { lift: lift * 0.6, sway: 9 * Math.sin(beat / 2), armL: 70 + 25 * b, armR: -70 + 25 * b, legL: 14 * Math.sin(beat / 2), legR: 14 * Math.sin(beat / 2) };
}

function pose(e: Evening, t: number, now: number, spot: { x: number; y: number }): Pose {
  const quiet = { note: -1, noteSide: 1 };
  if (t < e.sets) {
    return { ...spot, height: 0, shows: 0, lift: 0, sway: 0, armL: 0, armR: 0, legL: 0, legR: 0, ...quiet };
  }
  if (t < e.arrives) return { ...walking(e.in.track, e.in.pace, t - e.sets, 0.6), shows: 1, ...quiet };
  if (t < e.leaves) {
    const end = e.in.track.length - 4;
    const since = t - e.arrives;
    const beats = (since + e.spot * 0.53) / NOTE.every;
    const p = ((beats % 1) * NOTE.every) / NOTE.rises;
    return {
      x: e.in.track[end],
      y: e.in.track[end + 1],
      height: e.in.track[end + 2],
      shows: 1,
      ...dancing(e.spot % 3, (now / BEAT) * Math.PI),
      note: since > 0.6 && p < 1 ? p : -1,
      noteSide: Math.floor(beats) % 2 ? 1 : -1,
    };
  }
  const out = walking(e.out.track, e.out.pace, t - e.leaves, 0);
  // Ducking in through the door.
  const ducking = smooth((t - (e.gone - 0.5)) / 0.5);
  return { ...out, height: out.height * (1 - 0.25 * ducking), shows: 1 - ducking, ...quiet };
}
