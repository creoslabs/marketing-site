import type { Metadata } from "next";
import { CompareView } from "./compare-view";

export const metadata: Metadata = { title: "Compare creative — Signal", robots: { index: false, follow: false } };

export default function ComparePage(props: PageProps<"/signal/compare">) {
  return <CompareView {...props} />;
}
