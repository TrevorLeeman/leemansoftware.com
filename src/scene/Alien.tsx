// The moon, at dusk, answers a tap: a flying saucer slips out of it and comes down, and an alien
// is beamed down to get up to something (./ufo.ts `crew` picks what, and where) before going home.
// Every tap sends another, so tapping away brings down a crowd spread over the scene, and after the
// first little green one, of every shape, size and colour (./AlienLooks.tsx). Some go and make the
// people by the fire laugh, one made of water puts the fire out (`onDouse`, `onLaugh`, which
// ./Scenery.tsx answers), or finding it out, waits their turn and front-flips onto it once it's
// lit again, some have a party in the cabin, some claim the highest peak, and big ones
// cannonball into the lake, and one beams the van up from their saucer (`van`, which
// ./Scenery.tsx hands over, and gets back, dropped out of the sky, once they've gone), chasing it
// down again if a fire truck smacks it out of the beam. The visit's timing and paths are
// ./ufo.ts; this draws it, and ./AlienAntics.tsx everything round it.
//
// Play only, like the rest of ./Toys.tsx: hidden from screen readers, and nothing answers with
// reduced motion or while the scene holds still.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withTiming,
  type FrameInfo,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Stop } from 'react-native-svg';

import * as g from './geometry';
import {
  Bubbles,
  Drips,
  Flag,
  Gasp,
  HIDDEN,
  Hat,
  Juggle,
  Lid,
  PARTY,
  Party,
  SaucerShadow,
  Shadow,
  Sparkles,
  Splash,
  Spout,
  Stars,
  Steam,
  Stick,
  Wake,
  useBlink,
} from './AlienAntics';
import { COLORS, EYES, HULLS, KINDS, LIGHT, SPLASHER, WATER, type Kind } from './AlienLooks';
import { CarriedOver, type Stroll } from './Castle';
import { away, since } from './strides';
import { TapTarget } from './Toys';
import {
  ALIEN_H,
  AWAY,
  FLIP_EXTRA,
  T,
  cabinHolds,
  chase,
  crew,
  cues,
  length,
  patient,
  pickup,
  ridge,
  startChase,
  visit,
  type Chase,
  type Crew,
  type Point,
  type Route,
  type VanSeen,
  type Visit,
} from './ufo';
import { VAN } from './van';

/** The first saucer and alien, in the land's units (a person by the fire is 46 tall). */
const SAUCER_W = 64;
/** The saucer's drawing. */
const SAUCER = { w: 60, h: 28 };
/** How long the fire stays out once it's doused, in ms (./Scenery.tsx `douse`, till it's back
 * up enough to be worth putting out again). */
const FIRE_OUT = 5000;
/** The most saucers out at once; a tap past it does nothing. */
const MOST = 5;
/** The shortest and longest one come to douse the fire waits for their turn, in the visit's
 * seconds: past the longest, they give it up. */
const LEAST_WAIT = 1.2;
const MOST_WAIT = 9;
const BEAM = '#c8ffd2';

/** The arm hanging down, as a constant, so nothing's sent to it while it stays so
 * (./AlienAntics.tsx `HIDDEN` says why). */
const ARM_DOWN = { transform: [{ rotate: '18deg' }] };

/** How long after a van thief's saucer is back in the moon the van falls out of the sky, in ms. */
const DROPPED = 1100;

/** The van, as ./Scenery.tsx hands it over: whether it's parked and free to take; the thief's
 * saucer's link to it, where its beam pulls it (where the van's middle goes, in the band's points,
 * or null with the beam shut) and where the van is; taken, after which it waits for the beam
 * (driving by, it pulls over first); and back, dropped out of the sky or just left be. */
export interface VanHandle {
  free(): boolean;
  link: { pull: SharedValue<Point | null>; seen: SharedValue<VanSeen> };
  steal(): void;
  back(drop: boolean): void;
}

/** One saucer out: who's aboard, and how long they've been out. */
interface Out extends Crew {
  key: number;
  /** Someone from the fire goes up with them. */
  hitch?: boolean;
}

/** Those whose saucer picks them up where it set them down, so someone can go up with them, and
 * how often someone does. Not one come for the cabin's party, who may wait for the cabin to walk
 * back, or to douse the fire, who may wait their turn, so their saucer's back for them later than
 * anyone by the fire could know. */
