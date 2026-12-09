// What the moon's visitors look like (./Alien.tsx): five kinds of alien, all big heads, big eyes
// with a shine in them, rosy cheeks and a smile, and one made of water, a little wave of it with a
// foaming crest, ripples and bubbles inside, and two bubbles for eyes. Each is drawn looking left,
// toward the fire, with their feet at the bottom middle; their waving arm is drawn apart, so it
// can move.
import type { ReactNode } from 'react';
import { Circle, Defs, Ellipse, LinearGradient, Path, Stop } from 'react-native-svg';

export const EYES = '#06191a';
export const LIGHT = '#ffd166';
const CHEEK = '#ff8fb1';
export const COLORS = ['#86e08a', '#b79cff', '#7cc8ff', '#ff9ed2', '#ffb86b', '#d6f36b'];
export const WATER = '#5cbdf0';
/** Each saucer's hull, its rim and its underside. */
export const HULLS = [
  ['#a9c4bf', '#dbe8e5', '#5f7a75'],
  ['#c3b2df', '#e7def5', '#6d5f88'],
  ['#e0c08e', '#f4e3c4', '#866a40'],
  ['#b4c2d4', '#e1e8f1', '#5c6b80'],
] as const;

/**
 * An alien, in a `w` by `h` drawing; `tall` times the first one's height. Their waving arm hangs
 * from `shoulder`, `reach` long and `thick` wide. `eyes` (centre and radii) are where they blink,
 * `mouth` where it falls open in an O, and `crown` the top of their head, for a party hat.
 */
export interface Kind {
  w: number;
  h: number;
  tall: number;
  shoulder: readonly [number, number];
  reach: number;
  thick: number;
  eyes: readonly (readonly [number, number, number, number])[];
  mouth?: readonly [number, number];
  crown: readonly [number, number];
  draw: (color: string, id: string) => ReactNode;
}

/** A shine in an eye: a big glint up and to the left, and a little one below. */
const shine = (x: number, y: number, r: number) => (
  <>
    <Circle cx={x - r * 0.35} cy={y - r * 0.4} r={r * 0.36} fill="#fff" />
    <Circle cx={x + r * 0.3} cy={y + r * 0.45} r={r * 0.16} fill="#fff" />
  </>
);

const cheeks = (a: readonly [number, number], b: readonly [number, number], r: number) => (
  <>
    <Ellipse cx={a[0]} cy={a[1]} rx={r} ry={r * 0.62} fill={CHEEK} opacity={0.55} />
    <Ellipse cx={b[0]} cy={b[1]} rx={r} ry={r * 0.62} fill={CHEEK} opacity={0.55} />
  </>
);

const smile = (x: number, y: number, w: number) => (
  <Path
    d={`M${x - w / 2} ${y} Q${x} ${y + w * 0.55} ${x + w / 2} ${y}`}
    stroke={EYES}
    strokeWidth={0.6}
    strokeLinecap="round"
    fill="none"
  />
);

