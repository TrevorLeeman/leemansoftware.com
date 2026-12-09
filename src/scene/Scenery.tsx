// The Wallyt landscape on the first-run screens (sign-in, the emailed code, What should we call
// you?, the first group): the same evening as Wallyt's page on leemansoftware.com, drawn from the
// same geometry (./geometry.ts), as a dusk in the dark theme and a day in the light. On a phone
// it's a band across the top of the screen; on a desktop's browser, it fills the window behind the
// form (./FirstRun.tsx). Each screen shows a little more of it than the one before (./stages.ts), and
// it has its characters: a friend toasting a marshmallow, another who waves, fireflies at dusk and
// butterflies by day. Inside the app (a group's home, Balances when everyone's settled up, an
// invite) it's a shorter band framed on the campfire, and the people round the fire are that
// group's own (./gathering.ts).
// Brand artwork: its colours are the scene's own, not theme tokens, beyond picking day or dusk.
//
// Decoration only, hidden from screen readers. The land is one still SVG; whatever moves is a small
// view of its own, moved by transform and opacity from a single clock on the UI thread (stepping
// at most about 60 times a second, and half that for what drifts slowly), so the JS thread never
// runs a frame of it. The clock stops while the screen is out of sight (another
// screen over it; a part-height sheet like the group sheet leaves it showing, so it runs on under
// one) and picks up where it stopped, and never starts with reduced motion or (on Android) while
// TalkBack is on, when the scene simply stands still (what's new still fades in, which Reanimated
// keeps or drops by the system setting).
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  ZoomIn,
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type FrameCallback,
  type FrameInfo,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { useIsFocused, useNavigation, useRoute } from 'expo-router';

import { useGroup } from '@/api/queries';
import { useScenePreviewStore } from '@/state/scenePreview';
import { useTheme } from '@/theme';
import { useAndroidHoldsStill, useScrollLock } from '@/ui';
import * as g from './geometry';
import { THEME_PREVIEW, ThemePreview } from './preview/ThemePreview';
import { sceneTheme } from './preview/themes';
import { GATHERING_LAND_SHOWN, firstRunFrame, gatheringFrame } from './framing';
import { APART, SEATS, TOASTER, WAVER, seat, type Gathering } from './gathering';
import { arrivesAt, shows, vanDriving, type ScenePart, type SceneStage } from './stages';
import {
  CHARGED,
  HOLD_MS,
  HOP,
  HOP_MS,
  KEEL,
  LEAP_MS,
  FLOCK,
  FLOCK_MIDDLE,
  FLOCK_REACH,
  JOINERS,
  KNOCK_AGAIN_MS,
  KNOCK_BACK_MS,
  KNOCK_MS,
  inVan,
  knockOff,
  knocked,
  leapFrames,
  leapHeight,
  pose,
  shoreX,
  throwVan,
  type Knock,
  type Room,
  type Thrown,
  type VanBody,
} from './moves';
import { Boat, FireToy, HeatWaves, TapTarget, burst, pressedAt, type BoatSpot } from './Toys';
import {
  CANOPIES,
  JUMPSUIT,
  Parachuter,
  SUITS,
  type BalloonTaps,
  type Jumper,
  type Look,
} from './Parachuter';
import { BODY_M, LEGS_M, at, cutAway, jump } from './parachute';
import { Partier, byDepth, useParty, type LandPlacing } from './Partier';
import { swims } from './party';
import { Alien, type VanHandle } from './Alien';
import type { VanSeen } from './ufo';
import { FlameArt, PineFlame, Rain, WildFront, WildRidge, WildSky, useWildfire } from './Wildfire';
import { PINES, REGROWS, T, hotFoot, pineJump, treeAt } from './blaze';
import { SAVED, STOPS, knock } from './brigade';
import { AT_SPOT, stepVan, trucksOut, upBeam, type VanMode } from './vanMotion';
import { FireCrew } from './FireCrew';
import { CabinToy, Carried, Legs, useStroll, type Stroll } from './Castle';
import {
  Balloonist,
  RopeClimberFigure,
  RopeLine,
  TentToy,
  TentWalker,
  useRope,
  type Float,
  type Rope,
} from './Climber';
import { boxFor } from './rope';
import { balloonAt } from '../scene-host/balloon';
import { bodyAt, since } from './strides';
import { VAN, VAN_FOOT, VAN_PARK_X } from './van';
import { VanArt } from './VanArt';

export type SceneryProps = {
  /** A band across the top of a phone's screen, or a panel filling its parent (a desktop's
   * window, behind the form). */
  variant?: 'band' | 'panel';
  /** The parent's padding, which the band reaches out over to run edge to edge. */
  bleed?: number;
  /** Holds the scene still, as when it's scrolled out of sight. */
  paused?: boolean;
  /** A group's band with sky over the mountains' tops, and the moon (or sun) in it, so the moon's
   * there to tap at dusk: as on home, where the plain band's top edge cuts through the peaks and
   * they hid it. The land's drawn the same size; the band is only taller. */
  moonRoom?: boolean;
  /** The group whose scene this is, which shows the scene picked in its settings
   * (`groups.scene`, docs/decisions.md #128). */
  group?: string;
  /** This scene whatever's picked, by its id (./preview/themes.ts): for trying one before it's
   * picked. */
  scene?: string;
  /** The colour the band's foot fades into: the page's, unless the band sits on something else
   * (a list's surface, in group settings). */
  fadeInto?: string;
  testID?: string;
} & (
  | { stage: SceneStage; gathering?: never }
  /** Inside the app: a group's own people round the fire, in a shorter band framed on it. */
  | { gathering: Gathering; stage?: never }
);

/**
 * With room for the moon: the band shows the land from this far down it (above the tallest peak
 * on show) and the moon's middle sits here, in the land's units, over the low ridge left of the
 * tallest peak, which every width of the band takes in.
 */
const MOON_ROOM_TOP = 50;
const MOON_IN_LAND = { x: 1215, y: 100 };

/** Every motion's period divides this, so the clock can wrap without a jump. */
const LOOP = 120_000;

/**
 * The least the clock steps by, in ms. A 90 or 120 Hz screen (most phones now, and ProMotion)
 * calls the frame callback 90 or 120 times a second; each step of the clock re-runs every style
 * that follows it, and a step it's moved by sends the native views their new transforms. Nothing
 * in the scene is quick enough to want more than about 60 steps a second, so on a 120 Hz screen
 * the clock steps every other frame, by the two frames' time, and on 60 Hz every frame as before.
 */
const STEP_MS = 10;

/**
 * The least the slow clock steps by, in ms: about 30 steps a second, for what drifts or glows
 * slowly (the clouds, the stars, the fireflies, the chimney's smoke, the fire's glow, the string
 * lights), which move well under a point a step at that rate. Half as many updates for them as
 * for the wings and the flames.
 */
const SLOW_STEP_MS = 30;

/**
 * What a style sends while its thing is at rest. Reanimated compares a style's values with the
 * last ones it sent by reference, so a fresh transform array is an update (on Android, a commit)
 * every frame even when nothing's moved; the same array every frame sends nothing.
 */
const UNMOVED = [{ translateX: 0 }];
const AT_REST = { transform: UNMOVED };
/** The campfire's pale core, low in its brighter tongue, while it's not stoked. */
const CORE = { transform: [{ scaleX: 0.85 }, { scaleY: 0.8 }] };

/**
 * A panel shows the whole land across, and never less than this share of its height in land, so a
 * tall window crops the land's ends (keeping its middle, the fire) rather than leaving bare sky.
 * The form sits over the middle, so the fire and the people round it show below it.
 */
const PANEL_LAND_SHARE = 0.5;
/**
 * How much of a panel's height the land stands up off its bottom, with the road carried on under
 * it, so the van's wheels clear the window's foot (on a laptop it sat on the very edge, and the
 * Dock or a browser's bar could cover its wheels).
 */
const PANEL_LIFT_SHARE = 0.035;

/**
 * How much of a band's height, from its bottom, fades into the page's colour, so the form under it
 * starts in the scene rather than under an edge. Only the land fades: whatever moves (the van,
 * the friends by the fire) stays over it.
 */
const FADE_SHARE = 0.4;

/** How often the van comes round, driving by. */
const DRIVE_MS = 20_000;
/** The road along the front of the land. */
const ROAD = 29;

/**
 * Whether the keyboard is up. While it is, the band shrinks to a strip, so the form under it keeps
 * its place above the keyboard: at full height it pushed the first group's Members and Create group
 * under the keyboard. iOS says it's coming before it moves, so the band shrinks as it starts;
 * Android says so once it's up. The web has no keyboard events, so the band stays whole there.
 */
function useKeyboardUp() {
  const [up, setUp] = useState(() => Platform.OS !== 'web' && Keyboard.isVisible());
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const ios = Platform.OS === 'ios';
    // No LayoutAnimation here: on iOS one configured as the Add people sheet closed (the keyboard
    // going with it) left something invisible over the screen, and the iOS suite could no longer
    // see the first group's members.
    const shown = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setUp(true),
    );
    const hidden = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setUp(false),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return up;
}

/**
 * The routes presented as a part-height sheet over the screen that opened them (src/app/(app)/
 * _layout.tsx: the group sheet, settle up), which leave the scene in view above them. The screen
 * isn't focused under one, but the scene runs on: it had stood still there, and jumped back to its
 * start once the sheet closed.
 */
const SHEETS = new Set(['groups/switch', 'settle']);

/** Whether nothing but sheets is over this screen, so it still shows. */
function useUnderSheet() {
  const navigation = useNavigation();
  const { key } = useRoute();
  return useSyncExternalStore(
    (changed) => navigation.addListener('state', changed),
    () => {
      const routes = navigation.getState()?.routes ?? [];
      const at = routes.findIndex((route) => route.key === key);
      const over = at < 0 ? [] : routes.slice(at + 1);
      return over.length > 0 && over.every((route) => SHEETS.has(route.name));
    },
    () => false,
  );
}

/** Where in its period the clock is, from 0 to 1. */
function cycle(clock: number, period: number, offset = 0) {
  'worklet';
  const t = (clock + offset) % period;
  return (t < 0 ? t + period : t) / period;
}

/** 0, up to 1 at the half, and back. */
function wave(t: number) {
  'worklet';
  return 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
}

/** The scene a group shows: the one on its record, or in development the one picked for
 * everywhere on /dev/scenes (which the first run, with no group, shows too). */
function useSceneId(group: string | undefined): string | null {
  const saved = useGroup(group).data?.scene;
  const everywhere = useScenePreviewStore((state) => state.theme);
  return saved || (__DEV__ ? everywhere : null);
}

/**
 * The scene: Wallyt's own, or a scene theme standing in for it (./preview, picked in a group's
 * settings, docs/decisions.md #128), a web page in a frame on the web and a web view on a phone,
 * with Wallyt's own under it until it has loaded and in its place if it can't.
 */
export function Scenery(props: SceneryProps) {
  const picked = useSceneId(props.group);
  const theme = THEME_PREVIEW ? sceneTheme(props.scene ?? picked) : null;
  return theme ? (
    <ThemePreview {...props} theme={theme.id} fallback={<OwnScenery {...props} />} />
  ) : (
    <OwnScenery {...props} />
  );
}

