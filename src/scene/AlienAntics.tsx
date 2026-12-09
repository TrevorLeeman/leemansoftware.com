// What goes on round the moon's visitors as they get up to things (./Alien.tsx, the timings in
// ./ufo.ts): shadows on the ground, sparkles rising in the beam, a pogo stick, fireballs juggled,
// stars round a dizzy head, a blink and an O of a mouth, a party hat, the peak's flag and its
// burst, the cabin's party lights, its music and its confetti, the lake's splash and a whale's
// spout, steam off the doused fire, and drips and bubbles in one made of water.
//
// Each reads the visit a frame at a time (`v`), and `ms`, the visit's clock, for what cycles.
//
// Every style here runs each frame of a visit, but most of what they draw is hidden most of it.
// Reanimated sends a view only what differs from its last style, compared by reference, so a fresh
// transform array is sent every frame even when its numbers haven't changed. Hidden, or at rest,
// each returns one of the constants below instead, and nothing is sent. Each either hides the view
// or sets everything its moving branch does, so whatever it leaves as it was can't show.
import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import * as g from './geometry';
import { EYES, LIGHT } from './AlienLooks';
import { clamp, type Visit } from './ufo';

type V = SharedValue<Visit>;
type Ms = SharedValue<number>;
type Box = { left: number; top: number };

const SPRAY = '#d4f1ff';
const STEAM = '#dfe6e8';
export const PARTY = ['#ff5fa2', '#ffd166', '#5ee1a6', '#7cc8ff', '#c39bff'];

/** Hidden: whatever else it last had stays, unseen. ./Alien.tsx uses it too. */
export const HIDDEN = { opacity: 0 };
/** A lid up, not blinking. */
const OPEN = { transform: [{ scaleY: 0 }] };
const HAT_ON = { opacity: 1, transform: [{ rotate: '-16deg' }, { scale: 1 }] };
const POLE_UP = { opacity: 1, transform: [{ scaleY: 1 }] };

/** Where their head is, as they lean: `tall` above their feet, tipped over with them. */
const head = (f: Visit, tall: number) => {
  'worklet';
  const r = (f.lean * Math.PI) / 180;
  const h = tall * f.size * 0.85;
  return { x: f.ax + Math.sin(r) * h, y: f.ay - Math.cos(r) * h };
};

/** How far the ground under a shadow falls `dx` from its middle (0 there, negative where it
 * rises), for one that isn't on the flat: the peak's summit, where a flat one hangs in the sky. */
export type Lie = (dx: number) => number;

/** A shadow `width` wide laid over the ground's shape: its top edge along the ground, its bottom
 * edge `depth` under that in the middle and closing in to the ends. `lo` is how far above the
 * middle's ground the box starts, and `h` how tall it is. */
function drape(width: number, depth: number, lie: Lie) {
  const a = width / 2;
  const n = 20;
  const xs = Array.from({ length: n + 1 }, (_, i) => -a + (2 * a * i) / n);
  const top = xs.map((x) => [x, lie(x)] as const);
  const bottom = xs
    .map((x) => [x, lie(x) + depth * Math.sqrt(Math.max(0, 1 - (x / a) ** 2))] as const)
    .reverse();
  const all = [...top, ...bottom];
  const lo = Math.min(...all.map(([, y]) => y));
  const hi = Math.max(...all.map(([, y]) => y));
  const d = `M${all.map(([x, y]) => `${(x + a).toFixed(2)} ${(y - lo).toFixed(2)}`).join(' L')} Z`;
  return { d, lo, h: Math.max(1, hi - lo) };
}

/** A shadow over uneven ground, in a box `width` by `h` (`drape`). */
function Draped({
  width,
  h,
  d,
  origin,
  style,
}: {
  width: number;
  h: number;
  d: string;
  /** What it shrinks toward, if it does. */
  origin?: [number, number];
  style: ReturnType<typeof useAnimatedStyle>;
}) {
  const at = origin ? { transformOrigin: [origin[0], origin[1], 0] } : null;
  return (
    <Animated.View pointerEvents="none" style={[styles.abs, { width, height: h }, at, style]}>
      <Svg width={width} height={h} viewBox={`0 0 ${width} ${h}`}>
        <Path d={d} fill="#000" />
      </Svg>
    </Animated.View>
  );
}

