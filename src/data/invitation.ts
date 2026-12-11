// The first scroll: the invitation itself (shown at the first stop, over the Hawa Mahal).
// Its copy lives here. The names come from src/data/outro.ts; so do the welcome line, split before
// " family" into two lines ("Vashishtha & Sharma" / "family welcomes you"), and the venue, split
// after its first comma ("Varmala Resort and Banquet" / "Jagatpura, Jaipur").
//
//   ganesh     Ganesh ji line art in dark antique gold, made for the cream scroll
//   namah      "Shri Ganeshaya Namah" in crimson, under Ganesh ji
//   heading    the gold heading
//   subtitle   the one burgundy line under the heading
//   date       this scroll's date (the poster keeps outro.date)

import { outro } from './outro';

const cut = outro.welcome.indexOf(' family');
const [venueName, ...venueArea] = outro.venue.split(', ');

export const invitation = {
  ganesh: { src: '/assets/scroll1/ganesh-dark.webp', width: 400, height: 481, alt: 'Ganesh ji' },
  namah: { src: '/assets/scroll1/ganesh-namah.webp', width: 720, height: 208, alt: 'Shri Ganeshaya Namah' },
  heading: 'Wedding Invitation',
  subtitle: 'With the blessings of our families',
  date: '27 & 28 January 2027',
  welcomeLines: (cut > 0 ? [outro.welcome.slice(0, cut), outro.welcome.slice(cut + 1)] : [outro.welcome, '']) as [string, string],
  venueLines: [venueName, venueArea.join(', ')] as [string, string],
};
