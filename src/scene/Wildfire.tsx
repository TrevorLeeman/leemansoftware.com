// The wildfire (./blaze.ts has its timeline). Tapping the campfire stokes it: each tap makes it
// rage higher, and a quick run of them sets the woods alight. Flames run out from the fire through
// the pines about the cabin and along the ridge, the sky goes red and smoky, and the trees burn
// down to stumps. Then storm clouds come over and it rains, the fire goes out in steam, and the
// stumps green and grow back, flowers open on the meadow, a rainbow comes out over the mountains
// and butterflies lift out of the new trees, until the scene is just as it was. Fire trucks come
// for it (./brigade.ts, ./FireCrew.tsx), and their crew put the pines about the cabin out, which
// then stand charred instead of burning down (`SAVED`).
//
// Only what's burning is mounted, and only while it burns: none of this costs anything the rest of
// the time. Even then, each part only from a little before it's wanted till it's done (`Due`). Its
// time is the fire's own (`blaze`, ms since the woods caught, or -1), run on the UI thread a frame
// at a time, so a frame that's slow to come (the fire's first, while it all mounts) holds it up
// rather than skipping it on; the flicker of the flames is the scene's clock.
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedReaction,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type FrameInfo,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import * as g from './geometry';
import {
  FLOWERS,
  PINES,
  RIDGE,
  RIDGE_PINES,
  STUMP,
  T,
  WINGS,
  blazeAt,
  bounce,
  ease,
  envelope,
  flameAt,
  hotFoot,
  pineJump,
  rageOf,
  rainAt,
  rainbowAt,
  ridgeFlameAt,
  ridgeHop,
  ridgeTreeAt,
  springUp,
  stoked,
  stormAt,
} from './blaze';
import { SAVED } from './brigade';
import type { Stoke } from './moves';

/**
 * For whatever's out of sight. Reanimated sends a view's style on only when it differs from the last
 * frame's, prop by prop (a `transform` is a new array each frame, so it always does); a hidden one
 * returning this sends nothing, which on Android, where each frame's styles are one commit for the
 * whole tree, is most of what the fire costs. Each of these has dozens of copies. The same goes for
 * anything standing still, here and in ./FireCrew.tsx: it returns one object made beforehand, not a
 * new one each frame.
 */
export const HIDDEN = { opacity: 0 };
/** For what's inside something hidden: as it was, and nothing to send. */
export const STILL = {};

/** How hard the campfire burns as it's stoked, before it catches the woods (1 when it does). */
const STOKED_MOST = 0.72;

export interface Wildfire {
  /** How much the campfire rages, 0 to 1: it burns hotter and taller, and its glow spreads. */
  fury: SharedValue<number>;
  /** Each tap's punch, up at once and straight back down: the flames jump with it. */
  kick: SharedValue<number>;
  /** The last tap (./moves.ts `Stoke`), for what answers each one on the UI thread. */
  stokes: SharedValue<Stoke>;
  /** Whether the fire has been tapped yet, so what answers a tap is mounted only once it's wanted. */
  stirred: boolean;
  /** Ms since the woods caught, or -1. */
  blaze: SharedValue<number>;
  /** The frame (its timestamp) `blaze` last moved on in, so what's worked out in a frame
   * callback of its own (the van, ./vanMotion.ts) can tell whether it's this frame's yet: frame
   * callbacks run in no set order, and the trucks are drawn at this frame's. */
  stamp: SharedValue<number>;
  /** Whether the woods are alight or growing back, so what draws it is mounted. */
  blazing: boolean;
  /** A tap on the fire. Says what it did, for the feel of it in the hand. */
  stoke: () => Stoke;
}

