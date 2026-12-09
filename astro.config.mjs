// @ts-check
import { fileURLToPath } from 'node:url';
import { transformAsync } from '@babel/core';
import { defineConfig } from 'astro/config';

/** @param {string} path */
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const scene = here('./src/scene/');
const host = here('./src/scene-host/');

/**
 * Wallyt's evening (src/scene) is the Wallyt app's own scene, copied unchanged (scripts/sync-scene.mjs)
 * and drawn with what the app's web build draws it with: React Native for Web, Reanimated and
 * React Native SVG. Reanimated needs its worklets compiled as the app's Babel config compiles them
 * for the web (wallyt: babel.config.js), each one told which shared values it reads, so this runs
 * the same plugin over the scene's files before Vite compiles their TypeScript.
 *
 * @returns {import('astro').ViteUserConfig['plugins']}
 */
function worklets() {
  return [{
    name: 'scene-worklets',
    enforce: 'pre',
    /** @param {string} code @param {string} id */
    async transform(code, id) {
      const file = id.split('?')[0];
      if (!file.startsWith(scene) || !/\.tsx?$/.test(file)) return null;
      const out = await transformAsync(code, {
        filename: file,
        babelrc: false,
        configFile: false,
        envName: 'production',
        parserOpts: { plugins: ['typescript', 'jsx'] },
        plugins: [['react-native-worklets/plugin', { omitNativeOnlyData: true }]],
        sourceMaps: true,
      });
      return out?.code ? { code: out.code, map: out.map } : null;
    },
  }];
}

/** What the scene reaches outside its folder for in the app, and the site's stand-ins for it. */
const standIns = [
  { find: /^react-native$/, replacement: 'react-native-web' },
  { find: /^(@\/theme|@\/ui|@\/api\/queries|@\/state\/scenePreview|expo-router)$/, replacement: `${host}app.ts` },
  { find: /^expo-haptics$/, replacement: `${host}haptics.ts` },
  { find: /^@react-native\/assets-registry\/registry$/, replacement: `${host}assets.ts` },
];

/** React Native's packages keep their web code in .web.js files, beside the phones'. */
const extensions = ['.web.tsx', '.web.ts', '.web.mjs', '.web.js', '.tsx', '.ts', '.mjs', '.js', '.jsx', '.json'];

export default defineConfig({
  site: 'https://leemansoftware.com',
  // A GitHub Pages project URL serves the site from /<repo>/; the deploy workflow passes that
  // path in. Builds without it (local, or a custom domain) serve from the root.
  base: process.env.BASE_PATH || '/',
  // Pages live at /wallyt/, as GitHub Pages serves them; see url() in src/url.ts.
  trailingSlash: 'always',
  vite: {
    plugins: worklets(),
    resolve: { alias: standIns, extensions },
    // The scene's JSX is React's (the site's own pages are Astro's).
    oxc: { jsx: { runtime: 'automatic', importSource: 'react' } },
    define: {
      __DEV__: 'false',
    },
    optimizeDeps: {
      include: ['react', 'react-dom/client', 'react-native-web', 'react-native-reanimated', 'react-native-svg', 'react-native-worklets'],
      // React Native's packages import the odd phone-only thing React Native for Web doesn't have
      // (TurboModuleRegistry, for one), from code the web never runs. Metro lets that be
      // undefined; so does this.
      rolldownOptions: { resolve: { extensions }, shimMissingExports: true },
    },
    build: {
      // The scene, with React, React Native for Web and Reanimated, is one script of about 790 KB
      // (250 KB gzipped), loaded after the page; the other pages' scripts are small.
      chunkSizeWarningLimit: 900,
      rolldownOptions: {
        shimMissingExports: true,
        onwarn(warning, warn) {
          // React Native's packages mark their modules "use client", for React's servers; there's
          // none here.
          if (warning.code === 'MODULE_LEVEL_DIRECTIVE') return;
          warn(warning);
        },
      },
    },
  },
});
