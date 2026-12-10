import type { Metadata } from "next";
import { headers } from "next/headers";
import { outlierVisible } from "@/lib/outlier-access";
import { serverProductHref, serverDashboardHref, type ProductTarget } from "@/lib/product-links";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { getWorkspaceOverview } from "@/lib/workspace/overview-server";
import { greetingFor } from "@/lib/workspace/overview-model";
import { WorkspaceHome } from "./workspace-home";

export const metadata: Metadata = {
  title: "Overview — Creos Labs",
  robots: { index: false, follow: false },
};

// Hour in Sydney, where the people using this are, so the greeting matches their morning rather than the server's.
const hourNow = () => Number(new Intl.DateTimeFormat("en-AU", { hour: "numeric", hour12: false, timeZone: "Australia/Sydney" }).format(new Date())) % 24;

export default async function OverviewPage() {
  const headerList = await headers();
  const hrefOf = (target: ProductTarget, path: string) => serverProductHref(headerList, target, path);
  const homeOf = (key: string) => (key === "signal" || key === "outlier" ? serverDashboardHref(headerList, key) : "/workspace");

  const user = await getUser();
  const overview = await getWorkspaceOverview(outlierVisible(user?.email));
  const firstName = getDisplayName(user).split(" ")[0];

  return <WorkspaceHome overview={overview} greeting={`${greetingFor(hourNow())}, ${firstName}.`} hrefOf={hrefOf} homeOf={homeOf} />;
}
