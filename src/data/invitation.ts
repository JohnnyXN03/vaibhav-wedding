// The first scroll: the invitation itself (shown at the first stop, over the Hawa Mahal).
// Its copy lives here; the welcome line, the names, the date and the venue come from
// src/data/outro.ts so they are written in one place only.
//
//   heading    the gold heading at the top
//   blessing   the two burgundy lines under it
//   ganesh     the "Shri Ganeshaya Namah" image (crimson on transparent)
//   shloka     the Vakratunda Mahakaya sloka image, with its own side bars. On screen only its
//              text band is shown (`band`: top and height in the image's pixels); the faint
//              blotches above and below it are cropped away.

export const invitation = {
  heading: 'Wedding Invitation',
  blessing: ['With the blessings of our families', 'we joyfully invite you to celebrate'] as [string, string],
  ganesh: { src: '/assets/scroll1/ganesh-namah.webp', width: 720, height: 208, alt: 'Shri Ganeshaya Namah' },
  shloka: { src: '/assets/scroll1/shloka.webp', width: 619, height: 411, alt: 'Vakratunda Mahakaya sloka',
            band: { top: 126, height: 154 } },
};
