// A skydiver who steps off the balloon's basket when it's tapped (./Scenery.tsx Balloon): a short
// fall, the canopy streaming out on its lines and opening with a jolt that swings them out under
// it, a slow drift down on the wind with the swing dying away, and a landing on the hills, where
// the canopy sinks onto the grass and fades. Drawn with a cartoon's punch: the jumper stretches
// as they spring off and streaks down with speed lines, the canopy bursts open past its round,
// squashed flat, with an impact ring and lines flying off it, and the landing kicks up a puff. Once they're out of the harness ./Partier.tsx takes
// them over, just where they stand. The physics is ./parachute.ts, worked out once at the tap;
// here it's only read back, a frame at a time, on the UI thread.
//
// Decoration, like the rest of the scene: nothing here takes a touch.
import { memo, useEffect, useId, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, {
  ClipPath,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Circle,
} from 'react-native-svg';

import type * as g from './geometry';
import { BODY_M, CANOPY_M, LEGS_M, at, type Frame } from './parachute';
import { TapTarget, pressedAt } from './Toys';

export interface Jumper {
  id: number;
  /** Where the jump starts (the shoulders, standing on the basket's rim), in the band's points. */
  x: number;
  y: number;
  /** Points to a metre. */
  perM: number;
  /** ./parachute.ts `jump`'s track and length. */
  track: number[];
  seconds: number;
  /** When they leap, the canopy bursts open, they touch down, and they walk off (and
   * ./Partier.tsx has them), in seconds from the tap. */
  leaps: number;
  pops: number;
  lands: number;
  walks: number;
  /** Down in the lake, rather than on the hills: a splash, and a swim (./Partier.tsx). */
  wet: boolean;
  look: Look;
}

/** The figure's drawing: 12 by 20, the shoulders 5 down, the feet at the bottom. */
const FIG = { w: 12, h: 20, shoulders: 5 };
/** The canopy's drawing, its skirt's middle at the bottom centre. */
const DOME = { w: 100, h: 44 };
/** A square (ram-air) canopy's drawing: a shallow arch of cells, its lower edge's ends at the
 * bottom corners, and how far up from them its lower edge's inner lines meet it. */
const WING = { w: 100, h: 26, inner: 0.31 };
/** The lines, as shares of the skirt's half-width, from each edge in to the harness. */
const LINES = [-1, -0.45, 0.45, 1];
/** A line's drawn length, which scales to the real one. */
const SPAN = 100;
/** The skydivers' jumpsuits, the tent's orange. */
export const JUMPSUIT = '#e07a4f';

/** How a skydiver looks: their canopy, its size and colours, and their jumpsuit. */
export interface Look {
  /** A square (ram-air) canopy, or a round one. */
  square: boolean;
  /** The canopy across, open, in metres. */
  span: number;
  /** Its colours: the ground, the outer panels, and the middle. */
  colors: readonly [string, string, string];
  suit: string;
}

/** The canopies' colours, from the scene's own: the balloon's first. */
export const CANOPIES: readonly (readonly [string, string, string])[] = [
  ['#f6c453', '#2dd4bf', '#fbf3dc'],
  ['#e07a4f', '#fbf3dc', '#f6c453'],
  ['#2dd4bf', '#fbf3dc', '#e07a4f'],
  ['#fbf3dc', '#e07a4f', '#2dd4bf'],
  ['#7c6cf0', '#fbf3dc', '#f6c453'],
  ['#d94f5c', '#fbf3dc', '#f6c453'],
  ['#3b9ad9', '#fbf3dc', '#f6c453'],
];
export const SUITS = [JUMPSUIT, '#2dd4bf', '#f6c453', '#7c6cf0', '#d94f5c', '#3b9ad9'];
export const ROUND_LOOK: Look = {
  square: false,
  span: CANOPY_M,
  colors: CANOPIES[0],
  suit: JUMPSUIT,
};

/**
 * How wide the canopy is drawn, `t` seconds in: a thin streamer, filling out to its full round,
 * breathing as it holds the air.
 */
function spread(f: Frame, t: number) {
  'worklet';
  return (0.14 + 0.86 * f.open) * (1 + 0.035 * f.open * Math.sin(t * 5.2));
}

/** 1 till `from` seconds, then down to 0 over `over`. */
function fading(t: number, from: number, over: number) {
  'worklet';
  return Math.max(0, Math.min(1, 1 - (t - from) / over));
}

/** Out of sight: returned as this one object, so a hidden part sends nothing (Reanimated compares
 * a style with the last prop by prop, and a new `transform` list always differs). */
const HIDDEN = { opacity: 0 };

/** The balloon's own taps, which a canopy hands on to it while they come thick and fast. */
export interface BalloonTaps {
  /** When it was last tapped, by `pressedAt`. */
  last: number;
  /** Taps it, as a tap on it would. */
  tap: (() => void) | null;
}

/** A canopy takes a tap this long after it opens; sooner, or this soon after a tap on the
 * balloon, the tap is the balloon's. In seconds, and in ms. */
const ARMS = 0.25;
/** How wide the lines' tap area is, beside the canopy's width. */
const RIG_WIDE = 1.15;
const BALLOON_SPELL = 600;

/** Memoized: the scene renders again at every tap and landing, and a skydiver whose props haven't
 * changed is left alone (see `track` below for why that matters). */
export const Parachuter = memo(function Parachuter({
  jumper,
  caught,
  cut,
  onCut,
  balloonRef,
  palette,
}: {
  jumper: Jumper;
  /** Caught in the boat this many seconds after the tap: they leave the canopy, which folds. */
  caught?: number;
  /** Cut away from the canopy this many seconds after the tap: it spills and drifts off. */
  cut?: number;
  /** Where a tap on the canopy cuts them away from it, at so many seconds after the tap. A steady
   * function, given the jumper, so a new one each render doesn't render them again. */
  onCut?: (jumper: Jumper, seconds: number) => void;
  balloonRef?: { current: BalloonTaps };
  palette: g.Palette;
}) {
  const caughtAt = caught ?? 1e9;
  const cutAt = cut ?? 1e9;
  const id = useId().replace(/:/g, '');
  const ms = useSharedValue(0);
  // When the jump's clock started, near enough, for what's mounted only for a moment of it.
  const [born] = useState(() => performance.now());
  useEffect(() => {
    // On to the jump's end from wherever it's got to: a cut away shortens it mid-flight.
    const target = jumper.seconds * 1000;
    ms.set(
      withTiming(target, {
        duration: Math.max(0, target - ms.get()),
        easing: Easing.linear,
      }),
    );
  }, [ms, jumper.seconds]);
  // While the canopy's up and they're coming down, it takes a tap.
  const [live, setLive] = useState(false);
  const canCut = !!onCut;
  useEffect(() => {
    if (!canCut) return;
    const now = ms.get();
    const from = setTimeout(() => setLive(true), Math.max(0, jumper.pops * 1000 - now));
    const until = setTimeout(() => setLive(false), Math.max(0, (jumper.lands - 0.3) * 1000 - now));
    return () => {
      clearTimeout(from);
      clearTimeout(until);
    };
  }, [canCut, ms, jumper.pops, jumper.lands]);
  const tappable = live && !!onCut && cut === undefined && caught === undefined;
  const press = () => {
    const t = ms.get() / 1000;
    const stamp = pressedAt();
    // Just open (so likely still over the balloon), or the balloon's being tapped fast: the tap
    // was meant for the balloon.
    if (balloonRef && (t < jumper.pops + ARMS || stamp - balloonRef.current.last < BALLOON_SPELL)) {
      balloonRef.current.last = stamp;
      balloonRef.current.tap?.();
      return;
    }
    onCut?.(jumper, t);
  };
  const { track, perM, x: x0, y: y0, leaps, pops, walks } = jumper;
  // The track (thousands of numbers) is handed to the UI thread once, in a shared value, and no
  // worklet holds it or `jumper` itself: Reanimated walks every array and plain object a worklet
  // holds, item by item, looking for shared values, each time it starts one, and a skydiver
  // starts a dozen or so (and more as each burst plays).
  const path = useSharedValue(track);
  useEffect(() => path.set(track), [path, track]);
  const frame = useDerivedValue(() => at(path.value, ms.value / 1000));
  // The fall, for the speed lines, from the leap until the canopy takes them: where the jumper
  // is, which way they're going, and how strongly the lines show. The rest of the jump it's null
  // every frame, which runs nothing that follows it.
  const streak = useDerivedValue(() => {
    const t = ms.value / 1000;
    if (t < leaps + 0.05 || t > pops + 0.15) return null;
    const now = frame.value;
    const was = at(path.value, t - 0.06);
    const dx = (now.jx - was.jx) * perM;
    const dy = (now.jy - was.jy) * perM;
    const moved = Math.hypot(dx, dy) || 1;
    const ux = dx / moved;
    const uy = dy / moved;
    const speed = moved / perM / 0.06;
    const fade = t > pops ? 1 - (t - pops) / 0.15 : 1;
    return {
      x: x0 + now.jx * perM,
      y: y0 + now.jy * perM,
      ux,
      uy,
      rotate: `${(Math.atan2(uy, ux) * 180) / Math.PI - 90}deg`,
      opacity: Math.min(1, Math.max(0, (speed - 1.5) / 4)) * 0.75 * fade,
    };
  });

  const body = BODY_M * perM;
  const figW = (body * FIG.w) / FIG.h;
  const legs = LEGS_M * perM;
  const { look } = jumper;
  const [ground, outer, middle] = look.colors;
  const domeW = look.span * perM;
  const shape = look.square ? WING : DOME;
  const domeH = (domeW * shape.h) / shape.w;
  const lineW = Math.max(0.6, perM * 0.05);

  const figure = useAnimatedStyle(() => {
    const f = frame.value;
    const t = ms.value / 1000;
    // Out of sight, or walked off (./Partier.tsx has them now).
    if (t >= Math.min(walks, caughtAt) || f.shows === 0) return HIDDEN;
    const squat = 1 - 0.28 * f.crouch;
    // Stretched long springing off the rim, and again yanked by the canopy's jolt.
    const stretch = 1 + 0.4 * pulse(t - leaps, 0.2) + 0.3 * pulse(t - pops, 0.22);
    return {
      opacity: f.shows,
      transform: [
        { translateX: x0 + f.jx * perM - figW / 2 },
        {
          translateY: y0 + f.jy * perM - (body * FIG.shoulders) / FIG.h + (1 - squat) * legs,
        },
        { rotate: `${f.lean}deg` },
        { scaleX: 1 / Math.sqrt(stretch) },
        { scaleY: squat * stretch },
      ],
    };
  });

  const canopy = useAnimatedStyle(() => {
    const f = frame.value;
    const t = ms.value / 1000;
    const out = Math.hypot(f.jx - f.cx, f.jy - f.cy) > 0.35 || f.open > 0;
    // How much of it's left once its jumper's in the boat: it folds and fades. Cut away, it
    // tumbles off and fades.
    const kept = fading(t, caughtAt, 0.35);
    const shows = out ? f.shows * kept * fading(t, cutAt, 1.1) : 0;
    if (shows === 0) return HIDDEN;
    const wide = spread(f, t) * (0.25 + 0.75 * kept);
    return {
      opacity: shows,
      transform: [
        { translateX: x0 + f.cx * perM - domeW / 2 },
        { translateY: y0 + f.cy * perM - domeH },
        { rotate: `${f.turn}deg` },
        { scaleX: wide },
        // Bagged it's long and thin; open, a round dome, squashed flat as it bursts past its
        // round; sinking, it spreads along the grass.
        {
          scaleY:
            (1.5 - 0.5 * Math.min(1, f.open * 1.4)) * (f.open > 1 ? 1 - 0.8 * (f.open - 1) : 1),
        },
      ],
    };
  });

  // Where the canopy bursts open, and where they land, in the band's points.
  const burst = at(track, jumper.pops + 0.06);
  const down = at(track, jumper.lands);
  const grabbed = caught === undefined ? null : at(track, caught);
  const color = palette.bird;

  return (
    <>
      <During born={born} from={leaps} to={pops + 0.15}>
        {[-1, 0, 1].map((lane) => (
          <SpeedLine key={lane} lane={lane} streak={streak} body={body} color={color} />
        ))}
      </During>
      <During born={born} from={pops} to={pops + 0.42}>
        <Burst
          ms={ms}
          when={jumper.pops}
          x={jumper.x + burst.cx * perM}
          y={jumper.y + burst.cy * perM - domeH * 0.6}
          size={domeW * 1.5}
          ring={IMPACT}
          color={color}
          lines={10}
          seconds={0.42}
        />
      </During>
      {grabbed && caught !== undefined ? (
        <During born={born} from={caught} to={caught + 0.45}>
          <Burst
            ms={ms}
            when={caught}
            x={jumper.x + grabbed.jx * perM}
            y={jumper.y + (grabbed.jy + LEGS_M * 0.6) * perM}
            size={body * 2.6}
            ring={IMPACT}
            color={color}
            lines={8}
            seconds={0.45}
          />
        </During>
      ) : null}
      {/* Touching down: a puff of dust on the hills, a splash in the lake. */}
      <During born={born} from={jumper.lands} to={jumper.lands + (jumper.wet ? 0.6 : 0.45)}>
        <Burst
          ms={ms}
          when={jumper.lands}
          x={jumper.x + down.jx * perM}
          y={jumper.y + (down.jy + LEGS_M) * perM}
          size={body * (jumper.wet ? 2.4 : 1.6)}
          ring={jumper.wet ? palette.shine : color}
          color={jumper.wet ? palette.shine : color}
          lines={jumper.wet ? 9 : 6}
          seconds={jumper.wet ? 0.6 : 0.45}
          flat={0.35}
          spray={jumper.wet}
        />
      </During>
      {tappable ? (
        <Rigging
          frame={frame}
          x0={x0}
          y0={y0}
          perM={perM}
          body={body}
          wide={domeW * RIG_WIDE}
          onPress={press}
        />
      ) : null}
      {LINES.map((share) => (
        <RiggingLine
          key={share}
          share={share}
          frame={frame}
          ms={ms}
          caughtAt={caughtAt}
          cutAt={cutAt}
          x0={x0}
          y0={y0}
          perM={perM}
          half={domeW / 2}
          // A square canopy's inner lines meet its arched lower edge higher up.
          rise={look.square && Math.abs(share) < 1 ? domeH * WING.inner : 0}
          width={lineW}
          color={palette.bird}
        />
      ))}
      <Animated.View
        style={[styles.abs, styles.canopy, { width: domeW, height: domeH }, canopy]}
        pointerEvents={tappable ? 'auto' : 'none'}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${shape.w} ${shape.h}`}>
          <Defs>
            <ClipPath id={`${id}-dome`}>
              {look.square ? (
                <Path d="M0 14 Q50 -10 100 14 L100 26 Q50 6 0 26 Z" />
              ) : (
                <Path d="M0 44 C0 15 22 0 50 0 C78 0 100 15 100 44 Q87.5 37 75 44 Q62.5 37 50 44 Q37.5 37 25 44 Q12.5 37 0 44 Z" />
              )}
            </ClipPath>
            <LinearGradient id={`${id}-shade`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#000" stopOpacity={0} />
              <Stop offset="0.55" stopColor="#000" stopOpacity={0} />
              <Stop offset="1" stopColor="#000" stopOpacity={0.28} />
            </LinearGradient>
          </Defs>
          <G clipPath={`url(#${id}-dome)`}>
            <Rect width={shape.w} height={shape.h} fill={ground} />
            {look.square ? (
              <>
                {/* Its cells: the outer colour every other one, the middle pair the third. */}
                <Path
                  d="M0 0 H12.5 V26 H0 Z M25 0 H37.5 V26 H25 Z M62.5 0 H75 V26 H62.5 Z M87.5 0 H100 V26 H87.5 Z"
                  fill={outer}
                />
                <Path d="M37.5 0 H62.5 V26 H37.5 Z" fill={middle} />
              </>
            ) : (
              <>
                {/* The gores: the outer colour at the edges, the middle one down the middle. */}
                <Path
                  d="M0 0 L20 0 C12 14 10 30 12 44 L0 44 Z M80 0 L100 0 L100 44 L88 44 C90 30 88 14 80 0 Z"
                  fill={outer}
                />
                <Path d="M40 0 L60 0 C64 14 65 30 63 44 L37 44 C35 30 36 14 40 0 Z" fill={middle} />
              </>
            )}
            <Rect width={shape.w} height={shape.h} fill={`url(#${id}-shade)`} />
          </G>
        </Svg>
        {/* A tap on the canopy cuts them away from it. */}
        {tappable ? <TapTarget testID="scenery-canopy" hitSlop={16} onPress={press} /> : null}
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.abs, styles.figure, { width: figW, height: body }, figure]}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${FIG.w} ${FIG.h}`}>
          {/* Arms up to the risers, legs, the jumpsuit, and the head. */}
          <G stroke={palette.silhouette} strokeWidth={1.6} strokeLinecap="round">
            <Line x1="4.6" y1="5.6" x2="3" y2="1.6" />
            <Line x1="7.4" y1="5.6" x2="9" y2="1.6" />
            <Line x1="5.1" y1="12" x2="4.6" y2="19.2" />
            <Line x1="6.9" y1="12" x2="7.4" y2="19.2" />
          </G>
          <Rect x="3.8" y="4.6" width="4.4" height="8.6" rx="1.6" fill={look.suit} />
          <Circle cx="6" cy="2.6" r="2.1" fill={palette.silhouette} />
        </Svg>
      </Animated.View>
    </>
  );
});

/** How long before a part's moment it's mounted, and how long after it's kept, in seconds. */
const LEAD = 0.5;
const TAIL = 0.2;

/**
 * Its children, only from a little before `from` till a little after `to` seconds into the jump
 * (`born`, by performance.now(), is when it started; the jump's clock keeps time with a real
 * one): a burst or the speed lines play for a moment of a jump that lasts many seconds, and the
 * rest of it they aren't mounted, so a tap mounts less, and their worklets don't run.
 */
function During({
  born,
  from,
  to,
  children,
}: {
  born: number;
  from: number;
  to: number;
  children: ReactNode;
}) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const now = (performance.now() - born) / 1000;
    const end = setTimeout(() => setOn(false), Math.max(0, (to + TAIL - now) * 1000));
    if (now >= to + TAIL) return () => clearTimeout(end);
    const start = setTimeout(() => setOn(true), Math.max(0, (from - LEAD - now) * 1000));
    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
  }, [born, from, to]);
  return on ? children : null;
}

/** A bump from 0 up to 1 and back over `length` seconds from 0, and 0 outside it. */
function pulse(seconds: number, length: number) {
  'worklet';
  return seconds > 0 && seconds < length ? Math.sin((Math.PI * seconds) / length) : 0;
}

/** The impact ring's colour as the canopy bursts open: a hot flash of the balloon's gold. */
const IMPACT = '#ffd166';

/**
 * A cartoon impact at (x, y) at `when` seconds: a ring blasting out and lines flying off it,
 * gone in `seconds`. `flat` squashes it onto the ground, as a puff of dust.
 */
function Burst({
  ms,
  when,
  x,
  y,
  size,
  ring,
  color,
  lines,
  seconds,
  flat = 1,
  spray = false,
}: {
  ms: SharedValue<number>;
  when: number;
  x: number;
  y: number;
  size: number;
  ring: string;
  color: string;
  lines: number;
  seconds: number;
  flat?: number;
  /** Thrown up, as water is, rather than out all round. */
  spray?: boolean;
}) {
  const thick = Math.max(1.5, size * 0.045);
  // How far through it is, 0 to 1, or -1 before and after: its ring and lines follow this rather
  // than the jump's clock, so, -1 every frame, they run only while it plays.
  const played = useDerivedValue(() => {
    const p = (ms.value / 1000 - when) / seconds;
    return p <= 0 || p >= 1 ? -1 : p;
  });
  const style = useAnimatedStyle(() => {
    const p = played.value;
    if (p < 0) return HIDDEN;
    const out = 1 - (1 - p) ** 3;
    return {
      opacity: (1 - p) ** 1.5,
      transform: [
        { translateX: x - size / 2 },
        { translateY: y - size / 2 },
        { scaleX: 0.3 + 0.9 * out },
        { scaleY: (0.3 + 0.9 * out) * flat },
      ],
    };
  });
  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.abs,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: thick,
            borderColor: ring,
          },
          style,
        ]}
      />
      {Array.from({ length: lines }, (_, i) => (
        <BurstLine
          key={i}
          played={played}
          x={x}
          y={y}
          size={size}
          angle={
            spray ? -Math.PI * (0.12 + (0.76 * i) / (lines - 1)) : (i / lines) * Math.PI * 2 + 0.3
          }
          width={thick}
          color={color}
          flat={spray ? 1.6 : flat}
        />
      ))}
    </>
  );
}

/** One of the lines flying off an impact, thinning and fading as it goes. */
function BurstLine({
  played,
  x,
  y,
  size,
  angle,
  width,
  color,
  flat,
}: {
  played: SharedValue<number>;
  x: number;
  y: number;
  size: number;
  angle: number;
  width: number;
  color: string;
  flat: number;
}) {
  const length = size * 0.26;
  const style = useAnimatedStyle(() => {
    const p = played.value;
    if (p < 0) return HIDDEN;
    const reach = size * (0.42 + 0.5 * (1 - (1 - p) ** 2));
    const dx = Math.cos(angle) * reach;
    const dy = Math.sin(angle) * reach * flat;
    return {
      opacity: 1 - p,
      transform: [
        { translateX: x + dx - width / 2 },
        { translateY: y + dy - length / 2 },
        { rotate: `${(Math.atan2(dy, dx) * 180) / Math.PI - 90}deg` },
        { scaleY: 1 - 0.8 * p },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        { width, height: length, borderRadius: width / 2, backgroundColor: color },
        style,
      ]}
    />
  );
}

/** The fall's streak (Parachuter's `streak`). */
interface Streak {
  x: number;
  y: number;
  ux: number;
  uy: number;
  rotate: string;
  opacity: number;
}

/**
 * One of three speed lines streaking behind the jumper in the fall, from the leap until the
 * canopy takes them: `lane` is left of their track, on it, or right of it.
 */
function SpeedLine({
  lane,
  streak,
  body,
  color,
}: {
  lane: number;
  streak: SharedValue<Streak | null>;
  body: number;
  color: string;
}) {
  const width = Math.max(1, body * 0.07);
  const length = body * (1.1 - 0.3 * Math.abs(lane));
  // Behind them along the way they're going, the lanes spread across it.
  const back = body * (0.7 + 0.2 * Math.abs(lane)) + length / 2;
  const across = lane * body * 0.3;
  const style = useAnimatedStyle(() => {
    const s = streak.value;
    if (!s || s.opacity === 0) return HIDDEN;
    return {
      opacity: s.opacity,
      transform: [
        { translateX: s.x - s.ux * back - s.uy * across - width / 2 },
        { translateY: s.y - s.uy * back + s.ux * across - length / 2 },
        { rotate: s.rotate },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        { width, height: length, borderRadius: width / 2, backgroundColor: color },
        style,
      ]}
    />
  );
}

/**
 * The lines' share of the canopy's tap, there only while it takes one: from the skirt down past
 * the harness, a little wider than the canopy (`wide`), turned with it, so a tap among the
 * strings counts as well as one on the cloth.
 */
function Rigging({
  frame,
  x0,
  y0,
  perM,
  body,
  wide,
  onPress,
}: {
  frame: SharedValue<Frame>;
  /** Where the jump starts, and points to a metre (the jumper's). */
  x0: number;
  y0: number;
  perM: number;
  body: number;
  wide: number;
  onPress: () => void;
}) {
  const style = useAnimatedStyle(() => {
    const f = frame.value;
    const reach = Math.hypot(f.jx - f.cx, f.jy - f.cy) * perM + body * 0.7;
    return {
      transform: [
        { translateX: x0 + f.cx * perM - wide / 2 },
        { translateY: y0 + f.cy * perM },
        { rotate: `${f.turn}deg` },
        { scaleY: reach / SPAN },
      ],
    };
  });
  return (
    <Animated.View style={[styles.abs, styles.line, { width: wide, height: SPAN }, style]}>
      <TapTarget testID="scenery-rigging" hitSlop={8} onPress={onPress} />
    </Animated.View>
  );
}

/** One of the lines from the canopy's skirt down to the harness. */
function RiggingLine({
  share,
  frame,
  ms,
  caughtAt,
  cutAt,
  x0,
  y0,
  perM,
  half,
  rise,
  width,
  color,
}: {
  share: number;
  frame: SharedValue<Frame>;
  ms: SharedValue<number>;
  /** When they're caught, or cut away (Parachuter's). */
  caughtAt: number;
  cutAt: number;
  /** Where the jump starts, and points to a metre (the jumper's). */
  x0: number;
  y0: number;
  perM: number;
  half: number;
  rise: number;
  width: number;
  color: string;
}) {
  const style = useAnimatedStyle(() => {
    const f = frame.value;
    const t = ms.value / 1000;
    const out = Math.hypot(f.jx - f.cx, f.jy - f.cy) > 0.35 || f.open > 0;
    // Folding with the canopy in the boat; cut away, the lines go at once.
    const kept = Math.min(fading(t, caughtAt, 0.35), fading(t, cutAt, 0.15));
    const shows = out ? f.shows * 0.75 * kept : 0;
    if (shows === 0) return HIDDEN;
    const turn = (f.turn * Math.PI) / 180;
    // Where it leaves the skirt, turned with the canopy.
    const along = share * half * spread(f, t) * (0.25 + 0.75 * kept);
    const up = rise * Math.min(1, f.open);
    const px = x0 + f.cx * perM + along * Math.cos(turn) + up * Math.sin(turn);
    const py = y0 + f.cy * perM + along * Math.sin(turn) - up * Math.cos(turn);
    const dx = x0 + f.jx * perM - px;
    const dy = y0 + f.jy * perM - py;
    return {
      opacity: shows,
      transform: [
        { translateX: px - width / 2 },
        { translateY: py },
        { rotate: `${(Math.atan2(-dx, dy) * 180) / Math.PI}deg` },
        { scaleY: Math.hypot(dx, dy) / SPAN },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.abs, styles.line, { width, height: SPAN, backgroundColor: color }, style]}
    />
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0, top: 0 },
  canopy: { transformOrigin: '50% 100%' },
  figure: { transformOrigin: `50% ${(FIG.shoulders / FIG.h) * 100}%` },
  line: { transformOrigin: '50% 0%' },
});
