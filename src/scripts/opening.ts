// The invite's flight: three stops, each reached by two clips and ending on a held frame with that
// day's scroll unrolled over it.
//
//   tap  -> leg1 -> leg2   -> stop 1, Hawa Mahal (day 1)
//   Next -> leg3a -> leg3b -> stop 2, Amer (day 2)
//   Next -> leg4a -> leg4b -> stop 3, Jal Mahal (day 3)
//   Next -> outro: strips, typewriter, poster, then a flip card with every event and the PDF card
//   Back -> fly the leg that led here in reverse (legNb-rev, then legNa-rev), then open the
//           previous stop's scroll
//
// Every clip is a layer inside #camera: its last frame (safety net), the video, its first frame
// (poster). A clip's layer is brought to the top and faded in over 0.3s on top of the frozen frame
// before it, and its video starts playing as the fade begins. The poster is removed only once a
// real frame has been painted, so a seam never shows black, and the motion never stops.
//
// Control cluster (top right, from the moment the door has opened): Replay restarts everything from
// the closed door (music as it is), Download is a plain link to the PDF card, and the sound button
// mutes or unmutes the music, remembered for the visit (sessionStorage).
//
// Testing: ?stop=1|2|3 jumps straight to that stop's held frame and scroll; ?stop=outro plays the
// outro; ?stop=back opens the finished card turned to its details side.

import { createScroll, type ScrollController } from './event-scroll';
import { createOutro } from './outro';
import { preloadAll, assetUrl } from './assets';