/** Their shadow on the ground, smaller and fainter the higher they are. */
export function Shadow({
  v,
  tall,
  w,
  stick,
  lie,
}: {
  v: V;
  tall: number;
  w: number;
  stick: number;
  lie?: Lie;
}) {
  const width = w * 1.3;
  const height = Math.max(2, width * 0.24);
  const shape = useMemo(() => (lie ? drape(width, height * 0.8, lie) : null), [lie, width, height]);
  const lo = shape?.lo ?? 0;
  const style = useAnimatedStyle(() => {
    const f = v.value;
    const up = f.gy - f.ay - stick * f.spring * f.stick;
    const lift = clamp(up / (tall * 1.6));
    const opacity = 0.32 * f.shade * f.alien * (1 - 0.6 * lift);
    if (opacity <= 0) return HIDDEN;
    const scale = f.size * (1 - 0.45 * lift);
    // Draped, it shrinks toward their feet, so it stays on the ground.
    return shape
      ? {
          opacity,
          transform: [{ translateX: f.ax - width / 2 }, { translateY: f.gy + lo }, { scale }],
        }
      : {
          opacity,
          transform: [
            { translateX: f.ax - width / 2 },
            { translateY: f.gy - height / 2 },
            { scale },
          ],
        };
  });
  if (shape) {
    return <Draped width={width} h={shape.h} d={shape.d} origin={[width / 2, -lo]} style={style} />;
  }
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.abs, styles.dark, { width, height, borderRadius: width }, style]}
    />
  );
}

/** The saucer's shadow, under it as it hovers. */
export function SaucerShadow({ v, w, y, lie }: { v: V; w: number; y: number; lie?: Lie }) {
  const width = w * 0.8;
  const height = width * 0.2;
  const shape = useMemo(() => (lie ? drape(width, height, lie) : null), [lie, width, height]);
  const lo = shape?.lo ?? 0;
  const style = useAnimatedStyle(() => {
    const f = v.value;
    const opacity = 0.2 * f.saucer * clamp((f.scale - 0.7) / 0.3);
    if (opacity <= 0) return HIDDEN;
    // Draped, it keeps its width, or it would come away from the slopes it lies on.
    return shape
      ? { opacity, transform: [{ translateX: f.sx - width / 2 }, { translateY: y + lo }] }
      : {
          opacity,
          transform: [
            { translateX: f.sx - width / 2 },
            { translateY: y - height / 2 },
            { scaleX: f.scale },
          ],
        };
  });
  if (shape) return <Draped width={width} h={shape.h} d={shape.d} style={style} />;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.abs, styles.dark, { width, height, borderRadius: width }, style]}
    />
  );
}

/** Sparkles rising up the beam. */
export function Sparkles({
  v,
  ms,
  top,
  bottom,
  w,
  hoverY,
}: {
  v: V;
  ms: Ms;
  top: number;
  bottom: number;
  w: number;
  hoverY: number;
}) {
  // The beam, and the visit's clock, a frame at a time while it's on, and null while it's off, as
  // it is most of a visit: the sparkles follow this rather than the visit, so then they don't run.
  const lit = useDerivedValue<Lit | null>(() => {
    const f = v.value;
    return f.beam <= 0 ? null : { beam: f.beam, sx: f.sx, sy: f.sy, ms: ms.value };
  });
  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => (
        <Sparkle key={i} i={i} lit={lit} top={top} bottom={bottom} w={w} hoverY={hoverY} />
      ))}
    </>
  );
}

/** The beam while it's on (Sparkles). */
interface Lit {
  beam: number;
  sx: number;
  sy: number;
  ms: number;
}

