// A skydiver once they're down (./Parachuter.tsx hands them over where they landed): they lower
// their arms from the risers and walk off the hills to the campfire, running if it's a long way
// round the lake, and dance there to the beat with the others, music rising off them; after a
// while they turn in, into the tent. Where they walk is ./party.ts, worked out at the tap; the
// limbs move here, on the UI thread.
//
// Drawn in the land's units, inside the land's view (./Scenery.tsx), under the fire and the
// friends sitting round it, who are nearer. Decoration: nothing here takes a touch.
import { memo, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Ellipse, Path } from 'react-native-svg';

import type * as g from './geometry';
import { JUMPSUIT, type Jumper } from './Parachuter';

import { BODY_M, LEGS_M, at } from './parachute';
import { BOAT_SIZE, boatScale } from './moves';
import {
  ASHORE,
  ASHORE_HEIGHT,
  FIRESIDE,
  SPOTS,
  WALK_STRIDE,
  evening,
  hitched,
  spotAt,
  step,
  type Evening,
  type Place,
} from './party';
import type { BoatSpot } from './Toys';

/** The figure's drawing, as ./Parachuter.tsx's: 12 by 20, the shoulders 5 down. */
const FIG = { w: 12, h: 20 };
/** One beat of the music, in ms. */
const BEAT = 520;
/** Arms up on the risers, as they hung under the canopy, in degrees from hanging down. */
const RISERS = 158;
/** How long a note takes to rise, and how often one does, in seconds. */
const NOTE = { rises: 1.6, every: 2.3 };

/** Degrees from hanging straight down, positive turning the limb out to the figure's left. */
export interface Limbs {
  armL: number;
  armR: number;
  legL: number;
  legR: number;
}

interface Pose extends Limbs {
  /** Where the feet are, in the land's units, and how tall. */
  x: number;
  y: number;
  height: number;
  shows: number;
  /** Up off the ground (a stride's spring, or a swimmer low in the water), as a share of the
   * height. */
  lift: number;
  /** Down into the knees on the beat, feet still on the ground, as a share of the height. */
  dip: number;
  sway: number;
  /** A note rising, 0 to 1, or -1 for none, and which side of them it drifts to. */
  note: number;
  noteSide: number;
  /** How far into swimming (0 to 1), and which way they're headed (1 right, -1 left). */
  swim: number;
  dir: number;
}