function OwnScenery({
  stage: firstRunStage,
  gathering,
  variant = 'band',
  bleed = 0,
  paused = false,
  moonRoom = false,
  fadeInto,
  testID,
}: SceneryProps) {
  // Inside the app everything of the first run is there (the cabin lit, the van parked), and who
  // is round the fire, and whether the lights are on, is the group's.
  const stage: SceneStage = firstRunStage ?? 'group';
  const panel = variant === 'panel';
  const theme = useTheme();
  const dusk = theme.scheme === 'dark';
  const palette = dusk ? g.palettes.dusk : g.palettes.day;
  const reduceMotion = useReducedMotion();
  const focused = useIsFocused();
  const underSheet = useUnderSheet();
  const { height: windowHeight } = useWindowDimensions();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const width = size.width;
  const id = useId().replace(/:/g, '');

  const clock = useSharedValue(0);
  // The clock, a step at a time of at least SLOW_STEP_MS.
  const slow = useSharedValue(0);
  // The fire flares as each skydiver joins the party (a tap stokes it instead, ./Wildfire.tsx).
  const flare = useSharedValue(0);
  // An alien made of water puts the fire out, a while, and the people round it laugh (./Alien.tsx).
  const doused = useSharedValue(0);
  const laugh = useSharedValue(0);
  const douse = useCallback(() => {
    doused.set(
      withSequence(
        withTiming(1, { duration: 200 }),
        withDelay(4200, withTiming(0, { duration: 1600, easing: Easing.out(Easing.quad) })),
      ),
    );
  }, [doused]);
  const laughs = useCallback(() => burst(laugh, 150, 2600, 500), [laugh]);
  // Tapped fast, the fire rages, until it sets the woods alight (./Wildfire.tsx).
  const wild = useWildfire();
  // The woods catching is a joke to the people round the fire: they laugh.
  const { stoke: stokeFire } = wild;
  const stoke = useCallback(() => {
    const tap = stokeFire();
    if (tap.ignites) laughs();
    return tap;
  }, [stokeFire, laughs]);
  const holdStill = useAndroidHoldsStill();
  // The clock runs while the scene shows; its things answer a tap only while nothing's over it.
  const running = (focused || underSheet) && !paused && !reduceMotion && !holdStill;
  const moving = running && focused;
  // Where the boat is and how the land's placed, for catching skydivers in the boat; the boat
  // keeps the one current, and each render the other.
  const boatSpot = useRef<BoatSpot>({ x: g.boat.x, y: g.boat.y + KEEL });
  const boatAt = useSharedValue<BoatSpot>({ x: g.boat.x, y: g.boat.y + KEEL });
  const landPlacing = useRef<LandPlacing>({ left: 0, top: 0, k: 1, dock: 0 });
  // For an alien who steals the van (./Alien.tsx).
  const van = useRef<VanHandle | null>(null);
  // For a pine that sends a bird up to join the flock.
  const flock = useRef<FlockHandle | null>(null);
  const shaken = useSharedValue(g.pines.map(() => -Infinity));
  // Tapped, the cabin gets up on legs and goes for a walk (./Castle.tsx).
  const stroll = useStroll(clock, LOOP);
  const party = useParty({
    cheer: () => burst(flare, 300, 900, 900),
    catching: moving,
    boat: boatSpot,
    land: landPlacing,
  });
  // Tapped, the tent sends someone back up to the balloon, up a rope it drops (./Climber.tsx).
  const rope = useRope();
  // A frame at a time on the UI thread, from wherever it stopped, so the scene carries on rather
  // than starting over whenever it's held still (a sheet over it, the balance scrolled away). A
  // long gap (the app in the background) counts as a frame.
  // (A steady callback: the hook registers it again whenever it changes.)
  // Time owed to the clock since its last step (see STEP_MS).
  const owed = useSharedValue(0);
  const tick = useCallback(
    ({ timeSincePreviousFrame }: FrameInfo) => {
      'worklet';
      const due = owed.value + Math.min(timeSincePreviousFrame ?? 0, 50);
      if (due < STEP_MS) {
        owed.set(due);
        return;
      }
      owed.set(0);
      const now = (clock.value + due) % LOOP;
      clock.set(now);
      if (now - slow.value >= SLOW_STEP_MS || now < slow.value) slow.set(now);
    },
    [clock, owed, slow],
  );
  const ticking = useFrameCallback(tick, false);
  useEffect(() => ticking.setActive(running), [running, ticking]);

  const keyboardUp = useKeyboardUp();
  const whole = gathering
    ? Math.round(Math.min(200, Math.max(150, windowHeight * 0.22)))
    : Math.round(Math.min(300, Math.max(200, windowHeight * 0.3)));
  // The height the land is framed by; a band with room for the moon then adds sky over it.
  const framed = panel ? size.height : keyboardUp ? Math.max(104, Math.round(whole * 0.42)) : whole;
  // A band keeps the dock and the cabin in view, either side of the campfire (./framing.ts).
  const group = gathering ? gatheringFrame(width, framed) : null;
  const frame = panel ? null : (group ?? firstRunFrame(width, framed));
  const landW = frame ? g.W * frame.k : Math.max(width, (framed * PANEL_LAND_SHARE) / (g.H / g.W));
  const dock = frame?.dock ?? 0;
  // How far along the land the right edge falls: the band's framing, or the panel's, which keeps
  // the land's middle when it's wider than the window.
  const rightEdge = frame
    ? (frame.centre * frame.k + width / 2) / landW
    : (landW + width) / 2 / landW;
  const landH = landW * (g.H / g.W);
  const k = landW / g.W;
  // Not while the keyboard's up, when the band's a strip.
  const roomy = !!gathering && moonRoom && !keyboardUp && !panel;
  const height = roomy ? Math.round((g.H - MOON_ROOM_TOP) * k) : framed;
  const lift = panel ? Math.round(height * PANEL_LIFT_SHARE) : 0;
  const land = {
    left: width - rightEdge * landW,
    top: height - lift - landH,
    width: landW,
    height: landH,
  };
  useEffect(() => {
    landPlacing.current = { left: land.left, top: land.top, k, dock };
  });
  // What the sky's things are sized by: the band's framing height (not its added sky), or the
  // sky's share of a tall panel.
  const sky = panel ? height * 0.55 : framed;
  // The foot that fades: a share of the band, or of the land a group's band frames, which a narrow
  // one draws smaller to fit the dock and the cabin in.
  const fade = (group ? Math.min(framed, GATHERING_LAND_SHOWN * k) : framed) * FADE_SHARE;
  // The moon by day is the sun. 9% down the band and 7% in from its right, or with room for it,
  // in the sky over the ridge.
  const moonSize = sky * 0.15;
  const moon = roomy
    ? {
        left: land.left + MOON_IN_LAND.x * k - moonSize / 2,
        top: land.top + MOON_IN_LAND.y * k - moonSize / 2,
        size: moonSize,
      }
    : { left: width * 0.93 - moonSize, top: height * 0.09, size: moonSize };
  // The balloon, up in the sky on the left.
  const balloon = boxFor(...balloonAt(width, height, sky * 0.16));

  // Whoever arrives once the scene is up (someone joins while it's on screen, the last debt is
  // settled) fades in; what was there when it opened is simply there. Settled a frame after the
  // first layout, once the scene's first people have mounted.
  const drawn = width > 0 && height > 0;
  const [settled, setSettled] = useState(false);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width: w, height: h } = event.nativeEvent.layout;
    if (w > 0 && h > 0) requestAnimationFrame(() => setSettled(true));
    setSize((was) => (was.width === w && was.height === h ? was : { width: w, height: h }));
  };

  return (
    <View
      onLayout={onLayout}
      style={
        panel
          ? [styles.panel, styles.unselectable]
          : [
              styles.band,
              styles.unselectable,
              { height, marginHorizontal: -bleed, marginTop: -bleed, marginBottom: bleed / 2 },
            ]
      }
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      // Its things answer a tap while it moves (./Toys.tsx); the rest lets touches through.
      pointerEvents={moving ? 'box-none' : 'none'}
      testID={testID}
    >
      <Sky id={id} palette={palette} dusk={dusk} />
      {drawn ? (
        <>
          {dusk ? <Stars clock={slow} width={width} height={height} /> : null}
          <SunOrMoon dusk={dusk} at={moon} />
          <Cloud
            clock={slow}
            palette={palette}
            width={width}
            top={height * 0.1}
            size={sky * 0.62}
            period={120_000}
            offset={30_000}
          />
          <Cloud
            clock={slow}
            palette={palette}
            width={width}
            top={height * 0.3}
            size={sky * 0.42}
            period={60_000}
            offset={8_000}
            faint
          />
          {wild.blazing ? <WildSky blaze={wild.blaze} land={land} k={k} dusk={dusk} /> : null}
          {lift > 0 ? (
            <View style={[styles.road, { height: lift, backgroundColor: palette.road }]} />
          ) : null}
          <View style={[styles.land, land]}>
            <Land
              id={id}
              palette={palette}
              dusk={dusk}
              landW={landW}
              landH={landH}
              ridge={!wild.blazing}
            />
            {wild.blazing ? (
              <WildRidge
                k={k}
                blaze={wild.blaze}
                green={palette.mid}
                charred={dusk ? '#020504' : '#2b2420'}
              />
            ) : null}
            <Woods
              k={k}
              clock={clock}
              palette={palette}
              dusk={dusk}
              shaken={shaken}
              blaze={wild.blaze}
              burning={wild.blazing}
              stroll={stroll}
            />
            {/* Skydivers swimming further out than the boat, behind it (the rest of them are
                drawn over it, below). */}
            {party.divers.map((diver) =>
              diver.evening && swims(diver.evening.in) ? (
                <Partier
                  key={`${diver.key}-under`}
                  k={k}
                  clock={clock}
                  evening={diver.evening}
                  palette={palette}
                  suit={diver.jumper.look.suit}
                  boat={boatAt}
                  layer="under"
                />
              ) : null,
            )}
            {/* Only a panel shows the boat's end of the lake, so only there can it be played with. */}
            <Boat
              k={k}
              clock={clock}
              playful={moving && panel}
              aboard={party.aboard}
              onDock={party.ashore}
              spotRef={boatSpot}
              spot={boatAt}
              seenFrom={-land.left / k}
              // Over the rings the boat sends across the lake, so they spread under it.
              dock={<Dock k={k} palette={palette} shift={dock} />}
            />
            {/* The fire's glow lights the ground, so it fades with the land. */}
            <Arrivals stage={stage} parts={['fire', 'friends']}>
              <Hearth
                k={k}
                clock={slow}
                dusk={dusk}
                id={id}
                doused={doused}
                fury={wild.fury}
                kick={wild.kick}
              />
            </Arrivals>
            {/* Over the ground the glow lights, under the people round the fire. */}
            {wild.stirred ? <HeatWaves k={k} id={id} dusk={dusk} stokes={wild.stokes} /> : null}
            {panel ? null : (
              <Fade
                id={id}
                color={fadeInto ?? theme.colors.bg}
                left={-land.left}
                top={landH - fade}
                width={width}
                height={fade}
              />
            )}
            {/* The skydivers, once they're down: behind the fire and the friends round it, and
                the further back each one's spot is, the further back they're drawn. */}
            {byDepth(party.divers).map((diver) =>
              diver.evening ? (
                <Partier
                  key={diver.key}
                  k={k}
                  clock={clock}
                  evening={diver.evening}
                  palette={palette}
                  suit={diver.jumper.look.suit}
                  {...(swims(diver.evening.in) ? { boat: boatAt, layer: 'over' as const } : {})}
                />
              ) : null,
            )}
            {/* Out of the tent and off to the balloon's rope; the climb is drawn with the balloon. */}
            {rope.climbers.map((climber) => (
              <TentWalker key={climber.id} k={k} climber={climber} palette={palette} />
            ))}
            <Arrivals stage={stage} parts={['cabinLit']}>
              <CabinLit k={k} clock={slow} palette={palette} dusk={dusk} id={id} stroll={stroll} />
            </Arrivals>
            {gathering ? (
              <>
                <Fire
                  k={k}
                  clock={clock}
                  flare={flare}
                  doused={doused}
                  fury={wild.fury}
                  kick={wild.kick}
                />
                <Gathered
                  k={k}
                  clock={clock}
                  slow={slow}
                  palette={palette}
                  dusk={dusk}
                  gathering={gathering}
                  settled={settled}
                  laugh={laugh}
                />
              </>
            ) : (
              <>
                <Arrivals stage={stage} parts={['fire', 'friends']}>
                  <Fire
                    k={k}
                    clock={clock}
                    flare={flare}
                    doused={doused}
                    fury={wild.fury}
                    kick={wild.kick}
                  />
                  <Laughing k={k} clock={clock} laugh={laugh} phase={0}>
                    <Friend k={k} palette={palette} friend={g.friends[1]} />
                    <Marshmallow k={k} clock={clock} palette={palette} />
                  </Laughing>
                  <Laughing k={k} clock={clock} laugh={laugh} phase={1.9}>
                    <Friend k={k} palette={palette} friend={g.friends[2]} />
                    <Wave k={k} clock={clock} palette={palette} />
                  </Laughing>
                </Arrivals>
                <Arrivals stage={stage} parts={['you']}>
                  <Laughing k={k} clock={clock} laugh={laugh} phase={3.1}>
                    <Friend k={k} palette={palette} friend={g.friends[0]} />
                  </Laughing>
                </Arrivals>
                <Arrivals stage={stage} parts={['lights']}>
                  <Bulbs k={k} clock={slow} />
                </Arrivals>
              </>
            )}
            {dusk ? <Fireflies k={k} clock={slow} /> : <Butterflies k={k} clock={clock} />}
            {wild.blazing ? <WildFront k={k} clock={clock} blaze={wild.blaze} dusk={dusk} /> : null}
            {/* Over the people round it, so they don't take its taps. */}
            {moving ? (
              <Pines
                k={k}
                shaken={shaken}
                onTap={(x, y) => flock.current?.join(land.left + x * k, land.top + y * k)}
              />
            ) : null}
            {/* Over the pines behind it, which it stands in front of. */}
            {moving ? <CabinToy k={k} stroll={stroll} /> : null}
            {moving ? (
              <TentToy k={k} onPress={() => rope.call(balloon, landPlacing.current)} />
            ) : null}
            {moving && (gathering || shows(stage, 'fire')) ? (
              <FireToy k={k} stirred={wild.stirred} stokes={wild.stokes} onStoke={stoke} />
            ) : null}
          </View>
          {/* At dusk a tap on the moon brings saucers down, and aliens up to all sorts (./Alien.tsx). */}
          {dusk ? (
            <Alien
              id={id}
              moon={moon}
              width={width}
              height={height}
              land={land}
              k={k}
              playful={moving}
              onDouse={douse}
              onLaugh={laughs}
              van={van}
              onHitch={party.hitch}
              boat={boatSpot}
              stroll={stroll}
            />
          ) : null}
          <Balloon
            clock={clock}
            id={id}
            size={sky * 0.16}
            left={balloon.left}
            top={balloon.top}
            playful={moving}
            palette={palette}
            rope={rope}
            // Someone who jumps from it lands on the hills' crest, beyond the lake.
            hills={(x) => land.top + g.hill((x - land.left) / k) * k}
            // Or, aiming for the lake, its water at `surface` down the land, if x is over it, and
            // the near shore past its end.
            lake={(x, surface) => {
              const lx = (x - land.left) / k;
              const wet = lx > 15 && lx < shoreX(surface) - 25;
              return { y: land.top + (wet ? surface : g.ground(lx)) * k, wet };
            }}
            jumpers={party.divers.filter((diver) => diver.flying)}
            onJump={party.join}
            onCut={party.cutLoose}
          />
          {/* Over the mountains' tops, which the band's top edge cuts through, and in front of the
              balloon, which the flock flies past nearer than it. */}
          <Birds
            clock={clock}
            palette={palette}
            width={width}
            top={height * 0.18}
            size={sky * 0.16}
            playful={moving}
            handleRef={flock}
          />
          {/* On the road at the front, so it's nearer than anything else: the aliens on the meadow,
              the birds and the balloon, flung up among them. */}
          <View pointerEvents="box-none" style={[styles.land, land]}>
            <Van
              k={k}
              clock={clock}
              stage={stage}
              dusk={dusk}
              landLeft={land.left}
              landTop={land.top}
              bandWidth={width}
              landH={landH}
              reduceMotion={reduceMotion}
              playful={moving}
              handleRef={van}
              flock={flock}
              blaze={wild.blaze}
              fireStamp={wild.stamp}
              burning={wild.blazing}
            />
            {/* The fire crew's trucks on the road, in front of the van they knock out of the way. */}
            {wild.blazing ? <FireCrew k={k} clock={clock} blaze={wild.blaze} dusk={dusk} /> : null}
          </View>
          {wild.blazing ? (
            <Rain blaze={wild.blaze} width={width} height={height} dusk={dusk} />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** The band's foot, fading from clear to the page's colour, eased so it has no line where it
 * starts. Placed in the land's points. */
function Fade({
  id,
  color,
  left,
  top,
  width,
  height,
}: {
  id: string;
  color: string;
  left: number;
  top: number;
  width: number;
  height: number;
}) {
  return (
    <Svg style={[styles.abs, { left, top }]} width={width} height={height}>
      <Defs>
        <LinearGradient id={`${id}-fade`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0} />
          <Stop offset="0.3" stopColor={color} stopOpacity={0.1} />
          <Stop offset="0.55" stopColor={color} stopOpacity={0.38} />
          <Stop offset="0.8" stopColor={color} stopOpacity={0.78} />
          <Stop offset="1" stopColor={color} stopOpacity={1} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill={`url(#${id}-fade)`} />
    </Svg>
  );
}

/** A group of parts that appear together, faded in on the screen they arrive on. */
function Arrivals({
  stage,
  parts,
  children,
}: {
  stage: SceneStage;
  parts: ScenePart[];
  children: ReactNode;
}) {
  if (!parts.every((part) => shows(stage, part))) return null;
  const arriving = parts.some((part) => arrivesAt(stage, part));
  return (
    <Animated.View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      entering={arriving ? FadeIn.duration(1400).delay(450) : undefined}
    >
      {children}
    </Animated.View>
  );
}

/**
 * A piece of the land drawn on its own: an absolutely placed SVG whose view is the box [x, y, w, h]
 * of the land's drawing, so paths in the land's units draw where they belong.
 */
function Piece({
  box,
  k,
  children,
}: {
  box: [number, number, number, number];
  k: number;
  children: ReactNode;
}) {
  const [x, y, w, h] = box;
  return (
    <Svg
      width={w * k}
      height={h * k}
      viewBox={`${x} ${y} ${w} ${h}`}
      style={{ position: 'absolute', left: x * k, top: y * k }}
    >
      {children}
    </Svg>
  );
}

/** Where a box of the land sits within it, in points. */
function spot([x, y, w, h]: [number, number, number, number], k: number) {
  return { position: 'absolute' as const, left: x * k, top: y * k, width: w * k, height: h * k };
}

function Sky({ id, palette, dusk }: { id: string; palette: g.Palette; dusk: boolean }) {
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      preserveAspectRatio="none"
      viewBox="0 0 100 100"
    >
      <Defs>
        <LinearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={palette.skyTop} />
          <Stop offset="0.45" stopColor={palette.skyMid} />
          <Stop offset="0.75" stopColor={palette.skyLow} />
          <Stop offset="1" stopColor={palette.skyHorizon} />
        </LinearGradient>
        <RadialGradient
          id={`${id}-sun`}
          cx="62"
          cy="78"
          rx="46"
          ry="34"
          gradientUnits="userSpaceOnUse"
        >
          <Stop
            offset="0"
            stopColor={dusk ? '#f6c453' : '#ffd678'}
            stopOpacity={dusk ? 0.32 : 0.5}
          />
          <Stop offset="1" stopColor={dusk ? '#f6c453' : '#ffd678'} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100" height="100" fill={`url(#${id}-sky)`} />
      <Rect width="100" height="100" fill={`url(#${id}-sun)`} />
    </Svg>
  );
}

const STARS = g.stars.filter((s) => s.y < 40).slice(0, 18);
/** Every fourth star twinkles, each in its own time; the rest hold still, all in one drawing. */
const TWINKLERS = STARS.flatMap((star, i) => (i % 4 === 0 ? [{ star, offset: i * 700 }] : []));
const STEADY = STARS.filter((_, i) => i % 4 !== 0);

function Stars({
  clock,
  width,
  height,
}: {
  clock: SharedValue<number>;
  width: number;
  height: number;
}) {
  return (
    <>
      <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
        {STEADY.map((s, i) => (
          <Circle
            key={i}
            cx={(s.x / 100) * width + s.s / 2}
            cy={((s.y * 0.9) / 100) * height + s.s / 2}
            r={s.s / 2}
            fill={STARLIGHT}
            opacity={s.o}
          />
        ))}
      </Svg>
      {TWINKLERS.map(({ star, offset }, i) => (
        <Star key={i} clock={clock} star={star} offset={offset} />
      ))}
    </>
  );
}

const STARLIGHT = '#fff8e1';

function Star({
  clock,
  star,
  offset,
}: {
  clock: SharedValue<number>;
  star: (typeof g.stars)[number];
  offset: number;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: star.o * (0.3 + 0.7 * wave(cycle(clock.value, 4000, offset))),
  }));
  return (
    <Animated.View
      style={[
        styles.star,
        {
          left: `${star.x}%`,
          top: `${star.y * 0.9}%`,
          width: star.s,
          height: star.s,
          borderRadius: star.s,
        },
        style,
      ]}
    />
  );
}

function SunOrMoon({
  dusk,
  at: { left, top, size },
}: {
  dusk: boolean;
  at: { left: number; top: number; size: number };
}) {
  return (
    <View style={[styles.abs, { left, top, width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 60 60">
        {dusk ? (
          <Path d="M30 8 A22 22 0 1 0 52 32 A20 20 0 0 1 30 8 Z" fill="#fbe6a6" />
        ) : (
          <>
            <Circle cx="30" cy="30" r="29" fill="#fff1b8" opacity={0.45} />
            <Circle cx="30" cy="30" r="18" fill="#ffd36b" />
          </>
        )}
      </Svg>
    </View>
  );
}

const CLOUD =
  'M10 52 C10 38 26 32 40 36 C44 18 70 10 88 22 C100 4 136 4 148 24 C164 14 192 18 196 36 C214 32 232 40 230 52 Z';

function Cloud({
  clock,
  palette,
  width,
  top,
  size,
  period,
  offset,
  faint,
}: {
  clock: SharedValue<number>;
  palette: g.Palette;
  width: number;
  top: number;
  size: number;
  period: number;
  offset: number;
  faint?: boolean;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: -size + cycle(clock.value, period, offset) * (width + size) }],
  }));
  return (
    <Animated.View
      style={[
        styles.abs,
        { top, left: 0, opacity: palette.cloudOpacity * (faint ? 0.7 : 1) },
        style,
      ]}
    >
      <Svg width={size} height={size / 4} viewBox="0 0 240 60">
        <Path d={CLOUD} fill={palette.cloud} />
      </Svg>
    </Animated.View>
  );
}

const GREEN = { opacity: 1 };

/** A shaken pine's sway, in ms. */
const SHAKE_MS = 1300;

/** When each pine about the cabin was last tapped (Date.now()), in g.pines' order. */
type Shaken = SharedValue<number[]>;

/**
 * Where the pines about the cabin take a tap, each over its own tiers: the tree shakes, and a bird
 * flies up out of the branches to join the flock. Over the rest of the land, so nothing in front
 * takes their taps; the trees themselves are drawn in Woods.
 */
function Pines({
  k,
  shaken,
  onTap,
}: {
  k: number;
  shaken: Shaken;
  onTap: (x: number, y: number) => void;
}) {
  return (
    <>
      {g.pines.map((pine, i) => {
        const half = pine.h * 0.4;
        return (
          <View key={pine.x} style={spot([pine.x - half, pine.y - pine.h, half * 2, pine.h], k)}>
            <TapTarget
              testID="scenery-pine"
              onPress={() => {
                const at = [...shaken.get()];
                at[i] = Date.now();
                shaken.set(at);
                onTap(
                  pine.x + (Math.random() - 0.5) * pine.h * 0.2,
                  pine.y - pine.h * (0.55 + Math.random() * 0.25),
                );
              }}
            />
          </View>
        );
      })}
    </>
  );
}

/**
 * The pines about the cabin, each drawn on its own so a tap can shake it, and the cabin over them,
 * as it stands in front of the two beside it.
 */
function Woods({
  k,
  clock,
  palette,
  dusk,
  shaken,
  blaze,
  burning,
  stroll,
}: {
  k: number;
  clock: SharedValue<number>;
  palette: g.Palette;
  dusk: boolean;
  shaken: Shaken;
  /** The wildfire's time (./Wildfire.tsx), and whether it's on, when the pines burn and regrow. */
  blaze: SharedValue<number>;
  burning: boolean;
  /** The cabin's walk (./Castle.tsx). */
  stroll: Stroll;
}) {
  const c = palette;
  const { cabin } = g;
  const box: [number, number, number, number] = [cabin.x - 15, cabin.y - 95, cabin.w + 30, 96];
  return (
    <>
      {g.pines.map((pine, i) => (
        <Pine
          key={pine.x}
          k={k}
          pine={pine}
          color={c.pine}
          charred={dusk ? '#020504' : '#2b2420'}
          shaken={shaken}
          i={i}
          blaze={blaze}
          burning={burning}
        />
      ))}
      <Legs k={k} stroll={stroll} dusk={dusk} />
      <Carried k={k} stroll={stroll}>
        <Piece box={box} k={k}>
          <Path d={cabin.roof} fill={c.roof} />
          <Path d={cabin.chimney} fill={c.roof} />
          <Path d={cabin.walls} fill={c.walls} />
          <Path
            d={cabin.ridge}
            fill="none"
            stroke={c.roofEdge}
            strokeWidth={1.6}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {cabin.windows.map((w, j) => (
            <Rect
              key={j}
              x={w.x}
              y={w.y}
              width={w.w}
              height={w.h}
              rx={1.5}
              fill={dusk ? '#1d3330' : '#bfe3ea'}
            />
          ))}
          <Rect
            x={cabin.door.x}
            y={cabin.door.y}
            width={cabin.door.w}
            height={cabin.door.h}
            rx={1.5}
            fill={c.door}
          />
        </Piece>
      </Carried>
      {/* In front of the cabin, as the flames reach up over its roof. */}
      {burning
        ? g.pines.map((pine, i) => <PineFlame key={pine.x} k={k} blaze={blaze} i={i} />)
        : null}
    </>
  );
}

/**
 * A pine, which sways from its foot when shaken, quick and wide at first, then settling. In the
 * wildfire it blackens and burns down to a stump, unless the fire crew put it out first
 * (./brigade.ts), and greens and springs up again in the rain.
 */
function Pine({
  k,
  pine,
  color,
  charred,
  shaken,
  i,
  blaze,
  burning,
}: {
  k: number;
  pine: (typeof g.pines)[number];
  color: string;
  charred: string;
  shaken: Shaken;
  i: number;
  blaze: SharedValue<number>;
  burning: boolean;
}) {
  const { catches } = PINES[i];
  const regrows = REGROWS[i];
  const out = SAVED[i];
  // How far through its sway it is: each tap on it starts another, on the UI thread.
  const shake = useSharedValue(1);
  useAnimatedReaction(
    () => shaken.value[i],
    (at, was) => {
      if (was === null || at === was) return;
      shake.set(0);
      shake.set(withTiming(1, { duration: SHAKE_MS, easing: Easing.linear }));
    },
  );
  // Once it's burnt as far as it will (down to a stump, or put out part way), it stands as it is
  // till it greens: the same style every frame of that (see AT_REST), worked out once here.
  const burnt = Math.min(out, catches + T.burn);
  const jump = pineJump(pine.h);
  const standing = treeAt(burnt, catches, regrows, out);
  const stump = {
    transform: [
      { rotate: '0deg' },
      { scaleX: 0.35 + 0.65 * standing.height },
      { scaleY: standing.height },
    ],
  };
  const sway = useAnimatedStyle(() => {
    const t = shake.value;
    const angle = t < 1 ? 8 * (1 - t) ** 2 * Math.sin(t * Math.PI * 6) : 0;
    const b = blaze.value;
    // Untouched by the fire: not yet caught, or grown back.
    if (angle === 0 && (b < catches || b >= regrows + T.regrow)) return AT_REST;
    // Hopping on the hot coals while it burns, its flames with it (./Wildfire.tsx PineFlame).
    const up = b < 0 ? 0 : hotFoot(b, catches, out) * jump;
    if (angle === 0 && up === 0 && b >= burnt && b <= regrows) return stump;
    const h = b < 0 ? 1 : treeAt(b, catches, regrows, out).height;
    if (angle === 0 && up === 0 && h === 1) return AT_REST;
    return {
      transform: [
        { translateY: -up * k },
        { rotate: `${angle}deg` },
        { scaleX: 0.35 + 0.65 * h },
        { scaleY: h },
      ],
    };
  });
  const green = useAnimatedStyle(() => {
    const b = blaze.value;
    if (b < catches || b >= regrows + T.regrow) return GREEN;
    if (b >= burnt && b <= regrows) return { opacity: 1 - standing.char };
    return { opacity: 1 - treeAt(b, catches, regrows, out).char };
  });
  const half = pine.h * 0.4 + 1;
  const box: [number, number, number, number] = [
    pine.x - half,
    pine.y - pine.h - 1,
    half * 2,
    pine.h + 2,
  ];
  return (
    <Animated.View style={[spot(box, k), styles.fromFoot, sway]} pointerEvents="none">
      {burning ? (
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={box.join(' ')}>
          <Path d={pine.d} fill={charred} />
        </Svg>
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, green]}>
        <Svg width="100%" height="100%" viewBox={box.join(' ')}>
          <Path d={pine.d} fill={color} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

/** The flock's crossing: how long it takes, and how far through it the clock starts. */
const CROSS_MS = 30_000;
const CROSS_OFFSET = 6_000;

/**
 * How long a bird the trees send up stays with the flock before it flies south, give or take
 * STAY_GIVE, and how long it takes to fly out of sight.
 */
const STAY_MS = 45_000;
const STAY_GIVE = 15_000;
const LEAVE_MS = 6_000;

/**
 * The birds the trees have sent up that are still with the flock: their place in it (in JOINERS)
 * and when each is due to fly south (on pressedAt's clock). Kept for as long as the app's open, so
 * the flock is as big on the next screen.
 */
const staying = new Map<number, number>();
let joinedKeys = 0;

/** A bird the trees have sent up to the flock. */
interface Joined {
  key: number;
  /** Its place in the flock, in JOINERS. */
  n: number;
  /** When it's due to fly south, and when it did. */
  due: number;
  left?: number;
  /** For one on its way: where it took off, in the flock's frame at the band's left edge and the
   * flock's top, how far through the crossing the flock was then, how long it flies, and when it
   * took off (on pressedAt's clock). */
  from?: { x: number; y: number; u: number; ms: number; at: number };
}

/** Who's with the flock, as it mounts: the birds still staying, settled in their places. */
function stayingNow(): Joined[] {
  const now = pressedAt();
  for (const [n, due] of staying) if (due <= now) staying.delete(n);
  return [...staying].map(([n, due]) => ({ key: joinedKeys++, n, due }));
}

/** A tap on a pine sends a bird up out of it, to fly over and join the flock; the van thrown
 * through it knocks the birds it hits about. */
export interface FlockHandle {
  /** From (x, y) in the band's points. */
  join: (x: number, y: number) => void;
  /** The van's body where it is now, going (vx, vy) in the band's points a ms. */
  bump: (body: VanBody, vx: number, vy: number) => void;
}

/**
 * Where a bird is from its place in the flock while the flock's scattered or wheeling, in the
 * flock's units: out at its break, and wheeling, that point turned about the flock's middle on a
 * flattened ring, as if seen from the side, each bird at its own pace so they weave.
 */
function broken(
  bird: { x: number; y: number; offset: number; spread: readonly [number, number] },
  scatter: number,
  swirl: number,
) {
  'worklet';
  const a = swirl * (1 + bird.offset / 1200);
  const rx = bird.x + bird.spread[0] - FLOCK_MIDDLE.x;
  const ry = (bird.y + bird.spread[1] - FLOCK_MIDDLE.y) / 0.55;
  const wx = FLOCK_MIDDLE.x + rx * Math.cos(a) - ry * Math.sin(a) - bird.x;
  const wy = FLOCK_MIDDLE.y + (rx * Math.sin(a) + ry * Math.cos(a)) * 0.55 - bird.y;
  return { x: wx * scatter, y: wy * scatter };
}

/**
 * A loose flock crossing the sky. Each bird's wings hinge at its body: a quicker downstroke, a
 * slower upstroke with the wings folding in a little, and the body bobbing against them. They all
 * flap steadily at one pace, each a little behind the next, so the flock isn't in lockstep. A tap
 * on a pine sends another bird up out of it to join them (Pines), so the flock grows; each flies
 * south after a while, making room for more, and once the flock is full, the next due to go leaves
 * early for each newcomer.
 */
function Birds({
  clock,
  palette,
  width,
  top,
  size,
  playful,
  handleRef,
}: {
  clock: SharedValue<number>;
  palette: g.Palette;
  width: number;
  top: number;
  size: number;
  playful: boolean;
  handleRef: RefObject<FlockHandle | null>;
}) {
  // A tap scatters them: the flock lifts about its own height and each bird breaks its own way,
  // then they gather again. Tapped again while they're scattered, they wheel round each other,
  // and keep wheeling for as long as the taps keep coming, faster the quicker they come.
  const scatter = useSharedValue(0);
  const swirl = useSharedValue(0);
  const swirlTo = useRef(0);
  // The flock's drawing is 120 by 50 of these.
  const unit = size / 50;
  // Starting wholly off the band's left edge and ending wholly off its right, however big the
  // flock has grown.
  const enter = FLOCK_REACH.right * unit;
  const span = width + enter - FLOCK_REACH.left * unit;
  const across = (u: number) => {
    'worklet';
    return -enter + u * span;
  };
  const bob = (now: number) => {
    'worklet';
    return wave(cycle(now, 12_000)) * 8 - scatter.value * size;
  };
  const cross = useAnimatedStyle(() => ({
    transform: [
      { translateX: across(cycle(clock.value, CROSS_MS, CROSS_OFFSET)) },
      { translateY: bob(clock.value) },
    ],
  }));
  const [joined, setJoined] = useState<Joined[]>(stayingNow);
  // The birds the van has knocked about (by `f` and their place in FLOCK, or `j` and their key),
  // and when, until they're back in their places. Then they're forgotten, so the clock coming
  // round again doesn't knock them a second time; on the scene's clock, which stops while it's
  // held still, so it's checked again till they're all back.
  const knocks = useSharedValue<Record<string, Knock>>({});
  const forgetting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const forget = () => {
    clearTimeout(forgetting.current);
    forgetting.current = setTimeout(
      () => {
        const now = clock.get();
        const was = knocks.get();
        const kept: Record<string, Knock> = {};
        for (const [id, knock] of Object.entries(was))
          if (since(now, knock.at, LOOP) < KNOCK_MS + KNOCK_BACK_MS) kept[id] = knock;
        knocks.set(kept);
        if (Object.keys(kept).length > 0) forget();
      },
      KNOCK_MS + KNOCK_BACK_MS + 100,
    );
  };
  useEffect(() => () => clearTimeout(forgetting.current), []);
  useEffect(() => {
    handleRef.current = {
      join: (x, y) => {
        const now = pressedAt();
        // The innermost free place; with none free, the one due to go soonest flies south now,
        // making room.
        let n = JOINERS.findIndex((_, i) => !staying.has(i));
        if (n < 0) n = [...staying].reduce((a, b) => (b[1] < a[1] ? b : a))[0];
        const due = now + STAY_MS + (Math.random() * 2 - 1) * STAY_GIVE;
        staying.set(n, due);
        const u = cycle(clock.get(), CROSS_MS, CROSS_OFFSET);
        const slot = JOINERS[n];
        // Longer the further the flock is, but never so quick it darts.
        const far = Math.hypot(across(u) + slot.x * unit - x, top + slot.y * unit - y);
        const ms = Math.min(5000, Math.max(1900, 1300 + far * 4));
        setJoined((was) => [
          ...was.map((bird) =>
            bird.n === n && bird.left === undefined ? { ...bird, left: now } : bird,
          ),
          { key: joinedKeys++, n, due, from: { x, y: y - top, u, ms, at: now } },
        ]);
      },
      bump: (body, vx, vy) => {
        // Nowhere near the flock, or any bird knocked out of it: nothing to hit.
        const reachY = Math.max(body.right - body.left, body.bottom - body.top);
        if (body.cy + reachY < top - size * 2 || body.cy - reachY > top + size * 6) return;
        const now = clock.get();
        const u = cycle(now, CROSS_MS, CROSS_OFFSET);
        const fx = across(u);
        const fy = top + bob(now);
        const sc = scatter.get();
        const sw = swirl.get();
        const was = knocks.get();
        const hits: Record<string, Knock> = {};
        const settled = pressedAt();
        const birds = [
          ...FLOCK.map((bird, i) => ({ id: `f${i}`, bird })),
          ...joined
            // Not one on its way up from the trees, or flying south.
            .filter((j) => j.left === undefined && (!j.from || j.from.at + j.from.ms < settled))
            .map((j) => ({ id: `j${j.key}`, bird: JOINERS[j.n] })),
        ];
        for (const { id, bird } of birds) {
          const last = was[id];
          const t = last ? since(now, last.at, LOOP) : Infinity;
          if (t < KNOCK_AGAIN_MS) continue;
          const off = broken(bird, sc, sw);
          const pose = last ? knocked(last, t) : { x: 0, y: 0, turn: 0 };
          const x = fx + (bird.x + off.x + pose.x) * unit;
          const y = fy + (bird.y + off.y + pose.y) * unit;
          if (!inVan(body, x, y, 6 * unit)) continue;
          const sent = knockOff(vx / unit, vy / unit, (x - body.cx) / unit, (y - body.cy) / unit);
          hits[id] = { at: now, x: pose.x, y: pose.y, turn: pose.turn, ...sent };
        }
        if (Object.keys(hits).length === 0) return;
        knocks.set({ ...was, ...hits });
        forget();
      },
    };
    return () => {
      handleRef.current = null;
    };
  });
  // Each in its time flies south, and is gone once it's out of sight.
  useEffect(() => {
    const next = Math.min(
      ...joined.map((bird) => (bird.left === undefined ? bird.due : bird.left + LEAVE_MS)),
    );
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(
      () => {
        const now = pressedAt();
        for (const bird of joined)
          if (bird.left === undefined && bird.due <= now && staying.get(bird.n) === bird.due)
            staying.delete(bird.n);
        setJoined((was) =>
          was
            .filter((bird) => bird.left === undefined || bird.left + LEAVE_MS > now)
            .map((bird) =>
              bird.left === undefined && bird.due <= now ? { ...bird, left: now } : bird,
            ),
        );
      },
      Math.max(0, next - pressedAt()),
    );
    return () => clearTimeout(timer);
  }, [joined]);
  // Where the flock takes a tap: round every bird in it, as it's grown.
  const all = [
    ...FLOCK,
    ...joined.filter((bird) => bird.left === undefined).map((bird) => JOINERS[bird.n]),
  ];
  const reach = {
    left: Math.min(...all.map((b) => b.x)) - 13,
    right: Math.max(...all.map((b) => b.x)) + 13,
    top: Math.min(...all.map((b) => b.y)) - 7,
    bottom: Math.max(...all.map((b) => b.y)) + 7,
  };
  const flight = useCallback(
    (from: NonNullable<Joined['from']>, x: number, y: number, p: number) => {
      'worklet';
      // Where the flock is now, carried on past the band's right edge if it has gone round since
      // the bird took off, so the bird follows it off the edge rather than turning back.
      const now = clock.value;
      const u = cycle(now, CROSS_MS, CROSS_OFFSET);
      const flockX = across(u);
      const aimX = across(u < from.u - 0.5 ? u + 1 : u) + x * unit;
      const aimY = bob(now) + y * unit;
      // Up out of the tree first, then over to its place, along an arc.
      const ex = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      const ey = 1 - (1 - p) ** 2;
      const atX = from.x + (aimX - from.x) * ex;
      const atY = from.y + (aimY - from.y) * ey - Math.sin(Math.PI * p) * size * 0.5;
      return { dx: atX - flockX - x * unit, dy: atY - aimY };
    },
    // across and bob are made fresh each render from these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clock, unit, enter, span, size, scatter],
  );
  return (
    <Animated.View style={[styles.abs, { top, left: 0, width: size * 2.4, height: size }, cross]}>
      {FLOCK.map((bird, i) => (
        <Bird
          key={i}
          id={`f${i}`}
          clock={clock}
          color={palette.bird}
          unit={unit}
          scatter={scatter}
          swirl={swirl}
          knocks={knocks}
          {...bird}
        />
      ))}
      {joined.map((bird) => (
        <Bird
          key={`joined-${bird.key}`}
          id={`j${bird.key}`}
          clock={clock}
          color={palette.bird}
          unit={unit}
          scatter={scatter}
          swirl={swirl}
          knocks={knocks}
          from={bird.from}
          flight={flight}
          leaving={bird.left !== undefined}
          {...JOINERS[bird.n]}
        />
      ))}
      {playful ? (
        <View
          style={[
            styles.abs,
            {
              left: reach.left * unit,
              top: reach.top * unit,
              width: (reach.right - reach.left) * unit,
              height: (reach.bottom - reach.top) * unit,
            },
          ]}
        >
          <TapTarget
            testID="scenery-birds"
            hitSlop={12}
            onPress={() => {
              if (scatter.value < 0.3) {
                burst(scatter, 1200, 1400, 1400);
                return;
              }
              burst(scatter, 300, 2200, 1600);
              swirlTo.current = Math.max(swirlTo.current, swirl.value) + Math.PI * 1.2;
              swirl.set(
                withTiming(swirlTo.current, { duration: 2600, easing: Easing.out(Easing.quad) }),
              );
            }}
          />
        </View>
      ) : null}
    </Animated.View>
  );
}

/** One wingbeat. */
const BEAT = 800;

const NOWHERE = { x: 0, y: 0, turn: 0 };

/** A bird's wing, drawn from the body at the middle of a 26 by 14 box out to the tip, so the box
 * turns about the body. The shoulder rises and the tip droops, like a gull's. */
const WING = { left: 'M13 7 C10.5 5 6 3.5 2 5.5', right: 'M13 7 C15.5 5 20 3.5 24 5.5' };

function Bird({
  id,
  clock,
  color,
  unit,
  scatter,
  swirl,
  knocks,
  spread,
  x,
  y,
  offset,
  from,
  flight,
  leaving = false,
}: {
  /** Which bird it is in `knocks`. */
  id: string;
  clock: SharedValue<number>;
  color: string;
  unit: number;
  /** How far through a scatter the flock is, and where this bird breaks to in one. */
  scatter: SharedValue<number>;
  /** How far round the flock has wheeled (radians). */
  swirl: SharedValue<number>;
  /** The birds the van has knocked about, and when and how. */
  knocks: SharedValue<Record<string, Knock>>;
  spread: readonly [number, number];
  x: number;
  y: number;
  offset: number;
  /** For a bird on its way from a tree to join the flock: where it took off, and how its flight
   * puts it, from its place in the flock, at p of the way there. */
  from?: Joined['from'];
  flight?: (
    from: NonNullable<Joined['from']>,
    x: number,
    y: number,
    p: number,
  ) => { dx: number; dy: number };
  /** Whether it has left the flock to fly south. */
  leaving?: boolean;
}) {
  // How far it is on its way to the flock, if it's joining.
  const on = useSharedValue(from ? 0 : 1);
  useEffect(() => {
    if (!from) return;
    on.set(withTiming(1, { duration: from.ms, easing: Easing.linear }));
  }, [from, on]);
  // How far it is on its way south.
  const gone = useSharedValue(0);
  useEffect(() => {
    if (leaving) gone.set(withTiming(1, { duration: LEAVE_MS, easing: Easing.in(Easing.quad) }));
  }, [leaving, gone]);
  // Knocked by the van: where it is from its place, how far it has turned, and how dazed it is.
  const hit = (now: number) => {
    'worklet';
    const knock = knocks.value[id];
    return knock ? knocked(knock, since(now, knock.at, LOOP)) : null;
  };
  // How far through the wingbeat (s: 1 wings up, -1 wings down; fold: the upstroke's tuck).
  // Knocked about, it flails, each wing out of time with the other, till it's nearly back.
  const stroke = (now: number, lag = 0) => {
    'worklet';
    const flailing = (hit(now)?.dazed ?? 0) > 0.35;
    const phase = flailing ? cycle(now, BEAT * 0.3, offset + lag) : cycle(now, BEAT, offset);
    const down = 0.42;
    const s =
      phase < down
        ? Math.cos((Math.PI * phase) / down)
        : -Math.cos((Math.PI * (phase - down)) / (1 - down));
    const fold = phase < down ? 0 : Math.sin((Math.PI * (phase - down)) / (1 - down));
    return { s, fold };
  };
  const body = useAnimatedStyle(() => {
    const { s } = stroke(clock.value);
    const drift = cycle(clock.value, 15_000, offset * 9) * Math.PI * 2;
    const out =
      scatter.value === 0 ? NOWHERE : broken({ x, y, offset, spread }, scatter.value, swirl.value);
    // Knocked by the van, it's sent tumbling, and flies back.
    const struck = hit(clock.value) ?? NOWHERE;
    // On its way from a tree, it's out along its flight, and comes out of the branches.
    const p = on.value;
    const away = from && flight && p < 1 ? flight(from, x, y, p) : { dx: 0, dy: 0 };
    // Flying south, it falls back from the flock the other way and sinks toward the far hills,
    // smaller as it goes, till it's out of sight.
    const q = gone.value;
    return {
      opacity: Math.min(1, p * 10) * (q < 0.7 ? 1 : (1 - q) / 0.3),
      transform: [
        // Drifting a little within the flock, and lifted by each downstroke.
        {
          translateX: (Math.sin(drift) * 2 + out.x + struck.x - q ** 1.4 * 320) * unit + away.dx,
        },
        {
          translateY:
            (Math.cos(drift * 2) * 1.2 + s * 0.7 + out.y + struck.y + q * 60) * unit + away.dy,
        },
        { scale: 1 - 0.75 * q },
        { rotate: `${struck.turn}deg` },
      ],
    };
  });
  // Swept from a V to below level, never so high the shoulders meet. The upstroke tucks the wing
  // in a little.
  const wing = (now: number, lag = 0) => {
    'worklet';
    const { s, fold } = stroke(now, lag);
    return { angle: 2 + s * 28, scaleX: 1 - 0.25 * fold };
  };
  const left = useAnimatedStyle(() => {
    const { angle, scaleX } = wing(clock.value);
    return { transform: [{ rotate: `${angle}deg` }, { scaleX }] };
  });
  const right = useAnimatedStyle(() => {
    const { angle, scaleX } = wing(clock.value, 90);
    return { transform: [{ rotate: `${-angle}deg` }, { scaleX }] };
  });
  return (
    <Animated.View
      style={[
        styles.abs,
        { left: (x - 13) * unit, top: (y - 7) * unit, width: 26 * unit, height: 14 * unit },
        body,
      ]}
    >
      <Wing style={left} d={WING.left} color={color} />
      <Wing style={right} d={WING.right} color={color} />
    </Animated.View>
  );
}

function Wing({
  style,
  d,
  color,
}: {
  style: ReturnType<typeof useAnimatedStyle>;
  d: string;
  color: string;
}) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 26 14">
        <Path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={2.4}
          strokeLinecap="round"
          opacity={0.75}
        />
      </Svg>
    </Animated.View>
  );
}

/** The rope the balloon lets down to those climbing back up from the tent. */
const ROPE = '#d8b98a';

/** The wind-up on the rim before each leap, and the least time between two leaps, in ms. */
const LEAP_READY = 0.03;
const LEAP_GAP = 120;
/**
 * The ways out of the basket, taken in turn, so that ones leaping close together fan out across
 * the sky instead of following each other down: which side they leap from, how hard, and the
 * breeze they ride (m/s, positive with the balloon). Those leaping back off the balloon's near
 * side mostly drift back with it, as the band's left edge is close. Each turn adds a little of
 * its own.
 */
const LANES: readonly { side: 1 | -1; push: number; wind: number }[] = [
  { side: 1, push: 2.4, wind: 1.3 },
  { side: -1, push: 2.0, wind: 0.6 },
  { side: 1, push: 4.2, wind: 2.9 },
  { side: -1, push: 1.6, wind: 1.4 },
  { side: 1, push: 3.2, wind: 2.1 },
  { side: -1, push: 2.4, wind: 0.2 },
  { side: 1, push: 1.6, wind: 0.9 },
];
/** How many can wait in the basket, and where the first few show over its rim (its units). */
const BASKET_MOST = 40;
const BASKET_HEADS = [36, 40.5, 44.5];

/**
 * A striped hot-air balloon, teal, gold and cream, its burner flaring now and then. Each tap puts
 * a skydiver in its basket, their head over the rim; one at a time they crouch on the rim and leap,
 * parachute down onto the hills (./Parachuter.tsx) and go on to the party by the fire
 * (./Partier.tsx). While ten are out (each holding a spot by the fire), a tap sends no one, and
 * anyone still waiting in the basket stays aboard.
 */
function Balloon({
  clock,
  id,
  size,
  left,
  top,
  playful,
  palette,
  hills,
  lake,
  jumpers,
  onJump,
  onCut,
  rope,
}: {
  clock: SharedValue<number>;
  id: string;
  size: number;
  left: number;
  top: number;
  playful: boolean;
  palette: g.Palette;
  /** How far down the band the hills' crest is at x, in the band's points. */
  hills: (x: number) => number;
  /** Where the lake's water is at x, `surface` down the land, if it's there, in the band's points. */
  lake: (x: number, surface: number) => { y: number; wet: boolean };
  /** Those still in the air, or with their canopy still lying on the hills. */
  jumpers: { jumper: Jumper; caught?: number; cut?: number }[];
  /** Takes someone who's jumping, or says no (ten are out already). */
  onJump: (jumper: Jumper) => boolean;
  /** Someone's cut away from their canopy `seconds` after their tap, to fall as `jumper` now does. */
  onCut: (id: number, seconds: number, jumper: Jumper) => void;
  /** Those climbing back up to it from the tent, and the rope it drops them (./Climber.tsx). */
  rope: Rope;
}) {
  // Whoever steps off pushes the basket back, so it rocks and settles; and the balloon, lighter,
  // rises a little and sinks back as it cools.
  const rock = useSharedValue(0);
  // A tap lands at once: the balloon squashes and boings back, and its burner flashes.
  const boing = useSharedValue(0);
  const roar = useSharedValue(0);
  const lighter = useSharedValue(0);
  const box = boxFor(left, top, size);
  const { lift } = box;
  const float: Float = { clock, rock, lighter, box };
  const jumperId = useRef(0);
  const lane = useRef(0);
  // Its own taps, for a canopy that's tapped while the balloon's being tapped fast.
  const taps = useRef<BalloonTaps>({ last: -Infinity, tap: null });
  // Who's waiting in the basket, and the next leap's timer.
  const [waiting, setWaiting] = useState(0);
  const queued = useRef(0);
  // Set from one leap until the next may go, whether or not anyone's waiting.
  const next = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      // Cleared, and forgotten: a timer that's still marked as set holds back every leap.
      if (next.current) clearTimeout(next.current);
      next.current = null;
    },
    [],
  );

  const floating = useAnimatedStyle(() => {
    const t = wave(cycle(clock.value, 12_000));
    return {
      transform: [
        { translateX: t * 8 },
        { translateY: -t * 12 - lighter.value * lift },
        { rotate: `${-2 + t * 4 + rock.value}deg` },
        { scaleX: 1 + 0.09 * boing.value },
        { scaleY: 1 - 0.09 * boing.value },
      ],
    };
  });
  const burner = useAnimatedStyle(() => {
    const t = cycle(clock.value, 8_000);
    const idle = t > 0.72 && t < 0.84 ? 1 : 0;
    const r = roar.value;
    return {
      opacity: Math.max(idle, r),
      transform: r === 0 ? UNMOVED : [{ scaleX: 1 + 0.5 * r }, { scaleY: 1 + 1.4 * r }],
    };
  });
  const k = size / 80;

  /** Sends the next one off the rim, or says no when there's no spot for them by the fire. */
  const leap = () => {
    // The next way out of the basket, a little different each time round.
    const way = LANES[lane.current++ % LANES.length];
    const { side } = way;
    const jitter = () => 0.85 + Math.random() * 0.3;
    const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
    // Each their own kit: a square canopy for about a third, which flies on toward the camp and
    // barely swings, otherwise a round one; smaller ones come down faster.
    const square = Math.random() < 0.35;
    const look: Look = {
      square,
      span: square ? 4 + Math.random() * 1.4 : 4.2 + Math.random() * 2,
      colors: pick(CANOPIES),
      suit: pick(SUITS),
    };
    const sink = 5 + (6 - look.span) * 1.1 + Math.random() * 0.8;
    // Where the basket's rim is now, as the balloon floats and turns about its middle.
    const t = wave(cycle(clock.get(), 12_000));
    const turn = ((-2 + t * 4 + rock.get()) * Math.PI) / 180;
    const rimX = left + 40 * k + t * 8 - 39 * k * Math.sin(turn) + side * 5 * k;
    const rimY = top + 60 * k - t * 12 - lighter.get() * lift + 39 * k * Math.cos(turn);
    // A figure about as tall as the basket is deep.
    const perM = (16 * k) / BODY_M;
    const x = rimX;
    const y = rimY - LEGS_M * perM;
    // Where the lake shows below, some aim for it, to splash down and swim to the dock.
    const surface = 392 + Math.random() * 40;
    const aimsWet = lake(x, surface).wet && Math.random() < 0.4;
    const below = (bx: number) => (aimsWet ? lake(bx, surface).y : hills(bx));
    // Each their own leap: harder or softer, higher or flatter, and with room below (a tall
    // scene), a later pull, somersaulting first.
    const floor = (m: number) => (below(x + m * perM) - y) / perM;
    const room = Math.min(1, Math.max(0, (floor(0) - 10) / 20));
    const opens = 0.1 + room * (0.1 + Math.random() * 0.6);
    const flips =
      opens >= 0.65 && Math.random() < 0.4 ? 2 : opens >= 0.28 && Math.random() < 0.7 ? 1 : 0;
    const {
      track,
      seconds,
      lands,
      walks: unclipped,
      leaps,
      pops,
    } = jump({
      floor,
      side,
      limit: 45,
      wind: way.wind * jitter(),
      push: way.push * jitter(),
      hop: 1.2 + Math.random() * 2.4,
      opens,
      flips,
      ready: LEAP_READY,
      sink,
      glide: square ? 2 + Math.random() * 1.4 : 0,
      sideways: square ? 1.15 : undefined,
    });
    // In the water they're swimming as soon as they're down.
    const down = at(track, lands);
    const wet = aimsWet && lake(x + down.jx * perM, surface).wet;
    const walks = wet ? lands + 0.2 : unclipped;
    const jumper: Jumper = {
      id: ++jumperId.current,
      wet,
      look,
      x,
      y,
      perM,
      track,
      seconds,
      leaps,
      pops,
      lands,
      walks,
    };
    if (!onJump(jumper)) return false;
    // The push off rocks the basket the other way.
    const sway = (deg: number, duration: number) =>
      withTiming(deg, { duration, easing: Easing.inOut(Easing.sin) });
    rock.set(
      withDelay(
        leaps * 1000,
        withSequence(
          withTiming(side * 5, { duration: 260, easing: Easing.out(Easing.quad) }),
          sway(-side * 3, 1000),
          sway(side * 1.4, 1000),
          sway(-side * 0.5, 1000),
          sway(0, 900),
        ),
      ),
    );
    lighter.set(
      withDelay(
        leaps * 1000,
        withSequence(
          withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 6000, easing: Easing.inOut(Easing.quad) }),
        ),
      ),
    );
    return true;
  };

  /** The next in the basket goes, a moment after the last; with no spot free, none do. */
  const goNext = () => {
    next.current = null;
    if (queued.current === 0) return;
    if (!leap()) {
      // Every spot by the fire's taken: whoever's waiting climbs back down, rather than leaping
      // later as the party thins out.
      queued.current = 0;
      setWaiting(0);
      return;
    }
    queued.current -= 1;
    setWaiting(queued.current);
    next.current = setTimeout(goNext, LEAP_GAP);
  };
  /**
   * A tap on someone's canopy: they cut away from it `seconds` after their leap's tap, and drop,
   * into the lake if it's below them, or onto the hills.
   */
  const cutLoose = (jumper: Jumper, seconds: number) => {
    const surface = 415;
    const below = (bx: number) => {
      const water = lake(bx, surface);
      return water.wet ? water.y : hills(bx);
    };
    const { x, y, perM } = jumper;
    const now = at(jumper.track, seconds);
    // Never a floor above where their feet already are.
    const feet = y + (now.jy + LEGS_M) * perM;
    const floor = (m: number) => (Math.max(below(x + m * perM), feet + 2) - y) / perM;
    const fall = cutAway(jumper, seconds, floor, 1.2);
    const down = at(fall.track, fall.lands);
    const wet = lake(x + down.jx * perM, surface).wet;
    onCut(jumper.id, seconds, {
      ...jumper,
      track: fall.track,
      seconds: fall.seconds,
      lands: fall.lands,
      walks: wet ? fall.lands + 0.2 : fall.walks,
      wet,
    });
  };

  const board = () => {
    boing.set(
      withSequence(
        withTiming(1, { duration: 70, easing: Easing.out(Easing.quad) }),
        withTiming(-0.6, { duration: 110, easing: Easing.inOut(Easing.quad) }),
        withTiming(0.25, { duration: 110, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 140, easing: Easing.inOut(Easing.quad) }),
      ),
    );
    roar.set(
      withSequence(
        withTiming(1, { duration: 40 }),
        withTiming(0, { duration: 380, easing: Easing.in(Easing.quad) }),
      ),
    );
    if (queued.current >= BASKET_MOST) return;
    queued.current += 1;
    setWaiting(queued.current);
    if (!next.current) goNext();
  };
  // The latest cutLoose, behind a steady function for the skydivers, which are memoized.
  const cutting = useRef(cutLoose);
  useEffect(() => {
    taps.current.tap = board;
    cutting.current = cutLoose;
  });
  const cutThem = useCallback(
    (jumper: Jumper, seconds: number) => cutting.current(jumper, seconds),
    [],
  );
  // Someone climbing in over the rim tips the basket their way as it takes their weight.
  useAnimatedReaction(
    () => rope.aboard.value,
    (now, was) => {
      if (was === null || now === was) return;
      rock.set(
        withSequence(
          withTiming(-3, { duration: 220, easing: Easing.out(Easing.quad) }),
          withTiming(1.5, { duration: 700, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 800, easing: Easing.inOut(Easing.sin) }),
        ),
      );
    },
  );

  return (
    <>
      {/* The rope and whoever's on it, under the basket, which hides them as they climb in. */}
      <RopeLine rope={rope} float={float} color={ROPE} />
      {rope.climbers.map((climber) => (
        <RopeClimberFigure key={climber.id} climber={climber} float={float} palette={palette} />
      ))}
      <Animated.View style={[styles.abs, { left, top, width: size, height: 120 * k }, floating]}>
        <Svg width={size} height={120 * k} viewBox="0 0 80 120">
          <Defs>
            <ClipPath id={`${id}-envelope`}>
              <Path d="M40 4 C62 4 76 20 76 40 C76 60 58 72 52 84 L28 84 C22 72 4 60 4 40 C4 20 18 4 40 4 Z" />
            </ClipPath>
            <LinearGradient id={`${id}-shade`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#000" stopOpacity={0} />
              <Stop offset="0.6" stopColor="#000" stopOpacity={0} />
              <Stop offset="1" stopColor="#000" stopOpacity={0.3} />
            </LinearGradient>
          </Defs>
          <G clipPath={`url(#${id}-envelope)`}>
            <Rect width="80" height="90" fill="#f6c453" />
            <Path
              d="M14 0 C2 30 8 60 28 90 L36 90 C22 60 20 30 28 0 Z M52 0 C60 30 58 60 44 90 L52 90 C72 60 78 30 66 0 Z"
              fill="#2dd4bf"
            />
            <Path d="M28 0 C20 30 22 60 36 90 L44 90 C58 60 60 30 52 0 Z" fill="#fbf3dc" />
            <Rect width="80" height="90" fill={`url(#${id}-shade)`} />
          </G>
          <Path
            d="M29 84 L33 100 M51 84 L47 100 M40 84 L40 100"
            stroke="#cfe3de"
            strokeWidth={1}
            opacity={0.7}
          />
          <Rect x="32" y="99" width="16" height="12" rx="2" fill="#8a5a33" />
          <Rect x="32" y="99" width="16" height="3" rx="1" fill="#a66f3f" />
        </Svg>
        <Animated.View
          style={[
            styles.abs,
            {
              left: 36.6 * k,
              top: 86.6 * k,
              width: 6.8 * k,
              height: 6.8 * k,
              borderRadius: 3.4 * k,
              backgroundColor: '#ffb347',
            },
            burner,
          ]}
        />
        {/* Who's waiting their turn, heads over the rim. */}
        {Array.from({ length: Math.min(waiting, BASKET_HEADS.length) }, (_, i) => (
          <Animated.View
            key={i}
            entering={ZoomIn.springify().damping(9)}
            pointerEvents="none"
            style={[styles.abs, { left: (BASKET_HEADS[i] - 2) * k, top: 94 * k }]}
          >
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
                backgroundColor: JUMPSUIT,
              }}
            />
          </Animated.View>
        ))}
        <Balloonist rope={rope} k={k} palette={palette} />
        {playful ? (
          <TapTarget
            testID="scenery-balloon"
            onPress={() => {
              taps.current.last = pressedAt();
              board();
            }}
          />
        ) : null}
      </Animated.View>
      {jumpers.map(({ jumper, caught, cut }) => (
        <Parachuter
          key={jumper.id}
          jumper={jumper}
          caught={caught}
          cut={cut}
          onCut={playful && cut === undefined && caught === undefined ? cutThem : undefined}
          balloonRef={taps}
          palette={palette}
        />
      ))}
    </>
  );
}

