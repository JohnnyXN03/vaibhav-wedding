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
 */
export const site = {
  siteUrl: 'https://vaibhav-vrinda-wedding.vercel.app',
  title: 'Vrinda weds Vaibhav | 26 to 28 January 2027, Jaipur',
  description:
    'Three days of celebration in Jaipur, 26 to 28 January 2027. Open the invitation for every event, time and the venue.',
  ogImage: '/og.jpg',
  ogImageAlt: 'Vrinda and Vaibhav wedding invitation, Jaipur, 26 to 28 January 2027',
  themeColor: '#6E2545',
};

/** An absolute URL on the site, e.g. abs('/og.jpg'). */
export const abs = (path: string) => new URL(path, site.siteUrl + '/').href;
