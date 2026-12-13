// Chat apps, mail clients and search engines open a link the moment it is pasted, to draw a preview. That is not the client reading the report, and
// counting it made a team believe a client had opened a link nobody had read. A request from one of them still gets the page (so the preview
// works); it is just not counted as a view.
const PREVIEW_AGENT =
  /bot\b|crawler|spider|slurp|facebookexternalhit|facebot|whatsapp|telegram|discord|slack|linkedinbot|twitterbot|skypeuripreview|embedly|quora link preview|redditbot|pinterest|applebot|googleimageproxy|google-pdf|yahoomailproxy|outlook|headlesschrome|curl\/|wget\/|python-requests|node-fetch|axios|go-http-client|monitor|uptime|preview/i;

export function isLinkPreviewBot(userAgent: string | null | undefined): boolean {
  if (!userAgent || !userAgent.trim()) return true; // a request that says nothing about itself is not a person's browser
  return PREVIEW_AGENT.test(userAgent);
}