const HITCHING: readonly string[] = ['wave', 'dance', 'flip', 'spin', 'pogo', 'fire'];

const HITCH = 0.4;

export function Alien({
  id,
  moon: { left: moonLeft, top: moonTop, size: moonSize },
  width,
  height,
  land,
  k,
  playful,
  onDouse,
  onLaugh,
  van,
  onHitch,
  boat,
  stroll,
}: {
  id: string;
  /** Where the moon is drawn in the band, and its size (./Scenery.tsx). */
  moon: { left: number; top: number; size: number };
  width: number;
  height: number;
  land: { left: number; top: number };
  k: number;
  playful: boolean;
  /** The fire's put out, and the people round it laugh. */
  onDouse?: () => void;
  onLaugh?: () => void;
  van?: RefObject<VanHandle | null>;
  /** Someone dancing by the fire goes off with an alien: at `to` (in the land's units) `by`
   * seconds from now, up the beam from `up` to `aboard` seconds, to `top`. False if no one can. */
  onHitch?: (to: Point, by: number, up: number, aboard: number, top: number) => boolean;
  /** Where the boat is, its waterline's middle in the land's units, so no one splashes down on
   * it (./Toys.tsx Boat). */
  boat?: { current: Point };
  /** The cabin's walk (./Castle.tsx), which those come for its party wait out. */
  stroll: Stroll;
}) {
  const [out, setOut] = useState<Out[]>([]);
  const next = useRef(0);
  // The crescent's thick part, low on its left. It and the land's placing stay the same objects
  // till they move, so the visitors (memoized) don't render again each time the scene does.
  const moonX = moonLeft + moonSize * 0.38;
  const moonY = moonTop + moonSize * 0.58;
  const moon = useMemo(() => ({ x: moonX, y: moonY }), [moonX, moonY]);
  const placed = useMemo(() => ({ left: land.left, top: land.top }), [land.left, land.top]);
  // What of the land shows, so no one's sent where they can't be seen.
  const seen = {
    from: -land.left / k,
    to: (width - land.left) / k,
    top: -land.top / k,
    bottom: (height - land.top) / k,
  };

  // The latest of the scene's answers, for timers set by visits already under way.
  const hooks = useRef({ onDouse, onLaugh, onHitch });
  useEffect(() => {
    hooks.current = { onDouse, onLaugh, onHitch };
  });
  const douse = useCallback(() => hooks.current.onDouse?.(), []);
  const laugh = useCallback(() => hooks.current.onLaugh?.(), []);
  // Until when the fire's out, or will be, from those already on it or waiting their turn
  // (Date.now()).
  const outUntil = useRef(0);
  /**
   * For one about to jump on the fire, `ms` from now, who'd land `later` ms after that for each
   * second of the visit they wait: how long they wait for their turn, in the visit's seconds (0
   * if it'll be alight when they land), or null if that's too long. Their turn is theirs, and the
   * fire's out from when they land till it's lit again.
   */
  const turn = useCallback((ms: number, later: number) => {
    const lands = Date.now() + ms;
    let wait = 0;
    if (lands < outUntil.current) {
      wait = Math.max(LEAST_WAIT, (outUntil.current - lands) / later - FLIP_EXTRA);
      if (wait > MOST_WAIT) return null;
    }
    outUntil.current = lands + (wait ? (wait + FLIP_EXTRA) * later : 0) + FIRE_OUT;
    return wait;
  }, []);

  // Who's out, as of the latest tap, ahead of the render: taps come faster than renders.
  const crowd = useRef<Out[]>([]);
  const come = () => {
    const was = crowd.current;
    if (was.length >= MOST) return;
    const c: Out = {
      key: next.current++,
      ...crew(
        was,
        { kinds: KINDS.length, colors: COLORS.length, hulls: HULLS.length },
        seen,
        Math.random,
        {
          van: !was.some((o) => o.errand === 'van') && (van?.current?.free() ?? false),
          boat: boat?.current,
        },
      ),
    };
    // Now and then someone dancing by the fire goes too, picked up beside them.
    if (HITCHING.includes(c.errand) && Math.random() < HITCH && hooks.current.onHitch) {
      const { route: r } = routeOf(c, c.water ? SPLASHER : KINDS[c.kind], ORIGIN, PLACED, 1);
      const { recall, up, aboard } = pickup(r);
      const side = c.x > g.fire.x ? -1 : 1;
      c.hitch = hooks.current.onHitch(
        { x: c.x + side * 15, y: c.y + 1 },
        recall / c.pace - 0.8,
        up / c.pace,
        aboard / c.pace,
        r.hatch + r.tall * 0.25,
      );
    }
    crowd.current = [...was, c];
    setOut(crowd.current);
  };
  const gone = useCallback((key: number) => {
    crowd.current = crowd.current.filter((o) => o.key !== key);
    setOut(crowd.current);
  }, []);

  // Far to near: the peaks, the lake, the meadow from its back, then the road, with the van.
  const rank = (o: Out) =>
    o.errand === 'peak' ? 0 : o.errand === 'splash' ? 1 : o.errand === 'van' ? 3 : 2 + o.y / 1000;
  const drawn = [...out].sort((a, b) => rank(a) - rank(b));
  return (
    <>
      {drawn.map((o) => (
        <Visitor
          key={o.key}
          id={`${id}-${o.key}`}
          crew={o}
          moon={moon}
          land={placed}
          k={k}
          width={width}
          onGone={gone}
          onDouse={douse}
          onLaugh={laugh}
          turn={turn}
          van={van}
          stroll={stroll}
        />
      ))}
      {playful ? (
        <View
          style={[styles.abs, { left: moonLeft, top: moonTop, width: moonSize, height: moonSize }]}
        >
          <TapTarget testID="scenery-moon" hitSlop={12} onPress={come} />
        </View>
      ) : null}
    </>
  );
}

