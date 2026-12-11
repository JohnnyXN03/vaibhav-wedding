// Everything the invite needs after the first screen is downloaded up front, while the closed door
// shows a progress bar: every video, every still, the outro images, the music and the fonts.
// Each file is kept in memory as a blob and used through its blob: URL, so once "Tap to open"
// appears nothing waits on the network again, however slow the connection.
//
// The list (with byte sizes, for an honest progress bar) is written into the page at build time
// by index.astro as <script type="application/json" id="assetManifest">.
//
// assetUrl(path) gives the blob URL for a file once it has arrived, or the path itself if it
// hasn't (or couldn't be fetched), so callers never need to care which.

export interface AssetEntry { url: string; size: number }

const blobs = new Map<string, string>();
const key = (url: string) => new URL(url, location.href).pathname;

export const assetUrl = (url: string) => blobs.get(key(url)) ?? url;

const CONCURRENCY = 4;
// A connection that stops sending without failing would leave the bar stuck: a file that gets no
// bytes for this long is aborted and retried.
const STALL_MS = 15000;
const RETRIES = 3;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// Fonts used after the first screen, with sample text so the right unicode subsets load too.
const FONTS: [string, string][] = [
  ['400 1em "Yatra One"', 'Vrinda weds Vaibhav 27 January 2027 तिलक शगुन हल्दी'],
  ['600 1em "Cinzel"', 'WEDNESDAY Replay Download'],
  ['600 1em "Cormorant Garamond"', 'From 12:30 PM onwards Varmala'],
  ['italic 400 1em "Cormorant Garamond"', 'The celebrations begin'],
  ['400 1em "Rozha One"', 'save the तारीख'],
];

async function fetchOne(entry: AssetEntry, onBytes: (n: number) => void): Promise<void> {
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    let got = 0;
    const abort = new AbortController();
    let stall = 0;
    const alive = () => { clearTimeout(stall); stall = window.setTimeout(() => abort.abort(), STALL_MS); };
    try {
      alive();
      // Low priority: background work, so the loading screen's own logo, objects and fonts win.
      // Public media URLs are stable across edits. Revalidate before storing a playback blob.
      const res = await fetch(entry.url, { cache: 'no-cache', signal: abort.signal, priority: 'low' } as RequestInit);
      if (!res.ok) throw new Error(String(res.status));
      let blob: Blob;
      if (res.body) {
        const reader = res.body.getReader(), parts: BlobPart[] = [];
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          alive();
          parts.push(value); got += value.byteLength; onBytes(value.byteLength);
        }
        blob = new Blob(parts, { type: res.headers.get('content-type') ?? '' });
      } else {
        blob = await res.blob(); got = blob.size; onBytes(got);
      }
      clearTimeout(stall);
      blobs.set(key(entry.url), URL.createObjectURL(blob));
      return;
    } catch {
      clearTimeout(stall);
      onBytes(-got);                       // take back a failed attempt's bytes
      if (attempt < RETRIES) await sleep(800 * (attempt + 1));
    }
  }
  // Gave up: count it as done so the bar can finish; assetUrl() falls back to the network path.
  onBytes(entry.size);
}

let started: Promise<void> | undefined;

/** Download every asset in the manifest (once). onProgress gets 0..1. */
export function preloadAll(onProgress: (k: number) => void): Promise<void> {
  started ??= (async () => {
    const el = document.getElementById('assetManifest');
    const list: AssetEntry[] = el ? JSON.parse(el.textContent || '[]') : [];
    const total = list.reduce((s, e) => s + e.size, 0) || 1;
    let loaded = 0;
    const tick = (n: number) => { loaded += n; onProgress(Math.max(0, Math.min(1, loaded / total))); };
    onProgress(0);
    const queue = [...list];
    const worker = async () => { for (let e = queue.shift(); e; e = queue.shift()) await fetchOne(e, tick); };
    const fonts = document.fonts
      ? Promise.all(FONTS.map(([f, t]) => document.fonts.load(f, t))).catch(() => {})
      : Promise.resolve();
    // Images already in the page (first screen, scroll pieces) must be decoded too.
    // (Not the loading screen's own objects: they are decorative and never hold the gate.)
    const pageImages = [...document.images].filter(img => img.getAttribute('src') && !img.closest('.splash-stage'))
      .map(img => img.decode().catch(() => {}));
    await Promise.all([...Array.from({ length: CONCURRENCY }, worker), fonts, ...pageImages]);
    onProgress(1);
  })();
  return started;
}
