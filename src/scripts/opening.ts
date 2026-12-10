// The invite's flight: three stops, each reached by two clips and ending on a held frame with that
// day's scroll unrolled over it.
//
//   tap  -> leg1 -> leg2   -> stop 1, Hawa Mahal (day 1)
//   Next -> leg3a -> leg3b -> stop 2, Amer (day 2)
//   Next -> leg4a -> leg4b -> stop 3, Jal Mahal (day 3); there Next becomes "Remind me" (.ics)
//   Back -> cross-fade to the previous stop's held frame (no reverse flight), then open its scroll
//
// Every clip is a layer inside #camera: its last frame (safety net), the video, its first frame
// (poster). A clip's layer is brought to the top and faded in over 0.3s on top of the frozen frame
// before it, and its video starts playing as the fade begins. The poster is removed only once a
// real frame has been painted, so a seam never shows black, and the motion never stops.
//
// Testing: ?stop=1|2|3 jumps straight to that stop's held frame and scroll.

import { createScroll, type ScrollController } from './event-scroll';
import { downloadIcs } from './ics';
import { days } from '../data/events';
import { stopTracks } from '../data/music';

const STOPS = [
  { clips: ['leg1', 'leg2'],   hold: '/assets/leg2-end.webp'  },   // Hawa Mahal
  { clips: ['leg3a', 'leg3b'], hold: '/assets/leg3b-end.webp' },   // Amer
  { clips: ['leg4a', 'leg4b'], hold: '/assets/leg4b-end.webp' },   // Jal Mahal
];
const SEAM_MS = 300;          // cross-fade at every clip seam
const BACK_MS = 800;          // cross-fade to the previous stop's held frame
const STILL_MS = 900;         // reduced motion / refused playback: cross-fade between stills
const LOGO_FADE_MS = 1000;
const ZOOM = { to: 1.02, ms: 20000, settleMs: 1400 };   // slow zoom on a held frame