export function useWildfire(): Wildfire {
  const fury = useSharedValue(0);
  const kick = useSharedValue(0);
  const stokes = useSharedValue<Stoke>({ n: 0, rage: 0, ignites: false });
  const blaze = useSharedValue(-1);
  const stamp = useSharedValue(-1);
  const [blazing, setBlazing] = useState(false);
  const [stirred, setStirred] = useState(false);
  const heat = useRef({ heat: 0, at: 0, alight: false, n: 0 });

  const stoke = useCallback(() => {
    const was = heat.current;
    const n = was.n + 1;
    // Every tap lands: the flames jump and settle in half a second, however fast they come.
    kick.set(
      withSequence(
        withTiming(1, { duration: 70, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 450, easing: Easing.inOut(Easing.quad) }),
      ),
    );
    // Once: the scene renders again for it, and never again for a tap.
    if (n === 1) setStirred(true);
    let tap: Stoke;
    if (was.alight) {
      heat.current = { ...was, n };
      tap = { n, rage: 1, ignites: false };
    } else {
      const now = performance.now();
      const next = stoked(was.heat, was.at ? now - was.at : Infinity);
      const rage = rageOf(next);
      heat.current = { heat: next, at: now, alight: rage >= 1, n };
      tap = { n, rage, ignites: rage >= 1 };
      if (tap.ignites) {
        fury.set(
          withSequence(
            withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }),
            withDelay(
              T.campfireHold - 500,
              withTiming(0, { duration: T.campfireFall, easing: Easing.inOut(Easing.quad) }),
            ),
          ),
        );
        blaze.set(0);
        setBlazing(true);
      } else {
        // Up at once, then dying back over a while, longer the higher it's been stoked.
        fury.set(
          withSequence(
            withTiming(rage * STOKED_MOST, { duration: 160, easing: Easing.out(Easing.quad) }),
            withDelay(
              500,
              withTiming(0, { duration: 600 + rage * 3_400, easing: Easing.in(Easing.quad) }),
            ),
          ),
        );
      }
    }
    stokes.set(tap);
    return tap;
  }, [fury, kick, stokes, blaze]);

  // Over once the woods have grown back.
  const out = useCallback(() => {
    heat.current = { heat: 0, at: 0, alight: false, n: heat.current.n };
    setBlazing(false);
  }, []);
  // A frame at a time, at most 50 ms a frame (as the scene's clock), so it doesn't lurch on past
  // what it was showing when a frame comes late.
  const burn = useCallback(
    ({ timeSincePreviousFrame, timestamp }: FrameInfo) => {
      'worklet';
      const t = blaze.value;
      if (t < 0) return;
      stamp.set(timestamp);
      const next = t + Math.min(timeSincePreviousFrame ?? 0, 50);
      if (next < T.end) {
        blaze.set(next);
        return;
      }
      blaze.set(-1);
      scheduleOnRN(out);
    },
    [blaze, stamp, out],
  );
  const burning = useFrameCallback(burn, false);
  useEffect(() => burning.setActive(blazing), [blazing, burning]);

  // The fire's time, to the step, for what's mounted when (`Due`): one reaction for them all.
  const publish = useCallback((at: number) => tell(blaze, at), [blaze]);
  useAnimatedReaction(
    () => (blaze.value < 0 ? -1 : Math.floor(blaze.value / STEP) * STEP),
    (now, was) => {
      if (now !== was) scheduleOnRN(publish, now);
    },
    [publish],
  );

  return { fury, kick, stokes, stirred, blaze, stamp, blazing, stoke };
}

/** How long before it's wanted, in the fire's time, a part of it is mounted (`Due`)... */
const LEAD = 700;
/** ...as told it, a step at a time. */
const STEP = 250;

/** The fire's time to the step (or -1), on the JS thread, and who's listening. */
interface Stage {
  at: number;
  listeners: Set<() => void>;
}
/** Each fire's, by its time on the UI thread (`blaze`), which everything that draws it is given. */
const stages = new WeakMap<SharedValue<number>, Stage>();
function stageOf(blaze: SharedValue<number>): Stage {
  let stage = stages.get(blaze);
  if (!stage) {
    stage = { at: -1, listeners: new Set() };
    stages.set(blaze, stage);
  }
  return stage;
}
function tell(blaze: SharedValue<number>, at: number) {
  const stage = stageOf(blaze);
  stage.at = at;
  stage.listeners.forEach((listener) => listener());
}

/**
 * `children`, mounted only from a little before `from` till `to`, in the fire's time. Hundreds of
 * views mounted at once as the woods caught held the whole scene still for a moment on a phone;
 * this way each part comes a few at a time as it's wanted (the rain seconds later), and goes once
 * it's done. Only this re-renders as it comes and goes, not what it's in.
 */