/** The land itself, which never moves: mountains, hills and lake, the shore with its cabin, tent and road. */
function Land({
  id,
  palette,
  dusk,
  landW,
  landH,
  ridge,
}: {
  id: string;
  palette: g.Palette;
  dusk: boolean;
  landW: number;
  landH: number;
  /** The ridge's little pines, left out while the wildfire draws each on its own (./Wildfire.tsx). */
  ridge: boolean;
}) {
  const c = palette;
  const { paths } = g;
  return (
    <Svg width={landW} height={landH} viewBox={`0 0 ${g.W} ${g.H}`} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`${id}-far`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.farTop} />
          <Stop offset="0.45" stopColor={c.far} />
        </LinearGradient>
        <LinearGradient id={`${id}-lake`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.lakeTop} />
          <Stop offset="0.12" stopColor={c.lakeMid} />
          <Stop offset="1" stopColor={c.lakeLow} />
        </LinearGradient>
        <ClipPath id={`${id}-lake-clip`}>
          <Path d={paths.lake} />
        </ClipPath>
      </Defs>
      <Path d={paths.far} fill={`url(#${id}-far)`} />
      <Path d={paths.snow} fill={c.snow} opacity={c.snowOpacity} />
      <Path d={paths.mid} fill={c.mid} />
      {ridge ? <Path d={paths.ridgePines} fill={c.mid} /> : null}
      <Path d={paths.lake} fill={`url(#${id}-lake)`} />
      <G clipPath={`url(#${id}-lake-clip)`}>
        <Path
          d={paths.waterLines}
          stroke={c.shine}
          strokeWidth={1.1}
          strokeLinecap="round"
          opacity={0.28}
        />
      </G>
      <Path d={paths.waterline} fill="none" stroke={c.shine} strokeWidth={1.4} opacity={0.5} />
      <Path d={paths.near} fill={c.near} />
      <Path d={paths.reeds} fill="none" stroke={c.near} strokeWidth={2.4} strokeLinecap="round" />
      {/* The dock is drawn over this, over the boat's rings (Dock). */}
      <Path d={paths.tent} fill={c.tent} />
      <Path d={paths.tentDoor} fill={dusk ? '#f6c453' : '#7a3b22'} opacity={dusk ? 0.45 : 0.55} />
      <Path d={paths.post} stroke={c.silhouette} strokeWidth={4} />
      <Path d={paths.lights} fill="none" stroke={c.silhouette} strokeWidth={1.2} />
      <Path d={paths.logs} stroke="#5a3820" strokeWidth={4} strokeLinecap="round" />
      {/* The pines about the cabin, and the cabin, are drawn over this (Woods). */}
      {/* Past the land's foot, so the ground under it can't show as a line once scaled. */}
      <Rect x={0} y={g.H - ROAD} width={g.W} height={ROAD + 4} fill={c.road} />
      <Rect x={0} y={g.H - ROAD} width={g.W} height={2} fill={c.roadEdge} />
    </Svg>
  );
}