const smooth = (t: number) => {
  'worklet';
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

const mixed = (a: number, b: number, t: number) => {
  'worklet';
  return a + (b - a) * t;
};

/**
 * Out of sight: returned as this one object, so a hidden part sends nothing (Reanimated compares a
 * style with the last prop by prop, and a new `transform` list always differs).
 */
const HIDDEN = { opacity: 0 };

/** From the hip to the foot, in the figure's drawing. */
const LEG = 7.6;

/**
 * How far to lower the figure, as a share of its height, so the lower of its two straight legs
 * still reaches the ground: a leg swung out from the hip lifts its foot.
 */
function planted(legL: number, legR: number) {
  'worklet';
  const least = (Math.min(Math.abs(legL), Math.abs(legR)) * Math.PI) / 180;
  return ((1 - Math.cos(least)) * LEG) / FIG.h;
}

/** Walking (or running) along a walk, or swimming its swum legs: flat in the water, head first,
 * arms windmilling and feet kicking. */
export function walking(track: number[], pace: number, seconds: number, from: number) {
  'worklet';
  const s = step(track, seconds);
  const ahead = step(track, seconds + 0.2);
  const dir = ahead.x >= s.x ? 1 : -1;
  const swing = Math.sin(s.stride);
  const reach = 22 + 14 * Math.min(1, Math.max(0, pace - 1));
  // Lowering the arms from the risers as they set off.
  const up = from > 0 ? 1 - smooth(seconds / from) : 0;
  const walkL = 6 - 0.8 * reach * swing;
  const walkR = -6 + 0.8 * reach * swing;
  const armL = walkL + (RISERS - walkL) * up;
  const armR = walkR + (-RISERS - walkR) * up;
  // The crawl: each arm round in turn.
  const stroke = (s.stride * 180) / Math.PI;
  const kick = 18 * Math.sin(s.stride * 2);
  // A stroll keeps a foot on the ground; a run springs off it between strides.
  const spring = 0.025 * Math.abs(Math.cos(s.stride)) * Math.min(1, Math.max(0, pace - 1));
  return {
    x: s.x,
    y: s.y,
    height: s.height,
    lift: mixed(spring - planted(reach * swing, -reach * swing), -0.1, s.swim),
    dip: 0,
    sway: dir * 90 * s.swim,
    armL: mixed(armL, stroke, s.swim),
    armR: mixed(armR, stroke + 180, s.swim),
    legL: mixed(reach * swing, kick, s.swim),
    legR: mixed(-reach * swing, -kick, s.swim),
    swim: s.swim,
    dir,
  };
}

/**
 * The dances, one per spot in turn: arms up waving, pumping one then the other, and a twist. Each
 * is done standing, feet on the ground: one foot steps out at a time while the other stays, the
 * body sways from the feet, and the beat goes down into the knees rather than up off the grass.
 */
function dancing(style: number, beat: number) {
  'worklet';
  const b = Math.sin(beat);
  if (style === 0) {
    return {
      lift: 0,
      dip: 0.035 * (1 - Math.abs(b)),
      sway: 5 * Math.sin(beat / 2),
      armL: 145 + 25 * b,
      armR: -145 + 25 * b,
      legL: 10 * Math.max(0, b),
      legR: 10 * Math.min(0, b),
    };
  }
  if (style === 1) {
    return {
      lift: 0,
      dip: 0.035 * Math.abs(b),
      sway: 4 * b,
      armL: 30 + 130 * Math.max(0, b),
      armR: -30 - 130 * Math.max(0, -b),
      legL: 6 * Math.max(0, -b),
      legR: 6 * Math.min(0, b),
    };
  }
  const twist = Math.sin(beat / 2);
  return {
    lift: 0,
    dip: 0.03 * Math.abs(b),
    sway: 9 * twist,
    armL: 70 + 25 * b,
    armR: -70 + 25 * b,
    // Knees turning with the hips, the feet where they were.
    legL: 4 * twist,
    legR: 4 * twist,
  };
}

type PartierProps = {
  k: number;
  clock: SharedValue<number>;
  evening: Evening;
  palette: g.Palette;
  /** Their jumpsuit's colour, as they wore it coming down. */
  suit?: string;
  /**
   * For a swimmer, drawn twice, once under the boat and once over it (./Toys.tsx Boat): where the
   * boat is, and which of the two this is. Each shows only while they're on its side of the boat,
   * so a swimmer further out than its waterline goes behind its hull and sail, and one nearer
   * passes in front.
   */
  boat?: SharedValue<BoatSpot>;
  layer?: 'under' | 'over';
};

/** How long before they set off a figure is mounted, in seconds. */
const LEAD = 1;

/**
 * Memoized: the scene renders again at every tap and landing, and a figure whose props haven't
 * changed is left alone. Mounted only a moment before they set off: a skydiver's evening starts
 * at the tap, many seconds before they're down, and till then there's nothing to draw.
 */
export const Partier = memo(function Partier(props: PartierProps) {
  // When the evening started (performance.now()), which its clock runs from.
  const [born] = useState(() => performance.now());
  const [due, setDue] = useState(props.evening.sets <= LEAD);
  const { sets } = props.evening;
  useEffect(() => {
    if (due) return;
    const timer = setTimeout(
      () => setDue(true),
      Math.max(0, (sets - LEAD) * 1000 - (performance.now() - born)),
    );
    return () => clearTimeout(timer);
  }, [due, sets, born]);
  return due ? <Dancer {...props} born={born} /> : null;
});

function Dancer({
  k,
  clock,
  evening,
  palette,
  suit = JUMPSUIT,
  boat,
  layer,
  born,
}: PartierProps & { born: number }) {
  const ms = useSharedValue(0);
  useEffect(() => {
    // On the evening's clock from whenever it's mounted.
    const now = Math.min(performance.now() - born, evening.gone * 1000);
    ms.set(now);
    ms.set(
      withTiming(evening.gone * 1000, {
        duration: evening.gone * 1000 - now,
        easing: Easing.linear,
      }),
    );
  }, [ms, evening.gone, born]);
  const style = evening.spot % 3;
  // Till they set off, still coming down (./Parachuter.tsx): one pose, the same object each
  // frame, so nothing that follows it runs; and the same each render, or the pose would start over
  // every time the scene renders.
  const spot = evening.spot;
  const waiting = useMemo<Pose>(
    () => ({
      ...spotAt(spot),
      height: 0,
      shows: 0,
      lift: 0,
      dip: 0,
      sway: 0,
      armL: 0,
      armR: 0,
      legL: 0,
      legR: 0,
      note: -1,
      noteSide: 1,
      swim: 0,
      dir: 1,
    }),
    [spot],
  );

  const pose = useDerivedValue<Pose>(() => {
    const t = ms.value / 1000;
    const e = evening;
    if (t < e.sets) return waiting;
    if (t < e.arrives) {
      return {
        ...walking(e.in.track, e.in.pace, t - e.sets, 0.6),
        shows: 1,
        note: -1,
        noteSide: 1,
      };
    }
    if (t < e.leaves) {
      const at = e.in.track.length - WALK_STRIDE;
      const dancer = dancing(style, (clock.value / BEAT) * Math.PI);
      dancer.lift -= planted(dancer.legL, dancer.legR);
      const since = t - e.arrives;
      const beats = (since + evening.spot * 0.53) / NOTE.every;
      const p = ((beats % 1) * NOTE.every) / NOTE.rises;
      return {
        x: e.in.track[at],
        y: e.in.track[at + 1],
        height: e.in.track[at + 2],
        shows: 1,
        ...dancer,
        note: since > 0.6 && p < 1 ? p : -1,
        noteSide: Math.floor(beats) % 2 ? 1 : -1,
        swim: 0,
        dir: 1,
      };
    }
    const out = walking(e.out.track, e.out.pace, t - e.leaves, 0);
    if (e.beamed) {
      const b = e.beamed;
      if (t < b.up) {
        // There: a wave at the alien, waiting for the beam.
        if (t - e.leaves < e.out.seconds) return { ...out, shows: 1, note: -1, noteSide: 1 };
        return {
          ...out,
          lift: 0,
          legL: 0,
          legR: 0,
          armL: 6,
          armR: -(110 + 30 * Math.sin(t * 10)),
          shows: 1,
          note: -1,
          noteSide: 1,
        };
      }
      // Up the beam, arms up, legs kicking, into the saucer.
      const p = Math.min(1, (t - b.up) / Math.max(0.1, e.gone - b.up));
      const up = smooth(p);
      const kick = 14 * Math.sin(t * 14);
      return {
        ...out,
        y: out.y + (b.top - out.y) * up,
        height: out.height * (1 - 0.3 * up),
        lift: 0,
        sway: 8 * Math.sin(t * 9) * p,
        armL: 150,
        armR: -150,
        legL: kick,
        legR: -kick,
        shows: 1 - smooth((p - 0.75) / 0.25),
        note: -1,
        noteSide: 1,
      };
    }
    // Ducking in through the door.
    const ducking = smooth((t - (e.gone - 0.5)) / 0.5);
    return {
      ...out,
      height: out.height * (1 - 0.25 * ducking),
      shows: 1 - ducking,
      note: -1,
      noteSide: 1,
    };
  });

  // Which side of the boat they're drawn on, if it matters: 1 to show on this layer, 0 not.
  const here = (p: Pose) => {
    'worklet';
    if (!boat || !layer) return 1;
    const behind = p.swim > 0.5 && p.y < boat.value.y;
    return behind === (layer === 'under') ? 1 : 0;
  };

  // Drawn at a person's height by the fire, and scaled to theirs.
  const tall = FIRESIDE * k;
  const u = tall / FIG.h;
  const wide = FIG.w * u;
  const noteW = tall * 0.6;
  const noteH = tall * 0.8;

  const body = useAnimatedStyle(() => {
    const p = pose.value;
    const shows = p.shows * here(p);
    if (shows === 0) return HIDDEN;
    return {
      opacity: shows,
      transform: [
        { translateX: p.x * k - wide / 2 },
        { translateY: p.y * k - tall - p.lift * p.height * k },
        { rotate: `${p.sway}deg` },
        { scaleX: p.height / FIRESIDE },
        { scaleY: (p.height / FIRESIDE) * (1 - p.dip) },
      ],
    };
  });
  // Rings spreading on the water round a swimmer.
  const wake = useAnimatedStyle(() => {
    const p = pose.value;
    if (p.swim < 0.5) return HIDDEN;
    const r = ((ms.value / 1000) % 0.7) / 0.7;
    const h = p.height * k;
    return {
      opacity: (1 - r) * 0.8 * p.swim * here(p),
      transform: [
        { translateX: p.x * k + p.dir * 0.45 * h - tall / 2 },
        { translateY: p.y * k - tall / 2 },
        { scaleX: ((0.5 + 0.8 * r) * h) / tall },
        { scaleY: ((0.5 + 0.8 * r) * h * 0.3) / tall },
      ],
    };
  });
  const note = useAnimatedStyle(() => {
    const p = pose.value;
    if (p.note < 0) return HIDDEN;
    const h = p.height * k;
    // Its foot, rising from beside their head and drifting out to one side.
    const x = p.x * k + p.noteSide * (0.25 + 0.3 * p.note) * h;
    const y = p.y * k - h * (1.05 + 0.65 * p.note);
    return {
      opacity: Math.sin(Math.PI * p.note) * 0.9 * here(p),
      transform: [
        { translateX: x - noteW / 2 },
        { translateY: y - noteH },
        { rotate: `${p.noteSide * 10 * p.note}deg` },
        { scale: (0.4 * p.height) / FIRESIDE },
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
            width: tall,
            height: tall,
            borderRadius: tall / 2,
            borderWidth: Math.max(1, tall * 0.06),
            borderColor: palette.shine,
          },
          wake,
        ]}
      />
      <Figure pose={pose} u={u} suit={suit} palette={palette} style={body} />
      <Animated.View
        pointerEvents="none"
        style={[styles.abs, styles.note, { width: noteW, height: noteH }, note]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 12 16">
          <Path
            d="M7.2 13 L7.2 1.5 C8.5 3.5 11.5 4.5 10.8 8.5"
            stroke={palette.bird}
            strokeWidth={1.4}
            strokeLinecap="round"
            fill="none"
          />
          <Ellipse
            cx="4.8"
            cy="13"
            rx="2.9"
            ry="2.1"
            fill={palette.bird}
            transform="rotate(-20 4.8 13)"
          />
        </Svg>
      </Animated.View>
    </>
  );
}

/** The most skydivers out at once, each holding a spot by the fire till they turn in; a tap past
 * it sends no one. */
const DIVERS_MOST = 10;

/** A skydiver from the tap on: in the air (./Parachuter.tsx) until `flying` is over, then here. */
export interface Diver {
  jumper: Jumper;
  /** What they do once down; none while they ride in the boat. */
  evening: Evening | null;
  /** Keys their walk, so one that starts afresh (off the boat) is a new figure. */
  key: string;
  spot: number;
  flying: boolean;
  /** Caught by the boat, this many seconds after the tap, and riding in it to the dock. */
  caught?: number;
  riding?: boolean;
  /** When they were caught (performance.now()), which seats them in the boat in turn. */
  boarded?: number;
  /** Cut away from their canopy this many seconds after the tap. */
  cut?: number;
  /** Off with an alien (./Alien.tsx). */
  hitched?: boolean;
}

/**
 * The skydivers in the order they're drawn: those whose spot by the fire is further back first, so
 * the nearer ones stand in front of them.
 */
export function byDepth(divers: readonly Diver[]): Diver[] {
  return [...divers].sort(
    (a, b) => SPOTS[b.spot % SPOTS.length][1] - SPOTS[a.spot % SPOTS.length][1],
  );
}

/** The jumpsuits of those riding in the boat, in the order it caught them (so who's caught
 * first sits in the first seat, ./Toys.tsx Boat). */
export function aboardOf(divers: readonly Diver[]): string[] {
  return divers
    .filter((d) => d.riding)
    .sort((a, b) => (a.boarded ?? 0) - (b.boarded ?? 0))
    .map((d) => d.jumper.look.suit);
}

/** The land's placing in the band: its left and top, in points, and points to its unit. */
export interface LandPlacing {
  left: number;
  top: number;
  k: number;
  /** How far right of where it's drawn the dock stands, in the land's units (./framing.ts). */
  dock: number;
}

/**
 * The skydivers the balloon has sent down, each with a spot by the fire for the evening. `join`
 * takes a new one, or refuses when ten are out or every spot is taken; `cheer` runs as each
 * reaches the fire. While `catching` (the boat can be played with), anyone coming down onto the
 * boat (where it is, `boat`) lands in it instead, and rides to the dock, where `ashore` lands
 * them.
 */
export function useParty({
  cheer,
  catching,
  boat,
  land,
}: {
  cheer: () => void;
  catching: boolean;
  boat: { current: BoatSpot };
  land: { current: LandPlacing };
}) {
  const [divers, setDivers] = useState<Diver[]>([]);
  const taken = useRef(new Set<number>());
  // Each skydiver's timers: their spot freed, their cheer, their leaving. They're left to run
  // out rather than cleared when the scene goes: cleared, a refresh in development (which keeps
  // the state but reruns the effects) left every spot taken for good, and once it's gone, the
  // state they'd set goes with it.
  const timers = useRef(new Map<number, Set<ReturnType<typeof setTimeout>>>());
  // When each skydiver's jump started (near enough), and the latest list of them, for what runs
  // outside a render: the watch for the boat, and cutting away.
  const born = useRef(new Map<number, number>());
  // When each one's evening started (performance.now()), which its figure's clock runs from.
  const clocks = useRef(new Map<number, number>());
  const watched = useRef<Diver[]>([]);
  const later = (id: number, seconds: number, then: () => void) => {
    const own = timers.current.get(id) ?? new Set();
    timers.current.set(id, own);
    const timer = setTimeout(() => {
      own.delete(timer);
      then();
    }, seconds * 1000);
    own.add(timer);
  };
  const forget = (id: number) => {
    timers.current.get(id)?.forEach(clearTimeout);
    timers.current.delete(id);
  };
  const update = (id: number, change: (d: Diver) => Diver) =>
    setDivers((was) => was.map((d) => (d.jumper.id === id ? change(d) : d)));

  /** From now on: cheering as they reach the fire, freeing their spot as they leave, gone. */
  const plan = (id: number, spot: number, e: Evening) => {
    clocks.current.set(id, performance.now());
    later(id, e.arrives, cheer);
    // Their spot is free once they head for the tent, so the balloon can send someone else.
    later(id, e.leaves, () => taken.current.delete(spot));
    later(id, e.gone + 0.1, () => {
      forget(id);
      clocks.current.delete(id);
      setDivers((was) => was.filter((d) => d.jumper.id !== id));
    });
  };

  /**
   * Someone dancing by the fire goes off with an alien (./Alien.tsx): at `to` (in the land's
   * units) `by` seconds from now, up the beam from `up` to `aboard`, to `top`. False if no one's
   * dancing.
   */
  const hitch = (to: Place, by: number, up: number, aboard: number, top: number): boolean => {
    const now = performance.now();
    const dancing = watched.current.filter((d) => {
      const since = clocks.current.get(d.jumper.id);
      if (!d.evening || d.flying || d.riding || d.hitched || since === undefined) return false;
      const t = (now - since) / 1000;
      return t > d.evening.arrives + 1 && t < d.evening.leaves - 0.5;
    });
    if (!dancing.length) return false;
    const d = dancing[Math.floor(Math.random() * dancing.length)];
    const { id } = d.jumper;
    const was = d.evening!;
    const height = was.in.track[was.in.track.length - WALK_STRIDE + 2];
    const e = hitched(d.spot, height, to, by, up, aboard, top);
    forget(id);
    // At once, so a second saucer sent in the same moment doesn't take them too.
    watched.current = watched.current.map((one) =>
      one.jumper.id === id ? { ...one, hitched: true } : one,
    );
    update(id, (one) => ({ ...one, evening: e, key: `${id}-hitch`, hitched: true }));
    clocks.current.set(id, now);
    later(id, e.leaves, () => taken.current.delete(d.spot));
    later(id, e.gone + 0.1, () => {
      forget(id);
      clocks.current.delete(id);
      setDivers((all) => all.filter((one) => one.jumper.id !== id));
    });
    return true;
  };

  const join = (jumper: Jumper): boolean => {
    if (taken.current.size >= DIVERS_MOST) return false;
    const spot = SPOTS.findIndex((_, i) => !taken.current.has(i));
    if (spot < 0) return false;
    taken.current.add(spot);
    const { left, top, k, dock } = land.current;
    // Where they stand once down, in the land's units, and how tall they are there.
    const down = at(jumper.track, jumper.walks);
    const landed = {
      x: (jumper.x + down.jx * jumper.perM - left) / k,
      y: (jumper.y + (down.jy + LEGS_M) * jumper.perM - top) / k,
    };
    const e = evening(
      landed,
      (BODY_M * jumper.perM) / k,
      jumper.walks,
      spot,
      jumper.wet ? 'lake' : 'hills',
      dock,
    );
    const { id } = jumper;
    setDivers((was) => [...was, { jumper, evening: e, key: String(id), spot, flying: true }]);
    later(id, jumper.seconds + 0.1, () => update(id, (d) => ({ ...d, flying: false })));
    plan(id, spot, e);
    return true;
  };

  /** Into the boat: their own evening's off, and they ride until it docks. */
  const caught = (id: number, seconds: number) => {
    forget(id);
    const boarded = performance.now();
    update(id, (d) => ({ ...d, caught: seconds, riding: true, boarded, evening: null }));
    later(id, 0.6, () => update(id, (d) => ({ ...d, flying: false })));
  };

  /**
   * Cut away from their canopy `seconds` after the tap, to fall the rest of the way as `jumper`
   * now does: their evening starts over from where that lands them.
   */
  const cutLoose = (id: number, seconds: number, jumper: Jumper) => {
    const d = watched.current.find((one) => one.jumper.id === id);
    if (!d || d.cut !== undefined || d.caught !== undefined) return;
    forget(id);
    const { left, top, k, dock } = land.current;
    const down = at(jumper.track, jumper.walks);
    const landed = {
      x: (jumper.x + down.jx * jumper.perM - left) / k,
      y: (jumper.y + (down.jy + LEGS_M) * jumper.perM - top) / k,
    };
    // Timed from now: their walk starts afresh.
    const e = evening(
      landed,
      (BODY_M * jumper.perM) / k,
      jumper.walks - seconds,
      d.spot,
      jumper.wet ? 'lake' : 'hills',
      dock,
    );
    update(id, (one) => ({ ...one, jumper, evening: e, key: `${id}-cut`, cut: seconds }));
    later(id, jumper.seconds - seconds + 0.1, () =>
      update(id, (one) => ({ ...one, flying: false })),
    );
    plan(id, d.spot, e);
  };

  /** The boat's at the dock: everyone aboard steps up onto it, one after another. */
  const ashore = () => {
    setDivers((was) => {
      let n = 0;
      return was.map((d) => {
        if (!d.riding) return d;
        const e = evening(ASHORE, ASHORE_HEIGHT, 0.15 + 0.45 * n++, d.spot, 'boat');
        plan(d.jumper.id, d.spot, e);
        return { ...d, riding: false, evening: e, key: `${d.jumper.id}-ashore` };
      });
    });
  };

  // Watching for anyone coming down onto the boat, by the jumps' own clocks: each starts as
  // its skydiver joins, near enough the moment their fall starts playing.
  useEffect(() => {
    const now = performance.now();
    for (const d of divers) if (!born.current.has(d.jumper.id)) born.current.set(d.jumper.id, now);
    for (const id of born.current.keys()) {
      if (!divers.some((d) => d.jumper.id === id)) born.current.delete(id);
    }
    watched.current = divers;
  }, [divers]);
  useEffect(() => {
    if (!catching) return;
    const timer = setInterval(() => {
      const now = performance.now();
      const { left, top, k } = land.current;
      const { x: bx, y: by } = boat.current;
      const s = boatScale(by) * BOAT_SIZE;
      for (const d of watched.current) {
        const j = d.jumper;
        const since = born.current.get(j.id);
        if (since === undefined || d.caught !== undefined || !d.flying) continue;
        const t = (now - since) / 1000;
        if (t < j.pops + 0.15 || t > j.lands - 0.03) continue;
        const f = at(j.track, t);
        const fx = (j.x + f.jx * j.perM - left) / k;
        const fy = (j.y + (f.jy + LEGS_M) * j.perM - top) / k;
        // Feet over the hull, between the sail's middle and the waterline.
        if (Math.abs(fx - bx) < 19 * s && fy > by - 30 * s && fy < by + 3) caught(j.id, t);
      }
    }, 40);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads the latest through refs
  }, [catching]);

  return {
    divers,
    join,
    ashore,
    cutLoose,
    hitch,
    /** The jumpsuits of those riding in the boat, in the order it caught them. */
    aboard: aboardOf(divers),
  };
}

/**
 * A figure, as the skydivers are drawn once they're down: arms and legs swinging by `pose`, a
 * jumpsuit and a head, `u` points to the drawing's unit (12 by 20, the feet at the bottom middle,
 * which it turns and scales about). `style` places it.
 */
export function Figure({
  pose,
  u,
  suit,
  palette,
  style,
}: {
  pose: { readonly value: Limbs };
  u: number;
  suit: string;
  palette: g.Palette;
  style: ComponentProps<typeof Animated.View>['style'];
}) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.abs, styles.body, { width: FIG.w * u, height: FIG.h * u }, style]}
    >
      <Limb pose={pose} which="legL" u={u} at={[5.1, 12]} length={7.6} color={palette.silhouette} />
      <Limb pose={pose} which="legR" u={u} at={[6.9, 12]} length={7.6} color={palette.silhouette} />
      <Limb
        pose={pose}
        which="armL"
        u={u}
        at={[4.6, 5.6]}
        length={4.6}
        color={palette.silhouette}
      />
      <Limb
        pose={pose}
        which="armR"
        u={u}
        at={[7.4, 5.6]}
        length={4.6}
        color={palette.silhouette}
      />
      <View
        style={[
          styles.abs,
          {
            left: 3.8 * u,
            top: 4.6 * u,
            width: 4.4 * u,
            height: 8.6 * u,
            borderRadius: 1.6 * u,
            backgroundColor: suit,
          },
        ]}
      />
      <View
        style={[
          styles.abs,
          {
            left: 3.9 * u,
            top: 0.5 * u,
            width: 4.2 * u,
            height: 4.2 * u,
            borderRadius: 2.1 * u,
            backgroundColor: palette.silhouette,
          },
        ]}
      />
    </Animated.View>
  );
}

/** An arm or a leg, swinging from the shoulder or the hip. */
function Limb({
  pose,
  which,
  u,
  at,
  length,
  color,
}: {
  pose: { readonly value: Limbs };
  which: keyof Limbs;
  u: number;
  at: [number, number];
  length: number;
  color: string;
}) {
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${pose.value[which]}deg` }] }));
  const thick = 1.6 * u;
  return (
    <Animated.View
      style={[
        styles.abs,
        {
          left: at[0] * u - thick / 2,
          top: at[1] * u - thick / 2,
          width: thick,
          height: length * u + thick,
          borderRadius: thick / 2,
          backgroundColor: color,
          // The joint: the shoulder or the hip.
          transformOrigin: [thick / 2, thick / 2, 0],
        },
        turn,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0, top: 0 },
  body: { transformOrigin: '50% 100%' },
  note: { transformOrigin: '50% 100%' },
});