export function Due({
  blaze,
  from,
  to,
  children,
}: {
  blaze: SharedValue<number>;
  from: number;
  to: number;
  children: ReactNode;
}) {
  const stage = stageOf(blaze);
  const subscribe = useCallback(
    (listener: () => void) => {
      stage.listeners.add(listener);
      return () => {
        stage.listeners.delete(listener);
      };
    },
    [stage],
  );
  const due = useSyncExternalStore(
    subscribe,
    () => stage.at >= 0 && stage.at >= from - LEAD && stage.at <= to,
  );
  return due ? <>{children}</> : null;
}

/** Where in its period the clock is, from 0 to 1. */
export function cycle(clock: number, period: number, offset = 0) {
  'worklet';
  const t = (clock + offset) % period;
  return (t < 0 ? t + period : t) / period;
}

/**
 * A flame's tongues, in a 30 by 34 box standing on its foot: a ragged outer one licking up in
 * three tips, a brighter one inside it and a pale core at the foot, each fading out toward its tips.
 */
const TONGUES = {
  outer:
    'M15 34 C5.5 34 1 28 3.5 20 C4.5 23.5 6.5 24.5 7.5 22.5 C6.5 16 9.5 11 11.5 5 C12.5 10 14.5 12 15.5 9.5 C16.5 6.5 17.5 3 19 0 C21.5 6 25.5 11 25 17.5 C26.5 16.5 27.5 14.5 27.5 12.5 C30 19 29.5 30 15 34 Z',
  inner:
    'M15 34 C9 34 6.5 29 8.5 23.5 C9.5 26 11 26.5 11.5 25 C11 20 13.5 16 15.5 11 C17 15.5 18.5 17 19.5 15.5 C22 19 23.5 23 22.5 27 C21.5 31.5 18.5 34 15 34 Z',
  core: 'M15 34 C11.5 34 10.5 31 11.5 28 C12.5 29.5 13.5 29.5 13.5 28 C13.5 25 15 23 16 20.5 C17.5 23.5 19.5 26.5 19 29.5 C18.5 32.5 17 34 15 34 Z',
};
/** Up each tongue from its foot: where, what colour, how solid. */
const TONGUE_STOPS: Record<keyof typeof TONGUES, [number, string, number][]> = {
  outer: [
    [0, '#ffb02e', 1],
    [0.35, '#ff6b1a', 0.95],
    [0.72, '#e0401c', 0.7],
    [1, '#a8201a', 0],
  ],
  inner: [
    [0, '#fff1a6', 1],
    [0.45, '#ffc23d', 0.95],
    [1, '#ff8a1f', 0],
  ],
  core: [
    [0, '#ffffff', 0.95],
    [0.6, '#fff6c9', 0.8],
    [1, '#ffe082', 0],
  ],
};

/** One of a flame's tongues, filling its box (./Scenery.tsx's campfire draws them too). */
export function FlameArt({ part }: { part: keyof typeof TONGUES }) {
  const id = useId().replace(/:/g, '');
  return (
    <Svg width="100%" height="100%" viewBox="0 0 30 34" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={`${id}-f`} x1="0" y1="34" x2="0" y2="0" gradientUnits="userSpaceOnUse">
          {TONGUE_STOPS[part].map(([offset, color, opacity]) => (
            <Stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />
          ))}
        </LinearGradient>
      </Defs>
      <Path d={TONGUES[part]} fill={`url(#${id}-f)`} />
    </Svg>
  );
}

interface FlameProps {
  k: number;
  blaze: SharedValue<number>;
  x: number;
  y: number;
  size: number;
  /** When they can be alight, in the fire's time: they're mounted only for this (`Due`). */
  from: number;
  to: number;
  /** How high they are at a time between. */
  level: (t: number) => number;
  /** How high they're hopping, 0 to 1 of `jump` land units (with the tree they're on). */
  hop?: (t: number) => number;
  jump?: number;
}

/**
 * Flames standing on (x, y), `size` land units tall at their height. `level` says how high they
 * are now, from the fire's time. Cartoon flames: flat colours, bobbing like jelly in a wave along
 * the land (./blaze.ts `bounce`), and hopping with the tree they're on.
 */
function Flame(props: FlameProps) {
  return (
    <Due blaze={props.blaze} from={props.from} to={props.to}>
      <Tongues {...props} />
    </Due>
  );
}

/** A cartoon flame's three tongues, flat colours, outside in. */
const CARTOON = [
  ['outer', '#ff7424'],
  ['inner', '#ffbf2e'],
  ['core', '#fff1a8'],
] as const;

