/**
 * Site-wide sharing settings: the one place to edit them.
 *
 * siteUrl   — the live domain, no trailing slash. Used for the canonical link, og:url and the
 *             absolute og:image URL (link previews need an absolute image URL).
 * title     — the browser tab title and the link-preview title.
 * description — the meta description and the link-preview text.
 * ogImage   — path of the 1200x630 share image in public/.
 * ogImageAlt — alt text for the share image.
 * themeColor — the mobile browser bar colour.
 *
 * siteFor(order) gives these for one version of the invite (see src/data/outro.ts): the title and
 * the image's alt text name the couple in that version's order, and path is the page's address.
 */
import { outroFor, type Order } from './outro';

export const site = {
  siteUrl: 'https://www.vrinda-vaibhav.in',
  title: 'Vrinda weds Vaibhav | 27 to 28 January 2027, Jaipur',
  description:
    'Two days of celebration in Jaipur, 27 to 28 January 2027. Open the invitation for every event, time and the venue.',
  ogImage: '/og.jpg',
  ogImageAlt: 'Vrinda and Vaibhav wedding invitation, Jaipur, 27 to 28 January 2027',
  themeColor: '#6E2545',
};

export function siteFor(order: Order = 'bride') {
  const [first, , second] = outroFor(order).titleLines;
  return {
    ...site,
    path: order === 'groom' ? '/invite' : '/',
    title: `${first} weds ${second} | 27 to 28 January 2027, Jaipur`,
    ogImageAlt: `${first} and ${second} wedding invitation, Jaipur, 27 to 28 January 2027`,
  };
}

/** An absolute URL on the site, e.g. abs('/og.jpg'). */
export const abs = (path: string) => new URL(path, site.siteUrl + '/').href;