const ORIGIN = { x: 0, y: 0 };
const PLACED = { left: 0, top: 0 };

/** A visitor's path and errand, in the band's points, for the land placed at `land`, `k` big. */
function routeOf(c: Crew, kind: Kind, moon: Point, land: { left: number; top: number }, k: number) {
  // Their own size, and how far off they are, which shrinks their saucer just as much.
  const z = c.size * kind.tall;
  const tall = ALIEN_H * z * c.far * k;
  // A bigger alien comes in a bigger saucer, though not as much bigger.
  const sw = SAUCER_W * k * c.far * (0.6 + 0.4 * z);
  const sh = (sw * SAUCER.h) / SAUCER.w;
  const band = (p: Point) => ({ x: land.left + p.x * k, y: land.top + p.y * k });
  const feet = band(c);
  // Over the lake it hangs higher, to drop them from, and over the van, well over its roof, for
  // a good long beam to take it up (and fire trucks to get under).
  const over = c.errand === 'van' ? (VAN.h + 70) * k : tall;
  const hatch =
    feet.y - over - c.far * (c.errand === 'splash' ? 120 * k : 24 * k * (0.6 + 0.4 * z));
  const route: Route = {
    moon,
    hover: { x: feet.x, y: hatch - sh * 0.15 },
    ground: feet.y,
    hatch,
    tall,
    swing: c.swing,
    errand: c.errand,
    face: c.x > g.fire.x ? 1 : -1,
    to: c.to ? band(c.to) : undefined,
    at: c.at ? band(c.at) : undefined,
    speed: k * (70 + 45 * z),
  };
  return { route, tall, sw, sh };
}

