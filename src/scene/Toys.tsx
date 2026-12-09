// The scene's things that answer a tap (./Scenery.tsx), as on Wallyt's page on leemansoftware.com:
// the fire throws sparks, the birds scatter, the van hops (and leaps, held), and on a desktop's
// browser, where the lake shows, the boat hops and sends rings across the water, and can be dragged
// round it. The motions themselves are in ./moves.ts. The app's own: someone parachutes from the
// balloon (./Parachuter.tsx, its physics in ./parachute.ts) and walks over to dance by the fire
// (./Partier.tsx, ./party.ts), where the site's balloon shoots up on a roar.
//
// Play only: the scene stays hidden from screen readers, and nothing here takes focus. With
// reduced motion, or while the scene holds still for TalkBack or the e2e suite, nothing answers.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import * as Haptics from 'expo-haptics';
import {
  View,
  Platform,
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
  type Insets,
  type PressableProps,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  ZoomIn,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';

import * as g from './geometry';
import {
  BERTH,
  BOAT_SIZE,
  KEEL,
  boatScale,
  sail,
  HEAT_WAVE_MS,
  IGNITION_WAVE_MS,
  SPARK_MS,
  SPARK_VOLLEYS,
  SPARKS_PER_VOLLEY,
  heatWave,
  skid,
  sparkAt,
  type Sailing,
  type Stoke,
} from './moves';

/** An invisible press area filling its parent, which moves with whatever it's on. */
export function TapTarget({
  hitSlop = 8,
  testID,
  ...handlers
}: Pick<PressableProps, 'onPress' | 'onPressIn' | 'onPressOut'> & {
  hitSlop?: number | Insets;
  testID?: string;
}) {
  return (
    <Pressable
      {...handlers}
      testID={testID}
      hitSlop={hitSlop}
      accessible={false}
      focusable={false}
      // The web gives a pressable a tab stop whatever `focusable` says; decoration takes none.
      tabIndex={-1}
      // Instant: a hold is the van's wind-up, not a long press.
      unstable_pressDelay={0}
      style={styles.target}
    />
  );
}

/** When a press happened, on one clock for every press in the scene (in ms). */
export function pressedAt() {
  return performance.now();
}

/** Up quickly, hold, and settle back: a moment's value for a tapped thing to follow. */
export function burst(value: SharedValue<number>, rise: number, hold: number, fall: number) {
  const ease = Easing.bezier(0.3, 0.7, 0.3, 1);
  value.set(
    withSequence(
      withTiming(1, { duration: rise, easing: ease }),
      withDelay(hold, withTiming(0, { duration: fall, easing: Easing.inOut(Easing.quad) })),
    ),
  );
}

/**
 * Where the fire takes a tap, a little bigger than its flames, and the sparks it throws. A tap
 * stokes it (`onStoke`, ./Wildfire.tsx), and everything that answers, the flames jumping, a wave
 * of heat over the ground (`HeatWaves`) and the sparks, follows the tap on the UI thread: tapping
 * as fast as a finger can renders nothing and mounts nothing. On a phone it thumps in the hand,
 * harder as it rages, and hardest as the woods catch.
 */
export function FireToy({
  k,
  stirred,
  stokes,
  onStoke,
}: {
  k: number;
  /** Tapped yet: the sparks are mounted from the first tap on. */
  stirred: boolean;
  stokes: SharedValue<Stoke>;
  onStoke: () => Stoke;
}) {
  const { x, y } = g.fire;
  return (
    <>
      {stirred ? <SparkVolleys k={k} x={x} y={y - 12} stokes={stokes} /> : null}
      <View
        style={[
          styles.abs,
          { left: (x - 35) * k, top: (y - 50) * k, width: 70 * k, height: 60 * k },
        ]}
      >
        <TapTarget
          testID="scenery-fire"
          onPress={() => {
            const tap = onStoke();
            if (Platform.OS === 'web') return;
            if (tap.ignites) {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            } else {
              Haptics.impactAsync(
                tap.rage >= 0.6
                  ? Haptics.ImpactFeedbackStyle.Heavy
                  : tap.rage >= 0.3
                    ? Haptics.ImpactFeedbackStyle.Medium
                    : Haptics.ImpactFeedbackStyle.Light,
              ).catch(() => {});
            }
          }}
        />
      </View>
    </>
  );
}

/**
 * Whether a tap is new and the one for the `slot`th of `count` reused things. What answers the
 * fire mounts with its first tap, which has already been when it first looks (`was` null), and
 * then takes each new one; mounted again later (the screen back in view), it doesn't replay the
 * last.
 */
function isFor(tap: Stoke, was: Stoke | null, slot: number, count: number) {
  'worklet';
  if (was === null ? tap.n !== 1 : tap.n === was.n) return false;
  return tap.n % count === slot;
}

/** The fire's sparks: a few volleys, each thrown again in turn as the taps come. */
function SparkVolleys({
  k,
  x,
  y,
  stokes,
}: {
  k: number;
  x: number;
  y: number;
  stokes: SharedValue<Stoke>;
}) {
  const size = Math.max(5, 6.7 * k);
  return (
    <>
      {Array.from({ length: SPARK_VOLLEYS }, (_, slot) => (
        <SparkVolley key={slot} slot={slot} k={k} x={x} y={y} size={size} stokes={stokes} />
      ))}
    </>
  );
}

function SparkVolley({
  slot,
  stokes,
  ...dot
}: {
  slot: number;
  k: number;
  x: number;
  y: number;
  size: number;
  stokes: SharedValue<Stoke>;
}) {
  // Ms since it was thrown, and which tap threw it.
  const ms = useSharedValue(SPARK_MS);
  const shot = useSharedValue({ seed: 0, rage: 0 });
  useAnimatedReaction(
    () => stokes.value,
    (tap, was) => {
      if (!isFor(tap, was, slot, SPARK_VOLLEYS)) return;
      shot.set({ seed: tap.n, rage: tap.rage });
      ms.set(0);
      ms.set(withTiming(SPARK_MS, { duration: SPARK_MS, easing: Easing.linear }));
    },
    [slot, stokes, shot, ms],
  );
  return (
    <>
      {Array.from({ length: SPARKS_PER_VOLLEY }, (_, i) => (
        <SparkDot key={i} i={i} ms={ms} shot={shot} {...dot} />
      ))}
    </>
  );
}

function SparkDot({
  i,
  ms,
  shot,
  k,
  x,
  y,
  size,
}: {
  i: number;
  ms: SharedValue<number>;
  shot: SharedValue<{ seed: number; rage: number }>;
  k: number;
  x: number;
  y: number;
  size: number;
}) {
  const style = useAnimatedStyle(() => {
    const { seed, rage } = shot.value;
    const at = sparkAt(seed, i, rage, ms.value);
    if (!at) return HIDDEN;
    return {
      opacity: at.opacity,
      transform: [{ translateX: at.dx * k }, { translateY: at.dy * k }, { scale: at.scale }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        styles.spark,
        {
          left: x * k - size / 2,
          top: y * k - size / 2,
          width: size,
          height: size,
          borderRadius: size / 2,
        },
        style,
      ]}
    />
  );
}

/** How many waves of heat can be spreading at once, reused in turn. */
const HEAT_WAVES = 3;

/**
 * Waves of heat rolling out over the ground from the fire, one a tap (./moves.ts `heatWave`), and
 * a great one as the woods catch, which the flames then follow out to the trees. A soft ring of
 * firelight, drawn in the land's units under the people round the fire.
 */
export function HeatWaves({
  k,
  id,
  dusk,
  stokes,
}: {
  k: number;
  id: string;
  dusk: boolean;
  stokes: SharedValue<Stoke>;
}) {
  return (
    <>
      {Array.from({ length: HEAT_WAVES }, (_, slot) => (
        <HeatWave
          key={slot}
          slot={slot}
          k={k}
          id={`${id}-heat${slot}`}
          dusk={dusk}
          stokes={stokes}
        />
      ))}
    </>
  );
}

/** A wave's drawing, in the land's units: wide and flat, as a ring on the ground looks. */
const WAVE_W = 160;
const WAVE_H = 44;

function HeatWave({
  slot,
  k,
  id,
  dusk,
  stokes,
}: {
  slot: number;
  k: number;
  id: string;
  dusk: boolean;
  stokes: SharedValue<Stoke>;
}) {
  const p = useSharedValue(1);
  const shot = useSharedValue({ rage: 0, ignites: false });
  useAnimatedReaction(
    () => stokes.value,
    (tap, was) => {
      if (!isFor(tap, was, slot, HEAT_WAVES)) return;
      shot.set({ rage: tap.rage, ignites: tap.ignites });
      p.set(0);
      p.set(
        withTiming(1, {
          duration: tap.ignites ? IGNITION_WAVE_MS : HEAT_WAVE_MS,
          easing: Easing.linear,
        }),
      );
    },
    [slot, stokes, shot, p],
  );
  const style = useAnimatedStyle(() => {
    if (p.value >= 1) return HIDDEN;
    const wave = heatWave(p.value, shot.value.rage, shot.value.ignites);
    return { opacity: wave.opacity, transform: [{ scale: wave.scale }] };
  });
  const { x, y } = g.fire;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        {
          left: (x - WAVE_W / 2) * k,
          top: (y + 2 - WAVE_H / 2) * k,
          width: WAVE_W * k,
          height: WAVE_H * k,
        },
        style,
      ]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
            <Stop offset="0.45" stopColor="#ffb357" stopOpacity={0} />
            <Stop offset="0.8" stopColor="#ffb357" stopOpacity={dusk ? 0.6 : 0.5} />
            <Stop offset="0.92" stopColor="#ffe3a3" stopOpacity={dusk ? 0.35 : 0.3} />
            <Stop offset="1" stopColor="#ffb357" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="50" r="50" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** A ring spreading across the water from the boat. */
interface Ring {
  id: number;
  x: number;
  y: number;
  scale: number;
  delay: number;
}

const RING_MS = 1400;
const HIDDEN = { opacity: 0 };
const RING_COLOR = 'rgba(191, 231, 234, 0.7)';

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

/**
 * The boat's rings, drawn in the land's units and clipped to the water in sight, so one spreading
 * toward the bank meets it and goes no further, instead of running on over the shore.
 */
function WakeRings({ rings, k }: { rings: Ring[]; k: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  if (rings.length === 0) return null;
  return (
    <Svg
      pointerEvents="none"
      style={[styles.abs, { left: 0, top: 0 }]}
      width={g.W * k}
      height={g.H * k}
      viewBox={`0 0 ${g.W} ${g.H}`}
    >
      <Defs>
        <ClipPath id={`${id}-lake`}>
          <Path d={g.paths.lake} />
        </ClipPath>
        <ClipPath id={`${id}-above`}>
          <Path d={g.paths.aboveNear} />
        </ClipPath>
      </Defs>
      {/* The lake runs on under the near shore, so the shore clips them too. */}
      <G clipPath={`url(#${id}-lake)`}>
        <G clipPath={`url(#${id}-above)`}>
          {rings.map((ring) => (
            <WakeRing key={ring.id} ring={ring} k={k} />
          ))}
        </G>
      </G>
    </Svg>
  );
}

function WakeRing({ ring, k }: { ring: Ring; k: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(
      withDelay(ring.delay, withTiming(1, { duration: RING_MS, easing: Easing.out(Easing.quad) })),
    );
  }, [p, ring.delay]);
  // 3% of the land across, a quarter as tall, centred on the waterline.
  const w = 48 * ring.scale;
  const h = 12 * ring.scale;
  // A line 1.5 points wide at its smallest, thickening as it spreads.
  const line = 1.5 / k;
  const props = useAnimatedProps(() => {
    if (p.value === 0) return { opacity: 0, rx: 0, ry: 0, strokeWidth: 0 };
    const s = 0.3 + 1.9 * p.value;
    const width = line * s;
    return {
      opacity: 0.9 * (1 - p.value),
      rx: Math.max(0, (w * s - width) / 2),
      ry: Math.max(0, (h * s - width) / 2),
      strokeWidth: width,
    };
  });
  return (
    <AnimatedEllipse
      cx={ring.x}
      cy={ring.y + 4}
      fill="none"
      stroke={RING_COLOR}
      animatedProps={props}
    />
  );
}

/** Where the boat's waterline middle is, in the land's units; the boat keeps it current. */
export interface BoatSpot {
  x: number;
  y: number;
}

/** Where the passengers sit in the boat, in its drawing's units, in the order they board. */
const SEATS = [24, 14, 30, 9];
/** A skid slows by this much a frame, and the boat stops skidding below this speed. */
const FRICTION = 0.91;
const STILL = 0.08;
/** The autopilot's speed, in the land's units a frame. */
const CRUISE = 1.6;

/**
 * The sailboat on the lake. It bobs; where `playful`, a tap makes it hop and sends rings across
 * the water, and it can be picked up and sailed anywhere on the lake, leaning the way it's pulled
 * and leaving rings behind it. Flung, it skids on across the water, slowing, and bounces off the
 * shore and the dock. Anyone it catches parachuting into the lake (`aboard`, ./Partier.tsx) sits
 * in it, in the jumpsuit they came down in, while it sails itself to the dock, where `onDock`
 * lands them. The dock (`dock`) is drawn between its rings and it, so the rings spread under the
 * dock and the boat still passes in front.
 */
export function Boat({
  k,
  clock,
  playful,
  aboard = NO_ONE,
  onDock,
  spotRef,
  spot,
  dock,
  seenFrom = -Infinity,
}: {
  k: number;
  clock: SharedValue<number>;
  playful: boolean;
  /** Where the band's left edge falls on the land, in its units: a phone's band starts past the
   * boat's end of the lake, and the boat holds still while it's out of sight beyond it. */
  seenFrom?: number;
  /** The jumpsuits of whoever it's caught, in the order they were caught. */
  aboard?: readonly string[];
  onDock?: () => void;
  /** Kept where the boat is, for whoever's watching for it (catching skydivers). */
  spotRef?: { current: BoatSpot };
  /** The same, on the UI thread, for those drawn behind it or in front of it as they swim. */
  spot?: SharedValue<BoatSpot>;
  /** Drawn over the rings and under the boat. */
  dock?: ReactNode;
}) {
  const start = { x: g.boat.x, y: g.boat.y + KEEL };
  const bx = useSharedValue(start.x);
  const by = useSharedValue(start.y);
  const lean = useSharedValue(0);
  const hop = useSharedValue(0);
  const [rings, setRings] = useState<Ring[]>([]);
  const here = useRef<Sailing>({ ...start, side: 0 });
  const ringId = useRef(0);
  const lastRing = useRef(0);
  const motion = useRef(0);
  const moving = useRef(false);
  const velocity = useRef({ vx: 0, vy: 0 });
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  // The latest of what the parent says, for the motion loop, which outlives a render.
  const crew = useRef({ aboard: aboard.length, onDock });
  useEffect(() => {
    crew.current = { aboard: aboard.length, onDock };
  });

  useEffect(
    () => () => {
      // Stopped, and marked stopped, so it can move again if the scene's effects rerun (a
      // refresh in development keeps the state). The rings' timers run out on their own.
      cancelAnimationFrame(motion.current);
      moving.current = false;
    },
    [],
  );

  const ripple = (delays: number[]) => {
    const { x, y } = here.current;
    const added = delays.map((delay) => ({
      id: ++ringId.current,
      x,
      y,
      scale: boatScale(y) * BOAT_SIZE,
      delay,
    }));
    setRings((was) => [...was, ...added]);
    const timer = setTimeout(
      () => {
        timers.current.delete(timer);
        setRings((was) => was.filter((ring) => !added.includes(ring)));
      },
      Math.max(...delays) + RING_MS + 50,
    );
    timers.current.add(timer);
  };
  /** A ring behind it while it moves, at most one every `gap` ms (by the caller's clock). */
  const wake = (now: number, gap = 140) => {
    if (now - lastRing.current < gap) return;
    lastRing.current = now;
    ripple([0]);
  };
  const moveTo = (to: Sailing) => {
    here.current = to;
    if (spotRef) spotRef.current = { x: to.x, y: to.y };
    spot?.set({ x: to.x, y: to.y });
    bx.set(to.x);
    by.set(to.y);
  };
  const leanTo = (vx: number, most = 12) =>
    lean.set(withTiming(Math.max(-most, Math.min(most, vx * 2.5)), { duration: 160 }));
  const bounce = (height: number) =>
    hop.set(
      withSequence(
        withTiming(height, { duration: 140, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }),
      ),
    );

  /**
   * The boat moving by itself, a frame at a time: skidding on after a fling until it's nearly
   * still, then, with anyone aboard, sailing them to the dock.
   */
  const run = () => {
    if (moving.current) return;
    moving.current = true;
    let last = -1;
    let stuck = 0;
    const frame = (now: number) => {
      const f = last < 0 ? 1 : Math.min(3, (now - last) / 16.7);
      last = now;
      const v = velocity.current;
      const from = here.current;
      if (Math.hypot(v.vx, v.vy) > STILL) {
        const r = skid(from, v.vx * f, v.vy * f);
        const slow = FRICTION ** f;
        v.vx = (r.vx / f) * slow;
        v.vy = (r.vy / f) * slow;
        moveTo(r.to);
        // Heeling hard over with the speed, and a knock and a splash off the bank.
        leanTo(v.vx * 1.4, 24);
        if (r.bumped) {
          bounce(0.6);
          ripple([0, 120]);
        } else if (Math.hypot(v.vx, v.vy) > 0.4) wake(now, 90);
      } else if (crew.current.aboard > 0) {
        v.vx = 0;
        v.vy = 0;
        const dx = BERTH.x - from.x;
        const dy = BERTH.y - from.y;
        const d = Math.hypot(dx, dy);
        const go = Math.min(d, CRUISE * f);
        const to = d > 0 ? sail(from, from.x + (dx / d) * go, from.y + (dy / d) * go) : from;
        stuck = Math.hypot(to.x - from.x, to.y - from.y) < 0.05 ? stuck + 1 : 0;
        moveTo(to);
        leanTo((to.x - from.x) / f);
        wake(now, 220);
        if (d < 2 || stuck > 30) {
          // Tied up: everyone ashore.
          moving.current = false;
          leanTo(0);
          bounce(0.5);
          crew.current.onDock?.();
          return;
        }
      } else {
        moving.current = false;
        leanTo(0);
        return;
      }
      motion.current = requestAnimationFrame(frame);
    };
    motion.current = requestAnimationFrame(frame);
  };
  const stop = () => {
    cancelAnimationFrame(motion.current);
    moving.current = false;
  };

  // Where it was picked up, in the land's units and on the page, and how fast the hand is going.
  const grab = useRef<{
    x: number;
    y: number;
    pageX: number;
    pageY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
    vx: number;
    vy: number;
    t: number;
  } | null>(null);

  // Someone caught: off to the dock, unless it's held or already on its way.
  useEffect(() => {
    if (aboard.length > 0 && !grab.current) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run reads the latest through refs
  }, [aboard.length]);

  const pickUp = (event: GestureResponderEvent) => {
    stop();
    velocity.current = { vx: 0, vy: 0 };
    const { pageX, pageY, timestamp } = event.nativeEvent;
    grab.current = {
      ...here.current,
      pageX,
      pageY,
      lastX: pageX,
      lastY: pageY,
      moved: false,
      vx: 0,
      vy: 0,
      t: timestamp,
    };
  };
  const pull = (event: GestureResponderEvent) => {
    const held = grab.current;
    if (!held) return;
    const { pageX, pageY, timestamp } = event.nativeEvent;
    const dx = pageX - held.pageX;
    const dy = pageY - held.pageY;
    if (!held.moved && Math.hypot(dx, dy) < 5) return;
    held.moved = true;
    const was = here.current;
    moveTo(sail(was, held.x + dx / k, held.y + dy / k));
    // The hand's own speed, in the land's units a frame, smoothed over the last few moves: a
    // flick is how fast the hand was going as it let go.
    const dt = Math.max(8, timestamp - held.t);
    const hx = ((pageX - held.lastX) / k / dt) * 16.7;
    const hy = ((pageY - held.lastY) / k / dt) * 16.7;
    held.vx = held.vx * 0.4 + hx * 0.6;
    held.vy = held.vy * 0.4 + hy * 0.6;
    held.lastX = pageX;
    held.lastY = pageY;
    held.t = timestamp;
    leanTo((here.current.x - was.x) * 2);
    if (Math.hypot(held.vx, held.vy) > 0.4) wake(timestamp);
  };
  const letGo = (event?: GestureResponderEvent) => {
    const held = grab.current;
    grab.current = null;
    lastRing.current = -Infinity;
    if (!held) return;
    if (!held.moved) {
      // A tap: a hop, and rings.
      hop.set(
        withSequence(
          withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 320, easing: Easing.in(Easing.quad) }),
        ),
      );
      ripple([0, 220, 440]);
      if (crew.current.aboard > 0) run();
      return;
    }
    // A hand that stopped before letting go throws nothing.
    const paused = event ? event.nativeEvent.timestamp - held.t > 80 : false;
    // Flung: off it goes at the hand's speed, skidding.
    let vx = paused ? 0 : held.vx;
    let vy = paused ? 0 : held.vy;
    const speed = Math.hypot(vx, vy);
    if (speed > 10) {
      vx *= 10 / speed;
      vy *= 10 / speed;
    }
    velocity.current = { vx, vy };
    if (speed > 2) ripple([0, 90]);
    run();
  };
  // The responder system's own props: the boat takes the touch and keeps it while it's dragged.
  const handlers = playful
    ? {
        onStartShouldSetResponder: () => true,
        onMoveShouldSetResponder: () => true,
        onResponderTerminationRequest: () => false,
        onResponderGrant: pickUp,
        onResponderMove: pull,
        onResponderRelease: letGo,
        onResponderTerminate: letGo,
      }
    : {};

  const style = useAnimatedStyle(() => {
    // Its drawing reaches about 30 units either side of its middle, at the biggest it's drawn.
    if (bx.value + 30 < seenFrom) return HIDDEN;
    const scale = boatScale(by.value) * BOAT_SIZE;
    // Bobbing on the water, six seconds a swell.
    const swell = Math.sin(((clock.value % 6_000) / 6_000) * Math.PI * 2);
    return {
      opacity: 1,
      transform: [
        { translateX: (bx.value - 20) * k },
        { translateY: (by.value - KEEL - hop.value * 8 + swell * 1.2) * k },
        { rotate: `${lean.value + swell * 1.5}deg` },
        { scale },
      ],
    };
  });

  return (
    <>
      <WakeRings rings={rings} k={k} />
      {dock}
      <Animated.View
        style={[styles.abs, styles.boat, { left: 0, top: 0, width: 40 * k, height: 46 * k }, style]}
        {...handlers}
        testID="scenery-boat"
        pointerEvents={playful ? 'auto' : 'none'}
      >
        <Svg width="100%" height="100%" viewBox="0 0 40 46">
          <Path d="M21 2 L21 34 L36 34 Z" fill="#fbf3dc" />
          <Path d="M19 8 L19 34 L8 34 Z" fill="#f6c453" />
        </Svg>
        {/* Whoever it caught, sitting up in it. */}
        {aboard.slice(0, SEATS.length).map((suit, i) => (
          <Animated.View
            key={SEATS[i]}
            entering={ZoomIn.springify().damping(9)}
            pointerEvents="none"
            style={[styles.abs, { left: (SEATS[i] - 2.4) * k, top: 25 * k }]}
          >
            <View
              style={{
                marginLeft: 0.4 * k,
                width: 4 * k,
                height: 4 * k,
                borderRadius: 2 * k,
                backgroundColor: PASSENGER_HEAD,
              }}
            />
            <View
              style={{
                width: 4.8 * k,
                height: 7 * k,
                borderTopLeftRadius: 1.8 * k,
                borderTopRightRadius: 1.8 * k,
                backgroundColor: suit,
              }}
            />
          </Animated.View>
        ))}
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 40 46"
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Path d="M3 36 L37 36 L32 43 L8 43 Z" fill="#8a5a33" />
        </Svg>
      </Animated.View>
    </>
  );
}

/** A passenger's head; their jumpsuit is their own (./Parachuter.tsx Look). */
const PASSENGER_HEAD = '#2e4a44';
const NO_ONE: readonly string[] = [];

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  target: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' as const } : null),
  },
  spark: {
    backgroundColor: '#ffd166',
    // Its glow: iOS and the web draw it; Android has no coloured shadow, and the dot reads alone.
    shadowColor: '#ffa03c',
    shadowOpacity: 0.8,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  boat: {
    transformOrigin: '50% 90%',
    // A hand that grabs, and no text selection while it's dragged: the web's own, outside
    // React Native's style types.
    ...(Platform.OS === 'web'
      ? ({ cursor: 'grab', userSelect: 'none' } as unknown as ViewStyle)
      : null),
  },
});
