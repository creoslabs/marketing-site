# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Agencies and brands. Creative and strategy people at agencies check a client's ad before it goes live and decide what to change. Marketers at a brand review their own ads, and clients read shared reports. Agencies are the main working users, and each client is its own workspace.

## Product Purpose
Signal is Creos Labs' tool for scoring ad creative (video and static) against the rules of each placement it will run on. It gives a readiness score out of 100, a worklist of recommended changes, the strategic reasoning, every individual check, and frame-by-frame evidence with placement safe zones. Success is a team knowing what to fix before spending media money, with a clear record of how a creative improved across revisions.

## Positioning
Honest, evidence-led scoring. Every result points to its evidence, says plainly when something could not be verified or does not apply, and is never presented as a measured advertising outcome.

## Operating Context
Signed-in teams work inside an organisation with separate client workspaces, roles and plan entitlements. Reports are shared with clients by link and exported as PDFs. Human review, revision history and a brand profile sit alongside the analysis. Signal sits next to Outlier inside the wider Creos Labs workspace and shares its design foundations.

## Capabilities and Constraints
- Dark theme only for now. Light mode was deliberately deferred.
- Missing scores show as "Not scored", never zero. Sampled frames are never presented as video playback. Momentum is an AI reading, not viewer retention. Modelled effects are not observed uplift. A readiness score is not human approval.
- Each client workspace is isolated. Private review notes never appear in shared reports or PDFs.
- Scoring, analysis, prompts, data and billing behaviour are not design decisions and must not change as part of design work.
- Plan entitlements gate the same content wherever it moves in the interface.

## Brand Commitments
The graphite and yellow Creos identity: dark graphite surfaces with Creos yellow (#ffd60a) as the accent, a Helvetica-based type stack. Australian English in all copy.

## Evidence on Hand
Real reports exist only inside the product, behind sign-in. There are no public customer testimonials, case studies or benchmarks in the repository, and none should be invented. Design previews in `docs/ui-qa/` come from synthetic fixtures and are not real results.

## Product Principles
- Say what the evidence supports and no more. Limits are shown, not hidden.
- The score and the creative carry the page; everything else supports them.
- Simplify the interface, not the intelligence: move detail behind clear disclosures, never remove it.
- Every client's data stays separate, and each client workspace is clear at all times.
- One shared design system across Signal, Outlier and the workspace pages, with product branding scoped to its own product.

## Accessibility & Inclusion
Controls meet the WCAG 2.2 target size (44px on touch devices), keyboard focus is always visible, status is never carried by colour alone (an icon and a word), and reduced-motion preferences are respected.
