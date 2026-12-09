// Draws the Wallyt app's evening (src/scene, copied from the app) into Wallyt's opening stage
// (Scenery.astro): the same scene, built from the same code, as the app's sign-in screen on a
// desktop's browser, where it fills the window behind the form.
//
// The site's evening keeps the whole group round the fire, as it always has: five friends under the
// string lights, as a group of five's home has them, while the van drives by, as it does over
// sign-in. The scene takes a group's people or a first-run screen, not both, so it's handed both
// here: the group's five people, and the sign-in screen's van.
//
// The scene stops while the stage is scrolled away, and carries on from where it was when it's
// back.
import './globals';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Scenery, type SceneryProps } from '../scene/Scenery';

const EVENING = {
  variant: 'panel',
  stage: 'signIn',
  gathering: { joined: 5, waiting: 0, lit: true },
} as unknown as SceneryProps;

function Evening({ host }: { host: HTMLElement }) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const seen = new IntersectionObserver(([entry]) => setShown(entry.isIntersecting));
    seen.observe(host);
    return () => seen.disconnect();
  }, [host]);
  return <Scenery {...EVENING} paused={!shown} testID="scenery" />;
}

const host = document.querySelector<HTMLElement>('[data-scene]');
if (host) {
  createRoot(host).render(<Evening host={host} />);
  host.closest('[data-scenery]')?.classList.add('drawn');
}
