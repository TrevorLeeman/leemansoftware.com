// The evening inside the app (docs/decisions.md #123): on a group's home, its Balances when
// everyone's settled up, and an invite, the people round the fire are that group's own. One
// silhouette sits by the fire for each person who has joined, never fewer than two, so nobody's
// alone at it; people added who haven't joined
// yet sit a little apart, dimmer; anyone the shore can't seat is a "+3" beside them. The string
// lights come on while everyone's settled up.
//
// Pure, with no app imports, so vitest can load it.
import { sitter } from './geometry';

export interface Gathering {
  /** People in the group who have joined (an account on a live row). */
  joined: number;
  /** People added who haven't joined yet. */
  waiting: number;
  /** The string lights: on while everyone's settled up. */
  lit: boolean;
}

/**
 * The places round the fire, in the order people take them. The first three are the first-run
 * scene's own friends (geometry.ts `friends`): the second toasts a marshmallow and the third
 * waves. The rest fill out along the shore, either side.
 */
export const SEATS = [
  sitter(872, 1),
  sitter(962, -1),
  sitter(985, -1),
  sitter(846, 1),
  sitter(1008, -1),
  sitter(822, 1),
];

/** Where people who haven't joined yet sit, a little apart toward the lake, facing the fire. */
export const APART = [sitter(786, 1), sitter(762, 1)];

/** The seat that holds the marshmallow, and the one that waves. */
export const TOASTER = 1;
export const WAVER = 2;

export interface Seating {
  /** How many of SEATS are taken. */
  seated: number;
  /** How many of APART are taken. */
  apart: number;
  /** Everyone there's no place for, shown as a count. */
  more: number;
  /** Where the count goes: the land's x just left of the leftmost person drawn. */
  moreX: number;
}

/** The fewest people drawn by the fire, so a group of one isn't sitting there alone. */
export const AT_LEAST = 2;

export function seat({ joined, waiting }: Pick<Gathering, 'joined' | 'waiting'>): Seating {
  const j = Math.max(0, Math.floor(joined));
  const w = Math.max(0, Math.floor(waiting));
  const seated = Math.min(Math.max(j, AT_LEAST), SEATS.length);
  const apart = Math.min(w, APART.length);
  const drawn = [...SEATS.slice(0, seated), ...APART.slice(0, apart)];
  const leftmost = drawn.length ? Math.min(...drawn.map((person) => person.x)) : SEATS[0].x;
  return { seated, apart, more: Math.max(0, j - seated) + (w - apart), moreX: leftmost - 14 };
}

/** The gathering for a group's people: live rows only, joined when they have an account. */
export function gatheringOf(
  members: readonly { user: string; archived?: boolean }[],
  lit: boolean,
): Gathering {
  const live = members.filter((member) => !member.archived);
  const joined = live.filter((member) => member.user !== '').length;
  return { joined, waiting: live.length - joined, lit };
}
