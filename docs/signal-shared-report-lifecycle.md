# Shared report: what a link shows, and when it is decided

## Dynamic, not a snapshot
A share link stores only the asset, the owning organisation, an optional expiry and a revoked flag (`signal_shares`). **Everything else is read when
the page is opened**: the saved analysis, the recommendations, the organisation's current plan and entitlements, its current report branding
(Signal, co-branded or white-label, accent, footer) and the client's current name and logo. There is no per-link snapshot of entitlements or configuration.

Consequences, stated so they are not accidental:
- Upgrade the plan and existing links gain the depth the new plan includes (detailed briefs, advanced placement comparison). Downgrade and they lose it,
  because the withheld outputs are removed on the server before the page is built (`gateAssetDetail`), not hidden in the browser.
- Change the branding mode and existing links change with it. Switching an Agency Pro account to white-label re-brands links already sent. An account that
  is on Signal branding keeps Signal branding until someone with the right role changes the setting; nothing switches it on for them.
- Rename the client or the creative and links show the new name. Revoking or expiring a link takes effect on the next request (`force-dynamic`, no caching).
- The analysis itself never changes after the fact: a re-analysis is a new asset with its own link. Historic scores are never recomputed for a link.

If a per-link snapshot is wanted later (so a sent report never changes), it needs new columns on `signal_shares` (branding, view, entitlement snapshot) and a migration. It is not built.

## The three views
`?view=executive` (default), `production` and `comprehensive` are presentations of the same data; the viewer can switch on the page. They add or remove
detail only. They cannot reveal anything the issuer's plan withholds, and internal notes, reviewer data and task controls are not in any of them.