/**
 * One drawing and one style a flame: there are two dozen of them burning at once, and each had
 * been four gradient drawings (with a glow) and three styles, which a phone felt as the woods
 * caught.
 */
function Tongues({ k, blaze, x, y, size, from, to, level, hop, jump = 0 }: FlameProps) {
  const w = size * 0.8;
  const style = useAnimatedStyle(() => {
    const t = blaze.value;
    if (t < from || t > to) return HIDDEN;
    const f = level(t);
    if (f <= 0.02) return HIDDEN;
    const b = bounce(t, x);
    const up = hop ? hop(t) * jump : 0;
    return {
      opacity: 1,
      transform: [
        { translateY: -(up + Math.max(0, b) * size * 0.08) * k },
        { scaleX: f * (1 - 0.12 * b) },
        { scaleY: f * (1 + 0.18 * b) },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        styles.fromBottom,
        { left: (x - w / 2) * k, top: (y - size) * k, width: w * k, height: size * k },
        style,
      ]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 30 34" preserveAspectRatio="none">
        {CARTOON.map(([part, color]) => (
          <Path key={part} d={TONGUES[part]} fill={color} />
        ))}
      </Svg>
    </Animated.View>
  );
}

/** A pine about the cabin's flames, as tall as it is, while it burns. */
export function PineFlame({ k, blaze, i }: { k: number; blaze: SharedValue<number>; i: number }) {
  const pine = g.pines[i];
  const { catches } = PINES[i];
  const out = SAVED[i];
  // Only asked while it can burn, well before it grows back (./blaze.test.ts), so the flames are
  // all of ./blaze.ts treeAt it needs.
  const level = useCallback(
    (t: number) => {
      'worklet';
      return flameAt(t, catches, out);
    },
    [catches, out],
  );
  const hop = useCallback(
    (t: number) => {
      'worklet';
      return hotFoot(t, catches, out);
    },
    [catches, out],
  );
  return (
    <Flame
      k={k}
      blaze={blaze}
      x={pine.x}
      y={pine.y + 2}
      size={pine.h * 1.15}
      from={catches}
      to={Math.min(catches + T.burn, out + 350)}
      level={level}
      hop={hop}
      jump={pineJump(pine.h)}
    />
  );
}

/**
 * Over the sky, behind the land: the sky going red while the woods burn, dark under the storm, and
 * the rainbow after it, sweeping out from its left foot and fading, its feet behind the mountains.
 */
export function WildSky({
  blaze,
  land,
  k,
  dusk,
}: {
  blaze: SharedValue<number>;
  land: { left: number; top: number };
  k: number;
  dusk: boolean;
}) {
  return (
    <>
      {/* Each mounted only while it shows (`Due`). */}
      <Due blaze={blaze} from={T.spreadFrom} to={T.rainFrom + 1_400}>
        {/* A warm glow, like a sunset, not a red, smoky sky. */}
        <Tint
          blaze={blaze}
          color={dusk ? '#ff6a2a' : '#ff9440'}
          most={dusk ? 0.3 : 0.24}
          at={blazeAt}
        />
      </Due>
      <Due blaze={blaze} from={T.stormFrom} to={T.stormTo}>
        <Tint
          blaze={blaze}
          color={dusk ? '#020707' : '#4a5761'}
          most={dusk ? 0.55 : 0.42}
          at={stormAt}
        />
      </Due>
      <Due blaze={blaze} from={T.rainbowFrom} to={T.rainbowTo}>
        <Rainbow blaze={blaze} land={land} k={k} dusk={dusk} />
      </Due>
    </>
  );
}

/** The sky in `color`, as strongly as `at` says now (./blaze.ts), up to `most`. */
function Tint({
  blaze,
  color,
  most,
  at,
}: {
  blaze: SharedValue<number>;
  color: string;
  most: number;
  at: (t: number) => number;
}) {
  // Before the woods catch and after, `at` is 0 (it's 0 outside its own while, as ./blaze.ts's
  // envelopes all are), so nothing needs asking first.
  const style = useAnimatedStyle(() => ({ opacity: at(blaze.value) * most }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: color }, style]}
    />
  );
}

const BOW = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#6366f1', '#a855f7'];