(() => {
  const W = 941, H = 1672;
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const frame = $('frame'), scene = $('scene'), camera = $('camera');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const done = (a: Animation) => a.finished.then(() => {}, () => {});   // cancelled counts as done

  /* ---------- fit artwork to the frame (cover) ---------- */
  function fit() {
    const s = Math.max(frame.clientWidth / W, frame.clientHeight / H);
    scene.style.setProperty('--s', String(s));
  }
  fit(); new ResizeObserver(fit).observe(frame); addEventListener('resize', fit);

  /* ---------- music ---------- */
  const music = $<HTMLAudioElement>('music'), muteBtn = $<HTMLButtonElement>('mute');
  let muted = false, fadeRaf = 0;
  function fadeVolume(to: number, ms: number): Promise<void> {
    cancelAnimationFrame(fadeRaf);
    const from = music.volume, t0 = performance.now();
    return new Promise(resolve => {
      const step = (n: number) => {
        const k = Math.max(0, Math.min(1, (n - t0) / ms));
        music.volume = from + (to - from) * k;
        if (k < 1) fadeRaf = requestAnimationFrame(step); else resolve();
      };
      fadeRaf = requestAnimationFrame(step);
    });
  }
  function startMusic() { music.volume = 0; music.play().catch(() => {}); fadeVolume(.75, 2600); }
  // Per-stop track hook (src/data/music.ts): a different file fades across; the same file keeps playing.
  async function setTrack(url: string) {
    if (new URL(url, location.href).href === music.src) return;
    const playing = !music.paused;
    await fadeVolume(0, 700);
    music.src = url;
    if (playing) { music.play().catch(() => {}); fadeVolume(.75, 1800); }
  }
  muteBtn.addEventListener('click', () => {
    muted = !muted; music.muted = muted;
    muteBtn.textContent = muted ? '×' : '♪'; muteBtn.style.opacity = muted ? '0.7' : '1';
  });

  /* ---------- clips ---------- */
  interface Clip {
    id: string; layer: HTMLElement; video: HTMLVideoElement;
    start: HTMLImageElement; end: HTMLImageElement;
    live: boolean; onEnded?: () => void;
  }
  const clips = new Map<string, Clip>();
  for (const id of STOPS.flatMap(s => s.clips)) {
    const layer = $(`${id}Layer`), video = $<HTMLVideoElement>(id);
    const c: Clip = { id, layer, video, live: false,
      start: layer.querySelector<HTMLImageElement>('.clip-start')!,
      end: layer.querySelector<HTMLImageElement>('.clip-end')! };
    video.muted = true; video.playsInline = true;   // iOS only plays inline, without a gesture, if muted
    // Hide the poster only once the video is really on screen. `playing` can fire a beat before
    // Safari paints the first frame, so where the browser can report painted frames, wait for one.
    video.addEventListener('playing', () => {
      if (!c.live) return;
      const hide = () => { if (c.live) c.start.style.visibility = 'hidden'; };
      if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(hide); else hide();
    });
    // Each clip freezes on its last frame (no loop); its -end.webp sits behind as a safety net.
    video.addEventListener('ended', () => { if (c.live) { c.live = false; c.onEnded?.(); } });
    clips.set(id, c);
  }
  const clip = (id: string) => clips.get(id)!;

  // Clips after stop 1 aren't part of the first page load (they carry data-src); this fetches them.
  function load(c: Clip) {
    for (const el of [c.start, c.end, c.video]) {
      if (el.dataset.src) { el.src = el.dataset.src; delete el.dataset.src; }
    }
    c.video.preload = 'auto';
  }
  // Make a clip actually buffer ahead of time. iOS often fetches only metadata for preload="auto";
  // a muted play-then-pause makes it download. The layer stays hidden meanwhile.
  function prime(c: Clip) {
    load(c);
    if (c.live) return;
    c.video.play().then(() => { if (!c.live) { c.video.pause(); c.video.currentTime = 0; } }).catch(() => {});
  }

  let z = 1;
  const toTop = (el: HTMLElement) => { el.style.zIndex = String(++z); };

  // Play one clip over whatever is on screen. Resolves once it has ended and is holding its last frame.
  async function playClip(c: Clip, fadeIn: boolean, onStart?: () => void): Promise<void> {
    load(c);
    c.live = false;
    c.video.pause();
    c.layer.getAnimations().forEach(a => a.cancel());
    c.start.getAnimations().forEach(a => a.cancel());
    c.start.style.visibility = '';
    c.video.style.display = '';
    c.video.currentTime = 0;
    toTop(c.layer);
    if (fadeIn) await c.start.decode().catch(() => {});   // never fade in a half-loaded poster
    c.layer.style.visibility = 'visible';
    // The clip starts moving as its cross-fade begins, so motion carries straight through the seam
    // instead of pausing on two stills; its poster covers it until the first frame is painted.
    const fade = fadeIn
      ? done(c.layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SEAM_MS, easing: 'ease-in-out' }))
      : Promise.resolve();
    onStart?.();
    if (reduce) { await fade; return still(c); }
    c.live = true;
    const ended = new Promise<void>(resolve => { c.onEnded = resolve; });
    try { await c.video.play(); } catch { c.live = false; await fade; return still(c); }
    return ended;
  }
  // Reduced motion, or a browser that refuses to play: cross-fade the poster to the last frame.
  function still(c: Clip): Promise<void> {
    c.video.style.display = 'none';
    return done(c.start.animate([{ opacity: 1 }, { opacity: 0 }], { duration: STILL_MS, fill: 'forwards', easing: 'ease-in-out' }))
      .then(() => { c.start.style.visibility = 'hidden'; c.start.getAnimations().forEach(a => a.cancel()); });
  }

  /* ---------- logo ---------- */
  // The logo belongs to the first screen: it stays through leg 1 and fades as leg 2's zoom begins.
  const logo = $<HTMLImageElement>('logo');
  function showLogo() { logo.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 1400, delay: 200, fill: 'forwards', easing: 'ease-out' }); }
  function hideLogo() { logo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LOGO_FADE_MS, fill: 'forwards', easing: 'ease-in-out' }); }

  /* ---------- slow zoom on a held frame ---------- */
  let zoom: Animation | undefined;
  function startZoom() {
    if (reduce) return;
    zoom?.cancel();
    zoom = camera.animate([{ transform: 'scale(1)' }, { transform: `scale(${ZOOM.to})` }], { duration: ZOOM.ms, easing: 'ease-in-out', fill: 'forwards' });
  }
  // Ease the zoom back to 1 while the scroll rolls up, so the next clip's first frame lines up with it.
  function settleZoom(): Promise<void> {
    if (!zoom) return Promise.resolve();
    const from = getComputedStyle(camera).transform;
    zoom.cancel(); zoom = undefined;
    if (from === 'none') return Promise.resolve();
    return done(camera.animate([{ transform: from }, { transform: 'none' }], { duration: ZOOM.settleMs, easing: 'ease-in-out' }));
  }

  /* ---------- stops and scrolls ---------- */
  const scrolls: ScrollController[] = days.map((_, i) => createScroll($(`eventScroll${i + 1}`)));
  const nav = $('scrollNav'), back = $<HTMLButtonElement>('scrollBack'), next = $<HTMLButtonElement>('scrollNext');
  const hold = $<HTMLImageElement>('hold');
  const last = STOPS.length - 1;
  let current = -1;      // the stop on screen; -1 before the first
  let busy = true;       // true during a flight, a scroll animation or a Back

  function setNav(enabled: boolean) {
    back.disabled = !enabled || current <= 0;   // no Back on the first scroll
    next.disabled = !enabled;
    nav.classList.toggle('is-shown', enabled);
  }

  // Arrive at stop i, whose held frame is on screen: zoom, music, fetch the next leg, open the scroll.
  async function arrive(i: number) {
    current = i;
    startZoom();
    setTrack(stopTracks[i] ?? stopTracks[0]);
    STOPS[i + 1]?.clips.forEach(id => prime(clip(id)));   // downloads while the guest reads
    next.textContent = i === last ? 'Remind me' : 'Next';
    frame.classList.add('scroll-open');
    await scrolls[i].open();
    busy = false;
    setNav(true);
  }

  async function leave() {
    busy = true;   // set before any await, so a fast double tap can't start a second flight
    setNav(false);
    await Promise.all([scrolls[current].close(), settleZoom()]);
    frame.classList.remove('scroll-open');
  }

  next.addEventListener('click', async () => {
    if (busy || current < 0) return;
    if (current === last) {
      // PLACEHOLDER until the outro screen exists: download every event as one calendar file.
      downloadIcs(days);
      return;
    }
    const to = current + 1;
    await leave();
    const [a, b] = STOPS[to].clips.map(clip);
    await playClip(a, true);
    await playClip(b, true);
    await arrive(to);
  });

  back.addEventListener('click', async () => {
    if (busy || current <= 0) return;
    const to = current - 1;
    await leave();
    // No reverse flight: cross-fade to the previous stop's held frame, above every clip layer.
    await showHold(to, BACK_MS);
    await arrive(to);
  });

  async function showHold(i: number, fadeMs: number) {
    hold.getAnimations().forEach(a => a.cancel());
    hold.src = STOPS[i].hold;
    await hold.decode().catch(() => {});
    toTop(hold);
    hold.style.visibility = 'visible';
    if (fadeMs) await done(hold.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fadeMs, easing: 'ease-in-out' }));
  }

  /* ---------- opening ---------- */
  const cta = $<HTMLButtonElement>('cta'), hint = $('hint');
  let started = false;
  function hideCta() {
    cta.classList.add('gone'); hint.classList.add('gone');
    muteBtn.style.display = 'flex';
  }

  cta.addEventListener('click', async () => {
    if (started) return; started = true;
    startMusic();                          // inside the tap
    hideCta();
    const [leg1, leg2] = STOPS[0].clips.map(clip);
    const first = playClip(leg1, false);   // reaches leg1.play() synchronously, inside the tap
    prime(leg2);                           // leg 2 starts buffering now, inside the tap too
    await first;
    await playClip(leg2, true, hideLogo);
    await arrive(0);
  });

  /* ---------- boot ---------- */
  const jump = Number(new URLSearchParams(location.search).get('stop'));
  const leg1 = clip('leg1'), leg2 = clip('leg2');
  // Don't wait on the videos here: iOS won't fetch them before a tap, so waiting could hang forever.
  Promise.all([leg1.start, leg1.end, leg2.start, leg2.end, logo].map(img => img.decode().catch(() => {})))
    .then(async () => {
      if (jump >= 1 && jump <= STOPS.length) {
        // Test shortcut: straight to a stop's held frame and scroll. Music starts on the first touch.
        started = true;
        hideCta();
        addEventListener('pointerdown', startMusic, { once: true });
        await showHold(jump - 1, 0);
        document.documentElement.dataset.ready = '1';
        await arrive(jump - 1);
        return;
      }
      showLogo();
      cta.disabled = false; cta.textContent = 'Tap to open';
      document.documentElement.dataset.ready = '1';
    });
})();
