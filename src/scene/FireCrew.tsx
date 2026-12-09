// The fire crew who come for the wildfire (./brigade.ts has their timeline): three fire trucks
// along the road, their chief, a bear with a megaphone, and their crew of bears in turnout coats,
// all in ranger hats, who hose the pines about the cabin out, worried about the ridge they can't
// reach till the rain puts it out, then cheering. Drawn over everything on the road, the van included,
// in the land's units; mounted only while the woods burn.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import {
  C,
  CHIEF_X,
  CREW,
  ROAD,
  STOPS,
  TRUCK,
  chiefAt,
  crewAt,
  truckAt,
  type CrewState,
} from './brigade';
// Whatever's hidden or standing still returns one object made beforehand, so Reanimated has
// nothing to send (./Wildfire.tsx `HIDDEN` says why that matters).
import { Due, HIDDEN, STILL, cycle } from './Wildfire';

export function FireCrew({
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
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Each till it's driven off the land's end, past which no band shows. */}
      {[2, 1, 0].map((i) => (
        <Due key={i} blaze={blaze} from={0} to={C.leave + i * C.leaveStep + C.away}>
          <Truck k={k} clock={clock} blaze={blaze} i={i} dusk={dusk} />
        </Due>
      ))}
      {/* Each only while they're out of the trucks (./Wildfire.tsx `Due`). */}
      <Due blaze={blaze} from={C.chiefOut} to={C.chiefAboard}>
        <Chief k={k} clock={clock} blaze={blaze} />
      </Due>
      {CREW.map((c, i) => (
        <Due key={i} blaze={blaze} from={c.out} to={C.back + C.run}>
          <Firefighter k={k} blaze={blaze} i={i} />
        </Due>
      ))}
      {CREW.map((c, i) =>
        c.aims.map((aim, j) => (
          <Due key={`${i}-${j}`} blaze={blaze} from={aim.from} to={aim.to + 300}>
            <Hose k={k} blaze={blaze} i={i} j={j} />
          </Due>
        )),
      )}
    </View>
  );
}

const RED = '#d23a2f';
const DARK_RED = '#a82a22';