/** The dock (geometry.ts `paths.dock`), `shift` right of where it's drawn (./framing.ts). */
function Dock({ k, palette, shift }: { k: number; palette: g.Palette; shift: number }) {
  const { paths } = g;
  return (
    <Piece box={[580 + shift, 404, 54, 52]} k={k}>
      <G transform={`translate(${shift} 0)`}>
        <Path d={paths.dock} fill={palette.dock} />
        <Path d={paths.dockPlanks} stroke={palette.plank} strokeWidth={1} />
        <Path d={paths.dockPosts} stroke={palette.dock} strokeWidth={3} />
      </G>
    </Piece>
  );
}

/**
 * The cabin's lights on, with smoke curling from the chimney: someone's home. Lamplight fills the
 * windows and spills round them onto the walls and the grass, a line of it shows at the door, and
 * the glow breathes a little, as a fire or a lamp does.
 */
function CabinLit({
  k,
  clock,
  palette,
  dusk,
  id,
  stroll,
}: {
  k: number;
  clock: SharedValue<number>;
  palette: g.Palette;
  dusk: boolean;
  id: string;
  /** Out walking (./Castle.tsx), its light goes with it, and its smoke from wherever it was. */
  stroll: Stroll;
}) {
  const { cabin } = g;
  const { door } = cabin;
  const panes: [number, number, number, number] = [cabin.x, cabin.y - 40, cabin.w, 40];
  const halo: [number, number, number, number] = [cabin.x - 36, cabin.y - 64, cabin.w + 72, 92];
  // By day the lamps are on but the sun outshines them, so the glow is a hint.
  const strength = dusk ? 1 : 0.4;
  const breathe = useAnimatedStyle(() => ({
    opacity:
      0.8 + 0.12 * wave(cycle(clock.value, 4_000)) + 0.08 * wave(cycle(clock.value, 1_500, 600)),
  }));
  return (
    <>
      {SMOKE.map((offset, i) => (
        <Puff
          key={i}
          k={k}
          clock={clock}
          offset={offset}
          dusk={dusk}
          id={`${id}-puff${i}`}
          stroll={stroll}
        />
      ))}
      <Carried k={k} stroll={stroll}>
        <Animated.View style={[spot(halo, k), breathe]} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox={halo.join(' ')}>
            <Defs>
              <RadialGradient id={`${id}-lamp`}>
                <Stop offset="0" stopColor="#ffc35c" stopOpacity={0.75 * strength} />
                <Stop offset="0.45" stopColor="#ffb04a" stopOpacity={0.3 * strength} />
                <Stop offset="1" stopColor="#ff9f3d" stopOpacity={0} />
              </RadialGradient>
              <RadialGradient id={`${id}-pool`}>
                <Stop offset="0" stopColor="#ffb04a" stopOpacity={0.45 * strength} />
                <Stop offset="1" stopColor="#ffb04a" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            {/* Light lying on the grass in front, then round each window. */}
            <Rect
              x={cabin.x - 26}
              y={cabin.y - 8}
              width={cabin.w + 52}
              height={30}
              fill={`url(#${id}-pool)`}
            />
            {cabin.windows.map((w, i) => (
              <Rect
                key={i}
                x={w.x - 22}
                y={w.y - 20}
                width={w.w + 44}
                height={w.h + 40}
                fill={`url(#${id}-lamp)`}
              />
            ))}
          </Svg>
        </Animated.View>
        <Piece box={panes} k={k}>
          <Defs>
            <LinearGradient id={`${id}-pane`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#ffe6a8" />
              <Stop offset="1" stopColor="#f3a93c" />
            </LinearGradient>
          </Defs>
          {cabin.windows.map((w, i) => (
            <Rect
              key={i}
              x={w.x}
              y={w.y}
              width={w.w}
              height={w.h}
              rx={1.5}
              fill={`url(#${id}-pane)`}
              opacity={dusk ? 1 : 0.9}
            />
          ))}
          {cabin.windows.map((w, i) => (
            <Path
              key={`f${i}`}
              d={`M${w.x + w.w / 2} ${w.y} V${w.y + w.h} M${w.x} ${w.y + w.h / 2} H${w.x + w.w}`}
              stroke={palette.walls}
              strokeWidth={1.6}
            />
          ))}
          {/* The door left ajar: a line of lamplight down its edge. Drawn over the glow, in wood. */}
          <Rect
            x={door.x}
            y={door.y}
            width={door.w}
            height={door.h}
            rx={1.5}
            fill={dusk ? '#21180f' : palette.door}
          />
          <Rect
            x={door.x + door.w - 3}
            y={door.y + 1}
            width={2.2}
            height={door.h - 1}
            fill="#ffd27a"
            opacity={dusk ? 0.95 : 0.7}
          />
        </Piece>
      </Carried>
    </>
  );
}

/** When in the smoke's cycle each puff leaves the chimney, so there's always a plume. */
const SMOKE_PERIOD = 8_000;
const SMOKE = Array.from({ length: 8 }, (_, i) => (i * SMOKE_PERIOD) / 8);

/**
 * A puff of chimney smoke: it leaves the chimney small, rises, swells and thins out, swaying a
 * little and bending off with the wind the higher it gets.
 */
function Puff({
  k,
  clock,
  offset,
  dusk,
  id,
  stroll: { w: walked },
}: {
  k: number;
  clock: SharedValue<number>;
  offset: number;
  dusk: boolean;
  id: string;
  stroll: Stroll;
}) {
  const size = 34 * k;
  const style = useAnimatedStyle(() => {
    const t = cycle(clock.value, SMOKE_PERIOD, offset);
    const sway = Math.sin(t * Math.PI * 2.4 + offset / 1000) * size * 0.14 * t;
    // From wherever the chimney was when it left it, if the cabin's out walking.
    const w = walked.value;
    const from = bodyAt(w < 0 ? -1 : w - t * SMOKE_PERIOD);
    return {
      opacity: t < 0.03 ? t / 0.03 : Math.pow(1 - (t - 0.03) / 0.97, 1.4),
      transform: [
        { translateX: from.dx * k + t * t * size * 2.2 + sway },
        { translateY: from.dy * k - t * size * 3.4 },
        { scale: 0.4 + t * 2 },
      ],
    };
  });
  const color = dusk ? '#c9d6d3' : '#f3f0eb';
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        {
          // Its middle on the chimney's mouth.
          left: g.cabin.smoke.x * k - size / 2,
          top: (g.cabin.smoke.y + 4) * k - size / 2,
          width: size,
          height: size,
        },
        style,
      ]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 10 10">
        <Defs>
          <RadialGradient id={id} cx="5" cy="5" r="5" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={dusk ? 0.55 : 0.9} />
            <Stop offset="0.55" stopColor={color} stopOpacity={dusk ? 0.3 : 0.5} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx="5" cy="5" r="5" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** The glow round the fire, on the ground. */
function Hearth({
  k,
  clock,
  dusk,
  id,
  doused,
  fury,
  kick,
}: {
  k: number;
  clock: SharedValue<number>;
  dusk: boolean;
  id: string;
  /** Put out, the glow goes all but dark. */
  doused: SharedValue<number>;
  /** Raging (./Wildfire.tsx), it spreads wider, and a tap's punch (`kick`) throws it out. */
  fury: SharedValue<number>;
  kick: SharedValue<number>;
}) {
  const { fire } = g;
  const glow = 300;
  const hearth = useAnimatedStyle(() => {
    const spread = 0.7 * fury.value + 0.2 * kick.value;
    return {
      opacity: (0.8 + 0.2 * wave(cycle(clock.value, 2_400))) * (1 - 0.85 * doused.value),
      transform: spread === 0 ? UNMOVED : [{ scale: 1 + spread }],
    };
  });
  return (
    <Animated.View
      style={[spot([fire.x - glow / 2, fire.y - 8 - glow / 2, glow, glow], k), hearth]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={`${id}-hearth`} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#ff9646" stopOpacity={dusk ? 0.42 : 0.22} />
            <Stop offset="0.55" stopColor="#ff9646" stopOpacity={dusk ? 0.1 : 0.05} />
            <Stop offset="1" stopColor="#ff9646" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="50" r="50" fill={`url(#${id}-hearth)`} />
      </Svg>
    </Animated.View>
  );
}

function Fire({
  k,
  clock,
  flare,
  doused,
  fury,
  kick,
}: {
  k: number;
  clock: SharedValue<number>;
  /** Cheered (a skydiver joining), the flames flare up to 1.4 times their size. */
  flare: SharedValue<number>;
  /** Put out, they're gone, and they come back up from the embers. */
  doused: SharedValue<number>;
  /**
   * Stoked (./Wildfire.tsx), they burn hotter rather than bigger: a little taller, and the bright
   * tongue and the pale core swell inside the outer one until the fire's mostly white and yellow.
   */
  fury: SharedValue<number>;
  /** Each tap's punch: the flames jump up, narrowing, and drop back. */
  kick: SharedValue<number>;
}) {
  const { fire } = g;
  const outer = useAnimatedStyle(() => {
    const t = wave(cycle(clock.value, 1_000));
    const f = (1 + 0.4 * flare.value) * (1 - doused.value);
    const wide = f * (1 + 0.1 * fury.value) * (1 - 0.1 * kick.value);
    const tall = f * (1 + 0.35 * fury.value) * (1 + 0.32 * kick.value);
    return { transform: [{ scaleX: (1 - t * 0.1) * wide }, { scaleY: (1 + t * 0.12) * tall }] };
  });
  const inner = useAnimatedStyle(() => {
    const t = wave(cycle(clock.value, 600, 300));
    const f = (1 + 0.4 * flare.value) * (1 - doused.value);
    const hot = 1 + 0.28 * fury.value + 0.08 * kick.value;
    const wide = f * hot * (1 + 0.1 * fury.value) * (1 - 0.1 * kick.value);
    const tall = f * hot * (1 + 0.35 * fury.value) * (1 + 0.38 * kick.value);
    return { transform: [{ scaleX: (1 - t * 0.12) * wide }, { scaleY: (1 + t * 0.15) * tall }] };
  });
  const core = useAnimatedStyle(() => {
    const hot = 0.6 * fury.value + 0.25 * kick.value;
    if (hot === 0) return CORE;
    return { transform: [{ scaleX: 0.85 * (1 + hot) }, { scaleY: 0.8 * (1 + 1.2 * hot) }] };
  });
  const flameBox: [number, number, number, number] = [fire.x - 15, fire.y - 30, 30, 34];
  return (
    <>
      <Animated.View style={[spot(flameBox, k), styles.fromBottom, outer]}>
        <FlameArt part="outer" />
      </Animated.View>
      <Animated.View style={[spot(flameBox, k), styles.fromBottom, inner]}>
        <FlameArt part="inner" />
        <Animated.View style={[StyleSheet.absoluteFill, styles.fromBottom, core]}>
          <FlameArt part="core" />
        </Animated.View>
      </Animated.View>
      {[0, 1, 2].map((i) => (
        <Ember key={i} k={k} clock={clock} offset={i * 1_000} dx={(i - 1) * 4} doused={doused} />
      ))}
    </>
  );
}

function Ember({
  k,
  clock,
  offset,
  dx,
  doused,
}: {
  k: number;
  clock: SharedValue<number>;
  offset: number;
  dx: number;
  doused: SharedValue<number>;
}) {
  const size = Math.max(2, 4 * k);
  const style = useAnimatedStyle(() => {
    const t = cycle(clock.value, 3_000, offset);
    return {
      opacity: (t < 0.1 ? t * 10 : 1 - t) * (1 - doused.value),
      transform: [{ translateX: t * 14 * k }, { translateY: -t * 60 * k }],
    };
  });
  return (
    <Animated.View
      style={[
        styles.abs,
        {
          left: (g.fire.x + dx) * k,
          top: (g.fire.y - 22) * k,
          width: size,
          height: size,
          borderRadius: size,
          backgroundColor: '#ffc46b',
        },
        style,
      ]}
    />
  );
}

/**
 * A group's people round the fire (./gathering.ts): one for each who has joined (at least two), the second
 * toasting a marshmallow and the third waving, then whoever hasn't joined yet a little apart and
 * dimmer, and a count for anyone there's no place for. The lights come on while everyone's
 * settled up. Someone who arrives while the scene is up fades in.
 */
function Gathered({
  k,
  clock,
  slow,
  palette,
  dusk,
  gathering,
  settled,
  laugh,
}: {
  k: number;
  clock: SharedValue<number>;
  /** The slow clock, for the lights. */
  slow: SharedValue<number>;
  palette: g.Palette;
  dusk: boolean;
  gathering: Gathering;
  settled: boolean;
  laugh: SharedValue<number>;
}) {
  const { seated, apart, more, moreX } = seat(gathering);
  const fontSize = Math.max(10, 15 * k);
  return (
    <>
      {SEATS.slice(0, seated).map((place, i) => (
        <Joins key={`seat-${i}`} settled={settled} testID="scenery-person">
          <Laughing k={k} clock={clock} laugh={laugh} phase={i * 1.7}>
            <Friend k={k} palette={palette} friend={place} />
            {i === TOASTER ? <Marshmallow k={k} clock={clock} palette={palette} /> : null}
            {i === WAVER ? <Wave k={k} clock={clock} palette={palette} /> : null}
          </Laughing>
        </Joins>
      ))}
      {APART.slice(0, apart).map((place, i) => (
        <Joins key={`apart-${i}`} settled={settled} testID="scenery-waiting" dim>
          <Friend k={k} palette={palette} friend={place} />
        </Joins>
      ))}
      {more > 0 ? (
        <Joins settled={settled}>
          <Text
            style={[
              styles.more,
              {
                // Right-aligned to its x, so a longer count grows away from the people.
                left: moreX * k - 6 * fontSize,
                width: 6 * fontSize,
                top: (g.ground(moreX) - 22) * k - fontSize / 2,
                fontSize,
                lineHeight: fontSize * 1.2,
                color: dusk ? palette.bird : palette.silhouette,
              },
            ]}
            testID="scenery-more"
          >
            {`+${more}`}
          </Text>
        </Joins>
      ) : null}
      {gathering.lit ? (
        <Joins settled={settled} testID="scenery-lights">
          <Bulbs k={k} clock={slow} />
        </Joins>
      ) : null}
    </>
  );
}

/** Someone or something arriving: faded in when the scene was already up, else simply there. */
function Joins({
  settled,
  dim = false,
  testID,
  children,
}: {
  settled: boolean;
  dim?: boolean;
  testID?: string;
  children: ReactNode;
}) {
  // Kept from the first render: only arriving after the scene opened fades in.
  const [arriving] = useState(settled);
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, dim ? styles.dim : null]}
      pointerEvents="none"
      entering={arriving ? FadeIn.duration(1400) : undefined}
      testID={testID}
    >
      {children}
    </Animated.View>
  );
}

