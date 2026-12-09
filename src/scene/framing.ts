// How a band frames the land: a group's (home, Balances when everyone's settled up, an invite) and
// the first run's (sign-in to the first group, on a phone or a narrow browser). How big it's drawn,
// which part of it is in the middle, and, on a narrow phone, where the dock is. Pure numbers, so
// vitest can load it (./framing.test.ts).
import * as g from './geometry';

/**
 * The band shows the land from this far down it (in the land's units), and at least this much of
 * it across, centred here, so the people round the fire are the size of the first-run scene's.
 */
export const GATHERING_LAND_SHOWN = 340;
const GATHERING_ACROSS = 1000;
const GATHERING_CENTRE = 960;

/**
 * What the band keeps in view, either end: the dock's foot (geometry.ts `paths.dock`), where
 * skydivers who land in the lake swim to, with some lake past it so it doesn't hug the band's
 * edge, and the cabin's eaves on the right, with a little room past them.
 */
const DOCK_FROM = 584 - 40;
const CABIN_TO = g.cabin.x + g.cabin.w + 12 + 8;
/**
 * On a band too narrow for both, the dock stands this much further right, nearer the fire (still
 * well out in the lake), and the band takes in from there to the cabin, drawn smaller if it has to
 * be. Moving the cabin instead would have put it by the tent, where the first saucer lands.
 */
export const NARROW_DOCK = 110;

export interface Framing {
  /** Points to the land's unit. */
  k: number;
  /** The land's x at the band's middle. */
  centre: number;
  /** How far right of where it's drawn the dock stands, in the land's units. */
  dock: number;
}

/**
 * The first run's band is framed on its height instead: the land drawn this many times the band's
 * height across, so the mountains' tops are just off its top edge, with the band's right edge this
 * far along it, past the cabin. The left edge falls where it may, and on a phone that was past the
 * dock, so the lake didn't show at all.
 */
const FIRST_RUN_LAND_PER_HEIGHT = 3.6;
const FIRST_RUN_RIGHT = 0.92 * g.W;

/** The first run's band, `width` points across, framed on `framed` points of height. */
export function firstRunFrame(width: number, framed: number): Framing {
  const k = Math.max(framed * FIRST_RUN_LAND_PER_HEIGHT, width / (FIRST_RUN_RIGHT / g.W)) / g.W;
  const seen = width / k;
  if (width <= 0 || FIRST_RUN_RIGHT - seen <= DOCK_FROM) {
    return { k, centre: FIRST_RUN_RIGHT - seen / 2, dock: 0 };
  }
  // As a group's band does: the dock nearer the fire, and the land smaller if it still won't fit.
  const across = Math.max(seen, FIRST_RUN_RIGHT - (DOCK_FROM + NARROW_DOCK));
  return { k: width / across, centre: FIRST_RUN_RIGHT - across / 2, dock: NARROW_DOCK };
}

/** A group's band, `width` points across, framed on `framed` points of height. */
export function gatheringFrame(width: number, framed: number): Framing {
  const k = Math.max(framed / GATHERING_LAND_SHOWN, width / GATHERING_ACROSS);
  if (width <= 0) return { k, centre: GATHERING_CENTRE, dock: 0 };
  const seen = width / k;
  // As near the fire as it can be with `from` to `to` in view, at `across` units shown.
  const fit = (from: number, to: number, across: number) =>
    Math.min(from + across / 2, Math.max(to - across / 2, GATHERING_CENTRE));
  if (seen >= CABIN_TO - DOCK_FROM) {
    return { k, centre: fit(DOCK_FROM, CABIN_TO, seen), dock: 0 };
  }
  const from = DOCK_FROM + NARROW_DOCK;
  const across = Math.max(seen, CABIN_TO - from);
  return { k: width / across, centre: fit(from, CABIN_TO, across), dock: NARROW_DOCK };
}