/** A fire truck, facing left, its light bar flashing; the first lurches as it bops the van. */
function Truck({
  k,
  clock,
  blaze,
  i,
  dusk,
}: {
  k: number;
  clock: SharedValue<number>;
  blaze: SharedValue<number>;
  i: number;
  dusk: boolean;
}) {
  const w = TRUCK.w * k;
  const h = TRUCK.h * k;
  const parked = {
    opacity: 1,
    transform: [{ translateX: STOPS[i] * k }, { translateY: 0 }, { rotate: '0deg' }],
  };
  const body = useAnimatedStyle(() => {
    const t = blaze.value;
    const { x, moving } = truckAt(t, i);
    // Standing, it's pulled up; or it's waiting to come on or gone, off the land's ends.
    if (!moving) return Math.abs(x - STOPS[i]) < 0.5 ? parked : HIDDEN;
    const rumble = moving * Math.abs(Math.sin(t / 55 + i)) * 1.1;
    // The bop: a jolt back on its springs.
    const jolt =
      i === 0 && t >= C.bop && t < C.bop + 260 ? Math.sin(((t - C.bop) / 260) * Math.PI) : 0;
    return {
      opacity: 1,
      transform: [{ translateX: x * k }, { translateY: -rumble * k }, { rotate: `${jolt * 3}deg` }],
    };
  });
  const red = useAnimatedStyle(() => ({
    opacity: cycle(clock.value, 500, i * 120) < 0.5 ? 1 : 0.15,
  }));
  const white = useAnimatedStyle(() => ({
    opacity: cycle(clock.value, 500, i * 120) < 0.5 ? 0.15 : 1,
  }));
  const lamp = Math.max(2.5, 5 * k);
  return (
    <Animated.View
      style={[styles.abs, { left: 0, top: (ROAD - TRUCK.h) * k, width: w, height: h }, body]}
    >
      <Svg width={w} height={h} viewBox={`0 0 ${TRUCK.w} ${TRUCK.h}`}>
        {/* The ladder on its roof. */}
        <Rect x={50} y={7} width={86} height={2.4} rx={1} fill="#cdd5db" />
        <Rect x={50} y={13} width={86} height={2.4} rx={1} fill="#cdd5db" />
        {[54, 64, 74, 84, 94, 104, 114, 124, 133].map((x) => (
          <Rect key={x} x={x} y={8} width={1.6} height={6} fill="#cdd5db" />
        ))}
        <Rect x={44} y={14} width={4} height={4} fill="#8c969d" />
        <Rect x={128} y={14} width={4} height={4} fill="#8c969d" />
        {/* The body, its lockers, and a stripe along it. */}
        <Rect x={40} y={17} width={98} height={36} rx={3} fill={RED} />
        {[47, 77, 107].map((x) => (
          <Rect key={x} x={x} y={21} width={25} height={16} rx={1.5} fill={DARK_RED} />
        ))}
        <Rect x={0} y={40} width={138} height={4} fill="#f4efe2" />
        {/* The cab, its windscreen, and a bumper and headlight at the front. */}
        <Path d="M3 53 L3 22 Q3 9 15 8 L42 8 L42 53 Z" fill={RED} />
        <Path d="M7 27 L9 15 Q10 12 14 12 L33 12 L33 27 Z" fill={dusk ? '#3f5f6b' : '#a7d8ea'} />
        <Rect x={36} y={13} width={4} height={24} rx={1} fill={DARK_RED} />
        <Rect x={0} y={45} width={7} height={7} rx={1.5} fill="#c9cfd4" />
        <Circle cx={4} cy={34} r={2.6} fill="#ffe9a6" />
        {/* The light bar's base, and its wheels. */}
        <Rect x={13} y={3} width={22} height={5} rx={2} fill="#5c1712" />
        {[22, 104, 124].map((cx) => (
          <Circle key={cx} cx={cx} cy={54} r={9.5} fill="#1f2328" />
        ))}
        {[22, 104, 124].map((cx) => (
          <Circle key={`hub-${cx}`} cx={cx} cy={54} r={3.6} fill="#aab3ba" />
        ))}
      </Svg>
      {/* Flashing, red then white. */}
      <Animated.View
        style={[
          styles.lamp,
          { left: 14 * k, top: 2.5 * k, width: lamp, height: lamp, backgroundColor: '#ff3b30' },
          red,
        ]}
      />
      <Animated.View
        style={[
          styles.lamp,
          { left: 26 * k, top: 2.5 * k, width: lamp, height: lamp, backgroundColor: '#ffffff' },
          white,
        ]}
      />
    </Animated.View>
  );
}

/** The crew's drawing: in a box this big, in the land's units, feet at its foot's middle. */
const BIG = { w: 44, h: 62 };
/** Each bear's fur, and its shade for the limbs behind, a little different for each. */
const FURS = [
  ['#8a5a33', '#6e4628'],
  ['#7a4e2c', '#5f3c21'],
  ['#9b6a3c', '#7c522d'],
  ['#6f4a2b', '#563820'],
] as const;
const MUZZLE = '#d2a679';
const COAT = '#c99a3c';
const BAND = '#e9f26a';

/**
 * A ranger hat, drawn for the crew's head (the chief's is moved over to theirs): a peaked crown with
 * its four dents, a dark band, and a wide flat brim; the chief's has a gold badge on it.
 */
function RangerHat({ at = [0, 0], badge = false }: { at?: [number, number]; badge?: boolean }) {
  return (
    <G transform={`translate(${at[0]} ${at[1]})`}>
      <Path
        d="M15 9.2 Q15.6 3.4 18.6 1.8 Q20.6 2.6 22.5 1 Q24.4 2.6 26.4 1.8 Q29.4 3.4 30 9.2 Z"
        fill="#c49a5a"
      />
      <Path d="M22.5 1.4 L22.5 6.6" stroke="#a67d42" strokeWidth={0.8} />
      <Rect x={15.2} y={6.9} width={14.6} height={2.3} fill="#5a3a1e" />
      {badge ? <Path d="M24.9 4 L27.7 4.6 L27.7 7.2 L26.3 8.2 L24.9 7.2 Z" fill="#e0b43c" /> : null}
      <Path
        d="M5 10.4 Q6 8.6 10 8.6 L35 8.6 Q39.4 8.6 40.4 10.4 Q39.4 11.4 35 11.2 L10 11.2 Q6 11.4 5 10.4 Z"
        fill="#a67d42"
      />
    </G>
  );
}

