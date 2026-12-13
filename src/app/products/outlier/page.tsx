import type { Metadata } from "next";
import { OutlierPage } from "@/components/site/OutlierPage";
import { pageMeta } from "@/lib/site-meta";

export const metadata: Metadata = pageMeta({
  title: "Outlier — Creos Labs",
  description: "Track creators and content in your space, and find what's outperforming their normal baseline.",
  path: "/products/outlier",
});

export default function OutlierRoute() {
  return <OutlierPage />;
}
