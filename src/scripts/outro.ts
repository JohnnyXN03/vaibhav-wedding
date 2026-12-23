// Outro timeline for <Outro> (src/components/Outro.astro).
//
//  1. Three strips slide in from the top, 0.5s apart; each word pops in as its strip lands.
//     Hold 1.6s after the last word.
//  2. The typewriter rises from the bottom.
//  3. The poster feeds up out of the roller in ratchet steps, with a tiny jitter per step.
//  4. The typewriter slides away, the strips fade, the poster grows to the frame's width, top aligned.
//  5. The names type on letter by letter, the date and welcome lines fade in, then a gold shimmer
//     crosses the JAIPUR JUNCTION board.
//  6. The poster is now a flip card. Front: "See all the details" (or a tap on the poster) turns it
//     over. Back: every event and the venue, and "Back to poster". Replay and Download are in the
//     invite's control cluster (opening.ts).
//
// Reduced motion: straight to the final poster with a simple fade; the card cross-fades instead
// of turning.

import { assetUrl } from './assets';
const STRIP = { gap: 500, ms: 600, ease: 'cubic-bezier(0.16, 0.84, 0.3, 1)' };
const POP = { ms: 450, ease: 'cubic-bezier(0.34, 1.56, 0.64, 1)' };
const HOLD_MS = 1600;
const TW_IN = { ms: 900, ease: 'cubic-bezier(0.2, 0.8, 0.25, 1)' };
const FEED = { steps: 7, ms: 3200, move: 0.32 };   // move: share of each step spent moving
const TW_OUT = { ms: 800, ease: 'cubic-bezier(0.5, 0, 0.75, 0)' };
const SETTLE = { ms: 1100, delay: 200, ease: 'cubic-bezier(0.45, 0, 0.2, 1)' };
const TYPE_MS = 85;      // per letter
const SHIMMER_MS = 1300;
const FADE_MS = 600;
const FLIP = { ms: 900, ease: [0.45, 0, 0.2, 1] as const };
const FLIP_FADE_MS = 500;   // reduced motion

// Time (0..1) at which a cubic-bezier easing reaches the given progress: used to swap the faces
// exactly when the card is edge-on (90 degrees), whatever the easing.
function bezierTimeAt(progress: number, [x1, y1, x2, y2]: readonly number[]): number {
  const at = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) {            // find u with y(u) = progress, then return x(u)
    const mid = (lo + hi) / 2;
    if (at(mid, y1, y2) < progress) lo = mid; else hi = mid;
  }
  return at((lo + hi) / 2, x1, x2);
}

export interface OutroController {
  preload(): Promise<void>;   // fetch images and fonts (call while the last scroll is open)
  play(): Promise<void>;      // resolves when the final poster and buttons are showing
  showFinal(flipped: boolean): Promise<void>;   // the end state at once (test jumps)
  hide(fadeMs?: number): Promise<void>;
}

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const done = (a: Animation) => a.finished.then(() => {}, () => {});