function Sparkle({
  i,
  lit,
  top,
  bottom,
  w,
  hoverY,
}: {
  i: number;
  lit: SharedValue<Lit | null>;
  top: number;
  bottom: number;
  w: number;
  hoverY: number;
}) {
  const size = Math.max(2, w * 0.07);
  const style = useAnimatedStyle(() => {
    const f = lit.value;
    if (!f) return HIDDEN;
    const p = (f.ms / 900 + i / 5) % 1;
    const y0 = top + f.sy - hoverY;
    return {
      opacity: f.beam * Math.sin(p * Math.PI),
      transform: [
        {
          translateX:
            f.sx + (((i * 7) % 5) / 4 - 0.5) * w * 0.55 * (0.4 + 0.6 * (1 - p)) - size / 2,
        },
        { translateY: bottom + (y0 - bottom) * p },
        { rotate: '45deg' },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.abs, { width: size, height: size, backgroundColor: '#f4fff6' }, style]}
    />
  );
}

/** The pogo stick under their feet: a spring, a rubber foot and pegs to stand on. */
export function Stick({ v, length, tall }: { v: V; length: number; tall: number }) {
  const width = Math.max(4, tall * 0.28);
  const style = useAnimatedStyle(() => {
    const f = v.value;
    if (f.stick <= 0) return HIDDEN;
    return {
      opacity: f.stick,
      transform: [
        { translateX: f.ax - width / 2 },
        { translateY: f.ay },
        // Turning with them, about their middle.
        { translateY: -tall / 2 },
        { rotate: `${f.spin}deg` },
        { translateY: tall / 2 },
        { scaleY: f.spring * f.stick },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.abs, styles.fromTop, { width, height: length }, style]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 10 30" preserveAspectRatio="none">
        <Rect x="0" y="0" width="10" height="2" rx="1" fill="#3b3f46" />
        <Rect x="4" y="1" width="2" height="13" fill="#e8505b" />
        <Path
          d="M5 13 L8 14.5 L2 16.5 L8 18.5 L2 20.5 L8 22.5 L2 24.5 L5 26"
          stroke="#d9e2e6"
          strokeWidth={1.2}
          strokeLinejoin="round"
          fill="none"
        />
        <Rect x="3.4" y="25.6" width="3.2" height="4.4" rx="1.4" fill="#2b2b2b" />
      </Svg>
    </Animated.View>
  );
}

/** Three fireballs, juggled over their head. */
export function Juggle({ v, ms, tall }: { v: V; ms: Ms; tall: number }) {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <Fireball key={i} i={i} v={v} ms={ms} tall={tall} />
      ))}
    </>
  );
}

function Fireball({ i, v, ms, tall }: { i: number; v: V; ms: Ms; tall: number }) {
  const size = tall * 0.3;
  const style = useAnimatedStyle(() => {
    const f = v.value;
    if (f.juggle <= 0) return HIDDEN;
    const a = (ms.value / 1000) * 2.4 * Math.PI * 2 + (i * Math.PI * 2) / 3;
    const r = tall * 0.42;
    return {
      opacity: f.juggle,
      transform: [
        { translateX: f.ax + Math.sin(a) * r - size / 2 },
        { translateY: f.ay - tall * 1.5 - Math.cos(a) * r * 1.15 - size / 2 },
        { scale: 0.5 + 0.5 * f.juggle },
        { rotate: `${(ms.value / 3) % 360}deg` },
      ],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.abs, { width: size, height: size }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 10 10">
        <Circle cx="5" cy="5" r="5" fill="#ff8a3d" opacity={0.35} />
        <Path
          d="M5 1 C7.6 3 8.6 5 8 7 C7.4 8.8 6 9.4 5 9.4 C3.2 9.4 1.8 8 2 6 C2.2 4.6 3 4 3.4 2.8 C3.8 3.8 4.4 4 4.6 3.2 Z"
          fill="#ff8a3d"
        />
        <Circle cx="5" cy="6.6" r="1.8" fill="#ffd166" />
      </Svg>
    </Animated.View>
  );
}

/** Stars going round a dizzy head. */
export function Stars({ v, ms, tall }: { v: V; ms: Ms; tall: number }) {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <DizzyStar key={i} i={i} v={v} ms={ms} tall={tall} />
      ))}
    </>
  );
}

