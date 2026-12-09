// Opening sequence: shutters swing open, light blooms, music fades in.
// Ported 1:1 from prototype-source/index.html.

type Pt = [number, number];

(() => {
  const W = 941, H = 1672;
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const frame = $('frame'), scene = $('scene'), world = $('world');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- fit artwork to the frame (cover) ---------- */
  function fit() {
    const s = Math.max(frame.clientWidth / W, frame.clientHeight / H);
    scene.style.setProperty('--s', String(s));
  }
  fit(); new ResizeObserver(fit).observe(frame); addEventListener('resize', fit);

  /* ---------- shutter geometry (scene pixels) ---------- */
  // Left shutter outline between hinge (x=236) and the centre seam (x=472). Right one is its mirror.
  const L: Pt[] = [[236,1200],[236,640],[252,585],[285,540],[330,508],[372,488],[420,468],[472,458],[472,1200]];
  const R: Pt[] = L.map(([x,y]) => [944 - x, y]);
  const PW = 244, PH = 752, OX_L = 232, OX_R = 468, OY = 452;

  function trace(ctx: CanvasRenderingContext2D, pts: Pt[], dx: number, dy: number) {
    ctx.beginPath();
    pts.forEach(([x,y],i) => i ? ctx.lineTo(x+dx,y+dy) : ctx.moveTo(x+dx,y+dy));
    ctx.closePath();
  }

  const closedImg = new Image(); closedImg.src = '/assets/closed.webp';
  const openImg = $<HTMLImageElement>('open');

  function paintWall() {
    const c = $<HTMLCanvasElement>('wall').getContext('2d')!;
    c.clearRect(0,0,W,H);
    c.drawImage(closedImg,0,0,W,H);
    c.globalCompositeOperation = 'destination-out';
    trace(c, L, 0, 0); c.fill(); trace(c, R, 0, 0); c.fill();
    c.globalCompositeOperation = 'source-over';
  }
  function paintPanel(canvas: HTMLCanvasElement, pts: Pt[], ox: number) {
    const c = canvas.getContext('2d')!;
    c.clearRect(0,0,PW,PH);
    const pat = c.createPattern(closedImg,'no-repeat')!;
    pat.setTransform(new DOMMatrix().translate(-ox,-OY));
    c.fillStyle = pat; c.strokeStyle = pat; c.lineWidth = 2.5; c.lineJoin = 'round';
    trace(c, pts, -ox, -OY);   // 1px bleed past the hole so no seam shows
    c.fill(); c.stroke();
  }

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

  /* ---------- the opening sequence ---------- */
  const panelL = $<HTMLCanvasElement>('panelL'), panelR = $<HTMLCanvasElement>('panelR'), wall = $('wall'), bloom = $('bloom'), logo = $<HTMLImageElement>('logo');
  const cta = $<HTMLButtonElement>('cta'), hint = $('hint'), replay = $('replay'), note = $('note');
  let anims: Animation[] = [], started = false;

  const A = (el: HTMLElement, kf: Keyframe[], opt: KeyframeAnimationOptions) => { const a = el.animate(kf, { fill:'forwards', ...opt }); anims.push(a); return a; };

  function resetScene() {
    anims.forEach(a => a.cancel()); anims = [];
    [panelL,panelR,wall].forEach(e => e.style.display = '');
  }

  function openShutters() {
    resetScene();
    const swing = 3800;
    if (reduce) {
      A(panelL,[{opacity:1},{opacity:0}],{duration:900}); A(panelR,[{opacity:1},{opacity:0}],{duration:900}); A(wall,[{opacity:1},{opacity:0}],{duration:900});
      return;
    }
    // Each segment carries its own easing (the animation itself runs linear), so the shutter's
    // speed never jumps: it eases off its hinge, glides to a stop just past the wall, then settles back.
    const swingTo = (deg: number): Keyframe[] => [
      { transform:'rotateY(0deg)', easing:'cubic-bezier(.37,0,.45,1)' },
      { transform:`rotateY(${deg * 137}deg)`, offset:.72, easing:'cubic-bezier(.4,0,.6,1)' },
      { transform:`rotateY(${deg * 132}deg)` }
    ];
    // light dims as the shutter turns away, then recovers; kept separate so it can't kink the swing
    const shade: Keyframe[] = [
      { filter:'brightness(1)', easing:'ease-in-out' },
      { filter:'brightness(.86)', offset:.4, easing:'ease-in-out' },
      { filter:'brightness(.95)', offset:.72, easing:'ease-in-out' },
      { filter:'brightness(1)' }
    ];
    A(panelL, swingTo(-1), { duration:swing });
    A(panelR, swingTo(1),  { duration:swing, delay:110 });
    A(panelL, shade, { duration:swing });
    A(panelR, shade, { duration:swing, delay:110 });
    // golden light spills from the window as the shutters open
    A(bloom, [{opacity:0, transform:'scale(.82)', easing:'ease-in-out'},{opacity:.9, transform:'scale(1.05)', offset:.45, easing:'ease-in-out'},{opacity:0, transform:'scale(1.2)'}], { duration:4200, delay:500 });
    // hand over to the real open frame as the shutters near the wall, finishing as they settle
    const fade: KeyframeAnimationOptions = { duration:1200, delay:2700, easing:'ease-in-out' };
    A(panelL, [{opacity:1},{opacity:0}], fade); A(panelR, [{opacity:1},{opacity:0}], fade); A(wall, [{opacity:1},{opacity:0}], fade);
    // slow push toward the window, starting from rest
    A(world, [{transform:'scale(1)'},{transform:'scale(1.07)'}], { duration:9000, delay:1800, easing:'cubic-bezier(.45,0,.25,1)' });
  }

  function showLogo() { logo.animate([{opacity:0, transform:'translateY(-10px)'},{opacity:1, transform:'translateY(0)'}], { duration:1400, delay:200, fill:'forwards', easing:'ease-out' }); }

  function finishUI() {
    setTimeout(() => { replay.style.display = 'block'; note.style.display = 'block'; }, 4400);
  }

  cta.addEventListener('click', () => {
    if (started) return; started = true;
    music.play().catch(()=>{}); fadeIn();           // must happen inside the tap
    cta.classList.add('gone'); hint.classList.add('gone');
    muteBtn.style.display = 'flex';
    openShutters(); finishUI();
  });
  replay.addEventListener('click', () => {
    replay.style.display = 'none'; note.style.display = 'none';
    resetScene(); requestAnimationFrame(() => { openShutters(); finishUI(); });
  });

  /* ---------- boot ---------- */
  Promise.all([
    closedImg.decode ? closedImg.decode() : new Promise(r => closedImg.onload = r),
    openImg.decode ? openImg.decode().catch(()=>{}) : Promise.resolve(),
    logo.decode ? logo.decode().catch(()=>{}) : Promise.resolve()
  ]).then(() => {
    paintWall(); paintPanel(panelL, L, OX_L); paintPanel(panelR, R, OX_R);
    showLogo();
    cta.disabled = false; cta.textContent = 'Tap to open';
    document.documentElement.dataset.ready = '1';
  });
})();