export const KINDS: Kind[] = [
  // The first: two antennae, a big round head and two big eyes.
  {
    w: 16,
    h: 26,
    tall: 1,
    shoulder: [5.6, 15.4],
    reach: 5.4,
    thick: 1.7,
    eyes: [
      [4.7, 9.8, 1.9, 2.5],
      [9.3, 9.8, 1.9, 2.5],
    ],
    mouth: [7, 13.6],
    crown: [8, 3.9],
    draw: (c) => (
      <>
        <Path
          d="M5.8 4.8 L3.7 1.2 M10.2 4.8 L12.3 1.2 M6.8 21.2 L6.5 25.2 M9.2 21.2 L9.5 25.2 M10.6 15.6 L12.4 19.4"
          stroke={c}
          strokeWidth={1.6}
          strokeLinecap="round"
        />
        <Circle cx="3.7" cy="1.3" r="1.3" fill={LIGHT} />
        <Circle cx="12.3" cy="1.3" r="1.3" fill={LIGHT} />
        <Path
          d="M5.3 14.8 C4.7 17.2 4.7 19.8 5.5 21.6 L10.5 21.6 C11.3 19.8 11.3 17.2 10.7 14.8 Z"
          fill={c}
        />
        <Ellipse cx="8" cy="9.6" rx="7.2" ry="5.9" fill={c} />
        <Ellipse cx="4.7" cy="9.8" rx="1.9" ry="2.5" fill={EYES} />
        <Ellipse cx="9.3" cy="9.8" rx="1.9" ry="2.5" fill={EYES} />
        {shine(4.7, 9.8, 1.9)}
        {shine(9.3, 9.8, 1.9)}
        {cheeks([2.4, 12.6], [11.8, 12.6], 1.1)}
        {smile(7, 13.2, 2.2)}
      </>
    ),
  },
  // A round blob with one big eye and a single antenna.
  {
    w: 20,
    h: 20,
    tall: 0.85,
    shoulder: [3.6, 11.8],
    reach: 5,
    thick: 1.9,
    eyes: [[10, 9.2, 4.6, 4.6]],
    mouth: [10, 15.6],
    crown: [10, 3.4],
    draw: (c) => (
      <>
        <Path
          d="M10 3.5 C10.2 2.2 11 1.4 12 1.2 M16.4 11.8 L18.2 15.6"
          stroke={c}
          strokeWidth={1.6}
          strokeLinecap="round"
          fill="none"
        />
        <Circle cx="12" cy="1.2" r="1.2" fill={LIGHT} />
        <Ellipse cx="7" cy="19" rx="2.5" ry="1.1" fill={c} />
        <Ellipse cx="13" cy="19" rx="2.5" ry="1.1" fill={c} />
        <Path d="M3 18.8 C1.4 12 3.4 3.2 10 3.2 C16.6 3.2 18.6 12 17 18.8 Z" fill={c} />
        <Circle cx="10" cy="9.2" r="4.6" fill="#fff" />
        <Circle cx="8.8" cy="9.6" r="2.7" fill={EYES} />
        {shine(8.8, 9.6, 2.7)}
        {cheeks([4.6, 14], [15.4, 14], 1.3)}
        {smile(10, 15.2, 3)}
      </>
    ),
  },
  // Stretchy, with three eyes in a big round head.
  {
    w: 14,
    h: 30,
    tall: 1.15,
    shoulder: [5.4, 14.2],
    reach: 7.4,
    thick: 1.4,
    eyes: [
      [3.6, 7.2, 1.3, 1.3],
      [6.6, 6, 1.3, 1.3],
      [9.6, 7.2, 1.3, 1.3],
    ],
    mouth: [6.6, 10.6],
    crown: [7, 1.4],
    draw: (c) => (
      <>
        <Path
          d="M7 11 L7 13 M6.2 22.4 L5.6 29.4 M7.8 22.4 L8.4 29.4 M8.4 14.2 L10.4 21.6"
          stroke={c}
          strokeWidth={1.4}
          strokeLinecap="round"
        />
        <Path d="M5.4 12.6 C4.9 16 5.1 20 5.8 22.8 L8.2 22.8 C8.9 20 9.1 16 8.6 12.6 Z" fill={c} />
        <Ellipse cx="7" cy="6.6" rx="6.4" ry="5.4" fill={c} />
        {(
          [
            [3.6, 7.2],
            [6.6, 6],
            [9.6, 7.2],
          ] as const
        ).map(([x, y], i) => (
          <Circle key={i} cx={x} cy={y} r={1.3} fill={EYES} />
        ))}
        {shine(3.6, 7.2, 1.3)}
        {shine(6.6, 6, 1.3)}
        {shine(9.6, 7.2, 1.3)}
        {cheeks([2, 9.4], [11.6, 9.4], 0.9)}
        {smile(6.6, 10, 2)}
      </>
    ),
  },
  // A squid: a spotted dome on four wiggly tentacles, waving a fifth.
  {
    w: 20,
    h: 22,
    tall: 0.9,
    shoulder: [3.4, 12],
    reach: 6.2,
    thick: 1.9,
    eyes: [
      [7, 9.4, 2.4, 2.4],
      [12.4, 9.4, 2.4, 2.4],
    ],
    mouth: [9.6, 12.6],
    crown: [10, 4.2],
    draw: (c) => (
      <>
        <Path
          d="M5 12.5 C4 16 6 18 4.6 21.2 M8.4 13 C7.8 16.5 9.4 18.5 8.4 21.2 M12 13 C12.6 16.5 11 18.5 12 21.2 M15.4 12.5 C16.4 16 14.4 18 15.8 21.2"
          stroke={c}
          strokeWidth={1.9}
          strokeLinecap="round"
          fill="none"
        />
        <Path d="M2.4 13.6 C2.4 3.2 17.6 3.2 17.6 13.6 Z" fill={c} />
        <Circle cx="13.2" cy="5.6" r="0.9" fill="#000" opacity={0.13} />
        <Circle cx="15.6" cy="8.4" r="0.7" fill="#000" opacity={0.13} />
        <Circle cx="5.2" cy="6.4" r="0.6" fill="#000" opacity={0.13} />
        <Circle cx="7" cy="9.4" r="2.4" fill="#fff" />
        <Circle cx="12.4" cy="9.4" r="2.4" fill="#fff" />
        <Circle cx="6.3" cy="9.8" r="1.4" fill={EYES} />
        <Circle cx="11.7" cy="9.8" r="1.4" fill={EYES} />
        {shine(6.3, 9.8, 1.4)}
        {shine(11.7, 9.8, 1.4)}
        {cheeks([4, 12.4], [15.2, 12.4], 1.1)}
        {smile(9.6, 12.2, 2)}
      </>
    ),
  },
  // A big bulb of a head with great dark almond eyes, on a little body.
  {
    w: 18,
    h: 24,
    tall: 0.95,
    shoulder: [7.4, 15],
    reach: 4.8,
    thick: 1.3,
    eyes: [
      [5.2, 7.7, 2.6, 2],
      [12.8, 7.7, 2.6, 2],
    ],
    mouth: [8.6, 11.8],
    crown: [9, 1.2],
    draw: (c) => (
      <>
        <Path
          d="M8 19.5 L7.6 23.6 M10 19.5 L10.4 23.6 M10.8 15 L12.4 19.4"
          stroke={c}
          strokeWidth={1.3}
          strokeLinecap="round"
        />
        <Path d="M7.6 13.6 L10.4 13.6 L11 19.8 L7 19.8 Z" fill={c} />
        <Path
          d="M9 1 C15 1 17.5 5 16.5 9 C15.5 12.5 12 14 9 14 C6 14 2.5 12.5 1.5 9 C0.5 5 3 1 9 1 Z"
          fill={c}
        />
        <Path d="M2.6 7.6 C3.6 5.4 6.8 5.6 7.8 8 C6.6 9.9 3.4 9.7 2.6 7.6 Z" fill={EYES} />
        <Path d="M10.2 8 C11.2 5.6 14.4 5.4 15.4 7.6 C14.6 9.7 11.4 9.9 10.2 8 Z" fill={EYES} />
        <Ellipse cx="4.4" cy="7" rx="0.9" ry="0.6" fill="#fff" />
        <Ellipse cx="12" cy="7" rx="0.9" ry="0.6" fill="#fff" />
        <Circle cx="6.4" cy="8.6" r="0.3" fill="#fff" />
        <Circle cx="14" cy="8.6" r="0.3" fill="#fff" />
        {cheeks([3.4, 10.6], [14.2, 10.6], 1.1)}
        {smile(8.6, 11.4, 1.8)}
      </>
    ),
  },
];