function DizzyStar({ i, v, ms, tall }: { i: number; v: V; ms: Ms; tall: number }) {
  const size = Math.max(5, tall * 0.26);
  const style = useAnimatedStyle(() => {
    const f = v.value;
    if (f.dizzy <= 0) return HIDDEN;
    const h = head(f, tall);
    const a = (ms.value / 1000) * 1.7 * Math.PI * 2 + (i * Math.PI * 2) / 3;
    const near = Math.sin(a);
    return {
      opacity: f.dizzy * (0.65 + 0.35 * near),
      transform: [
        { translateX: h.x + Math.cos(a) * tall * 0.42 - size / 2 },
        { translateY: h.y - tall * 0.12 + near * tall * 0.13 - size / 2 },
        { scale: 0.75 + 0.25 * near },
        { rotate: `${(ms.value / 4) % 360}deg` },
      ],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.abs, { width: size, height: size }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 10 10">
        <Path
          d="M5 0 L6.2 3.6 L10 3.8 L7 6.1 L8.1 9.8 L5 7.6 L1.9 9.8 L3 6.1 L0 3.8 L3.8 3.6 Z"
          fill={LIGHT}
        />
      </Svg>
    </Animated.View>
  );
}

/** How long a blink takes, in the visit's ms. */
const BLINK = 170;

/** How far into a blink they are, every `every` ms of the visit, in ms, or -1 between blinks: one
 * for all their lids, which follow it, so between blinks they don't run. */
export function useBlink(ms: Ms, every: number) {
  return useDerivedValue(() => {
    const b = ms.value % every;
    return b < BLINK ? b : -1;
  });
}

/** A blink, every few seconds (`useBlink`): a lid of their colour, down over an eye and up again. */
export function Lid({
  eye: [cx, cy, rx, ry],
  u,
  color,
  blink,
}: {
  eye: readonly [number, number, number, number];
  u: number;
  color: string;
  blink: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const b = blink.value;
    return b < 0 ? OPEN : { transform: [{ scaleY: Math.sin((b / BLINK) * Math.PI) }] };
  });
  const pad = 0.25;
  return (
    <Animated.View
      style={[
        styles.abs,
        styles.fromTop,
        {
          left: (cx - rx - pad) * u,
          top: (cy - ry - pad) * u,
          width: (rx + pad) * 2 * u,
          height: (ry + pad) * 2 * u,
          borderRadius: (rx + pad) * u,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/** Their mouth falling open in an O. */
export function Gasp({ v, at: [x, y], u }: { v: V; at: readonly [number, number]; u: number }) {
  const w = 2.4 * u;
  const h = 2.8 * u;
  const style = useAnimatedStyle(() => {
    const o = v.value.gasp;
    return o > 0.05 ? { opacity: 1, transform: [{ scale: o }] } : HIDDEN;
  });
  return (
    <Animated.View
      style={[
        styles.abs,
        {
          left: x * u - w / 2,
          top: y * u - h / 2,
          width: w,
          height: h,
          borderRadius: w,
          backgroundColor: EYES,
        },
        style,
      ]}
    />
  );
}

/** A striped party hat with a bobble, popped on at a tilt. */
export function Hat({
  v,
  at: [x, y],
  u,
  color,
}: {
  v: V;
  at: readonly [number, number];
  u: number;
  color: string;
}) {
  const w = 7.5 * u;
  const h = 9 * u;
  // It's popped on all at once, so it's on or off, and nothing's sent while it stays so.
  const style = useAnimatedStyle(() => {
    const on = v.value.hat;
    if (on <= 0) return HIDDEN;
    return on >= 1 ? HAT_ON : { opacity: on, transform: [{ rotate: '-16deg' }, { scale: on }] };
  });
  return (
    <Animated.View
      style={[
        styles.abs,
        styles.figure,
        { left: x * u - w / 2, top: y * u - h + u, width: w, height: h },
        style,
      ]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 10 12">
        <Path d="M5 1.4 L9.4 11.6 L0.6 11.6 Z" fill={color} />
        <Path
          d="M3.7 4.4 L6.3 4.4 M2.6 7 L7.4 7 M1.5 9.6 L8.5 9.6"
          stroke="#fff"
          strokeWidth={1}
          opacity={0.85}
        />
        <Circle cx="5" cy="1.4" r="1.4" fill="#fff" />
      </Svg>
    </Animated.View>
  );
}

/** The flag on the peak, beside them: its pole goes up, it's slammed in, and it flies. */
export function Flag({
  v,
  ms,
  x,
  y,
  tall,
  color,
}: {
  v: V;
  ms: Ms;
  x: number;
  y: number;
  tall: number;
  color: string;
}) {
  const poleH = tall * 1.6;
  const poleW = Math.max(1.5, tall * 0.08);
  const clothW = tall * 0.9;
  const clothH = tall * 0.55;
  const pole = useAnimatedStyle(() => {
    const up = v.value.flag;
    if (up <= 0) return HIDDEN;
    return up >= 0.6 ? POLE_UP : { opacity: 1, transform: [{ scaleY: up / 0.6 }] };
  });
  const cloth = useAnimatedStyle(() => {
    const up = v.value.flag;
    if (up <= 0.6) return HIDDEN;
    return {
      opacity: clamp((up - 0.6) / 0.3),
      transform: [
        { scaleX: 0.8 + 0.2 * Math.sin(ms.value / 120) },
        { skewY: `${4 * Math.sin(ms.value / 170)}deg` },
      ],
    };
  });
  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.abs,
          styles.figure,
          {
            left: x - poleW / 2,
            top: y - poleH,
            width: poleW,
            height: poleH,
            backgroundColor: '#eef2f3',
          },
          pole,
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.abs,
          styles.fromLeft,
          { left: x, top: y - poleH, width: clothW, height: clothH },
          cloth,
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 20 12">
          <Path d="M0 0 C6 1.4 12 -0.8 20 1.6 L16 6 L20 10.4 C12 8 6 10.4 0 12 Z" fill={color} />
          {/* Their mark: a saucer. */}
          <Path d="M3.6 6.6 C3.6 4.6 8.4 4.6 8.4 6.6 Z" fill="#fff" opacity={0.9} />
          <Path d="M2 7 C2 6 10 6 10 7 C10 8 2 8 2 7 Z" fill={EYES} opacity={0.75} />
        </Svg>
      </Animated.View>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <Glint key={i} i={i} v={v} x={x} y={y - poleH} tall={tall} />
      ))}
    </>
  );
}

/** One of the sparkles bursting out from the flag's top as it goes in. */
function Glint({ i, v, x, y, tall }: { i: number; v: V; x: number; y: number; tall: number }) {
  const size = Math.max(3, tall * (i % 2 ? 0.12 : 0.18));
  const a = (i * Math.PI) / 4 + 0.2;
  const style = useAnimatedStyle(() => {
    const p = v.value.burst;
    if (p <= 0 || p >= 1) return HIDDEN;
    const r = tall * (0.3 + 1.2 * Math.sqrt(p));
    return {
      opacity: 1 - p,
      transform: [
        { translateX: Math.cos(a) * r },
        { translateY: Math.sin(a) * r },
        { rotate: '45deg' },
        { scale: 1 - 0.5 * p },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        {
          left: x - size / 2,
          top: y - size / 2,
          width: size,
          height: size,
          backgroundColor: i % 2 ? '#fff' : LIGHT,
        },
        style,
      ]}
    />
  );
}

/** A party in the cabin while they're in it: the windows and the door's edge flash every colour,
 * music drifts up off the roof, and confetti bursts out of the door as they come out. */
export function Party({ v, ms, land, k }: { v: V; ms: Ms; land: Box; k: number }) {
  const { windows, door, x, w, y } = g.cabin;
  const panes = [...windows, { x: door.x + door.w - 3.4, y: door.y + 1, w: 3, h: door.h - 1 }];
  const band = (px: number, py: number) => ({ x: land.left + px * k, y: land.top + py * k });
  const roof = band(x + w / 2, y - 80);
  const doorway = band(door.x + door.w / 2, door.y + door.h * 0.45);
  return (
    <>
      {panes.map((p, i) => (
        <Pane
          key={i}
          i={i}
          v={v}
          ms={ms}
          box={[land.left + p.x * k, land.top + p.y * k, p.w * k, p.h * k]}
        />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <Note key={i} i={i} v={v} ms={ms} x={roof.x} y={roof.y} k={k} />
      ))}
      {CONFETTI.map((c, i) => (
        <Confetto key={i} i={i} c={c} v={v} x={doorway.x} y={doorway.y} k={k} />
      ))}
    </>
  );
}

function Pane({
  i,
  v,
  ms,
  box,
}: {
  i: number;
  v: V;
  ms: Ms;
  box: [number, number, number, number];
}) {
  const [left, top, w, h] = box;
  const style = useAnimatedStyle(() => {
    const on = v.value.disco;
    if (on <= 0) return HIDDEN;
    return {
      opacity: on * 0.75,
      backgroundColor: PARTY[(Math.floor(ms.value / 170) + i * 2) % PARTY.length],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.abs, { left, top, width: w, height: h }, style]}
    />
  );
}

function Note({ i, v, ms, x, y, k }: { i: number; v: V; ms: Ms; x: number; y: number; k: number }) {
  const size = 16 * k;
  const style = useAnimatedStyle(() => {
    const on = v.value.notes;
    if (on <= 0) return HIDDEN;
    const p = (ms.value / 1600 + i / 4) % 1;
    return {
      opacity: on * Math.sin(p * Math.PI),
      transform: [
        { translateX: x - size / 2 + (i - 1.5) * 18 * k + Math.sin(p * 6 + i) * 8 * k },
        { translateY: y - size - p * 70 * k },
        { rotate: `${Math.sin(p * 8 + i) * 18}deg` },
      ],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.abs, { width: size, height: size }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 12 12">
        {i % 2 ? (
          <Path
            d="M4 1.5 L11 0.4 L11 8.4 A1.9 1.5 -20 1 1 9.6 7 L9.6 2.6 L5.4 3.3 L5.4 9.6 A1.9 1.5 -20 1 1 4 8.2 Z"
            fill={PARTY[i]}
          />
        ) : (
          <Path
            d="M6.4 0.6 L7.8 0.6 C8 2.6 10.6 3 10.4 5.6 C9.8 4.4 8.8 3.8 7.8 3.8 L7.8 9.4 A2.2 1.7 -20 1 1 6.4 8 Z"
            fill={PARTY[i]}
          />
        )}
      </Svg>
    </Animated.View>
  );
}

/** The confetti's bits: which way out of the door (x, up) and how they turn. */
const CONFETTI = Array.from({ length: 14 }, (_, i) => {
  const a = -Math.PI / 2 + ((i / 13) * 2 - 1) * 1.25;
  return {
    dx: Math.cos(a) * (0.7 + ((i * 37) % 10) / 20),
    dy: Math.sin(a) * (0.8 + ((i * 53) % 10) / 25),
    turn: ((i * 71) % 5) - 2,
  };
});

function Confetto({
  i,
  c,
  v,
  x,
  y,
  k,
}: {
  i: number;
  c: (typeof CONFETTI)[number];
  v: V;
  x: number;
  y: number;
  k: number;
}) {
  const w = 4 * k;
  const h = 2.4 * k;
  const style = useAnimatedStyle(() => {
    const p = v.value.confetti;
    if (p <= 0 || p >= 1) return HIDDEN;
    const far = 90 * k;
    return {
      opacity: 1 - p ** 3,
      transform: [
        { translateX: c.dx * far * Math.sqrt(p) },
        { translateY: c.dy * far * p + 160 * k * p * p },
        { rotate: `${p * 720 * c.turn}deg` },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        {
          left: x - w / 2,
          top: y - h / 2,
          width: w,
          height: h,
          backgroundColor: PARTY[i % PARTY.length],
        },
        style,
      ]}
    />
  );
}

/** Where a big one hits the lake: a column of water, a crown of drops, and rings going out. */
export function Splash({ v, x, y, tall }: { v: V; x: number; y: number; tall: number }) {
  const ringW = tall * 4.4;
  const ringH = ringW * 0.22;
  const colW = tall * 0.8;
  const colH = tall * 3;
  const column = useAnimatedStyle(() => {
    const p = v.value.splash;
    if (p <= 0 || p >= 0.6) return HIDDEN;
    return {
      opacity: 0.85,
      transform: [{ scaleY: Math.sin((p / 0.6) * Math.PI) }, { scaleX: 1 - 0.4 * (p / 0.6) }],
    };
  });
  const line = Math.max(1.2, tall * 0.07);
  return (
    <>
      <Ring v={v} x={x} y={y} w={ringW} h={ringH} line={line} delay={0} />
      <Ring v={v} x={x} y={y} w={ringW} h={ringH} line={line} delay={0.2} />
      <Ring v={v} x={x} y={y} w={ringW} h={ringH} line={line} delay={0.4} />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.abs,
          styles.figure,
          {
            left: x - colW / 2,
            top: y - colH,
            width: colW,
            height: colH,
            borderTopLeftRadius: colW / 2,
            borderTopRightRadius: colW / 2,
            backgroundColor: SPRAY,
          },
          column,
        ]}
      />
      {DROPS.map((d, i) => (
        <Drop key={i} v={v} x={x} y={y} tall={tall} drop={d} />
      ))}
    </>
  );
}

function Ring({
  v,
  x,
  y,
  w,
  h,
  line,
  delay,
}: {
  v: V;
  x: number;
  y: number;
  w: number;
  h: number;
  line: number;
  delay: number;
}) {
  const style = useAnimatedStyle(() => {
    const p = clamp((v.value.splash - delay) / (1 - delay));
    if (p <= 0 || p >= 1) return HIDDEN;
    return { opacity: (1 - p) * 0.9, transform: [{ scale: 0.2 + 0.8 * p }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        {
          left: x - w / 2,
          top: y - h / 2,
          width: w,
          height: h,
          borderRadius: w,
          borderWidth: line,
          borderColor: SPRAY,
        },
        style,
      ]}
    />
  );
}

/** The crown's drops: how far out (in heights, either side), how high, and how big. */
const DROPS = [
  [-1.8, 2.4, 0.18],
  [-1.2, 3.2, 0.22],
  [-0.7, 3.8, 0.16],
  [-0.25, 4.2, 0.2],
  [0.3, 4, 0.22],
  [0.75, 3.5, 0.17],
  [1.3, 3, 0.21],
  [1.9, 2.2, 0.16],
  [-2.4, 1.5, 0.14],
  [2.5, 1.6, 0.15],
  [-1.5, 1.2, 0.12],
  [1.6, 1.3, 0.12],
] as const;

function Drop({
  v,
  x,
  y,
  tall,
  drop: [out, high, big],
}: {
  v: V;
  x: number;
  y: number;
  tall: number;
  drop: readonly [number, number, number];
}) {
  const size = Math.max(2, tall * big);
  const style = useAnimatedStyle(() => {
    const p = Math.min(1, v.value.splash / 0.85);
    if (p <= 0 || p >= 1) return HIDDEN;
    // Thrown up and out, and falling back.
    const h = 4 * p * (1 - p) * high * tall;
    return {
      opacity: 1 - p * 0.4,
      transform: [{ translateX: out * tall * p }, { translateY: -h }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        {
          left: x - size / 2,
          top: y - size / 2,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: SPRAY,
        },
        style,
      ]}
    />
  );
}

/** Ripples going out round them while they're in the water. */
export function Wake({ v, ms, y, tall }: { v: V; ms: Ms; y: number; tall: number }) {
  return (
    <>
      {[0, 1].map((i) => (
        <Ripple key={i} i={i} v={v} ms={ms} y={y} tall={tall} />
      ))}
    </>
  );
}

function Ripple({ i, v, ms, y, tall }: { i: number; v: V; ms: Ms; y: number; tall: number }) {
  const w = tall * 2.2;
  const h = w * 0.22;
  const style = useAnimatedStyle(() => {
    const f = v.value;
    // Only while they're in it.
    const on = f.splash > 0.6 ? f.alien * clamp((f.ay - y + tall * 0.3) / (tall * 0.3)) : 0;
    if (on <= 0) return HIDDEN;
    const p = (ms.value / 1300 + i / 2) % 1;
    return {
      opacity: on * (1 - p) * 0.7,
      transform: [
        { translateX: f.ax - w / 2 },
        { translateY: y - h / 2 },
        { scale: 0.4 + 0.6 * p },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        {
          width: w,
          height: h,
          borderRadius: w,
          borderWidth: Math.max(1, tall * 0.05),
          borderColor: SPRAY,
        },
        style,
      ]}
    />
  );
}

/** A spout of water up off their head, like a whale's. */
export function Spout({ v, tall }: { v: V; tall: number }) {
  const w = Math.max(2, tall * 0.2);
  const h = tall * 1.5;
  const column = useAnimatedStyle(() => {
    const f = v.value;
    const p = f.spout;
    if (p <= 0 || p >= 1) return HIDDEN;
    const at = head(f, tall);
    return {
      opacity: 0.9,
      transform: [
        { translateX: at.x - w / 2 },
        { translateY: at.y - h },
        { scaleY: Math.sin(p * Math.PI) },
      ],
    };
  });
  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.abs,
          styles.figure,
          { width: w, height: h, borderRadius: w / 2, backgroundColor: SPRAY },
          column,
        ]}
      />
      {[-2, -1, 0, 1, 2].map((i) => (
        <SpoutDrop key={i} i={i} v={v} tall={tall} />
      ))}
    </>
  );
}

function SpoutDrop({ i, v, tall }: { i: number; v: V; tall: number }) {
  const size = Math.max(2, tall * 0.14);
  const style = useAnimatedStyle(() => {
    const f = v.value;
    const p = f.spout;
    if (p <= 0.15 || p >= 1) return HIDDEN;
    const at = head(f, tall);
    const top = at.y - tall * 1.5 * Math.sin(p * Math.PI);
    return {
      opacity: 0.95,
      transform: [
        { translateX: at.x + i * tall * 0.28 * p - size / 2 },
        { translateY: top + Math.abs(i) * tall * 0.3 * p * p - size / 2 },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: SPRAY },
        style,
      ]}
    />
  );
}

/** Steam off the doused fire, puff after puff. */
export function Steam({ v, x, y, tall }: { v: V; x: number; y: number; tall: number }) {
  return (
    <>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <SteamPuff key={i} i={i} v={v} x={x} y={y} tall={tall} />
      ))}
    </>
  );
}

function SteamPuff({ i, v, x, y, tall }: { i: number; v: V; x: number; y: number; tall: number }) {
  const size = tall * 0.8;
  const style = useAnimatedStyle(() => {
    const q = clamp(v.value.steam * 1.7 - i * 0.1);
    if (q <= 0 || q >= 1) return HIDDEN;
    return {
      opacity: Math.sin(q * Math.PI) * 0.8,
      transform: [
        { translateX: Math.sin(q * 5 + i) * tall * 0.4 },
        { translateY: -q * tall * 3 },
        { scale: 0.4 + q * 1.3 },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        {
          left: x - size / 2,
          top: y - size,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: STEAM,
        },
        style,
      ]}
    />
  );
}

/** Drips falling off them: one made of water always, anyone out of the lake. */
export function Drips({
  v,
  ms,
  tall,
  w,
  always,
}: {
  v: V;
  ms: Ms;
  tall: number;
  w: number;
  always: boolean;
}) {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <Drip key={i} i={i} v={v} ms={ms} tall={tall} w={w} always={always} />
      ))}
    </>
  );
}

