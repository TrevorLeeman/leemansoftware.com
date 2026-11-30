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
  // A reel runs its own films, one at a time (below).
  const films = [...document.querySelectorAll('video[data-film]')].filter((video) => !video.closest('[data-reel]'));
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

// A reel (Reel.astro): one phone, and a film for each promise beside it, played one after another
// while the reel is on screen, at the scene's unhurried pace: each film rests on its last frame for
// a breath before the next fades in. The promise being shown is open with its rail filling, and
// each speech bubble beside the phone is said at its second of the film. Pressing a promise jumps
// to it at once. With reduced motion nothing plays: pressing a promise shows its still screen and
// its bubbles.
document.addEventListener('DOMContentLoaded', () => {
  const reel = document.querySelector('[data-reel]');
  if (!reel) return;
  const acts = [...reel.querySelectorAll('[data-act]')];
  const takes = [...reel.querySelectorAll('[data-take]')].map((el) => ({
    el,
    video: el.querySelector('video'),
    callouts: [...el.querySelectorAll('[data-at]')].map((c) => ({ el: c, at: Number(c.dataset.at) })),
  }));
  const moving = !calm && 'IntersectionObserver' in window;
  let current = 0;
  let onScreen = false;
  let frame = 0;
  let breath = 0;
  const pause = 1400;

  // Only the latest callout stands beside the phone; the one before it steps away as it lands, so
  // there's one thing to read at a time. The open promise's rail fills as its film plays.
  const follow = () => {
    const { video, callouts } = takes[current];
    const t = video.currentTime;
    const latest = callouts.findLast((c) => t >= c.at);
    for (const c of callouts) {
      c.el.classList.toggle('show', c === latest);
      c.el.classList.toggle('gone', t >= c.at && c !== latest);
    }
    if (video.duration) acts[current].closest('li').style.setProperty('--played', String(Math.min(1, t / video.duration)));
    frame = requestAnimationFrame(follow);
  };
  const run = () => {
    cancelAnimationFrame(frame);
    const { video, callouts } = takes[current];
    if (!moving) return callouts.forEach((c) => c.el.classList.add('show'));
    if (!onScreen) return;
    pickFilm(video);
    video.loop = false;
    video.play().catch(() => {});
    follow();
    // The next film starts loading while this one plays, so the change to it is instant.
    const next = takes[(current + 1) % takes.length].video;
    next.preload = 'auto';
    pickFilm(next);
  };
  const show = (i) => {
    cancelAnimationFrame(frame);
    clearTimeout(breath);
    const was = takes[current];
    was.video.pause();
    was.callouts.forEach((c) => c.el.classList.remove('show', 'gone'));
    current = i;
    acts.forEach((act, k) => {
      act.setAttribute('aria-pressed', String(k === i));
      act.closest('li').classList.toggle('on', k === i);
      act.closest('li').style.setProperty('--played', '0');
    });
    takes.forEach((take, k) => take.el.classList.toggle('on', k === i));
    const { video } = takes[i];
    if (video.readyState) video.currentTime = 0;
    run();
  };

  // Every promise opens to the height of the longest, so the stage doesn't change size with the film.
  const bodies = acts.map((act) => act.querySelector('.body'));
  const level = () => {
    reel.style.removeProperty('--body');
    reel.style.setProperty('--body', `${Math.max(...bodies.map((body) => body.scrollHeight - 6))}px`);
  };
  level();
  addEventListener('resize', level);
  document.fonts?.ready.then(level);

  acts.forEach((act, i) => act.addEventListener('click', () => show(i)));
  for (const [i, { video }] of takes.entries()) {
    video.addEventListener('playing', () => video.classList.add('playing'));
    video.addEventListener('ended', () => {
      if (i !== current) return;
      cancelAnimationFrame(frame);
      breath = setTimeout(() => show((i + 1) % takes.length), pause);
    });
  }
  if (!moving) return run();
  new IntersectionObserver(
    ([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) run();
      else {
        cancelAnimationFrame(frame);
        clearTimeout(breath);
        takes[current].video.pause();
      }
    },
    { threshold: 0.3 },
  ).observe(reel);
  dark.addEventListener('change', () => run());
});

