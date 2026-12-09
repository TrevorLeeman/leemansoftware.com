// The Wallyt van's size and parking spot, shared by the van itself (./Scenery.tsx) and the alien
// who steals it (./ufo.ts, ./Alien.tsx). Pure numbers, with no app imports, so vitest can load it.

/** The van's drawing (./VanArt.tsx), in its own units: its body runs from `back` to `front`
 * (the rest, ahead of it, is room for its headlights' beam), facing right, the driver's window
 * over `door`. */
export const VAN = { w: 170, h: 76, back: 6, front: 123, door: 98 };
/** Where the van parks, in the land's units (its drawing's left edge), and how high its foot is
 * off the land's bottom. One land unit is one of the drawing's. */
export const VAN_PARK_X = 1130;
export const VAN_FOOT = 12;
