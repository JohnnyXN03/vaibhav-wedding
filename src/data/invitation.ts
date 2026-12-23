// The first scroll: the invitation itself (shown at the first stop, over the Hawa Mahal).
// Its copy lives here. The names and the host line's two parts (hosts and welcomeVerb, which also
// make the poster's welcome line) come from src/data/outro.ts, in the order of the version being
// built (outroFor); so does the venue, split here after its first comma ("Varmala Resort and
// Banquet" / "Jagatpura, Jaipur").
//
//   ganesh     Ganesh ji line art in dark antique gold, made for the cream scroll
//   namah      "Shri Ganeshaya Namah" in crimson, under Ganesh ji
//   heading    the gold heading
//   subtitle   the one burgundy line under the heading
//   date       this scroll's date (the poster keeps outro.date)

import { outro } from './outro';

const [venueName, ...venueArea] = outro.venue.split(', ');

export const invitation = {
  ganesh: { src: '/assets/scroll1/ganesh-dark.webp', width: 400, height: 481, alt: 'Ganesh ji' },
  namah: { src: '/assets/scroll1/ganesh-namah.webp', width: 720, height: 208, alt: 'Shri Ganeshaya Namah' },
  heading: 'Wedding Invitation',
  subtitle: 'With the blessings of our families',
  date: '27 & 28 January 2027',
  venueLines: [venueName, venueArea.join(', ')] as [string, string],
};