export function createOutro(root: HTMLElement): OutroController {
  const q = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector(s) as T;
  const qa = <T extends HTMLElement = HTMLElement>(s: string) => [...root.querySelectorAll(s)] as T[];
  const backdrop = q<HTMLElement>('.o-backdrop');
  const strips = qa<HTMLElement>('.o-strip');
  const words = qa<HTMLElement>('.o-word');
  const slot = q<HTMLElement>('.o-slot');
  const poster = q<HTMLElement>('.o-poster');
  const typewriter = q<HTMLImageElement>('.o-typewriter');
  const letters = qa<HTMLElement>('.o-ch');
  const flourish = q<HTMLElement>('.o-flourish');
  const welcome = q<HTMLElement>('.o-welcome');
  const band = q<HTMLElement>('.o-shimmer-band');
  const foot = q<HTMLElement>('.o-foot');
  const card = q<HTMLElement>('.o-card');
  const faceFront = q<HTMLElement>('.o-face--front');
  const faceBack = q<HTMLElement>('.o-face--back');
  const actionsFront = q<HTMLElement>('.o-actions--front');
  const actionsBack = q<HTMLElement>('.o-actions--back');
  const images = qa<HTMLImageElement>('img[data-src]');
  const later = qa<HTMLImageElement>('img[data-src-later]');   // the back's paper
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  let ready: Promise<void> | undefined;
  let run = 0;   // bumped on every play / hide, so a superseded timeline stops where it is

  function preload(): Promise<void> {
    ready ??= (async () => {
      for (const img of images) if (img.dataset.src) { img.src = assetUrl(img.dataset.src); delete img.dataset.src; }
      const fonts = document.fonts
        ? Promise.all([
            document.fonts.load('400 1em "Rozha One"', 'savethe तारीख'),
            document.fonts.load('400 1em "Yatra One"', 'Vrinda weds Vaibhav'),
            document.fonts.load('600 1em "Cinzel"', '27 & 28 January'),
            document.fonts.load('600 1em "Cormorant Garamond"', 'Varmala'),
          ]).catch(() => {})
        : Promise.resolve();
      await Promise.all([...images.map(img => img.decode().catch(() => {})), fonts]);
    })();
    return ready;
  }

  // The back's paper: fetched once the poster has landed (or when a flip needs it).
  let backReady: Promise<void> | undefined;
  function loadBack(): Promise<void> {
    backReady ??= Promise.all(later.map(img => {
      if (img.dataset.srcLater) { img.src = assetUrl(img.dataset.srcLater); delete img.dataset.srcLater; }
      return img.decode().catch(() => {});
    })).then(() => {});
    return backReady;
  }

  /* ---------- flip card ---------- */
  let flipped = false, flipping = false;

  // Which face is live: the other one can't be tapped, focused or read (inert + aria-hidden), and
  // only that face's actions are offered.
  function setFace(back: boolean) {
    flipped = back;
    card.classList.toggle('is-flipped', back);
    faceFront.inert = back; faceBack.inert = !back;
    faceFront.setAttribute('aria-hidden', String(back));
    faceBack.setAttribute('aria-hidden', String(!back));
    actionsFront.inert = back; actionsBack.inert = !back;
  }

  async function flip(toBack: boolean) {
    if (flipping || flipped === toBack || !card.classList.contains('is-ready')) return;
    flipping = true;
    const hadFocus = root.contains(document.activeElement);
    actionsFront.inert = true; actionsBack.inert = true;   // neither side's actions mid-turn
    await loadBack();
    if (reduce()) {
      // Cross-fade: the back sits flat over the front and fades in or out.
      card.classList.add('is-flat');
      faceFront.style.visibility = faceBack.style.visibility = 'visible';
      await done(faceBack.animate([{ opacity: toBack ? 0 : 1 }, { opacity: toBack ? 1 : 0 }],
        { duration: FLIP_FADE_MS, easing: 'ease-in-out' }));
      faceFront.style.visibility = faceBack.style.visibility = '';
      setFace(toBack);
    } else {
      const from = toBack ? 0 : 180, to = toBack ? 180 : 0;
      const turn = card.animate([{ transform: `rotateY(${from}deg)` }, { transform: `rotateY(${to}deg)` }],
        { duration: FLIP.ms, easing: `cubic-bezier(${FLIP.ease.join(', ')})` });
      // Swap which face is visible when the card is edge-on, so the hidden face never shows even
      // where backface-visibility is unreliable.
      const edgeOn = setTimeout(() => setFace(toBack), FLIP.ms * bezierTimeAt(0.5, FLIP.ease));
      await done(turn);
      clearTimeout(edgeOn);
      setFace(toBack);
    }
    flipping = false;
    if (hadFocus) (toBack ? actionsBack : actionsFront).querySelector<HTMLElement>('.btn')?.focus();
  }

  faceFront.addEventListener('click', () => flip(true));
  q('#outroDetails').addEventListener('click', () => flip(true));
  q('#outroFront').addEventListener('click', () => flip(false));

  // Back to the very first state: everything hidden, poster in the roller, front face up.
  function reset() {
    root.getAnimations({ subtree: true }).forEach(a => a.cancel());
    if (poster.parentElement !== slot) slot.appendChild(poster);
    poster.classList.remove('is-final');
    letters.forEach(l => l.classList.remove('is-on'));
    foot.classList.remove('is-shown');
    card.classList.remove('is-ready', 'is-flat');
    flipping = false;
    setFace(false);
    root.style.opacity = '';
  }

  // The settled end state, with no animation.
  function finalState() {
    backdrop.animate([{ opacity: 1 }], { fill: 'forwards' });
    strips.forEach(s => s.animate([{ transform: 'none', opacity: 0 }], { fill: 'forwards' }));
    if (poster.parentElement !== root) root.insertBefore(poster, typewriter);
    poster.classList.add('is-final');
    letters.forEach(l => l.classList.add('is-on'));
    flourish.animate([{ opacity: 1 }], { fill: 'forwards' });
    welcome.animate([{ opacity: 1 }], { fill: 'forwards' });
    foot.classList.add('is-shown');
    foot.animate([{ opacity: 1 }], { fill: 'forwards' });
    card.classList.add('is-ready');
    loadBack();
  }

  async function play() {
    const me = ++run;
    const live = () => me === run;
    reset();
    root.hidden = false;
    await preload();
    if (!live()) return;

    if (reduce()) {
      finalState();
      await done(root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: 'ease-out' }));
      return;
    }

    // 1. Strips and words.
    strips.forEach((s, i) => {
      s.animate([{ transform: `translateY(${-(i + 1) * 100 - 5}%)` }, { transform: 'translateY(0)' }],
        { duration: STRIP.ms, delay: i * STRIP.gap, easing: STRIP.ease, fill: 'both' });
    });
    words.forEach((w, i) => {
      w.animate([
        { opacity: 0, transform: 'scale(.3) rotate(calc(var(--r) - 14deg))' },
        { opacity: 1, transform: 'scale(1.14) rotate(var(--r))', offset: .6 },
        { opacity: 1, transform: 'scale(1) rotate(var(--r))' },
      ], { duration: POP.ms, delay: i * STRIP.gap + STRIP.ms - 60, easing: POP.ease, fill: 'both' });
    });
    const lastLand = (strips.length - 1) * STRIP.gap + STRIP.ms;
    // Once the strips cover the screen, the burgundy backdrop goes in under them for later.
    backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: lastLand, fill: 'both' });
    await sleep(lastLand - 60 + POP.ms + HOLD_MS);
    if (!live()) return;

    // 2. Typewriter rises.
    await done(typewriter.animate([{ transform: 'translateY(115%)' }, { transform: 'translateY(0)' }],
      { duration: TW_IN.ms, easing: TW_IN.ease, fill: 'forwards' }));
    if (!live()) return;
    await sleep(200);

    // 3. Paper feeds out in ratchet steps: a quick move with a tiny overshoot and jitter, then a pause.
    // Easing is set per keyframe so each step has the same snap; the timeline itself is linear.
    const n = FEED.steps, frames: Keyframe[] = [], kick: Keyframe[] = [];
    const at = (y: number, x = 0, r = 0) => `translate(${x}px, ${y}%) rotate(${r}deg)`;
    for (let k = 1; k <= n; k++) {
      const t0 = (k - 1) / n, t1 = t0 + FEED.move / n, t2 = t0 + (FEED.move + 0.3) / n;
      const from = -((k - 1) / n) * 100, to = -(k / n) * 100;
      const jx = ((k * 37) % 7 - 3) * 0.12;      // deterministic tiny jitter: px
      const jr = ((k * 53) % 5 - 2) * 0.12;      // and degrees
      frames.push(
        { transform: at(from), offset: t0, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },   // hold ends: snap up
        { transform: at(to - 0.6, jx, jr), offset: t1, easing: 'ease-in-out' },            // overshoot + jitter
        { transform: at(to), offset: t2 },                                                // settle, then hold
      );
      // The typewriter gives a 1px knock on each step.
      kick.push({ transform: 'translateY(0)', offset: t0 }, { transform: 'translateY(1px)', offset: t0 + 0.06 / n },
                { transform: 'translateY(0)', offset: t1 });
    }
    frames.push({ transform: at(-100), offset: 1 });
    kick.push({ transform: 'translateY(0)', offset: 1 });
    poster.getAnimations().forEach(a => a.cancel());
    const feed = poster.animate(frames, { duration: FEED.ms, fill: 'forwards' });
    // The knock is added on top of the typewriter's (finished, filled) rise.
    typewriter.animate(kick, { duration: FEED.ms, composite: 'add' });
    await done(feed);
    if (!live()) return;
    await sleep(300);

    // 4. Typewriter away, strips fade, poster grows to the frame (FLIP from where it is now).
    typewriter.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(115%)' }],
      { duration: TW_OUT.ms, easing: TW_OUT.ease, fill: 'forwards' });
    strips.forEach(s => s.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TW_OUT.ms, delay: 150, easing: 'ease-in-out', fill: 'forwards' }));
    const first = poster.getBoundingClientRect();
    root.insertBefore(poster, typewriter);     // out of the roller window
    poster.getAnimations().forEach(a => a.cancel());
    poster.classList.add('is-final');
    const last = poster.getBoundingClientRect();
    const s = first.width / last.width;
    await done(poster.animate([
      { transform: `translate(${first.left - last.left}px, ${first.top - last.top}px) scale(${s})` },
      { transform: 'none' },
    ], { duration: SETTLE.ms, delay: SETTLE.delay, easing: SETTLE.ease, fill: 'backwards' }));
    if (!live()) return;
    loadBack();   // the poster has landed: fetch the back's paper now

    // 5. Names type on, the date and welcome lines fade in, the board shimmers, the buttons appear.
    await sleep(150);
    for (const l of letters) {
      if (!live()) return;
      l.classList.add('is-on');
      if (l.textContent?.trim()) await sleep(TYPE_MS);
    }
    flourish.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out', fill: 'forwards' });
    welcome.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: 300, easing: 'ease-out', fill: 'forwards' });
    await done(band.animate([{ transform: 'translateX(-120%)' }, { transform: 'translateX(190%)' }],
      { duration: SHIMMER_MS, delay: 250, easing: 'ease-in-out' }));
    if (!live()) return;

    // 6. Fully written: the poster becomes a flip card and the front's action appears. The page
    // hears 'outro:final' (the music fades out and stops there).
    card.classList.add('is-ready');
    foot.classList.add('is-shown');
    root.dispatchEvent(new CustomEvent('outro:final'));
    await done(foot.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
      { duration: 600, easing: 'ease-out', fill: 'both' }));
  }

  async function showFinal(toBack: boolean) {
    const me = ++run;
    reset();
    root.hidden = false;
    await preload();
    if (me !== run) return;
    finalState();
    root.dispatchEvent(new CustomEvent('outro:final'));
    if (toBack) { await loadBack(); setFace(true); }
  }

  async function hide(fadeMs = FADE_MS) {
    const me = ++run;
    if (root.hidden) return;
    if (fadeMs) await done(root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fadeMs, easing: 'ease-in-out', fill: 'forwards' }));
    if (me !== run) return;
    root.hidden = true;
    reset();
  }

  return { preload, play, showFinal, hide };
}