/** Someone by the fire, shaking with laughter while `laugh` is up (./Alien.tsx's antics). */
function Laughing({
  k,
  clock,
  laugh,
  phase,
  children,
}: {
  k: number;
  clock: SharedValue<number>;
  laugh: SharedValue<number>;
  /** Each their own, so they don't laugh in step. */
  phase: number;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    if (laugh.value === 0) return AT_REST;
    return {
      transform: [
        {
          translateY:
            -Math.abs(Math.sin((clock.value / 1000) * (16 + phase) + phase)) *
            2.6 *
            k *
            laugh.value,
        },
      ],
    };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {children}
    </Animated.View>
  );
}

function Friend({
  k,
  palette,
  friend,
}: {
  k: number;
  palette: g.Palette;
  friend: { x: number; body: string; head: { cx: number; cy: number; r: number } };
}) {
  const top = friend.head.cy - friend.head.r - 1;
  const box: [number, number, number, number] = [
    friend.x - 14,
    top,
    30,
    g.ground(friend.x) + 3 - top,
  ];
  return (
    <Piece box={box} k={k}>
      <Path d={friend.body} fill={palette.silhouette} />
      <Circle cx={friend.head.cx} cy={friend.head.cy} r={friend.head.r} fill={palette.silhouette} />
    </Piece>
  );
}

