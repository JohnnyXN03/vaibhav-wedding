// Unroll / roll-up controller for <EventScroll>.
//
// One number drives the whole unroll: --p on .es-stage, from 0 (rolled up) to 1 (open).
// CSS turns it into the body's clip-path and the bottom roller's translateY, so the two can
// never drift apart. Where the browser can't animate a registered custom property, both are
// animated with identical WAAPI timings instead.

const PAUSE_MS = 250;
const UNROLL_MS = 2400;
const CLOSE_MS = 1700;
const TEXT_IN_MS = 700;   // ceiling for one written line
// Writing: each line is wiped in left to right, lines one after another, top to bottom.
const WRITE_MS_PER_CHAR = 24;
const WRITE_MIN_MS = 280;
const WRITE_OVERLAP = 0.45;   // the next line starts when the previous one is 55% written
const WRITE_EASE = 'cubic-bezier(0.35, 0, 0.55, 1)';
const LINES = '.es-day, .es-date, .es-orn, .es-intro, .es-name, .es-sub, .es-venue';
const TEXT_OUT_MS = 300;
const EASE = 'cubic-bezier(0.45, 0, 0.2, 1)';
const FADE_MS = 600;   // reduced motion: the whole scroll simply fades

export interface ScrollController {
  open(): Promise<void>;
  close(): Promise<void>;
  reset(): void;   // rolled up and hidden at once, no animation (the invite's Replay)
  readonly isOpen: boolean;
}

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// @property --p is declared in EventScroll.astro; this confirms the browser honours it.
function canAnimateP(el: HTMLElement): boolean {
  if (!(window.CSS && 'registerProperty' in CSS)) return false;
  const a = el.animate([{ '--p': '0' }, { '--p': '1' }] as Keyframe[], { duration: 1000 });
  a.pause(); a.currentTime = 500;
  const mid = parseFloat(getComputedStyle(el).getPropertyValue('--p'));
  a.cancel();
  return Math.abs(mid - 0.5) < 0.01;
}

const done = (a: Animation) => a.finished.then(() => {}, () => {});   // cancelled counts as done

export function createScroll(root: HTMLElement): ScrollController {
  const stage = root.querySelector<HTMLElement>('.es-stage')!;
  const body = root.querySelector<HTMLElement>('.es-body')!;
  const roller = root.querySelector<HTMLElement>('.es-bottom')!;
  const text = root.querySelector<HTMLElement>('.es-content')!;
  const lines = [...text.querySelectorAll<HTMLElement>(LINES)];
  let useP: boolean | undefined;   // decided on first open, when the scroll is rendered
  let running: Animation[] = [];
  let isOpen = false;

  const stop = () => { running.forEach(a => a.cancel()); running = []; };
  const keep = (a: Animation) => { running.push(a); return a; };

  // Set the resting state without animation.
  function settle(p: 0 | 1) {
    stage.style.setProperty('--p', String(p));
    text.style.opacity = p ? '1' : '0';
    root.style.opacity = '';
  }

  // Animate --p (or its two effects) from `from` to `to`.
  function roll(from: number, to: number, opts: KeyframeAnimationOptions): Animation {
    useP ??= canAnimateP(stage);
    if (useP) {
      return keep(stage.animate([{ '--p': String(from) }, { '--p': String(to) }] as Keyframe[], opts));
    }
    // Fallback: two animations with identical timing, started in the same frame.
    const clip = (p: number) => `inset(0 0 calc((1 - ${p}) * 100%) 0)`;
    const slide = (p: number) => `translateY(calc(${p} * var(--body-h)))`;
    keep(body.animate([{ clipPath: clip(from) }, { clipPath: clip(to) }], opts));
    return keep(roller.animate([{ transform: slide(from) }, { transform: slide(to) }], opts));
  }

  // Write the lines in, starting at `start` ms. Returns the last line's animation.
  function write(start: number): Animation {
    text.style.opacity = '1';
    // Negative top/bottom insets leave room for Devanagari matras and descenders.
    const hidden = 'inset(-30% 100% -30% 0)', shown = 'inset(-30% 0% -30% 0)';
    let t = start, last!: Animation;
    for (const line of lines) {
      const len = (line.textContent ?? '').trim().length;
      const d = Math.min(TEXT_IN_MS, Math.max(WRITE_MIN_MS, len * WRITE_MS_PER_CHAR));
      last = keep(line.animate(
        [{ clipPath: hidden, opacity: 0.2 }, { opacity: 1, offset: 0.35 }, { clipPath: shown, opacity: 1 }],
        { duration: d, delay: t, easing: WRITE_EASE, fill: 'both' }));
      t += d * (1 - WRITE_OVERLAP);
    }
    return last;
  }

  async function open() {
    stop();
    root.classList.add('is-open');   // makes it visible (see EventScroll.astro)
    isOpen = true;
    if (reduce()) {
      settle(1);
      await done(keep(root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: 'ease-out' })));
      return;
    }
    settle(0);
    const unroll = roll(0, 1, { duration: UNROLL_MS, delay: PAUSE_MS, easing: EASE, fill: 'forwards' });
    const written = write(PAUSE_MS + UNROLL_MS * 0.8);
    await Promise.all([done(unroll), done(written)]);
    if (isOpen) { stop(); settle(1); }   // hand the end state to plain styles
  }

  async function close() {
    if (!isOpen) return;
    isOpen = false;
    stop();
    if (reduce()) {
      await done(keep(root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-in', fill: 'forwards' })));
    } else {
      settle(1);
      await done(keep(text.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TEXT_OUT_MS, easing: 'ease-in', fill: 'forwards' })));
      if (isOpen) return;                // re-opened meanwhile
      await done(roll(1, 0, { duration: CLOSE_MS, easing: EASE, fill: 'forwards' }));
    }
    if (isOpen) return;
    stop(); settle(0);
    root.classList.remove('is-open');
  }

  function reset() {
    isOpen = false;
    stop(); settle(0);
    root.classList.remove('is-open');
  }

  settle(0);
  return { open, close, reset, get isOpen() { return isOpen; } };
}
