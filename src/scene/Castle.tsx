// The cabin that gets up and walks, after Howl's moving castle (./strides.ts has its timeline): a
// tap on it and it shudders, grows four bird's legs, stands up on them and lumbers off along the
// meadow, has a little jig, turns round and comes back, and sits down where it was, puffing smoke
// all the way. Its lamplight and its smoke go with it (./Scenery.tsx CabinLit). Each part is a
// view of its own, moved by transform on the UI thread from the scene's clock, as everything else
// in the scene is.
import { useCallback, useId, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  type DerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import * as g from './geometry';
import { BONE, CX, LEGS, W, bodyAt, legAt, since, type Body } from './strides';
import { TapTarget } from './Toys';

export interface Stroll {
  /** When on the scene's clock it was tapped, or -1. */
  at: SharedValue<number>;
  clock: SharedValue<number>;
  /** The clock's period, ms. */
  loop: number;
  /** How long ago it was tapped, in ms (`since`), or -1 till it is and once its smoke has gone:
   * still, then, so what follows this rather than the clock does nothing. */
  w: DerivedValue<number>;
  /** How it stands (./strides.ts `bodyAt`), worked out once a frame for everything carried on it
   * and the same object the whole time it's at home, so none of them runs then. */
  body: DerivedValue<Body>;
  /** On its legs (till it's sat down again), when a tap does nothing. */
  walking: boolean;
  start: () => void;
}

export function useStroll(clock: SharedValue<number>, loop: number): Stroll {
  const at = useSharedValue(-1);
  const [walking, setWalking] = useState(false);
  const start = useCallback(() => {
    at.set(clock.get());
    setWalking(true);
  }, [at, clock]);
  // The only thing here the clock runs while it's at home: a shared value set to what it already
  // holds doesn't run what follows it, so `body`, and everything carried on it, stays still.
  const w = useDerivedValue(() => since(clock.value, at.value, loop));
  const body = useDerivedValue(() => bodyAt(w.value));
  // Sat down, it can go again; once the last of its smoke has gone it's forgotten, before the
  // clock wraps round to when it started.
  useAnimatedReaction(
    () => (w.value >= W.done ? 2 : w.value >= W.end ? 1 : 0),
    (now, was) => {
      if (now === was) return;
      if (now >= 1 && (was ?? 0) < 1) scheduleOnRN(setWalking, false);
      if (now === 2) at.set(-1);
    },
  );
  // The same object till something in it changes, so what it's handed to doesn't render again,
  // and worklets that hold it don't start over, each time the scene renders.
  return useMemo(
    () => ({ at, clock, loop, w, body, walking, start }),
    [at, clock, loop, w, body, walking, start],
  );
}

/** Where the cabin's tap lands. */
const HOUSE: [number, number, number, number] = [g.cabin.x - 6, g.cabin.y - 92, g.cabin.w + 12, 92];

/** Where the cabin takes a tap, at home; it doesn't while it's out walking. */
export function CabinToy({ k, stroll }: { k: number; stroll: Stroll }) {
  if (stroll.walking) return null;
  return (
    <View style={spot(HOUSE, k)}>
      <TapTarget testID="scenery-cabin" onPress={stroll.start} />
    </View>
  );
}

/** Room round the cabin for its lamplight's glow and the light on the grass. */
const ROOM: [number, number, number, number] = [
  g.cabin.x - 40,
  g.cabin.y - 100,
  g.cabin.w + 80,
  130,
];

/**
 * Whatever's part of the cabin (its walls and roof, its lamplight), carried along with it, rocking
 * and squashing about the middle of its foot.
 */
export function Carried({
  k,
  stroll,
  children,
}: {
  k: number;
  stroll: Stroll;
  children: ReactNode;
}) {
  const style = useCarried(stroll, k);
  return (
    <Animated.View style={[spot(ROOM, k), styles.carried, style]} pointerEvents="none">
      <View style={[styles.abs, { left: -ROOM[0] * k, top: -ROOM[1] * k }]}>{children}</View>
    </Animated.View>
  );
}

/**
 * The same, for what's drawn over the land rather than in it (an alien's party in the cabin,
 * ./AlienAntics.tsx): its children in the band's points, with the land's top left at `land`.
 */
export function CarriedOver({
  k,
  stroll,
  land,
  children,
}: {
  k: number;
  stroll: Stroll;
  land: { left: number; top: number };
  children: ReactNode;
}) {
  const style = useCarried(stroll, k);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { transformOrigin: [land.left + CX * k, land.top + g.cabin.y * k, 0] },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Where it stands at home, as the walk's own transform has it there. Returned as this one object
 * rather than a new list each time, so a style that's at home sends nothing: Reanimated compares a
 * style with the last prop by prop, and a new `transform` list always differs.
 */
const AT_HOME = {
  transform: [
    { translateX: 0 },
    { translateY: 0 },
    { rotate: '0deg' },
    { scaleX: 1 },
    { scaleY: 1 },
  ],
};
/** A leg, or its shadow, while it's too small to see: sending nothing more (see `AT_HOME`). */
const HIDDEN = { opacity: 0 };

/** Rocking and squashing with the cabin's body, about its transform's origin. */
function useCarried({ body }: Stroll, k: number) {
  return useAnimatedStyle(() => {
    const b = body.value;
    if (b.dx === 0 && b.dy === 0 && b.roll === 0 && b.sx === 1 && b.sy === 1) return AT_HOME;
    return {
      transform: [
        { translateX: b.dx * k },
        { translateY: b.dy * k },
        { rotate: `${b.roll}deg` },
        { scaleX: b.sx },
        { scaleY: b.sy },
      ],
    };
  });
}

/** Each bone's thickness, the near legs' and the far's. */
const THIGH = 5.5;
const SHIN = 3.6;

/** The legs it walks on, and its shadow on the grass under it, while it's up on them. */
export function Legs({ k, stroll, dusk }: { k: number; stroll: Stroll; dusk: boolean }) {
  if (!stroll.walking) return null;
  // Scaly, a bird's: weathered grey-brown by day, near black at dusk; the far pair in shadow.
  const near = dusk ? '#5b4a39' : '#7c6a57';
  const far = dusk ? '#33291f' : '#5c4d3f';
  return (
    <>
      <Shadow k={k} stroll={stroll} dusk={dusk} />
      {LEGS.map((leg, i) => (
        <LegArt key={i} k={k} stroll={stroll} leg={leg} color={leg.near ? near : far} />
      ))}
    </>
  );
}

function Shadow({ k, stroll, dusk }: { k: number; stroll: Stroll; dusk: boolean }) {
  const { body } = stroll;
  const id = useId().replace(/:/g, '');
  const w = g.cabin.w * 1.3;
  const h = 14;
  const style = useAnimatedStyle(() => {
    const b = body.value;
    if (b.legs <= 0) return HIDDEN;
    return {
      opacity: (dusk ? 0.5 : 0.3) * Math.min(1, b.legs),
      transform: [{ translateX: (CX + b.dx - w / 2) * k }, { translateY: (b.ground - h / 2) * k }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.shadow, { width: w * k, height: h * k }, style]}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`}>
        <Defs>
          <RadialGradient id={id}>
            <Stop offset="0" stopColor="#000" stopOpacity={1} />
            <Stop offset="0.6" stopColor="#000" stopOpacity={0.5} />
            <Stop offset="1" stopColor="#000" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/**
 * One leg: a thigh down from the floor to a knee that bends back, a thinner shin down to the
 * ground, and a foot of claws. Each is a rounded bar laid from joint to joint.
 */
function LegArt({
  k,
  stroll,
  leg,
  color,
}: {
  k: number;
  stroll: Stroll;
  leg: (typeof LEGS)[number];
  color: string;
}) {
  const { body } = stroll;
  // Its joints, worked out once a frame for its three parts.
  const joints = useDerivedValue(() => legAt(body.value, leg));
  const thigh = useAnimatedStyle(() => {
    const j = joints.value;
    return bone(j.hip, j.knee, THIGH, k, body.value.legs);
  });
  const shin = useAnimatedStyle(() => {
    const j = joints.value;
    return bone(j.knee, j.foot, SHIN, k, body.value.legs);
  });
  const foot = useAnimatedStyle(() => {
    const b = body.value;
    if (b.legs <= 0.03) return HIDDEN;
    const j = joints.value;
    return {
      opacity: 1,
      transform: [
        { translateX: (j.foot[0] - FOOT_JOINT[0]) * k },
        { translateY: (j.foot[1] - FOOT_JOINT[1]) * k },
        { scaleX: b.dir * Math.min(1, b.legs) },
        { scaleY: Math.min(1, b.legs) },
      ],
    };
  });
  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[styles.bone, boneBox(THIGH, k), { backgroundColor: color }, thigh]}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.bone, boneBox(SHIN, k), { backgroundColor: color }, shin]}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.foot, { width: FOOT[0] * k, height: FOOT[1] * k }, foot]}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${FOOT[0]} ${FOOT[1]}`}>
          <Path
            d="M5 3 L15 5.2 M5 3 L12.5 2.6 M5 3 L1 5"
            stroke={color}
            strokeWidth={1.8}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      </Animated.View>
    </>
  );
}

/** The foot's drawing, and where in it the shin meets it (drawn facing right). */
const FOOT = [16, 6] as const;
const FOOT_JOINT = [5, 3] as const;

/** A bone's bar, as long as a whole bone and its round ends, before it's laid out. */
function boneBox(thick: number, k: number) {
  return { width: thick * k, height: (BONE + thick) * k, borderRadius: (thick * k) / 2 };
}

/**
 * Lays a bone's bar from joint `a` to joint `b`, its round ends over each: rotated from hanging
 * straight down, and stretched to the length between them.
 */
function bone(a: [number, number], b: [number, number], thick: number, k: number, grown: number) {
  'worklet';
  if (grown <= 0.03) return HIDDEN;
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const len = Math.hypot(vx, vy);
  const ux = len > 0 ? vx / len : 0;
  const uy = len > 0 ? vy / len : 1;
  return {
    opacity: 1,
    transform: [
      { translateX: (a[0] - (ux * thick) / 2 - thick / 2) * k },
      { translateY: (a[1] - (uy * thick) / 2) * k },
      { rotate: `${Math.atan2(-vx, vy)}rad` },
      { scaleY: (len + thick) / (BONE + thick) },
    ],
  };
}

/** Where a box of the land sits within it, in points. */
function spot([x, y, w, h]: [number, number, number, number], k: number) {
  return { position: 'absolute' as const, left: x * k, top: y * k, width: w * k, height: h * k };
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  // About the middle of the cabin's foot, which is 100 of ROOM's 130 down it.
  carried: { transformOrigin: `50% ${(100 / 130) * 100}%` },
  shadow: { position: 'absolute', left: 0, top: 0 },
  // Hung from the middle of its top end, so it turns about the joint there.
  bone: { position: 'absolute', left: 0, top: 0, transformOrigin: '50% 0%' },
  foot: {
    position: 'absolute',
    left: 0,
    top: 0,
    transformOrigin: `${(FOOT_JOINT[0] / FOOT[0]) * 100}% ${(FOOT_JOINT[1] / FOOT[1]) * 100}%`,
  },
});
