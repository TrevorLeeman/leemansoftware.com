// Back up to the balloon: a tap on the tent and a skydiver ducks out of it and walks round the
// lake's end and along the hills to under the balloon (TentWalker, drawn on the land with the
// others who are down), waving up at it; the balloonist leans out over the rim and drops a rope
// (Balloonist, Rope), they climb it hand over hand and over the rim into the basket (RopeClimber,
// drawn with the balloon), and once the last one's in, the rope's hauled back up. The timeline is
// ./rope.ts, worked out at the tap; here it's read back a frame at a time on the UI thread.
//
// Decoration, like the rest of the scene: only the tent takes a touch.
import { useRef, useState, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import * as g from './geometry';
import { FIRESIDE, WALK_STRIDE, type Place, type Walk } from './party';
import { Figure, walking, type LandPlacing, type Limbs } from './Partier';
import {
  DROP,
  HAUL,
  MOST,
  OUT,
  OVER,
  PULL,
  anchorAt,
  anchorAtRest,
  climbSeconds,
  climbed,
  onto,
  ropeFoot,
  toRope,
  type BalloonBox,
  type Session,
} from './rope';
import { SUITS } from './Parachuter';
import { TapTarget } from './Toys';

/** One out of the tent and on their way up, timed in seconds from the tap. */
export interface RopeClimber {
  id: number;
  suit: string;
  walk: Walk;
  /** Where the rope comes down, in the land's units and in the band's points. */
  foot: Place;
  footBand: Place;
  /** How tall they are at the rope's foot, and once they're up by the basket, in points. */
  low: number;
  high: number;
  /** At the rope's foot, the rope down for them, setting off up it, hands on the rim, in. */
  arrives: number;
  reaches: number;
  climbs: number;
  top: number;
  aboard: number;
  /** How many pulls, hand over hand, it takes them. */
  pulls: number;
}

export interface Rope {
  climbers: RopeClimber[];
  /** How much of the rope's let down (0 to 1), whether it's being hauled up hand over hand, and
   * how far the balloonist's leaning out over the rim. */
  drop: SharedValue<number>;
  hauling: SharedValue<number>;
  lean: SharedValue<number>;
  /** Where the rope comes down, in the band's points. */
  foot: SharedValue<Place>;
  /** From a call that has the balloonist lean out till they're back in with the rope hauled up:
   * the rope and the balloonist are drawn only then, so the rest of the time the scene's clock
   * moves nothing for them. */
  out: boolean;
  /** Someone out of the tent, for the balloon laid out as `box` over the land as `land` places
   * it; false when there's no room for more. */
  call: (box: BalloonBox, land: LandPlacing) => boolean;
  /** How many have climbed in, for the basket to tip as each does. */
  aboard: SharedValue<number>;
}

interface Live extends Session {
  foot: Place;
  footBand: Place;
  haul: ReturnType<typeof setTimeout> | null;
}

/** A figure's height once they're up by the basket, in the balloon's drawing units: the height
 * of those waiting their turn in it. */
const ABOARD_TALL = 15;

export function useRope(): Rope {
  const [climbers, setClimbers] = useState<RopeClimber[]>([]);
  const [out, setOut] = useState(false);
  const count = useRef(0);
  const ids = useRef(0);
  const drop = useSharedValue(0);
  const hauling = useSharedValue(0);
  const lean = useSharedValue(0);
  const foot = useSharedValue<Place>({ x: 0, y: 0 });
  const live = useRef<Live | null>(null);
  const aboard = useSharedValue(0);
  // Left to run out when the scene goes, as ./Partier.tsx's are: what they set goes with it.
  const at = (seconds: number, then: () => void) =>
    setTimeout(then, Math.max(0, seconds * 1000 - performance.now()));

  /** Hauled up at the session's end, unless someone's come along to climb it by then. */
  const haulLater = (s: Live) => {
    if (s.haul) clearTimeout(s.haul);
    s.haul = at(s.hauls, () => {
      s.haul = null;
      hauling.set(1);
      drop.set(withTiming(0, { duration: HAUL * 1000, easing: Easing.linear }));
      at(s.hauls + HAUL, () => {
        if (live.current !== s) return;
        live.current = null;
        hauling.set(0);
        lean.set(withTiming(0, { duration: 350 }));
        // Once they're back in, unless someone's called for the rope again meanwhile.
        setTimeout(() => {
          if (!live.current) setOut(false);
        }, 500);
      });
    });
  };

  const call = (box: BalloonBox, land: LandPlacing) => {
    if (count.current >= MOST) return false;
    const now = performance.now() / 1000;
    const { left, top, k } = land;
    const tied = anchorAtRest(box);
    // The rope comes down where it's already down; otherwise below the balloon as it is now.
    const was = live.current;
    const there = was ? was.foot : ropeFoot((tied.x - left) / k);
    const thereBand = was ? was.footBand : { x: left + there.x * k, y: top + there.y * k };
    const high = ABOARD_TALL * box.k;
    const walk = toRope(there, high / k);
    const low = walk.track[walk.track.length - WALK_STRIDE + 2] * k;
    const span = thereBand.y - tied.y;
    if (span < low) return false;
    const arrives = OUT + walk.seconds;
    const climb = climbSeconds(span, (low + high) / 2);
    const { session, turn, fresh } = onto(was, now, now + arrives, climb);
    const s: Live =
      fresh || !was
        ? { ...session, foot: there, footBand: thereBand, haul: null }
        : Object.assign(was, session);
    if (fresh) {
      live.current = s;
      setOut(true);
      at(s.leans, () =>
        lean.set(withTiming(1, { duration: 400, easing: Easing.out(Easing.quad) })),
      );
      at(s.drops, () => {
        foot.set(s.footBand);
        hauling.set(0);
        drop.set(withTiming(1, { duration: DROP * 1000, easing: Easing.in(Easing.quad) }));
      });
    }
    haulLater(s);

    const id = ++ids.current;
    const climber: RopeClimber = {
      id,
      suit: SUITS[Math.floor(Math.random() * SUITS.length)],
      walk,
      foot: there,
      footBand: thereBand,
      low,
      high,
      arrives,
      reaches: turn.reaches - now,
      climbs: turn.climbs - now,
      top: turn.top - now,
      aboard: turn.aboard - now,
      pulls: Math.max(3, Math.round(span / (PULL * ((low + high) / 2)))),
    };
    count.current += 1;
    setClimbers((all) => [...all, climber]);
    at(turn.top + OVER * 0.6, () => aboard.set(aboard.get() + 1));
    at(turn.aboard + 0.1, () => {
      count.current -= 1;
      setClimbers((all) => all.filter((c) => c.id !== id));
    });
    return true;
  };

  return { climbers, drop, hauling, lean, foot, out, call, aboard };
}

const smooth = (t: number) => {
  'worklet';
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Where a tap on the tent lands, in the land's units. */
const TENT: [number, number, number, number] = [
  g.tent.x - g.tent.w / 2,
  g.tent.y - g.tent.h,
  g.tent.w,
  g.tent.h,
];

export function TentToy({ k, onPress }: { k: number; onPress: () => void }) {
  const [x, y, w, h] = TENT;
  return (
    <View style={[styles.abs, { left: x * k, top: y * k, width: w * k, height: h * k }]}>
      <TapTarget testID="scenery-tent" onPress={onPress} />
    </View>
  );
}

interface Pose extends Limbs {
  x: number;
  y: number;
  height: number;
  shows: number;
  lift: number;
  sway: number;
}

/**
 * Out of the tent's door and along to the rope's foot, waving up at the balloon, then reaching up
 * for the rope as it comes down; drawn on the land, in its units, as the skydivers by the fire
 * are. The climb itself is RopeClimber's, with the balloon.
 */
export function TentWalker({
  k,
  climber,
  palette,
}: {
  k: number;
  climber: RopeClimber;
  palette: g.Palette;
}) {
  const ms = useSharedValue(0);
  const { walk, climbs, reaches, foot } = climber;
  useEffect(() => {
    ms.set(withTiming(climbs * 1000, { duration: climbs * 1000, easing: Easing.linear }));
  }, [ms, climbs]);
  const door = { x: walk.track[0], y: walk.track[1], height: walk.track[2] };
  const pose = useDerivedValue<Pose>(() => {
    const t = ms.value / 1000;
    if (t < OUT) {
      // Ducking out through the door.
      const out = smooth(t / OUT);
      return {
        ...door,
        height: door.height * (0.75 + 0.25 * out),
        shows: out,
        lift: 0,
        sway: -12 * (1 - out),
        armL: 6,
        armR: -6,
        legL: 0,
        legR: 0,
      };
    }
    if (t < OUT + walk.seconds) {
      const w = walking(walk.track, walk.pace, t - OUT, 0);
      return { ...w, shows: 1, sway: 0 };
    }
    const end = walk.track.length - WALK_STRIDE;
    const there = { x: foot.x, y: foot.y, height: walk.track[end + 2], lift: 0, sway: 0 };
    if (t >= climbs) return { ...there, shows: 0, armL: 0, armR: 0, legL: 0, legR: 0 };
    // Waving up at the balloon, then both hands up for the rope as it comes.
    const reach = smooth((t - (reaches - 0.4)) / 0.4);
    const wave = 125 + 30 * Math.sin(t * 11);
    return {
      ...there,
      shows: 1,
      armL: 6 + (165 - 6) * reach,
      armR: -(wave + (165 - wave) * reach),
      legL: 0,
      legR: 0,
    };
  });

  const tall = FIRESIDE * k;
  const u = tall / 20;
  const wide = 12 * u;
  const body = useAnimatedStyle(() => {
    const p = pose.value;
    return {
      opacity: p.shows,
      transform: [
        { translateX: p.x * k - wide / 2 },
        { translateY: p.y * k - tall - p.lift * p.height * k },
        { rotate: `${p.sway}deg` },
        { scale: p.height / FIRESIDE },
      ],
    };
  });
  return <Figure pose={pose} u={u} suit={climber.suit} palette={palette} style={body} />;
}

/** The balloon's float, for whatever hangs off its basket. */
export interface Float {
  clock: SharedValue<number>;
  rock: SharedValue<number>;
  lighter: SharedValue<number>;
  box: BalloonBox;
}

/** How long the rope's view is drawn, scaled down to its length. */
const ROPE_DRAWN = 1000;
/** How many pulls, hand over hand, hauling it up takes. */
const HAULS = 7;

/** How much of the rope's out, hauled up in pulls, hand over hand, or let fall in one go. */
function letOut(drop: number, hauling: number) {
  'worklet';
  if (hauling < 0.5) return drop;
  const x = drop * HAULS;
  const i = Math.floor(x);
  const f = x - i;
  return (i + f * f * (3 - 2 * f)) / HAULS;
}

/** Not drawn: sending nothing, as the same object each frame. */
const HIDDEN = { opacity: 0 };

/** The rope, from the basket's rim to where it's let down to. Drawn under the balloon. */
export function RopeLine(props: { rope: Rope; float: Float; color: string }) {
  return props.rope.out ? <RopeDown {...props} /> : null;
}

function RopeDown({ rope, float, color }: { rope: Rope; float: Float; color: string }) {
  const { clock, rock, lighter, box } = float;
  const thick = Math.max(1, 1.1 * box.k);
  const { drop, hauling, foot } = rope;
  const style = useAnimatedStyle(() => {
    const out = letOut(drop.value, hauling.value);
    if (out <= 0.002) return HIDDEN;
    const a = anchorAt(clock.value, rock.value, lighter.value, box);
    const f = foot.value;
    const dx = (f.x - a.x) * out;
    const dy = (f.y - a.y) * out;
    return {
      opacity: 1,
      transform: [
        { translateX: a.x - thick / 2 },
        { translateY: a.y },
        { rotate: `${Math.atan2(-dx, dy)}rad` },
        { scaleY: Math.hypot(dx, dy) / ROPE_DRAWN },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        styles.fromTop,
        { width: thick, height: ROPE_DRAWN, borderRadius: thick / 2, backgroundColor: color },
        style,
      ]}
    />
  );
}

/** Up the rope hand over hand, and over the rim into the basket. Drawn under the balloon, so the
 * basket hides them as they climb in. */
export function RopeClimberFigure({
  climber,
  float,
  palette,
}: {
  climber: RopeClimber;
  float: Float;
  palette: g.Palette;
}) {
  const { clock, rock, lighter, box } = float;
  const { climbs, top, aboard, footBand, low, high, pulls } = climber;
  const ms = useSharedValue(0);
  useEffect(() => {
    ms.set(withTiming(aboard * 1000, { duration: aboard * 1000, easing: Easing.linear }));
  }, [ms, aboard]);
  // Till they set off up the rope (TentWalker has them till then): one pose, the same object
  // each frame, so nothing that follows it runs.
  const waiting: Pose = {
    x: footBand.x,
    y: footBand.y,
    height: low,
    shows: 0,
    lift: 0,
    sway: 0,
    armL: 0,
    armR: 0,
    legL: 0,
    legR: 0,
  };
  const pose = useDerivedValue<Pose>(() => {
    const t = ms.value / 1000;
    if (t < climbs) return waiting;
    const a = anchorAt(clock.value, rock.value, lighter.value, box);
    // Hands on the rim: their feet this far below it.
    const hang = { x: a.x, y: a.y + 0.8 * high };
    if (t < top) {
      const u = (t - climbs) / (top - climbs);
      const q = climbed(u, pulls);
      // A pull with each arm in turn: one reaching up, the other pulling down, the knees coming
      // up to grip as they're lifted.
      const c = u * pulls * Math.PI;
      const s = Math.sin(c);
      return {
        x: footBand.x + (hang.x - footBand.x) * q,
        y: footBand.y + (hang.y - footBand.y) * q,
        height: low + (high - low) * q,
        shows: 1,
        lift: 0,
        sway: 4 * Math.sin(c / 2),
        armL: 152 + 24 * s,
        armR: -(152 - 24 * s),
        legL: 8 + 22 * Math.max(0, s),
        legR: -(8 + 22 * Math.max(0, -s)),
      };
    }
    // Up onto the rim, a lean in over it, and down into the basket behind its side.
    const v = (t - top) / OVER;
    const up = smooth(v / 0.5);
    const into = smooth((v - 0.4) / 0.6);
    return {
      x: hang.x - 5 * box.k * into,
      y: hang.y + (a.y - hang.y) * up + 14 * box.k * into,
      height: high,
      shows: 1 - smooth((v - 0.8) / 0.2),
      lift: 0,
      sway: -40 * up,
      armL: 152 - 100 * up,
      armR: -(152 - 100 * up),
      legL: 40 * up,
      legR: -10,
    };
  });

  const tall = Math.max(low, high);
  const u = tall / 20;
  const wide = 12 * u;
  const body = useAnimatedStyle(() => {
    const p = pose.value;
    return {
      opacity: p.shows,
      transform: [
        { translateX: p.x - wide / 2 },
        { translateY: p.y - tall },
        { rotate: `${p.sway}deg` },
        { scale: p.height / tall },
      ],
    };
  });
  return <Figure pose={pose} u={u} suit={climber.suit} palette={palette} style={body} />;
}

/**
 * The balloonist, up over the rim by the rope as it's let down and hauled up, leaning out to watch
 * whoever's climbing, and pulling the rope up hand over hand. In the balloon's drawing, `k` points
 * to its unit, so it floats and rocks with it.
 */
export function Balloonist(props: { rope: Rope; k: number; palette: g.Palette }) {
  return props.rope.out ? <Leaning {...props} /> : null;
}

function Leaning({ rope, k, palette }: { rope: Rope; k: number; palette: g.Palette }) {
  const { lean, drop, hauling } = rope;
  // A tug with each pull as the rope comes up.
  const tug = useDerivedValue(() =>
    hauling.value < 0.5 ? 0 : Math.abs(Math.sin(drop.value * HAULS * Math.PI)),
  );
  const leaning = useAnimatedStyle(() => ({
    opacity: Math.min(1, lean.value * 2),
    transform: [
      { translateY: (1 - lean.value) * 2.5 * k + tug.value * 0.8 * k },
      { rotate: `${lean.value * 20 - tug.value * 12}deg` },
    ],
  }));
  const arm = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-(40 + 70 * tug.value)}deg` }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.abs, styles.fromBottom, { left: 44 * k, top: 94 * k, width: 4 * k }, leaning]}
    >
      <Animated.View
        style={[
          styles.abs,
          styles.fromTop,
          {
            left: 3 * k,
            top: 3.6 * k,
            width: 0.9 * k,
            height: 3.2 * k,
            borderRadius: 0.45 * k,
            backgroundColor: palette.silhouette,
          },
          arm,
        ]}
      />
      <View
        style={{
          marginLeft: 0.4 * k,
          width: 3.2 * k,
          height: 3.2 * k,
          borderRadius: 1.6 * k,
          backgroundColor: palette.silhouette,
        }}
      />
      <View
        style={{
          width: 4 * k,
          height: 1.9 * k,
          borderTopLeftRadius: 1.4 * k,
          borderTopRightRadius: 1.4 * k,
          backgroundColor: '#2dd4bf',
        }}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0, top: 0 },
  fromTop: { transformOrigin: '50% 0%' },
  fromBottom: { transformOrigin: '50% 100%' },
});
