// React Native's packages reach for `global`, which Metro gives every module and a browser
// doesn't have: here it's the browser's own. Imported before anything of the scene's.
const browser = globalThis as typeof globalThis & { global?: typeof globalThis };
browser.global ??= globalThis;

export {};