// The landscape behind a reel (Scenery.astro). Its motion stops while the stage is scrolled away,
// so a phone isn't animating what nobody sees. With reduced motion it stands still.
//
// Some of its things answer the pointer (their hover is in Scenery.astro's CSS; a click is here):
// the balloon shoots up on a roar of its burner, the fire throws sparks, the boat hops and sends
// rings across the lake (and can be dragged round it), the birds scatter, and the van hops (higher the longer it's held).
document.addEventListener('DOMContentLoaded', () => {
  const scene = document.querySelector('[data-scenery]');
  if (!scene || calm) return;
  const reel = scene.closest('.reel') ?? scene.parentElement;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => reel.classList.toggle('asleep', !entry.isIntersecting)).observe(reel);
  }

  // A class for a moment, restarting its animation if it's already there.
  const moment = (el, name, ms) => {
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
    clearTimeout(el[`_${name}`]);
    el[`_${name}`] = setTimeout(() => el.classList.remove(name), ms);
  };
  // Something that plays once where it's put, and then goes.
  const spawn = (parent, className, style = {}) => {
    const el = document.createElement('i');
    el.className = className;
    Object.assign(el.style, style);
    parent.append(el);
    return el;
  };
  const on = (selector, handler) => scene.querySelectorAll(selector).forEach((el) => el.addEventListener('click', () => handler(el)));

  on('.balloon', (balloon) => moment(balloon, 'boost', 1700));

  on('.fire', (fire) => {
    const near = fire.parentElement;
    for (let k = 0; k < 14; k++) {
      const spark = spawn(near, 'spark', { left: fire.style.left, top: fire.style.top });
      const angle = (-90 + (Math.random() - 0.5) * 110) * (Math.PI / 180);
      const reach = 40 + Math.random() * 70;
      spark
        .animate(
          [
            { transform: 'translate(0, 0) scale(1)', opacity: 1 },
            { transform: `translate(${Math.cos(angle) * reach}px, ${Math.sin(angle) * reach}px) scale(0.3)`, opacity: 0 },
          ],
          { duration: 700 + Math.random() * 600, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
        )
        .finished.then(() => spark.remove());
    }
    moment(near, 'roaring', 1400);
  });

  on('.boat', (boat) => {
    // A drag ends in a click too; that one's not a hop.
    if (boat._dragged) return (boat._dragged = false);
    moment(boat, 'hop', 500);
    for (let k = 0; k < 3; k++) {
      const ring = spawn(boat.parentElement, 'wake', { left: boat.style.left, top: boat.style.top, animationDelay: `${k * 220}ms` });
      ring.addEventListener('animationend', () => ring.remove());
    }
  });

  // The boat can be grabbed and sailed anywhere on the lake. Where it can go is the lake's own
  // shape in the drawing: bow, middle and stern all have to be on the water, and against a shore it
  // slides along it rather than stopping dead; the dock is in the way, so it goes round. It's smaller toward the far shore, leans the way it's
  // pulled, leaves rings behind it, and drifts on a little when it's let go.
  scene.querySelectorAll('.boat').forEach((boat) => {
    const layer = boat.parentElement;
    const lake = layer.querySelector('[data-lake]');
    const dock = layer.querySelector('[data-dock]');
    if (!lake?.isPointInFill) return;
    const W = 1600;
    const H = 480;
    // How far the waterline is below the boat's top, in the land's units, at its usual size.
    const keel = 40;
    // On the water, and its hull (about thirty units long, at the waterline) clear of the dock.
    const afloat = (x, y) =>
      y > 372 &&
      y < 446 &&
      [-16, 0, 16].every((dx) => lake.isPointInFill(new DOMPoint(x + dx, y + 1))) &&
      ![-15, -7, 0, 7, 15].some((dx) => dock?.isPointInFill(new DOMPoint(x + dx, y)));
    const land = (event) => {
      const box = layer.getBoundingClientRect();
      return { x: ((event.clientX - box.left) / box.width) * W, y: ((event.clientY - box.top) / box.height) * H };
    };
    const here = { x: (parseFloat(boat.style.left) / 100) * W, y: (parseFloat(boat.style.top) / 100) * H + keel };
    const place = (x, y) => {
      const size = 0.78 + ((y - 372) / 74) * 0.42;
      boat.style.left = `${(x / W) * 100}%`;
      boat.style.top = `${((y - keel) / H) * 100}%`;
      boat.style.scale = size.toFixed(3);
      here.x = x;
      here.y = y;
    };
    // Toward a point, as far as the water allows, a few units at a time so it can't jump the dock.
    // Where the way straight on is blocked it turns aside, and keeps turning the same way while it's
    // still in the way, so it works round the dock's end (even when that means going up and over
    // first) and slides along a shore. It can't travel much further than the straight distance,
    // so it never wanders off along a shore after a point it can't reach. Says whether it moved.
    const turns = [20, 40, 60, 80, 100, 120].map((deg) => (deg * Math.PI) / 180);
    let side = 0;
    const sail = (x, y) => {
      const from = { ...here };
      const budget = Math.hypot(x - here.x, y - here.y) * 1.6 + 24;
      let travelled = 0;
      while (travelled < budget) {
        const left = Math.hypot(x - here.x, y - here.y);
        if (left < 0.5) break;
        const len = Math.min(4, left);
        const heading = Math.atan2(y - here.y, x - here.x);
        const step = (turn) => [here.x + Math.cos(heading + turn) * len, here.y + Math.sin(heading + turn) * len];
        let way = afloat(...step(0)) ? 0 : undefined;
        if (way === undefined) {
          const sides = side ? [side, -side] : [1, -1];
          for (const sign of sides) {
            way = turns.map((turn) => turn * sign).find((turn) => afloat(...step(turn)));
            if (way !== undefined) break;
          }
        }
        if (way === undefined) break;
        side = way === 0 ? 0 : Math.sign(way);
        place(...step(way));
        travelled += len;
      }
      return here.x !== from.x || here.y !== from.y;
    };
    let grab = null;
    let drift = 0;
    let lastWake = 0;
    const wake = () => {
      const now = performance.now();
      if (now - lastWake < 140) return;
      lastWake = now;
      const ring = spawn(layer, 'wake', { left: boat.style.left, top: boat.style.top, scale: boat.style.scale });
      ring.addEventListener('animationend', () => ring.remove());
    };
    boat.addEventListener('pointerdown', (event) => {
      cancelAnimationFrame(drift);
      const at = land(event);
      grab = { dx: here.x - at.x, dy: here.y - at.y, sx: event.clientX, sy: event.clientY, moved: false, vx: 0, vy: 0, t: performance.now() };
      boat.setPointerCapture?.(event.pointerId);
    });
    boat.addEventListener('pointermove', (event) => {
      if (!grab) return;
      if (!grab.moved && Math.hypot(event.clientX - grab.sx, event.clientY - grab.sy) < 5) return;
      if (!grab.moved) boat.classList.add('dragging');
      grab.moved = true;
      const at = land(event);
      const was = { ...here };
      sail(at.x + grab.dx, at.y + grab.dy);
      const now = performance.now();
      const dt = Math.max(16, now - grab.t);
      grab.vx = ((here.x - was.x) / dt) * 16;
      grab.vy = ((here.y - was.y) / dt) * 16;
      grab.t = now;
      boat.style.rotate = `${Math.max(-12, Math.min(12, grab.vx * 2.5)).toFixed(1)}deg`;
      if (Math.hypot(grab.vx, grab.vy) > 0.4) wake();
    });
    const letGo = () => {
      if (!grab) return;
      const { moved } = grab;
      let { vx, vy } = grab;
      grab = null;
      boat.classList.remove('dragging');
      if (!moved) return;
      boat._dragged = true;
      // Drifting on a little (never more than a boat's length or so), slowing, and coming upright.
      const speed = Math.hypot(vx, vy);
      if (speed > 3) {
        vx *= 3 / speed;
        vy *= 3 / speed;
      }
      const step = () => {
        vx *= 0.88;
        vy *= 0.88;
        boat.style.rotate = `${Math.max(-12, Math.min(12, vx * 2.5)).toFixed(1)}deg`;
        if (Math.hypot(vx, vy) < 0.05 || !sail(here.x + vx, here.y + vy)) {
          boat.style.rotate = '0deg';
          return;
        }
        if (Math.hypot(vx, vy) > 0.4) wake();
        drift = requestAnimationFrame(step);
      };
      drift = requestAnimationFrame(step);
    };
    boat.addEventListener('pointerup', letGo);
    boat.addEventListener('pointercancel', letGo);
  });

  scene.querySelectorAll('.flock svg').forEach((flock) => {
    const scatter = () => moment(flock, 'scatter', 2600);
    flock.addEventListener('pointerenter', scatter);
    flock.addEventListener('click', scatter);
  });

  // The van hops when it's clicked; held down, it squats on its springs, and the longer it's held
  // (up to about a second) the higher it leaps when let go.
  scene.querySelectorAll('.van').forEach((van) => {
    let pressed = 0;
    van.addEventListener('pointerdown', (event) => {
      pressed = performance.now();
      van.classList.add('charge');
      van.setPointerCapture?.(event.pointerId);
    });
    const release = () => {
      if (!pressed) return;
      const held = performance.now() - pressed;
      pressed = 0;
      van.classList.remove('charge');
      if (held < 220) return moment(van, 'hop', 360);
      const power = Math.min(1, (held - 220) / 900);
      van.style.setProperty('--leap', String(Math.round(40 + power * 100)));
      moment(van, 'leap', 900);
    };
    van.addEventListener('pointerup', release);
    van.addEventListener('pointercancel', () => {
      pressed = 0;
      van.classList.remove('charge');
    });
  });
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