const Visitor = memo(function Visitor({
  id,
  crew: c,
  moon,
  land,
  k,
  width,
  onGone,
  onDouse,
  onLaugh,
  turn,
  van,
  stroll,
}: {
  id: string;
  crew: Out;
  moon: Point;
  land: { left: number; top: number };
  k: number;
  width: number;
  onGone: (key: number) => void;
  onDouse: () => void;
  onLaugh: () => void;
  turn: (ms: number, later: number) => number | null;
  van?: RefObject<VanHandle | null>;
  stroll: Stroll;
}) {
  const kind = c.water ? SPLASHER : KINDS[c.kind];
  const color = c.water ? WATER : COLORS[c.color];
  const [hull, rim, belly] = HULLS[c.hull];
  // Come to douse the fire and found it out already: waiting their turn, or given it up.
  const [found, setFound] = useState<{ wait?: number; dry?: boolean }>({});
  // All but the saucer (and the van, parked) is mounted once it's out of the moon, a while before
  // any of it shows, so a tap mounts only a little and the rest comes a moment later.
  const [due, setDue] = useState(false);
  // The same objects each render, or every worklet that holds the route would start over.
  const {
    route: placed,
    tall,
    sw,
    sh,
  } = useMemo(() => routeOf(c, kind, moon, land, k), [c, kind, moon, land, k]);
  const route = useMemo(
    () => (found.wait || found.dry ? { ...placed, ...found } : placed),
    [placed, found],
  );

  // How long they've been out, in the visit's ms (faster or slower than a clock's, by c.pace), and
  // how much of it one come for the cabin's party has spent waiting for it, whose visit is held
  // meanwhile; and how far into their patient pose they are.
  const ms = useSharedValue(0);
  const held = useSharedValue(0);
  const calm = useSharedValue(0);
  const party = c.errand === 'cabin';
  // Its timing doesn't depend on where the land's placed, so it's worked out once.
  const timing = useMemo(() => {
    const { route: r } = routeOf(c, kind, ORIGIN, PLACED, 1);
    const [knock, out] = party ? cabinHolds(r) : [0, 0];
    return { r, end: length(r) * 1000, holds: [knock * 1000, out * 1000] as const };
  }, [c, kind, party]);
  // One come for the party runs a frame at a time, held at the door, and before coming out,
  // while the cabin's off walking, and gone once it's over.
  const { at: walkAt, clock, loop } = stroll;
  const { end, holds } = timing;
  const pace = c.pace;
  const key = c.key;
  const partying = useCallback(
    ({ timeSincePreviousFrame }: FrameInfo) => {
      'worklet';
      const t = ms.value - held.value;
      if (t >= end) return;
      const dt = Math.min(timeSincePreviousFrame ?? 0, 50) * pace;
      const out = away(since(clock.value, walkAt.value, loop));
      const now = ms.value + dt;
      ms.set(now);
      let waiting = false;
      for (const h of holds) {
        if (out && t <= h + 0.5 && t + dt > h) {
          held.set(now - h);
          waiting = h === holds[0];
        }
      }
      calm.set(Math.min(1, Math.max(0, calm.value + (waiting ? dt : -dt) / 400)));
      if (now - held.value >= end) scheduleOnRN(onGone, key);
    },
    [ms, held, calm, end, holds, pace, clock, walkAt, loop, onGone, key],
  );
  useFrameCallback(partying, party);
  // A van thief's saucer runs a frame at a time too, after the van till it has it, however long
  // that takes: over it, its beam on it (./Scenery.tsx takes the van up it), and off with it.
  const thieving = c.errand === 'van';
  const link = useMemo(() => (thieving ? (van?.current?.link ?? null) : null), [thieving, van]);
  const after = useSharedValue<Chase>(startChase(placed));
  // Where the beam takes the van's middle: into the saucer's belly.
  const hold = placed.hover.y + sh * 0.2;
  const done = useRef(() => {});
  const stolen = useCallback(() => done.current(), []);
  const stealing = useCallback(
    ({ timeSincePreviousFrame }: FrameInfo) => {
      'worklet';
      if (!link || after.value.aboard >= AWAY) return;
      const dt = Math.min(timeSincePreviousFrame ?? 16.7, 50) * pace;
      const now = ms.value + dt;
      ms.set(now);
      if (now < T.over * 1000) return;
      const next = chase(after.value, link.seen.value, dt / 1000, k);
      after.set(next);
      const open = next.open >= 1 && next.aboard < 0;
      if (open) link.pull.set({ x: next.x, y: hold });
      else if (link.pull.value !== null) link.pull.set(null);
      if (next.aboard >= AWAY) scheduleOnRN(stolen);
    },
    [link, after, ms, pace, k, hold, stolen],
  );
  useFrameCallback(stealing, thieving);
  useEffect(() => {
    const { r } = timing;
    const secs = length(r);
    const real = (s: number) => (s * 1000) / c.pace;
    // A thief's visit runs a frame at a time, as long as the van takes to get (`stealing`).
    const thief = c.errand === 'van' ? van?.current : undefined;
    if (!party && !thief) {
      ms.set(withTiming(secs * 1000, { duration: real(secs), easing: Easing.linear }));
    }
    // A thief has the van from the start, and once they're gone it's dropped back; if the visit's
    // cut short, it's left be.
    let returned = !thief;
    thief?.steal();
    const timers = party || thief ? [] : [setTimeout(() => onGone(c.key), real(secs) + 100)];
    const soon = setTimeout(() => setDue(true), real(T.out));
    if (thief) {
      done.current = () => {
        timers.push(
          setTimeout(() => {
            returned = true;
            thief.back(true);
          }, DROPPED),
          setTimeout(() => onGone(c.key), DROPPED + 100),
        );
      };
    }
    const { laugh, douse, look } = cues(r);
    if (douse === undefined || look === undefined) {
      for (const at of laugh) timers.push(setTimeout(onLaugh, real(at)));
    } else {
      // A look before leaping: onto a fire that'll still be alight when they land, or once it's
      // lit again, after their turn's come.
      timers.push(
        setTimeout(() => {
          const wait = turn(real(douse) - real(look), real(1));
          if (wait === null) return setFound({ dry: true });
          const after = { ...r, wait };
          const then = cues(after);
          if (wait) {
            setFound({ wait });
            // The visit runs on longer by their wait, and so do they.
            const longer = length(after);
            ms.set(
              withTiming(longer * 1000, {
                duration: real(longer) - real(look),
                easing: Easing.linear,
              }),
            );
            clearTimeout(timers[0]);
            timers.push(setTimeout(() => onGone(c.key), real(longer) - real(look) + 100));
          }
          timers.push(setTimeout(onDouse, real(then.douse!) - real(look)));
          for (const at of then.laugh) timers.push(setTimeout(onLaugh, real(at) - real(look)));
        }, real(look)),
      );
    }
    return () => {
      clearTimeout(soon);
      timers.forEach(clearTimeout);
      done.current = () => {};
      if (!returned) thief?.back(false);
    };
  }, [ms, c, timing, party, onGone, onDouse, onLaugh, turn, van]);

  const v = useDerivedValue<Visit>(() =>
    patient(
      visit(route, (ms.value - held.value) / 1000, ms.value / 1000, after.value),
      ms.value / 1000,
      calm.value,
    ),
  );
  const z = tall / (ALIEN_H * k * c.far);
  const aw = (tall * kind.w) / kind.h;
  const u = tall / kind.h;
  const beamTop = route.hatch;
  const beamH = route.ground - beamTop + 2 * k;
  // Wider when someone from the fire goes up beside them.
  const beamW = Math.max(40 * k * c.far * (0.6 + 0.4 * z), aw * 1.3, c.hitch ? 56 * k : 0);
  // Widened, over the van, to take it.
  const vanBeamW = (VAN.front - VAN.back) * k * 1.2;
  const widen = Math.max(1, vanBeamW / beamW);
  const stickL = tall * 0.6;
  const light = Math.max(2, sw * 0.07);
  const wet = c.errand === 'splash';
  // On the summit, their shadows lie down its slopes rather than flat across the sky by it.
  const lie = useMemo(
    () => (c.errand === 'peak' ? (dx: number) => (ridge(c.x + dx / k) - c.y) * k : undefined),
    [c.errand, c.x, c.y, k],
  );
  // Each blinks in their own time.
  const every = 2600 + ((c.key * 7919) % 2400);
  const blink = useBlink(ms, every);

  const saucer = useAnimatedStyle(() => {
    const f = v.value;
    return {
      opacity: f.saucer,
      transform: [
        { translateX: f.sx - sw / 2 },
        { translateY: f.sy - sh / 2 },
        { rotate: `${f.tilt}deg` },
        { scale: f.scale },
      ],
    };
  });
  const glow = useAnimatedStyle(() => ({ opacity: v.value.beam * 0.9 }));
  const pilot = useAnimatedStyle(() => ({ opacity: v.value.pilot }));
  const beam = useAnimatedStyle(() => {
    const f = v.value;
    if (f.beam <= 0) return HIDDEN;
    return {
      opacity: 0.35 + 0.65 * f.beam,
      transform: [
        { translateX: f.sx - beamW / 2 },
        { translateY: f.sy - route.hover.y + beamTop },
        { scaleX: 1 + (widen - 1) * f.wide },
        { scaleY: f.beam },
      ],
    };
  });
  const water = c.water;
  const figure = useAnimatedStyle(() => {
    const f = v.value;
    if (f.alien <= 0) return HIDDEN;
    // Water wobbles as it goes.
    const squash = f.squash + (water ? 0.07 * Math.sin(ms.value / 140) : 0);
    return {
      opacity: f.alien,
      transform: [
        { translateX: f.ax - aw / 2 },
        { translateY: f.ay - tall },
        // Over about their feet, then head over heels about their middle.
        { rotate: `${f.lean}deg` },
        { translateY: -tall / 2 },
        { rotate: `${f.spin}deg` },
        { translateY: tall / 2 },
        { scaleX: f.look * (1 + 0.18 * squash) * f.size },
        { scaleY: (1 - 0.22 * squash) * f.size },
      ],
    };
  });
  const arm = useAnimatedStyle(() => {
    const f = v.value;
    return f.alien <= 0 || f.arm === 18 ? ARM_DOWN : { transform: [{ rotate: `${f.arm}deg` }] };
  });
  const thick = kind.thick * u;
  const [sx, sy] = kind.shoulder;

  const body = (
    <Animated.View
      pointerEvents="none"
      style={[styles.abs, styles.figure, { width: aw, height: tall }, figure]}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${kind.w} ${kind.h}`}>
        {kind.draw(color, id)}
      </Svg>
      {water ? <Bubbles ms={ms} u={u} /> : null}
      {kind.eyes.map((eye, i) => (
        <Lid key={i} eye={eye} u={u} color={color} blink={blink} />
      ))}
      {kind.mouth ? <Gasp v={v} at={kind.mouth} u={u} /> : null}
      {c.errand === 'cabin' ? (
        <Hat v={v} at={kind.crown} u={u} color={PARTY[c.key % PARTY.length]} />
      ) : null}
      {/* The waving arm, from the shoulder on the fire's side. */}
      <Animated.View
        style={[
          styles.abs,
          {
            left: sx * u - thick / 2,
            top: sy * u - thick / 2,
            width: thick,
            height: kind.reach * u + thick,
            borderRadius: thick / 2,
            backgroundColor: color,
            opacity: water ? 0.85 : 1,
            transformOrigin: [thick / 2, thick / 2, 0],
          },
          arm,
        ]}
      />
    </Animated.View>
  );

  return (
    <>
      {due && !wet ? (
        <>
          <SaucerShadow v={v} w={sw} y={route.ground} lie={lie} />
          <Shadow v={v} tall={tall} w={aw} stick={stickL} lie={lie} />
        </>
      ) : null}
      {due ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[styles.abs, styles.beam, { width: beamW, height: beamH }, beam]}
          >
            <Svg width="100%" height="100%" viewBox="0 0 40 100" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id={`${id}-beam`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={BEAM} stopOpacity={0.6} />
                  <Stop offset="1" stopColor={BEAM} stopOpacity={0.18} />
                </LinearGradient>
              </Defs>
              <Path d="M12 0 L28 0 L40 100 L0 100 Z" fill={`url(#${id}-beam)`} />
            </Svg>
          </Animated.View>
          <Sparkles
            v={v}
            ms={ms}
            top={beamTop}
            bottom={route.ground}
            w={beamW}
            hoverY={route.hover.y}
          />
          {c.errand === 'peak' ? (
            <Flag
              v={v}
              ms={ms}
              x={route.hover.x + (route.face ?? 1) * tall * 0.6}
              y={route.ground}
              tall={tall}
              color={color}
            />
          ) : null}
          {party ? (
            // In the cabin, wherever it walks off to.
            <CarriedOver k={k} stroll={stroll} land={land}>
              <Party v={v} ms={ms} land={land} k={k} />
            </CarriedOver>
          ) : null}
          {c.errand === 'pogo' ? <Stick v={v} length={stickL} tall={tall} /> : null}
          {wet ? (
            // Under the water, out of sight.
            <View
              pointerEvents="none"
              style={[styles.abs, styles.clip, { width, height: route.ground + k }]}
            >
              {body}
            </View>
          ) : (
            body
          )}
          {c.errand === 'fire' ? <Juggle v={v} ms={ms} tall={tall} /> : null}
          {c.errand === 'spin' ? <Stars v={v} ms={ms} tall={tall} /> : null}
          {wet ? (
            <>
              <Splash v={v} x={route.hover.x} y={route.ground} tall={tall} />
              <Wake v={v} ms={ms} y={route.ground} tall={tall} />
              <Spout v={v} tall={tall} />
            </>
          ) : null}
          {water || wet ? <Drips v={v} ms={ms} tall={tall} w={aw} always={water} /> : null}
          {c.errand === 'douse' && route.at ? (
            <Steam v={v} x={route.at.x} y={route.at.y} tall={Math.max(tall, 20 * k)} />
          ) : null}
        </>
      ) : null}
      <Animated.View pointerEvents="none" style={[styles.abs, { width: sw, height: sh }, saucer]}>
        {/* A glow under it while the beam's on. */}
        <Animated.View
          style={[
            styles.abs,
            {
              left: sw * 0.18,
              top: sh * 0.55,
              width: sw * 0.64,
              height: sh * 0.4,
              borderRadius: sw,
              backgroundColor: BEAM,
            },
            glow,
          ]}
        />
        <Svg width="100%" height="100%" viewBox={`0 0 ${SAUCER.w} ${SAUCER.h}`}>
          {/* The dome, the hull, its rim and its dark underside. */}
          <Path d="M17 14 C17 3.5 43 3.5 43 14 Z" fill="#bfe7ea" opacity={0.85} />
          <Path
            d="M21 10 C22 7 25 5.6 28 5.4"
            stroke="#fff"
            strokeWidth={1.2}
            strokeLinecap="round"
            opacity={0.7}
          />
          <Ellipse cx="30" cy="16.5" rx="29" ry="6.5" fill={hull} />
          <Ellipse cx="30" cy="14.6" rx="27" ry="2.4" fill={rim} />
          <Ellipse cx="30" cy="20" rx="15" ry="3.2" fill={belly} />
        </Svg>
        {/* Who's aboard, in the dome. */}
        <Animated.View
          style={[
            styles.abs,
            {
              left: (26 / SAUCER.w) * sw,
              top: (6 / SAUCER.h) * sh,
              width: (8 / SAUCER.w) * sw,
              height: (8 / SAUCER.h) * sh,
            },
            pilot,
          ]}
        >
          <Svg width="100%" height="100%" viewBox="0 0 8 8">
            <Ellipse cx="4" cy="5" rx="3.6" ry="3" fill={color} />
            {kind.eyes.length === 1 ? <Circle cx="3.6" cy="5" r="1.3" fill={EYES} /> : null}
            {kind.eyes.length === 2 ? (
              <>
                <Circle cx="2.6" cy="5" r="0.9" fill={EYES} />
                <Circle cx="5" cy="5" r="0.9" fill={EYES} />
              </>
            ) : null}
            {kind.eyes.length === 3 ? (
              <>
                <Circle cx="1.9" cy="5.2" r="0.7" fill={EYES} />
                <Circle cx="3.8" cy="4.5" r="0.7" fill={EYES} />
                <Circle cx="5.7" cy="5.2" r="0.7" fill={EYES} />
              </>
            ) : null}
          </Svg>
        </Animated.View>
        {/* The three lights round its rim, unlit, over who's aboard (in a little far-off saucer
            they meet); `RimLight` lights each in turn. */}
        <Svg
          style={StyleSheet.absoluteFill}
          width="100%"
          height="100%"
          viewBox={`0 0 ${SAUCER.w} ${SAUCER.h}`}
        >
          {RIM.map((x) => (
            <Circle
              key={x}
              cx={x}
              cy={RIM_Y}
              r={(light / 2) * (SAUCER.w / sw)}
              fill={LIGHT}
              opacity={0.25}
            />
          ))}
        </Svg>
        <RimLight ms={ms} sw={sw} sh={sh} size={light} />
      </Animated.View>
    </>
  );
});

/** Where the saucer's three rim lights are, in its drawing. */
const RIM = [14, 30, 46];
const RIM_Y = 17.2;

/** The rim's lit light, moved over whichever of the three is lit, in turn: one view, and a style
 * that sends nothing between turns, rather than a view and a style for each. */
function RimLight({
  ms,
  sw,
  sh,
  size,
}: {
  ms: SharedValue<number>;
  sw: number;
  sh: number;
  size: number;
}) {
  const turns = useMemo(
    () => RIM.map((x) => ({ transform: [{ translateX: ((x - RIM[0]) / SAUCER.w) * sw }] })),
    [sw],
  );
  const style = useAnimatedStyle(() => turns[Math.floor(ms.value / 160) % 3]);
  return (
    <Animated.View
      style={[
        styles.abs,
        {
          left: (RIM[0] / SAUCER.w) * sw - size / 2,
          top: (RIM_Y / SAUCER.h) * sh - size / 2,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: LIGHT,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0, top: 0 },
  beam: { transformOrigin: '50% 0%' },
  figure: { transformOrigin: '50% 100%' },
  clip: { overflow: 'hidden' },
});
