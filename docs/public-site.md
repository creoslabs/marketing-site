# The public site (creos-labs.com)

## Addresses and sharing tags

- One helper, `src/lib/site-meta.ts` (`pageMeta`), sets each public page's title, description, **canonical address**, `og:url`, Open Graph and Twitter cards
  (with the sharing images). Use it for every new public page. The root layout deliberately sets **no** canonical address or `og:url`: Next replaces
  a page's whole `openGraph`/`alternates`, so a layout default used to tell search engines that every page was the home page.
- `src/app/sitemap.ts` lists the public pages (home, both product pages, the example report, about, the legal pages). `src/app/robots.ts` keeps crawlers
  out of the API, share links and the apps.
- `e2e/public-site.spec.ts` checks every page's canonical, `og:url`, title, image and card, that no two pages share an address, and that the sitemap
  lists pages that open.

## Early access

- The product heroes (`/products/signal`, `/products/outlier`) open with **Request early access** (`HeroCtas`), which goes to the `#access` card on the
  same page. When the section stacks (under 900px) the form comes first, so the button lands on something to fill in.
- The form is `GetCreosForm` → `POST /api/waitlist` (table `waitlist`, migration `0021`). A repeat email is accepted quietly. One request is counted once,
  in PostHog (`waitlist_requested`) and Google Analytics (`generate_lead`), with the page path and **never the email**.
- Tested: `src/app/api/waitlist/route.test.ts` (what is accepted and stored), `src/components/GetCreosForm.test.tsx` (what is sent, shown and counted),
  `e2e/public-site.spec.ts` (the real page, with the endpoint stubbed, and Google Analytics' own queue). Not tested: a real insert into the live
  `waitlist` table, which needs a real database; do one real submission after deploy and check the row.

## Example report and pictures

- `/examples/signal` is a public, read-only Signal report on **synthetic** data (a made-up 60-second testimonial run through the real assessment code,
  `videoFixture({ example: true })`). It says it is an example at the top and shows no real customer, creative or score.
- The pictures on the home and Signal pages are made from that page and from `/qa/library?example=1` by `scripts/marketing-shots.mjs` (needs a dev server). They are
  cropped so the app's sidebar (example account and plan names) never appears. Each carries a caption that says it is example data.
- Not replaced: the Outlier previews on the home and Outlier pages, the Journey cards, the orbit on the home page and the platform example. They are
  drawn illustrations (and labelled illustrative where they carry numbers). Outlier needs a picture decision: its fixture uses made-up creator handles.

## What the Signal page claims

`src/components/site/signal-plans.test.ts` reads the plan cards and the comparison against the entitlements, plan limits and placement list the app
enforces, so a plan cannot advertise what it does not include, hide what it has, or name fewer or more platforms than Signal assesses.

## Homepage and Signal page choices (2026-12-13)

- **Snapchat and Pinterest are not advertised.** The product still assesses them; the site shows Meta, TikTok and YouTube only (`NOT_ADVERTISED` in
  `SignalPlatforms.tsx`). The platform list, the home page tags, the FAQ and the "all N placements" line are all read from the same list, so they cannot
  disagree. If one is advertised again, give it a place in `PLACEMENT` there.
- **No asset is shown as ready.** The example report scores 81 ("Minor improvements recommended") and the library picture's scores are all under 85. The
  public site never says "ready for review".
- **The two product cards share their rows** (CSS subgrid), so their pictures, tags and links line up whatever each holds.
- **The Signal FAQs** state only what the plans, the placement list and the privacy policy say; plan prices and placements in them are read from
  `SIGNAL_PLANS` and the platform list. Checked by `e2e/public-site.spec.ts`.
- **The 404 page** (`NotFoundPage`, used by `src/app/not-found.tsx`) is the site's own: header, the mark in its ring, "Page not found." in the display type with the accent
  word, and links home, to Signal and to Outlier. It keeps the 404 status. (The apps have their own not-found pages.)
- **Signal steps** are Score, Review, Revise (upload the revision, see the score move, mark the analysis complete). Benchmarking is mentioned once, in Score, as an Agency feature.
- **The early-access sections** (both product pages) hold only the heading and the form; the list of products beside it was removed.
- **The Outlier FAQs** were checked against the code. The previous answer said Outlier does not write scripts; it does (Repurpose drafts an original script from an analysed
  post's hook style and beats). The new answers cover platforms, no account connection, the score (views against the creator's own median), what counts as an outlier (2× or
  more), how often it updates (a daily run; each creator's cadence is daily or weekly, plus pull on demand), what the analysis shows, scripts, and access.