const STOPS = [
  { clips: ['leg1', 'leg2']  },   // Hawa Mahal
  { clips: ['leg3a', 'leg3b'] },   // Amer
  { clips: ['leg4a', 'leg4b'] },   // Jal Mahal
];
// The way back from stop i: the leg that led to it, each clip played in reverse, last clip first.
const backClips = (i: number) => [...STOPS[i].clips].reverse().map(id => `${id}-rev`);
// Playback speed of the clips: the door opening (leg 1) and every flight clip, forward and back.
// Everything timed against a clip (its seams, the door UI fading as the door opens, the cluster
// appearing into leg 2) is divided by these, so it keeps in step; the scrolls, buttons and music
// cues follow each clip's 'ended' and need no change.
const DOOR_SPEED = 1.5;
const FLIGHT_SPEED = 1.5;
const SEAM_MS = 300 / FLIGHT_SPEED;      // cross-fade at every clip seam
const STILL_MS = 900;                    // reduced motion / refused playback: cross-fade between stills
const DOOR_FADE_MS = 1000 / DOOR_SPEED;  // Ganesh ji, the logo and the button fade out as the door opens
const DOCK_IN_MS = 500 / FLIGHT_SPEED;   // the control cluster appears this far into leg 2
// A scroll whose Next button has been showing this long without a touch moves on by itself.
const AUTO_ADVANCE_MS = 30000;
const INTRO = { fadeMs: 800, gapMs: 400 };   // and fade in one after another on the closed door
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

  /* ---------- runs ---------- */
  // Replay starts a new run; every async step of an older run checks this and stops.
  let run = 0;

  /* ---------- music ---------- */
  const music = $<HTMLAudioElement>('music'), soundBtn = $<HTMLButtonElement>('sound');
  // This page's song for each stop (src/data/music.ts, passed in by InvitePage).
  const stopTracks: string[] = JSON.parse(music.dataset.tracks || '[]');
  const MUTE_KEY = 'vv-sound-off';
  // Volume and mute go through Web Audio gain nodes: iPhone Safari ignores an audio element's
  // volume (it is always 1), so fading music.volume would do nothing there and the end of the song
  // would cut off. The graph is built on the first tap (an AudioContext needs one). Where Web Audio
  // is missing, the element's own volume and muted are used instead.
  type Ctx = AudioContext;
  let audio: { ctx: Ctx; fade: GainNode; mute: GainNode } | undefined;
  let level = 0, mutedNow = false;
  function ensureAudio() {
    if (!audio) {
      const AC: typeof AudioContext | undefined = window.AudioContext ?? (window as any).webkitAudioContext;
      if (AC) try {
        // iOS: play through the silent switch, as the plain <audio> element does.
        const session = (navigator as any).audioSession;
        if (session) try { session.type = 'playback'; } catch {}
        const ctx = new AC();
        const fade = ctx.createGain(), mute = ctx.createGain();
        ctx.createMediaElementSource(music).connect(fade).connect(mute).connect(ctx.destination);
        audio = { ctx, fade, mute };
        music.volume = 1; music.muted = false;
        applyLevel(); applyMute();
      } catch { audio = undefined; }
    }
    if (audio && audio.ctx.state !== 'running') audio.ctx.resume().catch(() => {});
  }
  function applyLevel() { if (audio) audio.fade.gain.value = level; else music.volume = level; }
  function applyMute() { if (audio) audio.mute.gain.value = mutedNow ? 0 : 1; else music.muted = mutedNow; }
  // For tests: the level and mute actually applied, whichever path is in use.
  (music as any).vvState = () => ({ level, muted: mutedNow, webAudio: !!audio, ctx: audio?.ctx.state });
  let fadeRaf = 0;
  function fadeVolume(to: number, ms: number): Promise<void> {
    cancelAnimationFrame(fadeRaf);
    const from = level, t0 = performance.now();
    return new Promise(resolve => {
      const step = (n: number) => {
        const k = Math.max(0, Math.min(1, (n - t0) / ms));
        level = from + (to - from) * k; applyLevel();
        if (k < 1) fadeRaf = requestAnimationFrame(step); else resolve();
      };
      fadeRaf = requestAnimationFrame(step);
    });
  }
  // The song loops through the flight and stops at the end: when the poster is written and its
  // button shows ('outro:final'), it fades out over 2s and pauses, and the sound button shows off.
  // Tapping it then plays the song again from the start, with sound on. Replay starts the song
  // again too, unless the guest muted it. Hidden tab: paused, and resumed only if it was playing.
  let musicEnded = false, endToken = 0;
  function startMusic(fromStart = false) {
    musicEnded = false; endToken++;
    if (!music.getAttribute('src')) music.src = assetUrl(music.dataset.src!);
    if (fromStart && music.readyState > 0) music.currentTime = 0;
    ensureAudio();                     // inside a tap: builds or resumes the audio graph
    level = 0; applyLevel(); music.play().catch(() => {}); fadeVolume(.75, 2600);
  }
  function endMusic() {
    if (musicEnded) return;
    musicEnded = true;
    const me = ++endToken;
    showSound(false);
    fadeVolume(0, matchMedia('(prefers-reduced-motion: reduce)').matches ? 400 : 2000).then(() => {
      if (me !== endToken) return;
      music.pause();
      if (music.readyState > 0) music.currentTime = 0;
    });
  }
  // Per-stop track hook (src/data/music.ts, via the audio element's data-tracks): a different file fades across; the same file keeps playing.
  async function setTrack(url: string) {
    const next = assetUrl(url);
    if (next === music.src || new URL(url, location.href).href === music.src) return;
    const playing = !music.paused;
    await fadeVolume(0, 700);
    music.src = next;
    if (playing) { music.play().catch(() => {}); fadeVolume(.75, 1800); }
  }
  function showSound(on: boolean) {
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
  }
  // The guest's own choice (remembered for the visit); the end of the song is not a mute.
  let userMuted = false;
  try { userMuted = sessionStorage.getItem(MUTE_KEY) === '1'; } catch {}
  function setSound(on: boolean) {
    userMuted = !on;
    mutedNow = !on; applyMute();
    showSound(on);
    try { on ? sessionStorage.removeItem(MUTE_KEY) : sessionStorage.setItem(MUTE_KEY, '1'); } catch {}
  }
  setSound(!userMuted);
  soundBtn.addEventListener('click', () => {
    if (musicEnded) { setSound(true); startMusic(true); return; }   // the song again, from the start
    ensureAudio();
    setSound(mutedNow);
  });
  let resumeOnShow = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { resumeOnShow = !music.paused && !musicEnded; music.pause(); pauseAuto(); return; }
    resumeAuto();
    // iOS suspends ("interrupts") the audio context in the background; wake it again.
    if (audio && audio.ctx.state !== 'running') audio.ctx.resume().catch(() => {});
    if (resumeOnShow && !musicEnded) { resumeOnShow = false; music.play().catch(() => {}); }
    // A phone may pause a playing clip in the background without resuming it, and a flight waits
    // for its clip's 'ended': restart any clip that was mid-flight.
    for (const c of clips.values())
      if (c.live && c.video.paused && !c.video.ended) playAt(c).catch(() => {});
  });

  /* ---------- control cluster ---------- */
  const dock = $('dock');
  const showDock = (on: boolean) => {
    dock.classList.toggle('is-shown', on);
    dock.inert = !on;
    if (!on && dock.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  };
  showDock(false);

  /* ---------- clips ---------- */
  interface Clip {
    id: string; layer: HTMLElement; video: HTMLVideoElement;
    start: HTMLImageElement; end: HTMLImageElement;
    live: boolean; onEnded?: () => void; rate: number;
  }
  const clips = new Map<string, Clip>();
  for (const id of [...STOPS.flatMap(s => s.clips), ...STOPS.slice(1).flatMap((_, i) => backClips(i + 1))]) {
    const layer = $(`${id}Layer`), video = $<HTMLVideoElement>(id);
    const rate = id === 'leg1' ? DOOR_SPEED : FLIGHT_SPEED;
    const c: Clip = { id, layer, video, live: false, rate,
      start: layer.querySelector<HTMLImageElement>('.clip-start')!,
      end: layer.querySelector<HTMLImageElement>('.clip-end')! };
    video.muted = true; video.playsInline = true;   // iOS only plays inline, without a gesture, if muted
    // Speed: the default (which a reload of the source falls back to) and the current one, set again
    // once metadata is in (Safari can reset it there) and after every play() (see playAt).
    video.defaultPlaybackRate = rate; video.playbackRate = rate;
    video.addEventListener('loadedmetadata', () => { video.playbackRate = rate; });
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
  // play() at the clip's speed: the rate is set right after the call and again once it resolves.
  function playAt(c: Clip): Promise<void> {
    const p = c.video.play();
    c.video.playbackRate = c.rate;
    return p.then(() => { c.video.playbackRate = c.rate; });
  }

  // Media carry data-src and get a src only when needed: by then every file has been downloaded
  // (assets.ts), so assetUrl() hands back its in-memory blob: URL and nothing touches the network.
  function load(c: Clip) {
    for (const el of [c.start, c.end]) if (el.dataset.src && !el.getAttribute('src')) el.src = assetUrl(el.dataset.src);
    if (!c.video.getAttribute('src')) { c.video.src = assetUrl(c.video.dataset.src!); c.video.preload = 'auto'; }
  }
  // A phone has only a few video decoders and little graphics memory: when they run out, Android
  // Chrome stops drawing parts of the page. So only the clip on screen and the next one or two
  // keep a video loaded; every other video is emptied (its file stays in memory, so re-loading
  // it later is instant).
  function release(c: Clip) {
    if (c.live || !c.video.getAttribute('src')) return;
    c.video.pause();
    c.video.removeAttribute('src');
    c.video.load();
  }
  // Never the clip on screen: holdOnStill() frees that one once its still has taken over.
  function releaseAllBut(...keep: Clip[]) {
    for (const c of clips.values()) if (!keep.includes(c) && c !== shown) release(c);
  }
  // The clip under the one now on screen is fully covered: hide its layer and free its video.
  let shown: Clip | undefined;
  function retire(c: Clip) {
    if (c === shown || c.live) return;
    c.layer.classList.remove('is-first');   // leg 1's layer is shown by this class until it is covered
    c.layer.style.visibility = '';
    release(c);
  }
  // At a stop: show the clip's last frame as its still image instead of the paused video, and free
  // the video. The still is the same frame, so nothing visibly changes.
  async function holdOnStill(c: Clip) {
    load(c);
    await c.end.decode().catch(() => {});
    if (c.live || shown !== c) return;
    c.start.style.visibility = 'hidden';
    c.video.style.display = 'none';
    release(c);
  }
  // Make a clip actually buffer ahead of time. iOS often fetches only metadata for preload="auto";
  // a muted play-then-pause makes it download. The layer stays hidden meanwhile.
  function prime(c: Clip) {
    load(c);
    if (c.live) return;
    playAt(c).then(() => { if (!c.live) { c.video.pause(); c.video.currentTime = 0; } }).catch(() => {});
  }

  let z = 1;
  const toTop = (el: HTMLElement) => { el.style.zIndex = String(++z); };

  // Play one clip over whatever is on screen. Resolves once it has ended and is holding its last frame.
  async function playClip(c: Clip, fadeIn: boolean, onStart?: () => void): Promise<void> {
    const me = run;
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
    if (me !== run) return;
    c.layer.style.visibility = 'visible';
    const prev = shown; shown = c;
    // The clip starts moving as its cross-fade begins, so motion carries straight through the seam
    // instead of pausing on two stills; its poster covers it until the first frame is painted.
    const fade = fadeIn
      ? done(c.layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SEAM_MS, easing: 'ease-in-out' }))
      : Promise.resolve();
    fade.then(() => { if (prev && prev !== c && me === run) retire(prev); });
    onStart?.();
    if (reduce) { await fade; return still(c); }
    c.live = true;
    const ended = new Promise<void>(resolve => { c.onEnded = resolve; });
    try { await playAt(c); } catch { if (me !== run) return; c.live = false; await fade; return still(c); }
    return ended;
  }
  // Reduced motion, or a browser that refuses to play: cross-fade the poster to the last frame.
  function still(c: Clip): Promise<void> {
    c.video.style.display = 'none';
    return done(c.start.animate([{ opacity: 1 }, { opacity: 0 }], { duration: STILL_MS, fill: 'forwards', easing: 'ease-in-out' }))
      .then(() => { c.start.style.visibility = 'hidden'; c.start.getAnimations().forEach(a => a.cancel()); });
  }

  /* ---------- first screen ---------- */
  // Over the closed door: Ganesh ji on the wall above the window, the logo and the button below it.
  // They fade in in that order, 0.4s apart; then Ganesh ji glows softly (CSS, .is-glowing). On the
  // tap all three fade out together as the door opens. Reduced motion: shown at once, no glow.
  const ganesh = $<HTMLImageElement>('ganesh'), logo = $<HTMLImageElement>('logo');
  const cta = $<HTMLButtonElement>('cta');
  const doorUI = [ganesh, logo, cta];
  let glowTimer = 0;
  // Only the fades set here, not the CSS glow animations.
  const clearFades = (el: HTMLElement) => el.getAnimations().forEach(a => { if (!(a instanceof CSSAnimation)) a.cancel(); });
  function showDoorUI(withButton: boolean) {
    clearTimeout(glowTimer);
    doorUI.forEach(clearFades);
    ganesh.classList.remove('is-glowing');
    cta.style.visibility = withButton ? '' : 'hidden';
    const items = withButton ? doorUI : [ganesh, logo];
    if (reduce) { items.forEach(el => el.animate([{ opacity: 1 }], { fill: 'forwards' })); return; }
    items.forEach((el, i) => el.animate([{ opacity: 0 }, { opacity: 1 }],
      { duration: INTRO.fadeMs, delay: i * INTRO.gapMs, easing: 'ease-out', fill: 'both' }));
    glowTimer = window.setTimeout(() => ganesh.classList.add('is-glowing'), (items.length - 1) * INTRO.gapMs + INTRO.fadeMs);
  }
  function hideDoorUI(fadeMs = DOOR_FADE_MS) {
    clearTimeout(glowTimer);
    if (cta.contains(document.activeElement)) cta.blur();
    cta.style.pointerEvents = 'none';
    doorUI.forEach(el => {
      const from = getComputedStyle(el).opacity;
      clearFades(el);
      el.animate([{ opacity: from }, { opacity: 0 }], { duration: fadeMs, easing: 'ease-in-out', fill: 'forwards' });
    });
    window.setTimeout(() => {
      if (!started) return;
      ganesh.classList.remove('is-glowing');
      cta.style.visibility = 'hidden'; cta.style.pointerEvents = '';
    }, fadeMs);
  }

  /* ---------- slow zoom on a held frame ---------- */
  let zoom: Animation | undefined;
  // Off: on phones a slow zoom of the whole scene re-rasterises it every frame and reads as shaking.
  const ZOOM_ON = false;
  function startZoom() {
    if (reduce || !ZOOM_ON) return;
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
  // One scroll per stop: the invitation (stop 1), then one per day (src/data/events.ts).
  const scrolls: ScrollController[] = STOPS.map((_, i) => createScroll($(`eventScroll${i + 1}`)));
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
    const me = run;
    current = i;
    startZoom();
    setTrack(stopTracks[i] ?? stopTracks[0]);
    // Ready the first clip each way (Next, and Back from stop 2 on) and free every other video;
    // the clip on screen gives way to its still. Second clips load once the first one starts.
    const ahead = [STOPS[i + 1] && clip(STOPS[i + 1].clips[0]), i > 0 && clip(backClips(i)[0])]
      .filter((c): c is Clip => !!c);
    if (shown) holdOnStill(shown);
    releaseAllBut(...ahead);
    ahead.forEach(prime);
    if (i === last) outroCtl.preload();                    // the outro's images and fonts
    frame.classList.add('scroll-open');
    await scrolls[i].open();
    if (me !== run) return;
    busy = false;
    setNav(true);
    armAuto();   // Next is showing: it presses itself after AUTO_ADVANCE_MS without a touch
  }

  /* ---------- auto advance ---------- */
  // While a scroll's Next button shows, a timer presses it after AUTO_ADVANCE_MS. Any touch,
  // click, wheel or scroll anywhere on the screen restarts it; a hidden tab pauses it (the rest of
  // the time carries over); pressing Next or Back, leaving, or Replay clears it. It fires at most
  // once per scroll: firing disarms it before calling goNext.
  let autoArmed = false, autoTimer = 0, autoDue = 0, autoLeft = 0;
  function startAuto() { clearTimeout(autoTimer); autoDue = performance.now() + autoLeft; autoTimer = window.setTimeout(fireAuto, autoLeft); }
  function armAuto() { autoArmed = true; restartAuto(); }
  function restartAuto() { if (!autoArmed) return; autoLeft = AUTO_ADVANCE_MS; if (!document.hidden) startAuto(); else clearTimeout(autoTimer); }
  function pauseAuto() { if (!autoArmed) return; clearTimeout(autoTimer); autoLeft = Math.max(0, autoDue - performance.now()); }
  function resumeAuto() { if (autoArmed) startAuto(); }
  function disarmAuto() { autoArmed = false; clearTimeout(autoTimer); }
  function fireAuto() { if (!autoArmed) return; disarmAuto(); goNext(); }
  // On the whole document: the scroll layer itself lets taps through (pointer-events: none).
  for (const type of ['pointerdown', 'click', 'wheel', 'touchmove', 'keydown'])
    document.addEventListener(type, restartAuto, { passive: true, capture: true });
  document.addEventListener('scroll', restartAuto, { passive: true, capture: true });

  async function leave() {
    disarmAuto();
    busy = true;   // set before any await, so a fast double tap can't start a second flight
    setNav(false);
    await Promise.all([scrolls[current].close(), settleZoom()]);
    frame.classList.remove('scroll-open');
  }

  // Next, from the button or the auto-advance timer.
  async function goNext() {
    if (busy || current < 0) return;
    const me = run, live = () => me === run;
    if (current === last) {
      await leave();
      if (live()) await outroCtl.play();
      return;
    }
    const to = current + 1;
    await leave();
    const [a, b] = STOPS[to].clips.map(clip);
    if (live()) releaseAllBut(a, b);
    if (live()) await playClip(a, true, () => prime(b));
    if (live()) await playClip(b, true);
    if (live()) await arrive(to);
  }
  next.addEventListener('click', goNext);


  back.addEventListener('click', async () => {
    if (busy || current <= 0) return;
    const me = run, live = () => me === run;
    const from = current, to = current - 1;
    await leave();
    // Fly back: the same leg in reverse, with the same cross-faded seams as going forward.
    const [a, b] = backClips(from).map(clip);
    if (live()) releaseAllBut(a, b);
    if (live()) await playClip(a, true, () => prime(b));
    if (live()) await playClip(b, true);
    if (live()) await arrive(to);
  });

  async function showHold(i: number, fadeMs: number) {
    hold.getAnimations().forEach(a => a.cancel());
    const end = clip(STOPS[i].clips[1]).end;
    hold.src = end.dataset.src ? assetUrl(end.dataset.src) : end.src;
    await hold.decode().catch(() => {});
    toTop(hold);
    hold.style.visibility = 'visible';
    if (fadeMs) await done(hold.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fadeMs, easing: 'ease-in-out' }));
  }

  /* ---------- outro ---------- */
  const outroCtl = createOutro($('outro'));
  $('outro').addEventListener('outro:final', endMusic);
  // The outro wires up its own buttons (the flip) in src/scripts/outro.ts.

  /* ---------- opening ---------- */
  let started = false;

  // The button appears only after the loading screen, when everything is in: the tap opens at once.
  // Tapping the gate itself (anywhere on the door, #gateTap) does exactly the same: both call
  // openGate() from inside their own tap or key event, so the music may start and the first clip
  // may play. started guards against a second trigger (gate and button, or two quick taps).
  const gate = $('gateTap');
  function openGate() {
    if (started || cta.disabled) return;
    started = true;
    gate.hidden = true;
    startMusic();                          // inside the tap
    hideDoorUI();                          // as the door opens
    runOpening();                          // reaches leg1.play() synchronously, inside the tap
  }
  cta.addEventListener('click', openGate);
  gate.addEventListener('click', openGate);
  gate.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); openGate(); }
  });

  async function runOpening() {
    const me = run;
    const [leg1, leg2] = STOPS[0].clips.map(clip);
    const first = playClip(leg1, false);   // reaches leg1.play() synchronously, inside the tap
    prime(leg2);                           // leg 2 starts buffering now, inside the tap too
    await first;
    if (me !== run) return;
    // The door is open: the control cluster appears as leg 2 begins.
    await playClip(leg2, true, () => { setTimeout(() => { if (me === run) showDock(true); }, DOCK_IN_MS); });
    if (me !== run) return;
    await arrive(0);
  }

  /* ---------- replay ---------- */
  // Back to the closed door, everything as on arrival, then the door opens again by itself (the
  // clips are muted, so they may play without a fresh tap). The song starts again from the top.
  const REPLAY_PAUSE_MS = INTRO.gapMs + INTRO.fadeMs + 800;   // Ganesh ji and the logo fade in, a beat, then the door opens
  function resetToDoor() {
    run++;
    disarmAuto();
    busy = true; current = -1; setNav(false);
    showDock(false);
    outroCtl.hide(0);
    scrolls.forEach(sc => sc.reset());
    frame.classList.remove('scroll-open');
    zoom?.cancel(); zoom = undefined;
    camera.getAnimations().forEach(a => a.cancel());
    hold.getAnimations().forEach(a => a.cancel());
    hold.style.visibility = ''; hold.style.zIndex = '';
    for (const c of clips.values()) {
      const waiting = c.onEnded;
      c.live = false; c.onEnded = undefined;
      c.video.pause();
      c.layer.getAnimations().forEach(a => a.cancel());
      c.start.getAnimations().forEach(a => a.cancel());
      c.layer.style.visibility = ''; c.layer.style.zIndex = '';
      c.start.style.visibility = ''; c.video.style.display = '';
      if (c.video.readyState > 0) c.video.currentTime = 0;
      waiting?.();   // let a flight that was waiting on this clip see the new run and stop
    }
    z = 1; shown = undefined;
    clip('leg1').layer.classList.add('is-first');   // the closed door again
    releaseAllBut();
    setTrack(stopTracks[0]);
  }
  $('dockReplay').addEventListener('click', async () => {
    resetToDoor();
    // The song from the start (inside the tap, so it may play); muted if the guest muted it.
    if (!userMuted) showSound(true);
    startMusic(true);
    const me = run;
    showDoorUI(false);   // no button: the door opens by itself
    await new Promise(r => setTimeout(r, REPLAY_PAUSE_MS));
    if (me !== run) return;
    hideDoorUI();
    runOpening();
  });

  /* ---------- boot ---------- */
  const stopParam = new URLSearchParams(location.search).get('stop');
  const jump = stopParam === 'outro' || stopParam === 'back' ? STOPS.length + 1 : Number(stopParam);
  const leg1 = clip('leg1'), leg2 = clip('leg2');
  // Loading screen first (plain burgundy, the logo, a gold bar and "Loading 37%"): every file
  // downloads behind it (assets.ts). When the last is in, it fades into the closed door, and
  // Ganesh ji, the logo and "Tap to open" appear; the tap then opens at once.
  // It leaves only once every object has had its full turn (index.astro's inline shuffle) and the
  // loading is done, at the end of a turn: fast connection, one full round of the six; slow one,
  // the turn running when loading finishes. The bar fills at an even pace towards that moment,
  // never ahead of the real download. Reduced motion (no shuffle): loading plus one turn.
  const splash = $('splash'), splashFill = splash.querySelector<HTMLElement>('.splash-bar > i')!;
  const splashLabel = splash.querySelector<HTMLElement>('.splash-label')!;
  const SPLASH_FADE_MS = 600;

  let shownPct = -1, realK = 0;
  function drawProgress(k: number) {
    splashFill.style.setProperty('--k', String(k));
    const pct = Math.floor(k * 100);
    if (pct === shownPct) return;
    shownPct = pct;
    splashLabel.textContent = `${pct}%`;
    splash.setAttribute('aria-valuenow', String(pct));
  }
  // Time t since page start. The expected end: the later of the projected load end (t / realK, or
  // exact once loaded) and the end of the first full round, moved on to the next turn boundary.
  // The objects over the progress bar are shuffled by an inline script in index.astro (it must
  // start during page parse, not wait for this bundle).
  const objs = [...splash.querySelectorAll<HTMLElement>('.splash-obj')];
  const turns = (window as any).__splash as { t0: number; period: number } | undefined;
  const T0 = turns?.t0 ?? 0, PERIOD = turns?.period ?? 1400;
  const ROUNDS_END = T0 + (reduce ? 1 : objs.length) * PERIOD;
  const toBoundary = (t: number) => T0 + Math.ceil((t - T0) / PERIOD - 1e-6) * PERIOD;
  let loadedAt = 0, barK = 0, barDone = false;
  (function tick() {
    if (barDone) return;
    const t = performance.now();
    const loadEnd = loadedAt || (realK > 0 ? t / realK : Infinity);
    const end = toBoundary(Math.max(loadEnd, ROUNDS_END));
    const k = Math.min(loadedAt ? 1 : realK, t / end);
    barK = Math.max(barK, k);   // never steps back (a retried file takes its bytes back)
    drawProgress(barK);
    requestAnimationFrame(tick);
  })();
  // Resolves when the loading screen may go: the shuffle's 'splash:leave' (reduced motion, or no
  // shuffle running: the expected end itself).
  function splashMayLeave(): Promise<void> {
    splash.dataset.canLeave = '1';
    if (reduce || !turns) return new Promise(r => setTimeout(r, Math.max(0, toBoundary(Math.max(loadedAt, ROUNDS_END)) - performance.now())));
    return new Promise(r => splash.addEventListener('splash:leave', () => r(), { once: true }));
  }
  // The big download waits until the logo and the peacock are in (2.5s at most), then the other
  // five objects (3s at most), so on a slow connection they aren't starved by four video requests:
  // the logo and peacock show straight away and the shuffle has its objects.
  const settled = (imgs: (HTMLImageElement | null | undefined)[], capMs: number) => Promise.race([
    Promise.all(imgs.map(img => img?.decode().catch(() => {}))),
    new Promise(r => setTimeout(r, capMs)),
  ]);
  const objImgs = objs.map(o => o.querySelector('img'));
  const splashFirst = settled([splash.querySelector<HTMLImageElement>('.splash-logo'), objImgs[0]], 2500)
    .then(() => settled(objImgs.slice(1), 3000));
  const everything = splashFirst.then(() => preloadAll(k => { realK = k; })).then(() => {
    // The opening's two clips and the music get their (in-memory) files now, ready for the tap.
    load(leg1); load(leg2);
    // The first scroll's images, now in memory.
    document.querySelectorAll<HTMLImageElement>('.es img[data-src]').forEach(img => { img.src = assetUrl(img.dataset.src!); delete img.dataset.src; });
    if (!music.getAttribute('src')) { music.src = assetUrl(music.dataset.src!); music.preload = 'auto'; }
  });
  function hideSplash(fadeMs = SPLASH_FADE_MS): Promise<void> {
    splash.setAttribute('aria-valuenow', '100');
    splash.style.setProperty('--fade', `${fadeMs}ms`);
    splash.classList.add('is-done');
    return new Promise(r => setTimeout(r, fadeMs));
  }
  Promise.all([everything, ...[leg1.start, ganesh, logo].map(img => img.decode().catch(() => {}))])
    .then(async () => {
      if (jump >= 1 && jump <= STOPS.length + 1) {
        barDone = true;   // ends the bar's frame loop
        hideSplash(0);
        // Test shortcut: straight to a stop's held frame and scroll (or, past the last stop, to the
        // outro over the last stop's frame). Music starts on the first touch.
        started = true;
        hideDoorUI(0);
        showDock(true);
        addEventListener('pointerdown', () => { if (!musicEnded) startMusic(); }, { once: true });
        const i = Math.min(jump - 1, last);
        await showHold(i, 0);
        document.documentElement.dataset.ready = '1';
        if (jump > STOPS.length) {
          current = last;
          await (stopParam === 'back' ? outroCtl.showFinal(true) : outroCtl.play());
          return;
        }
        await arrive(i);
        return;
      }
      loadedAt = performance.now();
      await splashMayLeave();
      barDone = true; drawProgress(1);
      await new Promise(r => setTimeout(r, 250));   // the bar's last step (.25s) reaches the end
      cta.disabled = false;
      gate.hidden = false;
      await hideSplash();
      showDoorUI(true);
      document.documentElement.dataset.ready = '1';
      document.documentElement.dataset.loaded = '1';
    });
})();
