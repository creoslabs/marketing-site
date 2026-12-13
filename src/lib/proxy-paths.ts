// Where a request on a product's own host (signal.<host>, outlier.<host>) is served from inside the app. Kept apart from the proxy so the rule
// can be tested without a server.
//
//   /                   the product's public landing page
//   /app                the signed-in app (the route tree's own root)
//   /api/..., /share/.. left alone: they are not part of the product's route tree. A client's report link (/share/signal/<token>) opened on the
//                       app's host used to be rewritten to /signal/share/signal/<token>, a protected path, so a signed-out client was sent to the
//                       sign-in page instead of seeing the report. Links are public wherever they are opened.
//   a path that already starts with the product (/signal/...) is left alone rather than doubled
//   anything else      served under the product's tree (signal.<host>/feed -> /signal/feed)
export function rewritePath(originalPath: string, product: "outlier" | "signal" | null): string {
  if (!product) return originalPath;
  if (originalPath === "/") return `/products/${product}`;
  if (originalPath === "/app") return `/${product}`;
  if (originalPath.startsWith(`/${product}`) || originalPath.startsWith("/api/") || originalPath === "/share" || originalPath.startsWith("/share/")) return originalPath;
  return `/${product}${originalPath}`;
}
