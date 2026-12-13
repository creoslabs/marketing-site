import type { Metadata } from "next";
import { SignalPage } from "@/components/site/SignalPage";
import { pageMeta } from "@/lib/site-meta";

export const metadata: Metadata = pageMeta({
  title: "Signal — Creos Labs",
  description: "Upload creative before you publish. Signal checks it against best practice for each placement and tells you what to change.",
  path: "/products/signal",
});

export default function SignalRoute() {
  return <SignalPage />;
}
