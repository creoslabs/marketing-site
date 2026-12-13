import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-meta";

// Every public page that should be found. The signed-in apps, share links, sign-in and invitation pages are not listed (and the
// sign-in and invitation pages say noindex themselves).
const PAGES: { path: string; priority: number; changeFrequency: "weekly" | "monthly" | "yearly"; lastModified?: Date }[] = [
  { path: "", priority: 1, changeFrequency: "monthly" },
  { path: "/products/signal", priority: 0.9, changeFrequency: "monthly" },
  { path: "/products/outlier", priority: 0.9, changeFrequency: "monthly" },
  { path: "/examples/signal", priority: 0.7, changeFrequency: "monthly" },
  { path: "/about", priority: 0.5, changeFrequency: "yearly" },
  ...["/privacy", "/terms", "/cookies"].map((path) => ({ path, priority: 0.3, changeFrequency: "yearly" as const, lastModified: new Date("2026-10-09") })),
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((p) => ({ url: `${SITE_URL}${p.path}`, lastModified: p.lastModified ?? new Date(), changeFrequency: p.changeFrequency, priority: p.priority }));
}