/** One made of water: a little wave of it, curling over at the top. */
export const SPLASHER: Kind = {
  w: 18,
  h: 24,
  tall: 0.95,
  shoulder: [3.2, 14.4],
  reach: 4.6,
  thick: 1.9,
  eyes: [
    [6.6, 12, 1.8, 1.8],
    [10.6, 12, 1.8, 1.8],
  ],
  crown: [9.4, 3.2],
  draw: (_c, id) => (
    <>
      <Defs>
        <LinearGradient id={`${id}-water`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#c4f2ff" stopOpacity={0.95} />
          <Stop offset="0.55" stopColor="#5cbdf0" stopOpacity={0.9} />
          <Stop offset="1" stopColor="#2a7fd0" stopOpacity={0.9} />
        </LinearGradient>
      </Defs>
      {/* The body, its crest curling over. */}
      <Path
        d="M2.4 23.6 C0.8 19 1 13 3.4 9 C5.4 5.4 8.4 3 11.8 2.8 C14.8 2.6 16.8 4.4 17 6.8 C15.6 5.6 13.4 5.8 12.8 7.6 C15.6 8.8 17.4 12.4 17.2 16.8 C17 20.2 16.4 22.4 15.4 23.6 Z"
        fill={`url(#${id}-water)`}
      />
      {/* Ripples inside, a shine down its side, and foam on the crest. */}
      <Path
        d="M3.2 16.6 Q5.2 15.4 7.2 16.6 T11.2 16.6 T15.2 16.6 M2.8 20.4 Q4.8 19.2 6.8 20.4 T10.8 20.4 T14.8 20.4"
        stroke="#fff"
        strokeWidth={0.7}
        strokeLinecap="round"
        fill="none"
        opacity={0.5}
      />
      <Path
        d="M4.2 10.6 C4.8 8.8 6.2 7.2 7.8 6.4"
        stroke="#fff"
        strokeWidth={1.1}
        strokeLinecap="round"
        fill="none"
        opacity={0.75}
      />
      <Circle cx="16.4" cy="6.2" r="1.1" fill="#fff" />
      <Circle cx="15" cy="4.4" r="0.9" fill="#fff" />
      <Circle cx="13.2" cy="3.9" r="0.7" fill="#fff" />
      <Circle cx="17.2" cy="4.6" r="0.5" fill="#fff" opacity={0.8} />
      {/* Bubbles for eyes. */}
      <Circle cx="6.6" cy="12" r="1.8" fill="#eafaff" opacity={0.95} />
      <Circle cx="10.6" cy="12" r="1.8" fill="#eafaff" opacity={0.95} />
      <Circle cx="6.1" cy="12.3" r="0.85" fill={EYES} />
      <Circle cx="10.1" cy="12.3" r="0.85" fill={EYES} />
      <Circle cx="5.7" cy="11.7" r="0.32" fill="#fff" />
      <Circle cx="9.7" cy="11.7" r="0.32" fill="#fff" />
    </>
  ),
};
