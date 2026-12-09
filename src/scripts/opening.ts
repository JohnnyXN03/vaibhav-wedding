// Opening sequence: tap → music fades in and the opening video plays, closed window to open.
// Layers inside the 941 x 1672 scene, bottom to top: end.webp, video, start.webp, logo (when enabled).

(() => {
  const W = 941, H = 1672;
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const frame = $('frame'), scene = $('scene');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- fit artwork to the frame (cover) ---------- */
  function fit() {
    const s = Math.max(frame.clientWidth / W, frame.clientHeight / H);
    scene.style.setProperty('--s', String(s));
  }
  fit(); new ResizeObserver(fit).observe(frame); addEventListener('resize', fit);

  /* ---------- music ---------- */
  const music = $<HTMLAudioElement>('music'), muteBtn = $<HTMLButtonElement>('mute');
  let muted = false, fadeRaf = 0;
  function fadeIn() {
    cancelAnimationFrame(fadeRaf);
    const t0 = performance.now();
    const step = (n: number) => { const k = Math.max(0, Math.min(1,(n-t0)/2600)); music.volume = .75*k; if (k<1) fadeRaf = requestAnimationFrame(step); };
    music.volume = 0; fadeRaf = requestAnimationFrame(step);
  }
  muteBtn.addEventListener('click', () => { muted = !muted; music.muted = muted; muteBtn.textContent = muted ? '×' : '♪'; muteBtn.style.opacity = muted ? '0.7' : '1'; });

  /* ---------- the opening video ---------- */
  const video = $<HTMLVideoElement>('film'), start = $<HTMLImageElement>('start'), end = $<HTMLImageElement>('end');
  const logo = document.getElementById('logo') as HTMLImageElement | null;   // optional: overlay may be switched off in the page
  const cta = $<HTMLButtonElement>('cta'), hint = $('hint'), replay = $('replay'), note = $('note');
  let started = false;
  video.muted = true;   // belt and braces: iOS only plays inline without a gesture-bound audio track if muted

  // Hide start.webp only once the video is really on screen. `playing` can fire a beat before
  // Safari paints the first frame, so where the browser can tell us about painted frames, wait for one.
  function revealVideo() {
    const hide = () => { start.style.visibility = 'hidden'; };
    if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(hide); else hide();
  }
  video.addEventListener('playing', revealVideo);

  // The video stops on its last frame by itself (no loop); end.webp sits behind it as a safety net.
  video.addEventListener('ended', showReplay);

  function showReplay() { replay.style.display = 'block'; note.style.display = 'block'; }

  // Reduced motion, or a browser that refuses to play: cross-fade the still frames instead.
  function crossFadeToEnd() {
    video.style.display = 'none';
    start.animate([{opacity:1},{opacity:0}], { duration:900, fill:'forwards', easing:'ease-in-out' })
      .finished.then(() => { start.style.visibility = 'hidden'; showReplay(); });
  }

  function playOpening() {
    start.getAnimations().forEach(a => a.cancel());
    start.style.visibility = '';
    if (reduce) { crossFadeToEnd(); return; }
    video.style.display = '';
    video.currentTime = 0;
    video.play().catch(crossFadeToEnd);   // must be called inside the tap
  }

  function showLogo() { logo?.animate([{opacity:0, transform:'translateY(-10px)'},{opacity:1, transform:'translateY(0)'}], { duration:1400, delay:200, fill:'forwards', easing:'ease-out' }); }

  cta.addEventListener('click', () => {
    if (started) return; started = true;
    music.play().catch(()=>{}); fadeIn();           // must happen inside the tap
    cta.classList.add('gone'); hint.classList.add('gone');
    muteBtn.style.display = 'flex';
    playOpening();
  });
  replay.addEventListener('click', () => {
    replay.style.display = 'none'; note.style.display = 'none';
    playOpening();
  });

  /* ---------- boot ---------- */
  // Don't wait on the video here: iOS won't fetch it before a tap, so waiting could hang forever.
  Promise.all([
    start.decode().catch(()=>{}),
    end.decode().catch(()=>{}),
    logo?.decode().catch(()=>{})
  ]).then(() => {
    showLogo();
    cta.disabled = false; cta.textContent = 'Tap to open';
    document.documentElement.dataset.ready = '1';
  });
})();
