// Where the balloon floats on the site's evening (src/scene/Scenery.tsx, as scripts/sync-scene.mjs
// changes it). On the app's sign-in screen it's up in the sky's top left; here the words stand
// there. Wherever it is, its rope comes straight down under it (src/scene/rope.ts ropeFoot), and
// that's where anyone the tent sends up it walks to: so it floats over the hills beyond the lake,
// well short of the lake's end, and they walk away round the lake and back toward the horizon to
// it, rather than over the meadow to a rope that came down by the fire.
//
// The land is placed as the scene places a panel's: the whole land across, at least half the
// stage's height of it, its middle in the middle. `size` is the balloon's width; its rope is tied
// 48 of the drawing's 80 across (src/scene/rope.ts).
const W = 1600;
const H = 480;
const TIED = 48 / 80;

/** Over the hills this far along the land, beyond the lake's far half. */
const WIDE_AT = 640;
/** On a phone, only the lake's near end shows: over the hills there, short of its end (850). */
const NARROW_AT = 770;

export function balloonAt(width: number, height: number, size: number): [left: number, top: number, size: number] {
  const landW = Math.max(width, (height * 0.5 * W) / H);
  const landLeft = (width - landW) / 2;
  const k = landW / W;
  const narrow = width <= 860;
  const tie = landLeft + (narrow ? NARROW_AT : WIDE_AT) * k;
  const left = Math.min(width - size - 12, Math.max(12, tie - TIED * size));
  // On a phone, up over the headline, in the sky beside the app's name.
  return [left, narrow ? height * 0.07 : height * 0.13, size];
}
