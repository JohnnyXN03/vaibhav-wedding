// Edit the outro's text here. Every value is one line.
//
//   names        the couple, bride first; used for the page title and the card's title band
//   titleLines   the three lines typed on at the top of the poster: bride, "weds", groom
//                (the two names share one size; "weds" is smaller between them)
//   date, place  shown together under the poster's title: "28 January 2027 · Jaipur, India"
//   hosts        the two families, bride's first: "Vashishtha & Sharma"
//   welcomeVerb  what follows them: "family welcomes you"
//   welcome      the two joined: the line on the poster's bottom strip (scroll 1 sets them
//                as two lines, src/components/ScrollInvitation.astro)
//   venue        shown once on the details card and on each day page of the PDF
//   venueMapUrl  opened by "Get directions"; the PDF's QR code (public/assets/outro/qr.png)
//                must point to this same address
//   stripWords   the three words that pop onto the strips, top to bottom
//
// Event days, names and times come from src/data/events.ts.

const hosts = 'Vashishtha & Sharma';
const welcomeVerb = 'family welcomes you';

export const outro = {
  names: 'Vrinda Weds Vaibhav',
  titleLines: ['Vrinda', 'weds', 'Vaibhav'] as [string, string, string],
  date: '28 January 2027',
  place: 'Jaipur, India',
  hosts,
  welcomeVerb,
  welcome: `${hosts} ${welcomeVerb}`,
  venue: 'Varmala Resort and Banquet, Jagatpura, Jaipur',
  venueMapUrl: 'https://maps.app.goo.gl/8k4p5W8sC8LKeGSC9',
  stripWords: ['save', 'the', 'तारीख'] as [string, string, string],
};

// The downloadable card, built by `npm run build:pdf` (see scripts/build-pdf.mjs).
export const cardPdf = '/assets/Vrinda-Vaibhav-Wedding-Card.pdf';
