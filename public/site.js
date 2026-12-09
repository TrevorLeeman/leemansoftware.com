// Small enhancements. The site works fully without them.
const root = document.documentElement;
root.classList.add('js');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Copy buttons: <button class="copy" data-copy="text">. Hidden until this script runs.
document.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-copy]');
  if (!button) return;
  try {
    await navigator.clipboard.writeText(button.dataset.copy);
    button.textContent = 'Copied';
    button.classList.add('done');
  } catch {
    button.textContent = 'Copy failed';
  }
  clearTimeout(button._reset);
  button._reset = setTimeout(() => {
    button.textContent = 'Copy';
    button.classList.remove('done');
  }, 1600);
});

// A figure such as "500,000+" counts up to itself once, keeping its commas and whatever follows.
const countUp = (el) => {
  const final = el.textContent;
  const match = /^([\d,]+)(.*)$/.exec(final.trim());
  if (!match || calm) return;
  const target = Number(match[1].replace(/,/g, ''));
  const started = performance.now();
  const lasts = 900;
  const tick = (now) => {
    const t = Math.min(1, (now - started) / lasts);
    // Fast at first, slowing into the final figure.
    const eased = 1 - Math.pow(1 - t, 4);
    el.textContent = t === 1 ? final : Math.round(target * eased).toLocaleString('en-US') + match[2];
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

// Blocks marked data-reveal settle into place as they scroll into view, and are marked .is-seen
// from then on, which is what starts a diagram drawing or a figure counting. A block already on
// screen when the page opens is marked at once and never hidden.
document.addEventListener('DOMContentLoaded', () => {
  const blocks = [...document.querySelectorAll('[data-reveal]')];
  if (!blocks.length) return;
  const seen = (el) => {
    el.classList.add('is-seen');
    el.querySelectorAll('[data-count]').forEach(countUp);
    if (el.matches('[data-count]')) countUp(el);
  };
  if (calm || !('IntersectionObserver' in window)) return blocks.forEach(seen);

  // Siblings arrive one after another, in the order they're written.
  const order = new Map();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target;
        observer.unobserve(el);
        if (el.classList.contains('reveal-wait')) {
          el.classList.add('reveal-go');
          // Read a style so the waiting state is painted before it's taken away.
          void el.offsetWidth;
          el.classList.remove('reveal-wait');
          el.addEventListener('transitionend', () => el.classList.remove('reveal-go'), { once: true });
        }
        seen(el);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  for (const el of blocks) {
    const below = el.getBoundingClientRect().top > innerHeight * 0.92;
    // data-reveal="mark" only wants to know when it's seen; it does its own moving.
    if (below && el.dataset.reveal !== 'mark') {
      const i = order.get(el.parentElement) ?? 0;
      order.set(el.parentElement, i + 1);
      el.style.setProperty('--reveal-i', Math.min(i, 5));
      el.classList.add('reveal-wait');
    }
    observer.observe(el);
  }
});

// A phone's film of the app plays while the phone is on screen, in the visitor's theme, and stops
// when it scrolls away. With reduced motion it never starts, and the still screen under it shows.
const dark = matchMedia('(prefers-color-scheme: dark)');
const pickFilm = (video) => {
  const src = dark.matches ? video.dataset.dark : video.dataset.light;
  if (video.getAttribute('src') !== src) {
    video.classList.remove('playing');
    video.src = src;
  }
};
document.addEventListener('DOMContentLoaded', () => {
  // A story runs its own films, one at a time (below).
  const films = [...document.querySelectorAll('video[data-film]')].filter((video) => !video.closest('[data-story]'));
  if (!films.length || calm || !('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target: video, isIntersecting } of entries) {
        if (isIntersecting) {
          pickFilm(video);
          video.play().catch(() => {});
        } else video.pause();
      }
    },
    { threshold: 0.4 },
  );
  for (const video of films) {
    // The film is shown only once it's really moving, so a slow connection never shows a blank.
    video.addEventListener('playing', () => video.classList.add('playing'));
    observer.observe(video);
  }
  dark.addEventListener('change', () => films.forEach((video) => video.getAttribute('src') && (pickFilm(video), video.play().catch(() => {}))));
});

// A story (Story.astro): a few promises, each about a screen tall, and one phone held still beside
// them. The promise across the middle of the screen is the one showing: its words light up, the
// phone fades to its film and plays it from the start, its rail fills as it plays, and each speech
// bubble is said at its second of the film. A film that has finished rests on its last frame for a
// few seconds and plays again, for anyone still reading. On a narrow screen each promise has its
// own phone under its words, and that one plays instead. With reduced motion nothing plays: the
// promise showing has its still screen and all its bubbles.
document.addEventListener('DOMContentLoaded', () => {
  const story = document.querySelector('[data-story]');
  if (!story || !('IntersectionObserver' in window)) return;
  const chapters = [...story.querySelectorAll('[data-chapter]')];
  const takesIn = (scope) =>
    [...scope.querySelectorAll('[data-take]')].map((el) => ({
      el,
      video: el.querySelector('video'),
      callouts: [...el.querySelectorAll('[data-at]')].map((c) => ({ el: c, at: Number(c.dataset.at) })),
    }));
  const held = takesIn(story.querySelector('.stage'));
  const own = chapters.map((chapter) => takesIn(chapter)[0]);
  const wide = matchMedia('(min-width: 861px)');
  const takeOf = (i) => (wide.matches ? held : own)[i];
  const rest = 4000;
  let current = -1;
  let onScreen = false;
  let frame = 0;
  let breath = 0;

  // Only the latest callout stands beside the phone; the one before it steps away as it lands, so
  // there's one thing to read at a time.
  const follow = () => {
    const { video, callouts } = takeOf(current);
    const t = video.currentTime;
    const latest = callouts.findLast((c) => t >= c.at);
    for (const c of callouts) {
      c.el.classList.toggle('show', c === latest);
      c.el.classList.toggle('gone', t >= c.at && c !== latest);
    }
    if (video.duration) chapters[current].style.setProperty('--played', String(Math.min(1, t / video.duration)));
    frame = requestAnimationFrame(follow);
  };
  const quiet = () => {
    cancelAnimationFrame(frame);
    clearTimeout(breath);
    for (const take of [...held, ...own]) {
      take.video.pause();
      take.callouts.forEach((c) => c.el.classList.remove('show', 'gone'));
    }
  };
  const play = () => {
    quiet();
    if (current < 0) return;
    const { video, callouts } = takeOf(current);
    if (calm) return callouts.forEach((c) => c.el.classList.add('show'));
    if (!onScreen) return;
    pickFilm(video);
    video.loop = false;
    if (video.readyState) video.currentTime = 0;
    video.play().catch(() => {});
    follow();
    // The next film starts loading while this one plays, so it's ready when its promise is reached.
    const next = takeOf(current + 1)?.video;
    if (next) {
      next.preload = 'auto';
      pickFilm(next);
    }
  };
  const show = (i) => {
    if (i === current) return;
    current = i;
    chapters.forEach((chapter, k) => {
      chapter.classList.toggle('on', k === i);
      chapter.style.setProperty('--played', '0');
    });
    held.forEach((take, k) => take.el.classList.toggle('on', k === i));
    play();
  };

  for (const take of [...held, ...own]) {
    take.video.addEventListener('playing', () => take.video.classList.add('playing'));
    take.video.addEventListener('ended', () => {
      if (take !== takeOf(current)) return;
      cancelAnimationFrame(frame);
      breath = setTimeout(play, rest);
    });
  }

  // The promise crossing the middle of the screen is the one showing.
  const middle = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) if (entry.isIntersecting) show(chapters.indexOf(entry.target));
    },
    { rootMargin: '-45% 0px -45% 0px' },
  );
  chapters.forEach((chapter) => middle.observe(chapter));
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) play();
    else quiet();
  }).observe(story);
  wide.addEventListener('change', play);
  dark.addEventListener('change', play);
});