function Rainbow({
  blaze,
  land,
  k,
  dusk,
}: {
  blaze: SharedValue<number>;
  land: { left: number; top: number };
  k: number;
  dusk: boolean;
}) {
  // Its middle over the meadow between the fire and the cabin, its top near the band's.
  const R = 420 * k;
  const cx = land.left + 1110 * k;
  const cy = land.top + 440 * k;
  const band = 7 * k;
  const across = 2 * R + band * 2;
  const sweep = useAnimatedStyle(() => {
    const t = blaze.value;
    return {
      opacity: rainbowAt(t) * (dusk ? 0.38 : 0.62),
      width: across * ease(t, T.rainbowFrom, T.rainbowFrom + 2_200),
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        styles.clip,
        { left: cx - R - band, top: cy - R - band, height: R + band * 2 },
        sweep,
      ]}
    >
      <Svg width={across} height={R + band * 2}>
        {BOW.map((color, i) => {
          const r = R - i * band;
          const o = R + band;
          return (
            <Path
              key={color}
              d={`M${o - r} ${o} A${r} ${r} 0 0 1 ${o + r} ${o}`}
              stroke={color}
              strokeWidth={band + 0.5}
              fill="none"
            />
          );
        })}
      </Svg>
    </Animated.View>
  );
}

/**
 * Over the land, behind the pines about the cabin: the ridge's little pines, each drawn on its own
 * while the fire runs (the land leaves them out then), so each can blacken, burn down and grow
 * back, and the flames running along them.
 */
export function WildRidge({
  k,
  blaze,
  green,
  charred,
}: {
  k: number;
  blaze: SharedValue<number>;
  green: string;
  charred: string;
}) {
  return (
    <>
      {RIDGE_PINES.map((tree) => (
        <RidgeTree key={tree.x} k={k} blaze={blaze} tree={tree} green={green} charred={charred} />
      ))}
      {RIDGE.map((spot) => (
        <RidgeFlame key={spot.x} k={k} blaze={blaze} spot={spot} />
      ))}
    </>
  );
}

/** One of the ridge's little pines: a plain triangle (its borders), so 46 of them stay cheap. */
function RidgeTree({
  k,
  blaze,
  tree,
  green,
  charred,
}: {
  k: number;
  blaze: SharedValue<number>;
  tree: (typeof RIDGE_PINES)[number];
  green: string;
  charred: string;
}) {
  const { catches, regrows } = tree;
  // Green and whole, or a stump, it's the same frame to frame: the same style, so nothing's sent
  // (see `HIDDEN`).
  const whole = {
    borderBottomColor: green,
    transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }],
  };
  const stump = {
    borderBottomColor: charred,
    transform: [{ translateY: 0 }, { scaleX: 0.35 + 0.65 * STUMP }, { scaleY: STUMP }],
  };
  // Hopping on the hot coals while it burns, a third of its height.
  const jump = tree.h * 0.3;
  const style = useAnimatedStyle(() => {
    const t = blaze.value;
    // Most of the time it's one or the other, which it can tell without working the tree out:
    // not yet caught (./blaze.ts ridgeTreeAt), or grown back; or burnt down, the rain having put
    // it out, and not yet growing.
    if (t <= catches || t >= regrows + T.regrow) return whole;
    if (t >= T.rainedOut && t <= regrows) return stump;
    const up = ridgeHop(t, catches) * jump;
    const now = ridgeTreeAt(t, catches, regrows);
    if (up === 0 && now.char < 1e-6 && now.height > 1 - 1e-6) return whole;
    if (up === 0 && now.char > 1 - 1e-6 && Math.abs(now.height - STUMP) < 1e-6) return stump;
    const h = now.height;
    return {
      borderBottomColor: interpolateColor(now.char, [0, 1], [green, charred]),
      transform: [{ translateY: -up * k }, { scaleX: 0.35 + 0.65 * h }, { scaleY: h }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        styles.fromBottom,
        {
          left: (tree.x - tree.w) * k,
          top: (tree.y - tree.h) * k,
          width: 0,
          height: 0,
          borderLeftWidth: tree.w * k,
          borderRightWidth: tree.w * k,
          borderBottomWidth: tree.h * k,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
        },
        style,
      ]}
    />
  );
}

function RidgeFlame({
  k,
  blaze,
  spot,
}: {
  k: number;
  blaze: SharedValue<number>;
  spot: (typeof RIDGE)[number];
}) {
  const { catches } = spot;
  // Out of reach of the crew's hoses, it burns till the rain puts it out.
  const level = useCallback(
    (t: number) => {
      'worklet';
      return ridgeFlameAt(t, catches);
    },
    [catches],
  );
  return (
    <Flame
      k={k}
      blaze={blaze}
      x={spot.x}
      y={spot.y}
      size={spot.size}
      from={catches}
      to={T.rainedOut}
      level={level}
    />
  );
}