/** The string lights from the post to the tent, each bulb glowing in turn. */
function Bulbs({ k, clock }: { k: number; clock: SharedValue<number> }) {
  const colors = ['#9ff0e1', '#ffb0a0', '#ffe08a'];
  return (
    <>
      {g.bulbs.map(([x, y], i) => (
        <Bulb key={i} k={k} clock={clock} x={x} y={y + 3} color={colors[i % 3]} offset={i * 370} />
      ))}
    </>
  );
}

function Bulb({
  k,
  clock,
  x,
  y,
  color,
  offset,
}: {
  k: number;
  clock: SharedValue<number>;
  x: number;
  y: number;
  color: string;
  offset: number;
}) {
  const size = Math.max(4, 8 * k);
  const style = useAnimatedStyle(() => ({
    opacity: 0.35 + 0.65 * wave(cycle(clock.value, 3_000, offset)),
  }));
  return (
    <Animated.View
      style={[
        styles.abs,
        {
          left: x * k - size / 2,
          top: y * k - size / 2,
          width: size,
          height: size,
          borderRadius: size,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/** The friend on the fire's right toasts a marshmallow on a stick, turning it now and then. */
function Marshmallow({
  k,
  clock,
  palette,
}: {
  k: number;
  clock: SharedValue<number>;
  palette: g.Palette;
}) {
  const friend = g.friends[1];
  const hand = { x: friend.x - 6, y: g.ground(friend.x) - 17 };
  const tip = { x: g.fire.x + 11, y: g.fire.y - 19 };
  const box: [number, number, number, number] = [
    tip.x - 5,
    tip.y - 6,
    hand.x - tip.x + 8,
    hand.y - tip.y + 9,
  ];
  const turn = useAnimatedStyle(() => {
    const t = cycle(clock.value, 4_000);
    return { transform: [{ rotate: `${Math.sin(t * Math.PI * 2) * 5}deg` }] };
  });
  const glow = useAnimatedStyle(() => ({ opacity: 0.55 + 0.45 * wave(cycle(clock.value, 2_000)) }));
  return (
    <Animated.View style={[spot(box, k), styles.fromBottomRight, turn]}>
      <Svg width="100%" height="100%" viewBox={box.join(' ')}>
        <Path
          d={`M${hand.x} ${hand.y} L${tip.x + 2} ${tip.y + 1}`}
          stroke={palette.silhouette}
          strokeWidth={1.4}
          strokeLinecap="round"
        />
        <Rect x={tip.x - 4} y={tip.y - 3} width={6} height={5} rx={2} fill="#f6e7c8" />
      </Svg>
      <Animated.View
        style={[
          styles.abs,
          {
            left: 0,
            top: 0,
            width: 5 * k,
            height: 5 * k,
            borderRadius: 3 * k,
            backgroundColor: '#d98b3a',
          },
          glow,
        ]}
      />
    </Animated.View>
  );
}

/** The friend at the back waves now and then: three quick waves, then a rest. */
function Wave({
  k,
  clock,
  palette,
}: {
  k: number;
  clock: SharedValue<number>;
  palette: g.Palette;
}) {
  const friend = g.friends[2];
  const ground = g.ground(friend.x) + 1;
  const shoulder = { x: friend.x + 4, y: ground - 20 };
  const box: [number, number, number, number] = [shoulder.x - 2, shoulder.y - 17, 14, 19];
  const style = useAnimatedStyle(() => {
    const t = cycle(clock.value, 6_000);
    const waving = t < 0.3;
    if (!waving) return { opacity: Math.max(0, 1 - (t - 0.3) * 8), transform: UNMOVED };
    return { opacity: 1, transform: [{ rotate: `${Math.sin((t / 0.3) * Math.PI * 6) * 22}deg` }] };
  });
  return (
    <Animated.View style={[spot(box, k), styles.fromBottomLeft, style]}>
      <Svg width="100%" height="100%" viewBox={box.join(' ')}>
        <Path
          d={`M${shoulder.x} ${shoulder.y} L${shoulder.x + 4} ${shoulder.y - 8} L${shoulder.x + 6} ${shoulder.y - 15}`}
          stroke={palette.silhouette}
          strokeWidth={3.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
}

/** Butterflies over the meadow in the daytime, flapping as they wander. */
function Butterflies({ k, clock }: { k: number; clock: SharedValue<number> }) {
  const flock = [
    { x: 1010, y: 330, color: '#f59e0b', offset: 0 },
    { x: 1180, y: 300, color: '#ec4899', offset: 4_000 },
    { x: 860, y: 360, color: '#8b5cf6', offset: 8_000 },
  ];
  return (
    <>
      {flock.map((b, i) => (
        <Butterfly key={i} k={k} clock={clock} {...b} />
      ))}
    </>
  );
}

function Butterfly({
  k,
  clock,
  x,
  y,
  color,
  offset,
}: {
  k: number;
  clock: SharedValue<number>;
  x: number;
  y: number;
  color: string;
  offset: number;
}) {
  const size = Math.max(7, 14 * k);
  const path = useAnimatedStyle(() => {
    const t = cycle(clock.value, 12_000, offset) * Math.PI * 2;
    return {
      transform: [
        { translateX: Math.sin(t) * 40 * k },
        { translateY: Math.sin(t * 2) * 14 * k - Math.abs(Math.sin(t * 3)) * 6 * k },
      ],
    };
  });
  const flap = useAnimatedStyle(() => ({
    transform: [
      { scaleX: 0.25 + 0.75 * Math.abs(Math.sin(cycle(clock.value, 400, offset) * Math.PI)) },
    ],
  }));
  return (
    <Animated.View
      style={[styles.abs, { left: x * k, top: y * k, width: size, height: size }, path]}
    >
      <Animated.View style={flap}>
        <Svg width={size} height={size} viewBox="0 0 20 20">
          <Path
            d="M10 10 C6 2 0 3 1 8 C2 12 7 12 10 10 Z M10 10 C14 2 20 3 19 8 C18 12 13 12 10 10 Z"
            fill={color}
          />
          <Path
            d="M10 10 C7 14 4 18 7 18 C9 18 10 13 10 10 Z M10 10 C13 14 16 18 13 18 C11 18 10 13 10 10 Z"
            fill={color}
            opacity={0.8}
          />
          <Rect x={9.4} y={6} width={1.2} height={9} rx={0.6} fill="#3f2d1a" />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

function Fireflies({ k, clock }: { k: number; clock: SharedValue<number> }) {
  return (
    <>
      {g.fireflies.slice(0, 7).map((f, i) => (
        <Firefly key={i} k={k} clock={clock} x={f.x} y={f.y} offset={i * 1_700} />
      ))}
    </>
  );
}

function Firefly({
  k,
  clock,
  x,
  y,
  offset,
}: {
  k: number;
  clock: SharedValue<number>;
  x: number;
  y: number;
  offset: number;
}) {
  const size = Math.max(2.5, 6 * k);
  const style = useAnimatedStyle(() => {
    const drift = wave(cycle(clock.value, 12_000, offset));
    return {
      opacity: 0.15 + 0.85 * wave(cycle(clock.value, 4_000, offset)),
      transform: [{ translateX: (drift - 0.5) * 40 * k }, { translateY: (0.5 - drift) * 30 * k }],
    };
  });
  return (
    <Animated.View
      style={[
        styles.abs,
        {
          left: x * k,
          top: y * k,
          width: size,
          height: size,
          borderRadius: size,
          backgroundColor: '#fff1a8',
        },
        style,
      ]}
    />
  );
}

const OUT_OF_SIGHT = { opacity: 0 };
const GONE = { opacity: 0, transform: UNMOVED };
const HOME = { opacity: 1, transform: UNMOVED };
/** The van on its springs, at the end of a leap. */
const LANDED = { y: 0, rotate: 0, scaleX: 1, scaleY: 1 };
/** The middle of the van's body, across its drawing. */
const MID = (VAN.back + VAN.front) / 2;
/** How far up a thief's beam it starts to shrink into their saucer. */
const SHRINKS = 0.55;

/**
 * The Wallyt van: teal and cream, with a board on the roof. It drives by on the sign-in screen,
 * pulls in and parks on the code screen, and stays parked after that. An alien can steal it
 * (./Alien.tsx), through `handleRef`.
 */
function Van({
  k,
  clock,
  stage,
  dusk,
  landLeft,
  landTop,
  bandWidth,
  landH,
  reduceMotion,
  playful,
  handleRef,
  flock,
  blaze,
  fireStamp,
  burning,
}: {
  k: number;
  clock: SharedValue<number>;
  stage: SceneStage;
  dusk: boolean;
  landLeft: number;
  landTop: number;
  bandWidth: number;
  landH: number;
  reduceMotion: boolean;
  playful: boolean;
  handleRef: RefObject<VanHandle | null>;
  /** The flock, which it knocks about when it's thrown through it. */
  flock: RefObject<FlockHandle | null>;
  /** The wildfire's time and whether it's on: its fire trucks run into the van (./brigade.ts). */
  blaze: SharedValue<number>;
  /** The frame the fire's time last moved on in (./Wildfire.tsx `stamp`). */
  fireStamp: SharedValue<number>;
  burning: boolean;
}) {
  const driving = vanDriving(stage);
  // Its headlights, at dusk, while it's on the move or just in.
  const lit = dusk && (driving || stage === 'code');
  const w = VAN.w * k;
  const h = VAN.h * k;
  // In the land's own points: from just off the band's left edge to just off its right.
  const offLeft = -landLeft - w;
  const offRight = -landLeft + bandWidth + w * 0.2;
  const parked = VAN_PARK_X * k;
  // How fast it drives by, in points a ms.
  const driveSpeed = (offRight - offLeft) / (0.75 * DRIVE_MS);
  const arrival = useSharedValue(arrivesAt(stage, 'vanParked') && !reduceMotion ? 0 : 1);
  useEffect(() => {
    if (arrival.value < 1)
      arrival.set(withTiming(1, { duration: 2_800, easing: Easing.out(Easing.cubic) }));
  }, [arrival]);

  // Once it's been picked up, it stays where it was taken from (`base`) until it's back on its way.
  const taken = useSharedValue(0);
  const base = useSharedValue(0);
  // Hidden while it's in a thief's saucer (./Alien.tsx).
  const away = useSharedValue(0);
  // Parked, it's where it is every frame (see AT_REST).
  const inSpot = { opacity: 1, transform: [{ translateX: parked }] };
  const style = useAnimatedStyle(() => {
    if (taken.value) return { opacity: 1, transform: [{ translateX: base.value }] };
    if (driving) {
      const t = cycle(clock.value, DRIVE_MS, 4_000);
      // Out of sight between drives.
      if (t >= 0.75) return OUT_OF_SIGHT;
      const bounce = wave(cycle(clock.value, 600)) * 1.2 * k;
      return {
        opacity: 1,
        transform: [
          { translateX: offLeft + (offRight - offLeft) * (t / 0.75) },
          { translateY: -bounce },
        ],
      };
    }
    const a = arrival.value;
    if (a >= 1) return inSpot;
    const bounce = wave(cycle(clock.value, 600)) * 1.2 * k;
    return {
      opacity: 1,
      transform: [{ translateX: offLeft + (parked - offLeft) * a }, { translateY: -bounce }],
    };
  });

  // Tapped, it hops; held, it squats on its springs and trembles, and let go, it leaps, higher the
  // longer it was held (./moves.ts). Each move runs from 0 to 1; at 1 it's at rest.
  const hop = useSharedValue(1);
  const leap = useSharedValue(1);
  const leapTo = useSharedValue(1);
  const charge = useSharedValue(0);
  // A hard landing squashes it on its springs.
  const squash = useSharedValue(0);
  const pressedAt = useRef(0);
  const springs = useAnimatedStyle(() => {
    const c = charge.value;
    const s = squash.value;
    if (hop.value >= 1 && leap.value >= 1 && c === 0 && s === 0) return AT_REST;
    const a = pose(HOP, hop.value);
    const b = leap.value >= 1 ? LANDED : pose(leapFrames(leapTo.value), leap.value);
    const rattle = c > 0.05 && cycle(clock.value, 120) < 0.5 ? -0.012 * c : 0;
    return {
      transform: [
        { translateY: (a.y + b.y + rattle) * h },
        { rotate: `${a.rotate + b.rotate}deg` },
        { scaleX: a.scaleX * b.scaleX * (1 + (CHARGED.scaleX - 1) * c) * (1 + 0.12 * s) },
        { scaleY: a.scaleY * b.scaleY * (1 + (CHARGED.scaleY - 1) * c) * (1 - 0.2 * s) },
      ],
    };
  });
  const hopOnce = () => {
    hop.set(0);
    hop.set(withTiming(1, { duration: HOP_MS, easing: Easing.linear }));
  };
  const leapAfter = (heldMs: number) => {
    // The leap starts from the squat, so the springs let go at once.
    charge.set(0);
    leapTo.set(leapHeight(heldMs));
    leap.set(0);
    leap.set(withTiming(1, { duration: LEAP_MS, easing: Easing.linear }));
  };

  // Picked up and moved, it follows the hand, a little behind and swinging the way it's pulled;
  // flicked, it flies off faster than the hand was going and tumbles, bouncing off the band's
  // edges and top and off the road (./moves.ts `tumble`), then rights itself and drives back to
  // its spot, or, driving by, carries on out of the band and comes round again as before. While
  // the woods burn the fire trucks are solid, and it watches for them. All of it runs a frame at a
  // time on the UI thread (./vanMotion.ts), in the same frames the trucks are drawn in; the
  // touches, on the JS thread, only start it and say where the hand is.
  // Where it is from where it was taken, in the land's units, and how it's moving.
  const fly = useSharedValue<Thrown>(AT_SPOT);
  const mode = useSharedValue<VanMode>(null);
  const still = useSharedValue(0);
  // Where the hand has it, while it's held.
  const handAt = useSharedValue<{ x: number; y: number } | null>(null);
  // How far it can go from where it was taken: the band's edges and top.
  const room = useSharedValue<Room>({ left: 0, right: 0, top: 0 });
  // A thief's after it (./Alien.tsx): it waits where it comes to rest for their saucer, which it
  // tells where it is (`seen`, in the band's points), and whose beam, once it's open on it, pulls
  // it in under the saucer and up into it (`tractor`, where its middle goes, in the band's points);
  // and how far up the beam it is, 0 to 1, as it shrinks into the saucer at the top.
  const thief = useSharedValue(false);
  const tractor = useSharedValue<{ x: number; y: number } | null>(null);
  const seen = useSharedValue<VanSeen>({ x: 0, state: 0 });
  const rise = useSharedValue(0);
  const rejoin = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Where it was picked up and where the hand has it now, in the land's units, and how fast the
  // hand is going.
  const grab = useRef<{
    fromX: number;
    fromY: number;
    x: number;
    y: number;
    pageX: number;
    pageY: number;
    lastX: number;
    lastY: number;
    t: number;
    vx: number;
    vy: number;
    moved: boolean;
  } | null>(null);
  // How fast it drives by, in the land's units a frame.
  const drive = (driveSpeed * 16.7) / k;

  // What it does on the UI thread, the same functions from render to render (the frame callback
  // that runs them registers again whenever they change).
  const ui = useMemo(() => {
    /** Puts it where `t` says, sending nothing if that's where it is. */
    const place = (t: Thrown) => {
      'worklet';
      const was = fly.value;
      if (
        t.x !== was.x ||
        t.y !== was.y ||
        t.turn !== was.turn ||
        t.vx !== was.vx ||
        t.vy !== was.vy ||
        t.spin !== was.spin
      )
        fly.set(t);
    };
    /** Takes it from wherever it's driving or parked, so it can be thrown about from there. False
     * while it's out of sight between drives, unless it's wanted `anyway`: then it's just off the
     * band's left edge, about to come round. */
    const take = (anyway?: boolean) => {
      'worklet';
      if (taken.value) return true;
      let at: number;
      if (driving) {
        const t = cycle(clock.value, DRIVE_MS, 4_000);
        if (t >= 0.75 && !anyway) return false;
        at = t >= 0.75 ? offLeft : offLeft + (offRight - offLeft) * (t / 0.75);
      } else at = offLeft + (parked - offLeft) * arrival.value;
      cancelAnimation(arrival);
      arrival.set(1);
      base.set(at);
      taken.set(1);
      room.set({
        left: Math.min(0, (-landLeft - at) / k),
        right: Math.max(0, (-landLeft + bandWidth - w - at) / k),
        top: Math.min(0, (-landTop - (landH - VAN_FOOT * k - h)) / k),
      });
      place(AT_SPOT);
      return true;
    };
    /** Back where the scene puts it: parked, or driving by. */
    const release = () => {
      'worklet';
      mode.set(null);
      handAt.set(null);
      still.set(0);
      place(AT_SPOT);
      taken.set(0);
    };
    const thud = (speed: number) => {
      'worklet';
      squash.set(
        withSequence(
          withTiming(Math.min(1, speed / 18), { duration: 70, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 280, easing: Easing.out(Easing.quad) }),
        ),
      );
    };
    return { place, take, release, thud };
  }, [
    fly,
    mode,
    still,
    handAt,
    room,
    taken,
    base,
    arrival,
    squash,
    clock,
    driving,
    offLeft,
    offRight,
    parked,
    landLeft,
    landTop,
    landH,
    bandWidth,
    w,
    h,
    k,
  ]);

  // What the UI thread hands back to this one.
  const ticker = useRef<FrameCallback | null>(null);
  // How many times it's been started, and the last it was told to stop at: a stop from before the
  // latest start is stale.
  const starts = useRef(0);
  const woke = useSharedValue(0);
  const slept = useSharedValue(0);
  const idle = useCallback((at: number) => {
    if (at === starts.current) ticker.current?.setActive(false);
  }, []);
  const release = useCallback(() => {
    clearTimeout(rejoin.current);
    scheduleOnUI(ui.release);
  }, [ui]);
  const rejoinIn = useCallback(
    (ms: number) => {
      clearTimeout(rejoin.current);
      rejoin.current = setTimeout(release, ms);
    },
    [release],
  );
  const dropped = useCallback(() => {
    grab.current = null;
  }, []);
  // Thrown or swung through the flock, it knocks the birds it hits about.
  const swat = useCallback(
    (body: VanBody, vx: number, vy: number) => flock.current?.bump(body, vx, vy),
    [flock],
  );

  /** A frame of it moving by itself, and of watching for the fire trucks while the woods burn. */
  const step = useCallback(
    ({ timeSincePreviousFrame, timestamp }: FrameInfo) => {
      'worklet';
      const dt = Math.min(timeSincePreviousFrame ?? 16.7, 50);
      const f = dt / 16.7;
      // The fire's time the trucks are drawn at in this frame, whether or not its own frame
      // callback has moved it on yet.
      const b = blaze.value;
      const fire = b < 0 ? -1 : fireStamp.value === timestamp ? b : b + dt;
      const out = trucksOut(fire);
      // Parked, the first truck in runs into it and knocks it flying; driving by, it pulls up a
      // good way off from them and waits (or one bonks it on the way). It never goes behind them.
      if (out && mode.value === null && !taken.value && !thief.value) {
        if (driving) {
          if (ui.take(true)) {
            // Short of where they'll stop, it pulls up to wait; past it, it drives on into them.
            const short = base.value / k + VAN.front < STOPS[0] - 40;
            ui.place(short ? AT_SPOT : { ...AT_SPOT, vx: drive });
            mode.set(short ? 'aside' : 'free');
            still.set(0);
          }
        } else if (
          arrival.value === 1 &&
          knock({ left: VAN_PARK_X, y: 0, was: 0, vx: 0, vy: 0 }, fire) &&
          ui.take()
        ) {
          mode.set('free');
          still.set(0);
        }
      }
      const was = mode.value;
      if (was !== null) {
        const at = base.value;
        // A thief's beam, from the band's points to the land's units from where it was taken.
        const p = thief.value ? tractor.value : null;
        const beam = p
          ? {
              x: (p.x - landLeft - at) / k - MID,
              y: (p.y - (landTop + landH - VAN_FOOT * k - h / 2)) / k,
            }
          : null;
        const next = stepVan(
          { mode: was, at: fly.value, still: still.value },
          {
            base: at / k,
            room: room.value,
            fire,
            hand: handAt.value,
            driving,
            home: (parked - at) / k,
            drive,
            gone: (offRight - at) / k,
            thief: thief.value,
            beam,
          },
          f,
        );
        const s = next.state;
        mode.set(s.mode);
        still.set(s.still);
        ui.place(s.at);
        if (next.thud) ui.thud(next.thud);
        if (next.dropped) {
          handAt.set(null);
          scheduleOnRN(dropped);
        }
        const t = s.at;
        if ((was === 'held' || was === 'free') && Math.hypot(t.vx, t.vy) >= 1.5) {
          scheduleOnRN(
            swat,
            {
              cx: landLeft + at + t.x * k + w / 2,
              cy: landTop + landH - VAN_FOOT * k - h / 2 + t.y * k,
              turn: t.turn,
              left: VAN.back * k - w / 2,
              right: VAN.front * k - w / 2,
              top: -h / 2,
              bottom: h / 2,
            },
            (t.vx * k) / 16.7,
            (t.vy * k) / 16.7,
          );
        }
        const r = s.mode === 'beamed' && beam ? upBeam(s.at.y, beam.y) : 0;
        if (r !== rise.value) rise.set(r);
        if (thief.value) {
          const x = landLeft + at + (t.x + MID) * k;
          const state = s.mode === 'aboard' ? 2 : s.mode === 'beamed' ? 1 : 0;
          if (x !== seen.value.x || state !== seen.value.state) seen.set({ x, state });
        }
        if (next.done === 'home') ui.release();
        else if (next.done === 'aboard') away.set(1);
        else if (next.done === 'out') {
          // Back on the road when it next comes round.
          const left = 0.75 - cycle(clock.value, DRIVE_MS, 4_000);
          scheduleOnRN(rejoinIn, Math.max(0, left) * DRIVE_MS);
        }
      }
      // Nothing to do till it's started again.
      const resting = mode.value === null || mode.value === 'aboard';
      if (resting && !out && slept.value !== woke.value) {
        slept.set(woke.value);
        scheduleOnRN(idle, woke.value);
      }
    },
    [
      ui,
      blaze,
      fireStamp,
      mode,
      still,
      fly,
      handAt,
      room,
      base,
      taken,
      thief,
      tractor,
      seen,
      rise,
      arrival,
      away,
      clock,
      woke,
      slept,
      driving,
      drive,
      parked,
      offRight,
      landLeft,
      landTop,
      landH,
      w,
      h,
      k,
      dropped,
      swat,
      rejoinIn,
      idle,
    ],
  );
  const frames = useFrameCallback(step, false);
  useEffect(() => {
    ticker.current = frames;
  }, [frames]);
  /** Starts it, after `job` (a worklet) has run on the UI thread with `args`. */
  const go = useCallback(
    <A extends unknown[]>(job?: (...args: A) => void, ...args: A) => {
      const n = (starts.current += 1);
      if (job) scheduleOnUI(job, ...args);
      woke.set(n);
      frames.setActive(true);
    },
    [woke, frames],
  );
  // A new screen (driving by, or parked) puts it back.
  const releasing = useRef(release);
  useEffect(() => {
    releasing.current = release;
  });
  useEffect(() => {
    const putBack = releasing;
    return () => putBack.current();
  }, [driving]);
  // While the woods burn, it watches for the fire trucks.
  useEffect(() => {
    if (burning) go();
  }, [burning, go]);

  const pickUp = (event: GestureResponderEvent) => {
    const { pageX, pageY, timestamp } = event.nativeEvent;
    // Caught on the way: it's in the hand at once. (Read from the UI thread, once a touch.)
    const caught = mode.get() !== null;
    const t = fly.get();
    grab.current = {
      fromX: t.x,
      fromY: t.y,
      x: t.x,
      y: t.y,
      pageX,
      pageY,
      lastX: pageX,
      lastY: pageY,
      t: timestamp,
      vx: 0,
      vy: 0,
      moved: caught,
    };
    if (caught) {
      go(
        (x: number, y: number) => {
          'worklet';
          if (!taken.value) return;
          handAt.set({ x, y });
          mode.set('held');
          still.set(0);
        },
        t.x,
        t.y,
      );
      return;
    }
    pressedAt.current = Date.now();
    charge.set(withTiming(1, { duration: 450, easing: Easing.bezier(0.2, 0.7, 0.3, 1) }));
  };
  const pull = (event: GestureResponderEvent) => {
    const held = grab.current;
    if (!held) return;
    const { pageX, pageY, timestamp } = event.nativeEvent;
    const dx = pageX - held.pageX;
    const dy = pageY - held.pageY;
    held.x = held.fromX + dx / k;
    held.y = held.fromY + dy / k;
    if (!held.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      held.moved = true;
      charge.set(withTiming(0, { duration: 120 }));
      go(
        (x: number, y: number) => {
          'worklet';
          if (!ui.take()) return;
          handAt.set({ x, y });
          mode.set('held');
          still.set(0);
        },
        held.x,
        held.y,
      );
    } else handAt.set({ x: held.x, y: held.y });
    // The hand's own speed, in the land's units a frame, smoothed over the last few moves: a
    // flick is how fast the hand was going as it let go.
    const dt = Math.max(8, timestamp - held.t);
    held.vx = held.vx * 0.4 + ((pageX - held.lastX) / k / dt) * 16.7 * 0.6;
    held.vy = held.vy * 0.4 + ((pageY - held.lastY) / k / dt) * 16.7 * 0.6;
    held.lastX = pageX;
    held.lastY = pageY;
    held.t = timestamp;
  };
  // While a finger's on it, the screen under it doesn't scroll (ui/scrollLock.tsx): a drag or a
  // flick moves the van, not the page. The web's `touch-action` (styles.grabbable) does it there.
  const lockScroll = useScrollLock();
  const holding = useRef(false);
  const hold = (on: boolean) => {
    if (Platform.OS === 'web' || holding.current === on) return;
    holding.current = on;
    lockScroll(on);
  };
  // Let go for it if it goes (or stops taking touches) while it's held.
  useEffect(
    () => () => {
      if (!holding.current) return;
      holding.current = false;
      lockScroll(false);
    },
    [playful, lockScroll],
  );
  // `tapped` is false when something else takes the touch: no hop or leap then.
  const letGo = (event: GestureResponderEvent, tapped: boolean) => {
    hold(false);
    const held = grab.current;
    grab.current = null;
    if (!held) return;
    if (!held.moved) {
      charge.set(withTiming(0, { duration: 120 }));
      if (!tapped) return;
      const heldMs = Date.now() - pressedAt.current;
      if (heldMs < HOLD_MS) hopOnce();
      else leapAfter(heldMs);
      return;
    }
    // A hand that stopped before letting go just drops it.
    const paused = event.nativeEvent.timestamp - held.t > 80;
    const off = paused ? { vx: 0, vy: 0, spin: 0 } : throwVan(held.vx, held.vy);
    go(
      (vx: number, vy: number, spin: number) => {
        'worklet';
        if (mode.value !== 'held') return;
        fly.set({ ...fly.value, vx, vy, spin });
        handAt.set(null);
        mode.set('free');
        still.set(0);
      },
      off.vx,
      off.vy,
      off.spin,
    );
  };
  // The responder system's own props: the van takes the touch and keeps it while it's dragged.
  // Granted, it answers true, which on Android keeps the scroll views round it from taking the
  // touch (as PanResponder does); iOS has no such block, so the scroll lock does it there.
  const hand = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (event: GestureResponderEvent) => {
      hold(true);
      pickUp(event);
      return true;
    },
    onResponderMove: pull,
    onResponderRelease: (event: GestureResponderEvent) => letGo(event, true),
    onResponderTerminate: (event: GestureResponderEvent) => letGo(event, false),
  };
  // A thief's after it: it takes no touches till it's back. Driving by, it pulls over into its
  // spot for them first (or comes round from the band's left edge if it's between drives); parked,
  // it waits there. Either way it's theirs to chase down wherever it ends up (./vanMotion.ts). Once
  // they've gone with it, it falls out of the sky onto its spot, bounces and rights itself, and
  // driving by, goes on its way from there.
  const [stolen, setStolen] = useState(false);
  const isStolen = useRef(false);
  useEffect(() => {
    handleRef.current = {
      // Read from the UI thread, once a tap on the moon.
      free: () =>
        !isStolen.current &&
        !taken.get() &&
        mode.get() === null &&
        (driving || arrival.get() === 1),
      link: { pull: tractor, seen },
      steal: () => {
        release();
        isStolen.current = true;
        setStolen(true);
        go(() => {
          'worklet';
          ui.take(true);
          thief.set(true);
          tractor.set(null);
          rise.set(0);
          seen.set({ x: landLeft + base.value + (fly.value.x + MID) * k, state: 0 });
          mode.set(driving ? 'pull' : 'free');
          still.set(0);
        });
      },
      back: (drop) => {
        if (!isStolen.current) return;
        isStolen.current = false;
        setStolen(false);
        clearTimeout(rejoin.current);
        go(
          (dropped: boolean, spin: number) => {
            'worklet';
            thief.set(false);
            tractor.set(null);
            rise.set(0);
            // Not taken up yet (the visit was cut short): it's left to itself where it is.
            if (mode.value !== 'aboard') {
              still.set(0);
              return;
            }
            away.set(0);
            if (!dropped) {
              ui.release();
              return;
            }
            // From just over the band's top, so it falls in from out of sight, onto its spot;
            // driving by, it carries on its way from there.
            const from = room.value.top - VAN.h - 10;
            room.set({ ...room.value, top: from });
            ui.place({ x: (parked - base.value) / k, y: from, vx: 0, vy: 0, turn: 0, spin });
            mode.set('free');
            still.set(0);
          },
          drop,
          Math.random() < 0.5 ? -5 : 5,
        );
      },
    };
  });

  const thrown = useAnimatedStyle(() => {
    const t = fly.value;
    if (t.x === 0 && t.y === 0 && t.turn === 0) return away.value ? GONE : HOME;
    // Rolling along the road on its springs while it's away from its spot.
    const rolling = t.y === 0 && t.x !== 0 ? wave(cycle(clock.value, 600)) * 1.2 * k : 0;
    // Near the top of a thief's beam, shrinking into the saucer about its body's middle, and gone.
    const r = rise.value;
    if (r > SHRINKS) {
      const e = Math.min(1, (r - SHRINKS) / (1 - SHRINKS));
      const scale = 1 - 0.85 * e * e * (3 - 2 * e);
      return {
        opacity: away.value ? 0 : 1 - Math.max(0, (r - 0.88) / 0.12),
        transform: [
          { translateX: t.x * k + (MID - VAN.w / 2) * k * (1 - scale) },
          { translateY: t.y * k },
          { rotate: `${t.turn}deg` },
          { scale },
        ],
      };
    }
    return {
      opacity: away.value ? 0 : 1,
      transform: [
        { translateX: t.x * k },
        { translateY: t.y * k - rolling },
        { rotate: `${t.turn}deg` },
      ],
    };
  });

  return (
    <Animated.View
      style={[styles.abs, { left: 0, top: landH - VAN_FOOT * k - h, width: w, height: h }, style]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, thrown]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.fromBottom, springs]}>
          <VanArt w={w} h={h} beam={lit} />
        </Animated.View>
        {playful && !stolen ? (
          <View
            testID="scenery-van"
            style={[StyleSheet.absoluteFill, styles.grabbable]}
            {...hand}
          />
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  band: { overflow: 'hidden' },
  panel: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
  land: { position: 'absolute' },
  road: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  abs: { position: 'absolute' },
  dim: { opacity: 0.4 },
  more: { position: 'absolute', textAlign: 'right', fontWeight: '600' },
  star: { position: 'absolute', backgroundColor: STARLIGHT },
  fromFoot: { transformOrigin: '50% 100%' },
  fromBottom: { transformOrigin: 'bottom' },
  // A hand that grabs, no text selection while it's dragged, and a touch on it that never pans the
  // page (a phone's browser scrolled the page instead of moving the van): the web's own, outside
  // React Native's style types.
  grabbable:
    Platform.OS === 'web'
      ? ({ cursor: 'grab', userSelect: 'none', touchAction: 'none' } as unknown as ViewStyle)
      : {},
  // A long press on the scene (a phone's browser, between taps on its things) selected one of its
  // drawings and offered Copy and Select all; nothing in it is text to copy.
  unselectable:
    Platform.OS === 'web'
      ? ({ userSelect: 'none', WebkitTouchCallout: 'none' } as unknown as ViewStyle)
      : {},
  fromBottomRight: { transformOrigin: 'right bottom' },
  fromBottomLeft: { transformOrigin: 'left bottom' },
});
