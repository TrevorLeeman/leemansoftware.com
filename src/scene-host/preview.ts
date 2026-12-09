// Stands in for the app's scene themes (wallyt: src/features/scenery/preview), which only a
// group's settings pick: the site always draws Wallyt's own scene. scripts/sync-scene.mjs puts
// src/scene/preview/ThemePreview.ts and themes.ts in the app's places, passing these on.
export const THEME_PREVIEW = false;
export function ThemePreview(_props: Record<string, unknown>): null {
  return null;
}
export function sceneTheme(_id?: string | null): { id: string } | null {
  return null;
}
