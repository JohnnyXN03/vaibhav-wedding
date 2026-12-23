// Edit the outro's text here. Every value is one line.
//
// The invite comes in two versions that differ only in who is named first:
//   'bride'  the main site (/): Vrinda first, "Vashishtha & Sharma"
//   'groom'  /invite, for Vaibhav's side: Vaibhav first, "Sharma & Vashishtha"
// outroFor(order) gives the text for one version; `outro` is the bride-first one.
//
//   couple       each person's name and family; everything below is built from these
//   names        the couple, in order; used for the page title and the card's title band
//   titleLines   the three lines typed on at the top of the poster: first name, "weds", second
//                (the two names share one size; "weds" is smaller between them)
//   date, place  shown together under the poster's title: "27 & 28 January 2027 · Jaipur, India"
//   hosts        the two families, in the same order: "Vashishtha & Sharma"
//   welcomeVerb  what follows them: "family welcomes you"
//   welcome      the two joined: the line on the poster's bottom strip (scroll 1 sets them
//                as two lines, src/components/ScrollInvitation.astro)
//   venue        shown once on the details card and on each day page of the PDF
//   venueMapUrl  opened by "Get directions"; the PDF's QR code (public/assets/outro/qr.png)
//                must point to this same address
//   stripWords   the three words that pop onto the strips, top to bottom
//
// Event days, names and times come from src/data/events.ts.

export type Order = 'bride' | 'groom';

const couple = {
  bride: { name: 'Vrinda', family: 'Vashishtha' },
  groom: { name: 'Vaibhav', family: 'Sharma' },
};
const welcomeVerb = 'family welcomes you';

export function outroFor(order: Order = 'bride') {
  const [first, second] = order === 'groom' ? [couple.groom, couple.bride] : [couple.bride, couple.groom];
  const hosts = `${first.family} & ${second.family}`;
  return {
    names: `${first.name} Weds ${second.name}`,
    titleLines: [first.name, 'weds', second.name] as [string, string, string],
    date: '27 & 28 January 2027',
    place: 'Jaipur, India',
    hosts,
    welcomeVerb,
    welcome: `${hosts} ${welcomeVerb}`,
    venue: 'Varmala Resort and Banquet, Jagatpura, Jaipur',
    venueMapUrl: 'https://maps.app.goo.gl/8k4p5W8sC8LKeGSC9',
    stripWords: ['save', 'the', 'तारीख'] as [string, string, string],
  };
}

export const outro = outroFor('bride');

// The downloadable card for each version, built by `npm run build:pdf` (scripts/build-pdf.mjs):
// file is its name in public/assets/, also the name it downloads as.
export function cardPdfFor(order: Order = 'bride') {
  const file = order === 'groom' ? 'Vaibhav-Vrinda-Wedding-Card.pdf' : 'Vrinda-Vaibhav-Wedding-Card.pdf';
  return { file, url: `/assets/${file}` };
}
export const cardPdf = cardPdfFor('bride').url;