// Scrolling on, the view on Wallyt's opening comes in to the friends round the fire
// (Scenery.astro's CSS). How far it comes in, and how far it moves to bring the fire to the middle,
// depend on the screen, so they're measured here: close enough that the friends fill about half a
// wide screen's width, or most of a phone's. The land is where the app's scene puts it on a panel
// (src/scene/Scenery.tsx): the whole land across, at least half the stage's height of it, its
// middle in the middle and a little up off the stage's foot.
document.addEventListener('DOMContentLoaded', () => {
  const scene = document.querySelector('[data-scenery]');
  if (!scene || calm) return;
  const aim = () => {
    const width = scene.clientWidth;
    const height = scene.clientHeight;
    const landW = Math.max(width, (height * 0.5 * 1600) / 480);
    const landH = (landW * 480) / 1600;
    const left = (width - landW) / 2;
    const top = height - Math.round(height * 0.035) - landH;
    // The friends and the fire, from the left-most to the tent, in the land's own units (of 1600).
    const span = (270 / 1600) * landW;
    const near = Math.max(1.6, Math.min(3.2, ((innerWidth > 860 ? 0.46 : 0.82) * width) / span));
    const x = left + (920 / 1600) * landW;
    const y = top + (412 / 480) * landH;
    scene.style.setProperty('--fire-x', `${Math.round(x)}px`);
    scene.style.setProperty('--fire-y', `${Math.round(y)}px`);
    scene.style.setProperty('--near', near.toFixed(3));
    scene.style.setProperty('--pan-x', `${Math.round(width * 0.5 - x)}px`);
    // The fire comes up to a little below the middle, but the scene's foot never lifts off the
    // stage's.
    const foot = y + near * (height - y);
    const lift = Math.max(height * 0.62 - y, height - foot);
    scene.style.setProperty('--pan-y', `${Math.round(lift)}px`);
  };
  aim();
  addEventListener('resize', aim);
});

// Policy pages: mark the section being read in the "On this page" column.
document.addEventListener('DOMContentLoaded', () => {
  const links = new Map(
    [...document.querySelectorAll('.toc a[href^="#"]')].map((a) => [a.getAttribute('href').slice(1), a]),
  );
  if (!links.size || !('IntersectionObserver' in window)) return;
  const visible = new Set();
  const headings = [...document.querySelectorAll('.prose h2[id]')];
  const mark = () => {
    // The first heading on screen wins; between headings, the last one passed stays marked.
    const current =
      headings.find((h) => visible.has(h.id)) ??
      [...headings].reverse().find((h) => h.getBoundingClientRect().top < 120);
    links.forEach((a, id) => a.setAttribute('aria-current', String(current?.id === id)));
  };
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => (e.isIntersecting ? visible.add(e.target.id) : visible.delete(e.target.id)));
      mark();
    },
    { rootMargin: '-80px 0px -55% 0px' },
  );
  headings.forEach((h) => observer.observe(h));
});