/** One of the crew: a bear in a turnout coat and a ranger hat, with a hose. */
function Firefighter({ k, blaze, i }: { k: number; blaze: SharedValue<number>; i: number }) {
  const w = BIG.w * k;
  const h = BIG.h * k;
  const c = CREW[i];
  const [fur, shade] = FURS[i % FURS.length];
  // Where they are and what they're doing, worked out once a frame for the five parts that move.
  const crew = useDerivedValue(() => crewAt(blaze.value, i));
  const standing = {
    opacity: 1,
    transform: [
      { translateX: c.x * k },
      { translateY: c.y * k },
      { scaleX: 1 },
      { rotate: '0deg' },
    ],
  };
  const whole = useAnimatedStyle(() => {
    const s = crew.value;
    if (!s.shown) return HIDDEN;
    if (!s.running && s.hop === 0 && s.sway === 0) return standing;
    const lean = s.running ? 8 : 0;
    return {
      opacity: 1,
      transform: [
        { translateX: s.x * k },
        { translateY: (s.y - s.hop * BIG.h) * k },
        { scaleX: s.face },
        { rotate: `${lean + s.sway}deg` },
      ],
    };
  });
  // The hose arm: aimed up at the flames while hosing, swinging while running, and for a cheer up
  // and out, clear of their grin, pumping as they hop.
  const arm = useAnimatedStyle(() => {
    const s = crew.value;
    if (!s.shown) return STILL;
    let a: number;
    if (s.aim >= 0) a = hoseAngle(c.x, c.y, c.aims[s.aim], s.into);
    else if (s.running) a = 30 + Math.sin(s.stride * Math.PI * 2) * 30;
    else if (s.cheer === 0) return HOSE_DOWN;
    else a = 30 - 55 * s.cheer - s.hop * 60;
    return { transform: [{ rotate: `${a}deg` }] };
  });
  return (
    <Animated.View
      style={[styles.abs, { left: -w / 2, top: -h, width: w, height: h }, styles.fromFoot, whole]}
    >
      {/* Legs from the hips, swinging as they run. */}
      <Limb k={k} crew={crew} role="back" at={[15, 42]} size={[9, 20]} color={shade} />
      <Limb k={k} crew={crew} role="front" at={[25, 42]} size={[9, 20]} color={fur} />
      {/* The arm behind, then the body, then the arm with the hose. */}
      <Limb k={k} crew={crew} role="arm" at={[17, 25]} size={[8, 16]} color={shade} />
      <Svg
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        viewBox={`0 0 ${BIG.w} ${BIG.h}`}
      >
        <Path d="M9 46 L11 23 Q22 16 33 23 L35 46 Q22 49 9 46 Z" fill={COAT} />
        <Rect x={10} y={32} width={24.5} height={3} fill={BAND} />
        <Rect x={10} y={32.9} width={24.5} height={1.1} fill="#e4ebef" />
        <Rect x={9.5} y={40} width={25.5} height={3} fill={BAND} />
        <Rect x={9.5} y={40.9} width={25.5} height={1.1} fill="#e4ebef" />
        {/* A bear's head, its ears up through the hat's brim, a muzzle, and the hat. */}
        <Circle cx={11.5} cy={7.6} r={3.6} fill={fur} />
        <Circle cx={33.5} cy={7.6} r={3.6} fill={fur} />
        <Circle cx={11.5} cy={7.6} r={1.8} fill={MUZZLE} />
        <Circle cx={33.5} cy={7.6} r={1.8} fill={MUZZLE} />
        <Ellipse cx={23} cy={15.6} rx={11.2} ry={8.6} fill={fur} />
        <Ellipse cx={28.6} cy={19.2} rx={5.6} ry={3.8} fill={MUZZLE} />
        <Ellipse cx={31.6} cy={16.6} rx={1.8} ry={1.25} fill="#2a1a10" />
        <Circle cx={25} cy={14} r={1.25} fill="#1b120b" />
        <Circle cx={29.5} cy={14} r={1.25} fill="#1b120b" />
        <RangerHat />
      </Svg>
      <Mood
        blaze={blaze}
        box={BIG}
        worried={
          <>
            {/* Brows up in the middle, a wobbly frown, and a bead of sweat. */}
            <Path d="M23.4 12.5 L26.4 11.3 M28.3 11.3 L31.2 12.5" stroke={BROW} strokeWidth={0.9} />
            <Path
              d="M25.3 19.6 Q26.4 18.3 27.5 19.1 Q28.6 18.3 29.7 19.6"
              stroke={BROW}
              strokeWidth={0.9}
              fill="none"
            />
            <Path d="M20.4 11.8 Q18.9 14.7 20.4 15.6 Q21.9 14.7 20.4 11.8 Z" fill={SWEAT} />
          </>
        }
        glad={
          <>
            {/* Brows raised, and a big open grin. */}
            <Path
              d="M23.4 12.1 Q24.9 11.1 26.4 11.8 M28.3 11.8 Q29.8 11.1 31.2 12.1"
              stroke={BROW}
              strokeWidth={0.9}
              fill="none"
            />
            <Path d="M25 17.6 Q27.4 22.6 29.9 17.6 Z" fill={BROW} />
          </>
        }
      />
      <Arm k={k} fur={fur} style={arm} />
    </Animated.View>
  );
}