function Drip({
  i,
  v,
  ms,
  tall,
  w,
  always,
}: {
  i: number;
  v: V;
  ms: Ms;
  tall: number;
  w: number;
  always: boolean;
}) {
  const size = Math.max(2, tall * 0.09);
  const style = useAnimatedStyle(() => {
    const f = v.value;
    const on = (always ? 1 : f.drip) * f.alien;
    if (on <= 0) return HIDDEN;
    const p = (ms.value / 700 + i / 3) % 1;
    return {
      opacity: on * (1 - p) * 0.9,
      transform: [
        { translateX: f.ax + (i - 1) * w * 0.25 - size / 2 },
        { translateY: f.ay - tall * 0.15 * f.size + p * tall * 0.45 },
        { scaleY: 1.3 },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: SPRAY },
        style,
      ]}
    />
  );
}

/** Bubbles rising inside one made of water (drawn in their figure, in its units times `u`). */
export function Bubbles({ ms, u }: { ms: Ms; u: number }) {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <Bubble key={i} i={i} ms={ms} u={u} />
      ))}
    </>
  );
}

function Bubble({ i, ms, u }: { i: number; ms: Ms; u: number }) {
  const size = (0.9 + (i % 2) * 0.5) * u;
  const style = useAnimatedStyle(() => {
    const p = (ms.value / 1400 + i / 3) % 1;
    return {
      opacity: Math.sin(p * Math.PI) * 0.75,
      transform: [
        { translateX: (5 + i * 3.4 + Math.sin(p * 9 + i) * 0.8) * u },
        { translateY: (22 - p * 9) * u },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.abs,
        {
          width: size,
          height: size,
          borderRadius: size,
          borderWidth: Math.max(0.6, 0.3 * u),
          borderColor: '#fff',
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0, top: 0 },
  dark: { backgroundColor: '#000' },
  figure: { transformOrigin: '50% 100%' },
  fromTop: { transformOrigin: '50% 0%' },
  fromLeft: { transformOrigin: '0% 50%' },
});
