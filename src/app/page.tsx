import type { Metadata } from "next";
import { HomePage } from "@/components/site/HomePage";
import { pageMeta } from "@/lib/site-meta";

export const metadata: Metadata = pageMeta({
  title: "Creos Labs — Marketing, engineered",
  description:
    "Social media marketing tools for teams, agencies and creators. Outlier and Signal are live — made by a marketer, for people who actually run campaigns.",
  path: "/",
});

export default function Home() {
  return <HomePage />;
}
