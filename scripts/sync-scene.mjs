// Copies the Wallyt app's evening scene (wallyt: src/features/scenery) into src/scene, unchanged,
// so Wallyt's page draws the very scene the app's sign-in screen does. Run it after the scene
// changes in the app:
//
//   node scripts/sync-scene.mjs [path to the wallyt repo, default ~/Documents/wallyt]
//
// The tests, the scene themes (./preview) and the first-run layout (FirstRun.tsx) stay behind: the
// site's own stand-ins for what the scene reaches outside its folder for are in src/scene-host, and
// astro.config.mjs points the scene's imports at them.
//
// Only what's listed in SITE below is changed on the way, each change checked: if the app's code
// has moved on so one no longer fits, this stops and says so, and nothing is copied.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const repo = resolve(process.argv[2] ?? join(homedir(), 'Documents/wallyt'));
const from = join(repo, 'src/features/scenery');
const to = resolve(import.meta.dirname, '../src/scene');
const LEFT = new Set(['FirstRun.tsx']);

/**
 * The site's changes. On the app's sign-in screen the balloon is up in the sky's top left; on the
 * site the words stand there, so it floats where src/scene-host/balloon.ts puts it. Everything
 * that follows the balloon (the skydivers leaving it, the rope it drops) is worked out from the
 * same place.
 */
const SITE = {
  'Scenery.tsx': [
    [
      "import { boxFor } from './rope';",
      "import { boxFor } from './rope';\nimport { balloonAt } from '../scene-host/balloon';",
    ],
    [
      'const balloon = boxFor(width * 0.07, height * 0.08, sky * 0.16);',
      'const balloon = boxFor(...balloonAt(width, height, sky * 0.16));',
    ],
  ],
};

const files = readdirSync(from, { withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
  .map((entry) => entry.name)
  .filter((name) => !/\.test\.tsx?$/.test(name) && !LEFT.has(name));

const changed = new Map(
  Object.entries(SITE).map(([name, edits]) => {
    let text = readFileSync(join(from, name), 'utf8');
    for (const [find, replace] of edits) {
      if (text.split(find).length !== 2) {
        console.error(`${name} no longer has, exactly once:\n  ${find}\nCopied nothing; see SITE in ${import.meta.filename}.`);
        process.exit(1);
      }
      text = text.replace(find, replace);
    }
    return [name, text];
  }),
);

rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const name of files) {
  if (changed.has(name)) writeFileSync(join(to, name), changed.get(name));
  else copyFileSync(join(from, name), join(to, name));
}
// The scene themes stay behind; what Scenery.tsx imports of them is the site's stand-in.
mkdirSync(join(to, 'preview'));
for (const name of ['ThemePreview.ts', 'themes.ts']) {
  writeFileSync(join(to, 'preview', name), "// Written by scripts/sync-scene.mjs.\nexport * from '../../scene-host/preview';\n");
}
console.log(`Copied ${files.length} files from ${from} to ${to}`);
