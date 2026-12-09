// How the first-run scene fills in as someone gets started (docs/product.md "Sign-up"): each screen
// shows a little more of the evening than the one before, and fades in what's new to it. Pure, so
// vitest can load it.
//
// - signIn: friends sit round the fire, one toasting a marshmallow, as the Wallyt van drives by,
//   and the cabin's windows are lit with smoke curling from its chimney, as on leemansoftware.com.
// - code: the van has parked by the cabin.
// - name: you join them by the fire.
// - group: the string lights come on over everyone.

export const SCENE_STAGES = ['signIn', 'code', 'name', 'group'] as const;
export type SceneStage = (typeof SCENE_STAGES)[number];

/** The screen each part of the scene first appears on. */
export const ARRIVES = {
  fire: 'signIn',
  friends: 'signIn',
  cabinLit: 'signIn',
  vanParked: 'code',
  you: 'name',
  lights: 'group',
} as const satisfies Record<string, SceneStage>;

export type ScenePart = keyof typeof ARRIVES;

const order = (stage: SceneStage) => SCENE_STAGES.indexOf(stage);

/** Whether a screen at `stage` shows `part`. */
export function shows(stage: SceneStage, part: ScenePart): boolean {
  return order(stage) >= order(ARRIVES[part]);
}

/** Whether `part` is new on this screen, and so fades in rather than already being there. */
export function arrivesAt(stage: SceneStage, part: ScenePart): boolean {
  return ARRIVES[part] === stage;
}

/** The van drives by until it parks. */
export function vanDriving(stage: SceneStage): boolean {
  return !shows(stage, 'vanParked');
}
