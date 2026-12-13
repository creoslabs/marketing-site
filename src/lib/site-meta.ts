import type { Metadata } from "next";

// The public site's address and the tags every public page carries. One helper, so a page cannot inherit another page's address.
//
// Why this exists: a page's own `openGraph`, `twitter` and `alternates` replace the layout's whole object (Next merges metadata one
// key at a time, not field by field). The layout used to set the canonical address and the sharing card for "/", so every page
// that did not set its own told search engines and social networks it was the home page. Each public page now says what it is.
export const SITE_URL = "https://www.creos-labs.com";
export const SITE_NAME = "Creos Labs";

// The sharing images are files in `src/app` (`opengraph-image.png`, `twitter-image.png`, 1200 x 630). A page that sets its own
// `openGraph` or `twitter` loses the layout's copy of them, so they are named again here.
const OG_IMAGE = { url: "/opengraph-image.png", width: 1200, height: 630, alt: "Creos Labs — Marketing technology, built by marketers" };
const TWITTER_IMAGE = { url: "/twitter-image.png", width: 1200, height: 630, alt: OG_IMAGE.alt };

export function pageMeta(args: { title: string; description: string; path: string; index?: boolean }): Metadata {
  const { title, description, path } = args;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: SITE_NAME, type: "website", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [TWITTER_IMAGE] },
    ...(args.index === false ? { robots: { index: false, follow: false } } : {}),
  };
}