/**
 * Over the land, in front of the people: the smoke off the burning woods, the steam as the rain
 * puts them out, the flowers opening on the meadow and the butterflies off the new trees.
 */
export function WildFront({
  k,
  clock,
  blaze,
  dusk,
}: {
  k: number;
  clock: SharedValue<number>;
  blaze: SharedValue<number>;
  dusk: boolean;
}) {
  return (
    <>
      {SMOKES.map((spot, i) => (
        <Plume key={`smoke-${i}`} k={k} blaze={blaze} spot={spot} seed={i} dusk={dusk} />
      ))}
      {SMOKES.map((spot, i) => (
        <Plume key={`steam-${i}`} k={k} blaze={blaze} spot={spot} seed={i} dusk={dusk} steam />
      ))}
      {FLOWERS.map((flower, i) => (
        <Due key={i} blaze={blaze} from={flower.opens} to={T.end}>
          <Flower k={k} blaze={blaze} flower={flower} />
        </Due>
      ))}
      {WINGS.map((wing, i) => (
        <Due key={i} blaze={blaze} from={wing.leaves} to={T.end}>
          <Wing k={k} clock={clock} blaze={blaze} wing={wing} seed={i} />
        </Due>
      ))}
    </>
  );
}

/** Where smoke rises from: each pine's middle, and a few points along the ridge; and when the
 * crew put it out, if they do. */
const SMOKES = [
  ...g.pines.map((pine, i) => ({
    x: pine.x,
    y: pine.y - pine.h * 0.6,
    catches: PINES[i].catches,
    out: SAVED[i],
  })),
  ...[2, 8, 13].map((i) => ({
    x: RIDGE[i].x,
    y: RIDGE[i].y - 20,
    catches: RIDGE[i].catches,
    out: 1e9,
  })),
];

/**
 * Three puffs rising in turn, swelling, wobbling and popping: cartoon smoke while it burns, steam
 * in the rain.
 */
function Plume({
  k,
  blaze,
  spot,
  seed,
  dusk,
  steam = false,
}: {
  k: number;
  blaze: SharedValue<number>;
  spot: (typeof SMOKES)[number];
  seed: number;
  dusk: boolean;
  steam?: boolean;
}) {
  const color = steam ? '#f4f8f7' : dusk ? '#6e6863' : '#a39d97';
  // Smoke from when it's caught till the rain (or the crew) put it out; steam from then.
  const { catches, out } = spot;
  const from = steam ? Math.min(T.rainFrom, out) : catches + 300;
  const to = steam
    ? Math.max(T.rainFrom + 4_000, out + 2_800)
    : Math.min(T.rainFrom + 1_400, out + 1_200);
  return (
    <Due blaze={blaze} from={from} to={to}>
      {[0, 1, 2].map((p) => (
        <Puff
          key={p}
          k={k}
          blaze={blaze}
          spot={spot}
          offset={p / 3 + seed * 0.13}
          color={color}
          steam={steam}
        />
      ))}
    </Due>
  );
}

/** A cartoon puff: a plain round view (each had been a soft gradient drawing, and dozens rise at
 * once). */