const BROW = '#3b2717';
const SWEAT = '#bfe8ff';
/** A face shown, standing still (see `HIDDEN`). */
const SHOWN = { opacity: 1 };

/**
 * A face over a drawing `box` big (its brows and mouth): worried while the woods burn, till the
 * rain's put the ridge out and they cheer, and glad from then.
 */
function Mood({
  blaze,
  box,
  worried,
  glad,
}: {
  blaze: SharedValue<number>;
  box: { w: number; h: number };
  worried: ReactNode;
  glad: ReactNode;
}) {
  const fretting = useAnimatedStyle(() => (blaze.value < C.cheers ? SHOWN : HIDDEN));
  const cheering = useAnimatedStyle(() => (blaze.value < C.cheers ? HIDDEN : SHOWN));
  return (
    <>
      {(
        [
          [fretting, worried],
          [cheering, glad],
        ] as const
      ).map(([style, face], n) => (
        <Animated.View key={n} pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${box.w} ${box.h}`}>
            {face}
          </Svg>
        </Animated.View>
      ))}
    </>
  );
}

/** Where the hose arm's shoulder is in the box: right of the middle, from the foot up. */
const SHOULDER = { x: 6, y: 37 };
/** How far the nozzle's tip is from the shoulder. */
const REACH = 20;
/** The hose arm, and the limbs, at rest (see `HIDDEN`). */
const HOSE_DOWN = { transform: [{ rotate: '30deg' }] };
const LEG_DOWN = { transform: [{ rotate: '0deg' }] };
const ARM_DOWN = { transform: [{ rotate: '50deg' }] };

/**
 * The hose arm's angle, in degrees (0 straight out to the right, less is up), for one standing at
 * (x, y) aiming at `aim`: a little over the flames, as the water arcs, and playing about on them.
 */
function hoseAngle(x: number, y: number, aim: { x: number; y: number }, into: number) {
  'worklet';
  const dx = aim.x - (x + SHOULDER.x);
  const dy = aim.y - (y - SHOULDER.y);
  return (Math.atan2(dy, dx) * 180) / Math.PI - 14 + Math.sin(into / 140) * 3;
}

/** A leg from the hip, or the arm behind from the shoulder: swinging as they run, the arm up for a
 * cheer. */
function Limb({
  k,
  crew,
  role,
  at: [x, y],
  size: [lw, lh],
  color,
}: {
  k: number;
  crew: SharedValue<CrewState>;
  role: 'back' | 'front' | 'arm';
  at: [number, number];
  size: [number, number];
  color: string;
}) {
  const foot = role !== 'arm';
  const style = useAnimatedStyle(() => {
    const s = crew.value;
    if (!s.shown) return STILL;
    if (!s.running && (foot || s.cheer === 0)) return foot ? LEG_DOWN : ARM_DOWN;
    const swing = Math.sin(s.stride * Math.PI * 2);
    const a =
      role === 'arm'
        ? s.running
          ? 40 - swing * 30
          : 50 - 160 * s.cheer
        : s.running
          ? swing * 34 * (role === 'front' ? 1 : -1)
          : 0;
    return { transform: [{ rotate: `${a}deg` }] };
  });
  return (
    <Animated.View
      style={[
        styles.abs,
        styles.fromTop,
        { left: (x - lw / 2) * k, top: y * k, width: lw * k, height: lh * k },
        style,
      ]}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${lw} ${lh}`}>
        <Rect x={0} y={0} width={lw} height={lh - (foot ? 3 : 0)} rx={lw / 2} fill={color} />
        {foot ? (
          <Ellipse cx={lw / 2 + 2} cy={lh - 3} rx={lw / 2 + 2.5} ry={3} fill="#3b2717" />
        ) : null}
      </Svg>
    </Animated.View>
  );
}

/** The hose arm, out from the shoulder, its sleeve and a hand round a brass nozzle. */
function Arm({
  k,
  fur,
  style,
}: {
  k: number;
  fur: string;
  style: ReturnType<typeof useAnimatedStyle>;
}) {
  const len = REACH;
  return (
    <Animated.View
      style={[
        styles.abs,
        styles.fromLeft,
        {
          left: (BIG.w / 2 + SHOULDER.x) * k,
          top: (BIG.h - SHOULDER.y - 4) * k,
          width: len * k,
          height: 8 * k,
        },
        style,
      ]}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${len} 8`}>
        <Rect x={0} y={0.5} width={11} height={7} rx={3.5} fill={COAT} />
        <Rect x={6} y={0.5} width={2} height={7} fill={BAND} />
        <Circle cx={12.5} cy={4} r={3.2} fill={fur} />
        <Path d="M13 2 L20 2.8 L20 5.2 L13 6 Z" fill="#c8963b" />
        <Rect x={13} y={1.6} width={2.4} height={4.8} rx={0.8} fill="#3d3d3d" />
      </Svg>
    </Animated.View>
  );
}

/** The water out of a hose: drops streaming along an arc from the nozzle up onto the flames. */
function Hose({ k, blaze, i, j }: { k: number; blaze: SharedValue<number>; i: number; j: number }) {
  const c = CREW[i];
  const aim = c.aims[j];
  // The arc, worked out once a frame for all its drops: from the nozzle's tip (as the arm's aimed)
  // along a curve up and over onto the flames, where (x2, y2) is. Null while it's off.
  const arc = useDerivedValue(() => {
    const t = blaze.value;
    if (t < aim.from || t >= aim.to + 300) return null;
    const a = (hoseAngle(c.x, c.y, aim, t - aim.from) * Math.PI) / 180;
    const x0 = c.x + SHOULDER.x + Math.cos(a) * REACH;
    const y0 = c.y - SHOULDER.y + Math.sin(a) * REACH;
    return {
      t,
      x0,
      y0,
      x1: (x0 + aim.x) / 2,
      y1: Math.min(y0, aim.y) - Math.hypot(aim.x - x0, aim.y - y0) * 0.32,
    };
  });
  return (
    <>
      {Array.from({ length: 12 }, (_, n) => (
        <Spray key={n} k={k} arc={arc} aim={aim} n={n} />
      ))}
    </>
  );
}

interface Arc {
  t: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function Spray({
  k,
  arc,
  aim,
  n,
}: {
  k: number;
  arc: SharedValue<Arc | null>;
  aim: (typeof CREW)[number]['aims'][number];
  n: number;
}) {
  const size = Math.max(2.5, 5 * k);
  const style = useAnimatedStyle(() => {
    const now = arc.value;
    if (!now) return HIDDEN;
    const { t, x0, y0, x1, y1 } = now;
    // Each drop along it, flowing; the water reaches out at first, and the last of it falls short.
    const u = (n / 12 + (t - aim.from) / 380) % 1;
    const reach = Math.min(1, (t - aim.from) / 260);
    const gone = t > aim.to ? (t - aim.to) / 300 : 0;
    if (u > reach || u < gone) return HIDDEN;
    const x = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * x1 + u * u * aim.x;
    const y = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * y1 + u * u * aim.y;
    return {
      opacity: 0.85,
      transform: [{ translateX: x * k }, { translateY: y * k }, { scale: 0.8 + 0.6 * u }],
    };
  });
  return (
    <Animated.View
      style={[
        styles.abs,
        {
          left: -size / 2,
          top: -size / 2,
          width: size,
          height: size,
          borderRadius: size,
          backgroundColor: '#cfeefe',
        },
        style,
      ]}
    />
  );
}

/** The chief's drawing: in a box this big, feet at its foot's middle. */
const BEAR = { w: 42, h: 54 };
/** The megaphone arm, neither calling nor waving (see `HIDDEN`). */
const MEGAPHONE_DOWN = { transform: [{ rotate: '40deg' }] };

/** The chief: a bear in a ranger hat and a coat, calling the crew on through a megaphone. */
function Chief({
  k,
  clock,
  blaze,
}: {
  k: number;
  clock: SharedValue<number>;
  blaze: SharedValue<number>;
}) {
  const w = BEAR.w * k;
  const h = BEAR.h * k;
  // Standing in front of the truck, facing the pines or (waving) the people.
  const standing = [1, -1].map((face) => ({
    opacity: 1,
    transform: [
      { translateX: CHIEF_X * k },
      { translateY: ROAD * k },
      { scaleX: face },
      { rotate: '0deg' },
    ],
  }));
  const whole = useAnimatedStyle(() => {
    const t = blaze.value;
    const s = chiefAt(t);
    if (!s.shown) return HIDDEN;
    // Facing the pines while calling the crew on, the people while waving.
    const face = s.wave > 0.5 || (s.walking && t > C.chiefIn) ? -1 : 1;
    if (!s.walking && s.hop === 0 && s.sway === 0) return standing[face < 0 ? 1 : 0];
    const bob = Math.abs(Math.sin(s.stride * Math.PI * 2)) * 2 + s.hop * BEAR.h;
    return {
      opacity: 1,
      transform: [
        { translateX: s.x * k },
        { translateY: (s.y - bob) * k },
        { scaleX: face },
        { rotate: `${s.sway}deg` },
      ],
    };
  });
  // The megaphone up toward the pines, pumping; or the arm waving.
  const arm = useAnimatedStyle(() => {
    const t = blaze.value;
    const s = chiefAt(t);
    if (!s.shown) return STILL;
    if (s.calling === 0 && s.wave === 0) return MEGAPHONE_DOWN;
    const call = -35 + 8 * Math.sin(t / 160);
    // Up and out, clear of their face.
    const wave = -60 + 18 * Math.sin(t / 120);
    const a = 40 + (call - 40) * s.calling + (wave - 40) * s.wave;
    return { transform: [{ rotate: `${a}deg` }] };
  });
  // What they call, as rings out of the megaphone.
  const calls = useAnimatedStyle(() => {
    const s = chiefAt(blaze.value);
    if (s.calling <= 0) return HIDDEN;
    const p = cycle(clock.value, 700);
    return {
      opacity: s.calling * (1 - p),
      transform: [{ scale: 0.6 + p * 0.8 }],
    };
  });
  return (
    <Animated.View
      style={[styles.abs, { left: -w / 2, top: -h, width: w, height: h }, styles.fromFoot, whole]}
    >
      <Svg
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        viewBox={`0 0 ${BEAR.w} ${BEAR.h}`}
      >
        {/* Legs, a coat with its bands, and a bear's head. */}
        <Rect x={13} y={42} width={7} height={11} rx={3.5} fill="#7a4e2c" />
        <Rect x={22} y={42} width={7} height={11} rx={3.5} fill="#7a4e2c" />
        <Path d="M9 45 L11 24 Q21 18 31 24 L33 45 Q21 48 9 45 Z" fill="#2c3a52" />
        <Rect x={10} y={33} width={22.5} height={2.6} fill={BAND} />
        <Rect x={9.6} y={40} width={23.2} height={2.6} fill={BAND} />
        <Circle cx={21} cy={28} r={1} fill="#e0b43c" />
        <Circle cx={10.5} cy={7.4} r={3.8} fill="#8a5a33" />
        <Circle cx={31.5} cy={7.4} r={3.8} fill="#8a5a33" />
        <Circle cx={10.5} cy={7.4} r={1.9} fill="#c08a5c" />
        <Circle cx={31.5} cy={7.4} r={1.9} fill="#c08a5c" />
        <Ellipse cx={21} cy={15} rx={10.5} ry={9.5} fill="#8a5a33" />
        <Ellipse cx={24} cy={18} rx={5.5} ry={4} fill="#d2a679" />
        <Ellipse cx={26.5} cy={16.4} rx={1.8} ry={1.3} fill="#2a1a10" />
        <Circle cx={19} cy={13.2} r={1.2} fill="#1b120b" />
        <Circle cx={24.6} cy={13.2} r={1.2} fill="#1b120b" />
        {/* The chief's ranger hat, with a gold badge. */}
        <RangerHat at={[-1.5, 0.2]} badge />
      </Svg>
      <Mood
        blaze={blaze}
        box={BEAR}
        worried={
          <>
            <Path d="M17.6 12 L20.4 11.2 M23.2 11.2 L26 12" stroke={BROW} strokeWidth={0.8} />
            <Path d="M22.2 21 Q24 19.7 25.8 21" stroke={BROW} strokeWidth={0.9} fill="none" />
            <Path d="M13.6 13 Q12.2 15.8 13.6 16.7 Q15 15.8 13.6 13 Z" fill={SWEAT} />
          </>
        }
        glad={<Path d="M21.8 19.6 Q24 23.6 26.2 19.6 Z" fill={BROW} />}
      />
      {/* The megaphone arm, and the calls coming out of it. */}
      <Animated.View
        style={[
          styles.abs,
          styles.fromLeft,
          { left: (BEAR.w / 2 + 5) * k, top: 24 * k, width: 26 * k, height: 12 * k },
          arm,
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 26 12">
          <Rect x={0} y={2.5} width={10} height={7} rx={3.5} fill="#2c3a52" />
          <Circle cx={10.5} cy={6} r={3} fill="#8a5a33" />
          <Path d="M12 4.4 L24 0.6 L24 11.4 L12 7.6 Z" fill="#e8433a" />
          <Rect x={22.4} y={0.6} width={1.6} height={10.8} fill="#f4f4ef" />
        </Svg>
        <Animated.View
          style={[styles.abs, { left: 22 * k, top: -4 * k, width: 16 * k, height: 20 * k }, calls]}
        >
          <Svg width="100%" height="100%" viewBox="0 0 16 20">
            <Path d="M3 4 Q9 10 3 16" stroke="#fff7d6" strokeWidth={1.6} fill="none" />
            <Path d="M8 1 Q16 10 8 19" stroke="#fff7d6" strokeWidth={1.6} fill="none" />
          </Svg>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  lamp: { position: 'absolute', borderRadius: 99 },
  fromFoot: { transformOrigin: 'bottom' },
  fromTop: { transformOrigin: 'top' },
  fromLeft: { transformOrigin: 'left' },
});
