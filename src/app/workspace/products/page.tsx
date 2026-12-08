import type { Metadata } from "next";
import { headers } from "next/headers";
import { outlierVisible } from "@/lib/outlier-access";
import { serverProductHref, serverDashboardHref, type ProductTarget } from "@/lib/product-links";
import { getUser } from "@/lib/supabase/data";
import { AppMain, PageHeader } from "@/components/app/ui";
import { getWorkspaceOverview } from "@/lib/workspace/overview-server";
import { ProductCard } from "../product-card";

export const metadata: Metadata = {
  title: "Products — Creos Labs",
  robots: { index: false, follow: false },
};

export default async function ProductsPage() {
  const headerList = await headers();
  const hrefOf = (target: ProductTarget, path: string) => serverProductHref(headerList, target, path);
  const user = await getUser();
  const overview = await getWorkspaceOverview(outlierVisible(user?.email));
  return (
    <AppMain>
      <PageHeader eyebrow="Products" line1="Your products." sub="Signal and Outlier are separate products with their own subscriptions. Each opens in its own app, using the same sign-in." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))", gap: 16, alignItems: "stretch" }}>
        {overview.products.map((p) => (
          <ProductCard key={p.key} data={p} hrefOf={hrefOf} homeHref={p.key === "signal" || p.key === "outlier" ? serverDashboardHref(headerList, p.key) : "/workspace"} detailed />
        ))}
      </div>
    </AppMain>
  );
}
