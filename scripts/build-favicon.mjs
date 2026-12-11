// Builds the site icons from raw/favicon-source.jpeg (the VV monogram on cream, 1254px square):
//   public/favicon.ico           16px: the two V's only (the ribbon and heart blur away that small),
//                                32 and 48px: the whole design, cropped close
//   public/apple-touch-icon.png  180px, the whole design with an even margin (home screen on iPhone)
//   public/icon-512.png          512px, the same (Android, and anything wanting a big icon)
// Run: node scripts/build-favicon.mjs
import sharp from 'sharp';
import fs from 'node:fs';

const src = 'raw/favicon-source.jpeg';
// Crops in the source's pixels. The artwork itself spans x 205..1114, y 336..925.
const full = { left: 150, top: 121, width: 1020, height: 1020 };
const tight = { left: 190, top: 172, width: 940, height: 940 };
const vv = { left: 205, top: 286, width: 760, height: 760 };

const png = (box, size) => sharp(src).extract(box).resize(size, size, { kernel: 'lanczos3' })
  .png({ compressionLevel: 9 }).toBuffer();

// An .ico is a small directory followed by the images; modern browsers accept PNG images inside.
const images = [[16, await png(vv, 16)], [32, await png(tight, 32)], [48, await png(tight, 48)]];
const head = Buffer.alloc(6 + 16 * images.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
let offset = head.length;
images.forEach(([size, data], i) => {
  const e = 6 + 16 * i;
  head.writeUInt8(size, e); head.writeUInt8(size, e + 1); head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(offset, e + 12);
  offset += data.length;
});
fs.writeFileSync('public/favicon.ico', Buffer.concat([head, ...images.map(([, d]) => d)]));
fs.writeFileSync('public/apple-touch-icon.png', await png(full, 180));
fs.writeFileSync('public/icon-512.png', await png(full, 512));
for (const f of ['favicon.ico', 'apple-touch-icon.png', 'icon-512.png'])
  console.log(f, (fs.statSync(`public/${f}`).size / 1024).toFixed(1), 'KB');