function Puff({
  k,
  blaze,
  spot,
  offset,
  color,
  steam,
}: {
  k: number;
  blaze: SharedValue<number>;
  spot: (typeof SMOKES)[number];
  offset: number;
  color: string;
  steam: boolean;
}) {
  const size = (steam ? 24 : 32) * k;
  const { catches, out } = spot;
  const style = useAnimatedStyle(() => {
    const t = blaze.value;
    if (t < 0) return HIDDEN;
    // A pine put out stops smoking, and steams a while.
    const strength = steam
      ? Math.max(
          envelope(t, T.rainFrom, T.rainFrom + 500, T.rainFrom + 2_400, T.rainFrom + 4_000),
          envelope(t, out, out + 300, out + 1_400, out + 2_800),
        )
      : ease(t - catches, 300, 1_200) * blazeAt(t) * (1 - ease(t, out, out + 1_200));
    if (strength <= 0) return HIDDEN;
    const p = (((t / (steam ? 1_600 : 2_200) + offset) % 1) + 1) % 1;
    // Puffs out, rises wobbling, and at the top swells and pops.
    const pop = Math.max(0, (p - 0.82) / 0.18);
    const fade = p < 0.12 ? p / 0.12 : 1 - pop;
    return {
      opacity: strength * 0.9 * fade,
      transform: [
        { translateX: (p * 24 + Math.sin(p * 9 + offset * 7) * 7) * k },
        { translateY: -p * (steam ? 60 : 120) * k },
        { scale: 0.45 + p * (steam ? 1 : 1.4) + pop * 0.6 },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        {
          left: spot.x * k - size / 2,
          top: spot.y * k - size / 2,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/** A flower open, for the seconds it stands so (see `HIDDEN`). */
const OPEN = { opacity: 1, transform: [{ scale: 1 }] };

/** A flower opening on the meadow as it greens, gone again at the end. */
function Flower({
  k,
  blaze,
  flower,
}: {
  k: number;
  blaze: SharedValue<number>;
  flower: (typeof FLOWERS)[number];
}) {
  const size = flower.size * k;
  const { opens } = flower;
  const style = useAnimatedStyle(() => {
    const t = blaze.value;
    if (t < opens) return HIDDEN;
    const gone = ease(t, T.fadeFrom + (opens - T.bloomFrom) * 0.5, T.end - 300);
    const s = springUp(Math.min(1, Math.max(0, (t - opens) / 700))) * (1 - gone);
    if (s <= 0.01) return HIDDEN;
    if (s === 1 && gone === 0) return OPEN;
    return { opacity: 1 - gone, transform: [{ scale: s }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        styles.fromBottom,
        {
          left: flower.x * k - size / 2,
          top: flower.y * k - size * 1.6,
          width: size,
          height: size * 1.6,
        },
        style,
      ]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 20 32">
        <Rect x={9.3} y={14} width={1.4} height={18} rx={0.7} fill="#3f8a55" />
        <Path d="M10 24 C6 20 3 22 4 25 C7 25 9 25 10 24 Z" fill="#4fa865" />
        {[0, 72, 144, 216, 288].map((a) => (
          <Circle
            key={a}
            cx={10 + Math.cos((a * Math.PI) / 180 - Math.PI / 2) * 4.6}
            cy={10 + Math.sin((a * Math.PI) / 180 - Math.PI / 2) * 4.6}
            r={4}
            fill={flower.color}
          />
        ))}
        <Circle cx={10} cy={10} r={2.6} fill="#fde68a" />
      </Svg>
    </Animated.View>
  );
}

/** A butterfly lifting out of a new tree and wandering off up the sky, flapping. */
function Wing({
  k,
  clock,
  blaze,
  wing,
  seed,
}: {
  k: number;
  clock: SharedValue<number>;
  blaze: SharedValue<number>;
  wing: (typeof WINGS)[number];
  seed: number;
}) {
  const size = Math.max(8, 15 * k);
  const { leaves, dx, dy } = wing;
  // Flapping about its middle as it goes: one view, moved and squeezed across at once.
  const style = useAnimatedStyle(() => {
    const t = blaze.value;
    const shown = envelope(t, leaves, leaves + 400, T.fadeFrom, T.end - 400);
    if (shown <= 0) return HIDDEN;
    const p = Math.min(1, Math.max(0, (t - leaves) / T.wingsFly));
    const q = 1 - (1 - p) * (1 - p);
    const flutter = Math.sin(p * 18 + seed) * 10 * (1 - p * 0.5);
    return {
      opacity: shown,
      transform: [
        { translateX: (dx * q + flutter) * k },
        { translateY: (dy * q - Math.abs(Math.sin(p * 11 + seed)) * 8) * k },
        { scaleX: 0.25 + 0.75 * Math.abs(Math.sin(cycle(clock.value, 360, seed * 70) * Math.PI)) },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        { left: wing.x * k - size / 2, top: wing.y * k - size / 2, width: size, height: size },
        style,
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 20 20">
        <Path
          d="M10 10 C6 2 0 3 1 8 C2 12 7 12 10 10 Z M10 10 C14 2 20 3 19 8 C18 12 13 12 10 10 Z"
          fill={wing.color}
        />
        <Path
          d="M10 10 C7 14 4 18 7 18 C9 18 10 13 10 10 Z M10 10 C13 14 16 18 13 18 C11 18 10 13 10 10 Z"
          fill={wing.color}
          opacity={0.8}
        />
        <Rect x={9.4} y={6} width={1.2} height={9} rx={0.6} fill="#3f2d1a" />
      </Svg>
    </Animated.View>
  );
}

const CLOUD =
  'M10 52 C10 38 26 32 40 36 C44 18 70 10 88 22 C100 4 136 4 148 24 C164 14 192 18 196 36 C214 32 232 40 230 52 Z';

/** Storm clouds rolling in from both sides over the band's top, and the rain under them. */
export function Rain({
  blaze,
  width,
  height,
  dusk,
}: {
  blaze: SharedValue<number>;
  width: number;
  height: number;
  dusk: boolean;
}) {
  // The drops only while it rains: the clouds come over before it does, and go after.
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Due blaze={blaze} from={T.rainFrom} to={T.rainTo}>
        {DROPS.map((drop, i) => (
          <Drop key={i} blaze={blaze} drop={drop} width={width} height={height} dusk={dusk} />
        ))}
      </Due>
      <Due blaze={blaze} from={T.stormFrom} to={T.stormTo}>
        {CLOUDS.map((c, i) => (
          <StormCloud key={i} blaze={blaze} cloud={c} width={width} height={height} dusk={dusk} />
        ))}
      </Due>
    </View>
  );
}

/** Each storm cloud: the side it comes in from, and where it ends up and how big, in the band. */
const CLOUDS = [
  { from: -1, at: -0.08, top: -0.06, size: 0.62 },
  { from: 1, at: 0.42, top: -0.1, size: 0.7 },
  { from: -1, at: 0.18, top: 0.02, size: 0.5 },
  { from: 1, at: 0.68, top: 0.0, size: 0.55 },
];

/** Where each drop falls across the band (as a share), how fast, and how far into its fall. */
const DROPS = Array.from({ length: 44 }, (_, i) => ({
  x: (i * 0.618034) % 1,
  ms: 520 + ((i * 137) % 260),
  offset: (i * 0.371) % 1,
  long: 10 + (i % 4) * 3,
}));

function Drop({
  blaze,
  drop,
  width,
  height,
  dusk,
}: {
  blaze: SharedValue<number>;
  drop: (typeof DROPS)[number];
  width: number;
  height: number;
  dusk: boolean;
}) {
  const style = useAnimatedStyle(() => {
    const t = blaze.value;
    const rain = rainAt(t);
    if (rain <= 0) return HIDDEN;
    const p = (t / drop.ms + drop.offset) % 1;
    return {
      opacity: rain * (dusk ? 0.5 : 0.6),
      transform: [
        { translateY: -30 + p * (height + 40) },
        { translateX: -p * 18 },
        { rotate: '12deg' },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.abs,
        {
          left: drop.x * (width + 18),
          top: 0,
          width: 1.5,
          height: drop.long,
          borderRadius: 1,
          backgroundColor: dusk ? '#a9c9d6' : '#5f8396',
        },
        style,
      ]}
    />
  );
}

function StormCloud({
  blaze,
  cloud,
  width,
  height,
  dusk,
}: {
  blaze: SharedValue<number>;
  cloud: (typeof CLOUDS)[number];
  width: number;
  height: number;
  dusk: boolean;
}) {
  const w = Math.max(width * cloud.size, 220);
  // Come over, for the seconds it rains hardest (see `HIDDEN`).
  const over = { opacity: dusk ? 0.9 : 0.85, transform: [{ translateX: 0 }] };
  const style = useAnimatedStyle(() => {
    const s = stormAt(blaze.value);
    if (s <= 0) return HIDDEN;
    if (s === 1) return over;
    return {
      opacity: s * (dusk ? 0.9 : 0.85),
      transform: [{ translateX: (1 - s) * cloud.from * width * 0.7 }],
    };
  });
  return (
    <Animated.View
      style={[styles.abs, { left: width * cloud.at - w * 0.2, top: height * cloud.top }, style]}
    >
      <Svg width={w} height={w / 4} viewBox="0 0 240 60">
        <Path d={CLOUD} fill={dusk ? '#141d1f' : '#6b7782'} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  clip: { overflow: 'hidden' },
  fromBottom: { transformOrigin: 'bottom' },
});
