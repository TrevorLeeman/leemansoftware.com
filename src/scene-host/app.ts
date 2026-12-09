// The site's stand-ins for what the Wallyt app's scene (src/scene, copied from the app) reaches
// outside its own folder for. astro.config.mjs points the scene's imports of the app's modules
// here. On the site there's no group, no navigation and no theme to follow: the scene is always
// Wallyt's own, at dusk, always in view, and never under a sheet.

// '@/theme': the evening is a dusk, on the stage's own colour.
export function useTheme() {
  return { scheme: 'dark' as const, colors: { bg: '#030d0c' } };
}

// '@/ui': nothing on the web holds the scene still, and the web locks scrolling with
// `touch-action` rather than this (the scene only calls it on a phone).
export function useAndroidHoldsStill() {
  return false;
}
export function useScrollLock() {
  return (_on: boolean) => {};
}

// '@/api/queries': no group, so no scene picked for one.
export function useGroup(_id?: string) {
  return { data: undefined as { scene?: string } | undefined };
}

// '@/state/scenePreview': no scene theme picked for everywhere.
export function useScenePreviewStore<T>(select: (state: { theme: string | null }) => T): T {
  return select({ theme: null });
}

// 'expo-router': the page is always the one showing, with nothing over it.
const route = { key: 'site', name: 'site' };
const navigation = {
  addListener: (_event: string, _changed: () => void) => () => {},
  getState: () => ({ routes: [route] }),
};
export function useIsFocused() {
  return true;
}
export function useNavigation() {
  return navigation;
}
export function useRoute() {
  return route;
}
