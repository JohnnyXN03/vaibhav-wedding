// The first scroll: the invitation itself (shown at the first stop, over the Hawa Mahal).
// Its copy lives here; the welcome line and the names come from src/data/outro.ts, and so does
// the venue, split after its first comma into two lines ("Varmala Resort and Banquet" /
// "Jagatpura, Jaipur").
//
//   ganesh     Ganesh ji line art in dark antique gold, made for the cream scroll
//   sloka      the Vakratunda Mahakaya sloka as live text, one entry per line
//   heading    the gold heading under the sloka
//   subtitle   the one burgundy line under the heading
//   date       this scroll's date (the poster keeps outro.date)

import { outro } from './outro';

const [venueName, ...venueArea] = outro.venue.split(', ');

export const invitation = {
  ganesh: { src: '/assets/scroll1/ganesh-dark.webp', width: 400, height: 481, alt: 'Ganesh ji' },
  sloka: ['वक्रतुण्ड महाकाय', 'सूर्यकोटि समप्रभ ।', 'निर्विघ्नं कुरु मे देव', 'सर्वकार्येषु सर्वदा ॥'],
  heading: 'Wedding Invitation',
  subtitle: 'With the blessings of our families',
  date: '27 & 28 January 2027',
  venueLines: [venueName, venueArea.join(', ')] as [string, string],
};
