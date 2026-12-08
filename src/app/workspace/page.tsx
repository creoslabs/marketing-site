import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { outlierVisible } from "@/lib/outlier-access";
import { serverProductHref, serverDashboardHref, type ProductTarget } from "@/lib/product-links";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { Alert, AppMain, Button, Card, CardHead, PageHeader } from "@/components/app/ui";
import { getWorkspaceOverview } from "@/lib/workspace/overview-server";
import { greetingFor } from "@/lib/workspace/overview-model";
import { ProductCard } from "./product-card";
import { ActivityList } from "./activity-list";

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

  return (
    <AppMain>
      <PageHeader eyebrow={overview.org ? `Organisation · ${overview.org.name}` : "Creos Labs"} line1={`${greetingFor(hourNow())}, ${firstName}.`} sub={overview.org ? `Your products, team and subscriptions for ${overview.org.name}.` : "Your products and account."} />

      {overview.notices.map((n) => (
        <Alert
          key={n.id}
          title={n.title}
          compact
          icon={n.tone === "warn" ? "⚠️" : "ℹ️"}
          actions={
            n.href && n.action ? (
              <Button variant="ghost" size="sm" href={hrefOf(n.href.target, n.href.path)}>
                {n.action}
              </Button>
            ) : undefined
          }
        >
          {n.body}
        </Alert>
      ))}

      <section aria-labelledby="products-h" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
          <h2 id="products-h" style={{ margin: 0, fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--ws-ink-45)" }}>
            Your products
          </h2>
          <Link href="/workspace/products" style={{ fontSize: 13, fontWeight: 600 }}>
            All products
          </Link>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: 16, alignItems: "stretch" }}>
          {overview.products.map((p) => (
            <ProductCard key={p.key} data={p} hrefOf={hrefOf} homeHref={homeOf(p.key)} />
          ))}
        </div>
      </section>

      <Card style={{ padding: 20, gap: 12 }}>
        <CardHead label="Recent activity" />
        <ActivityList events={overview.activity} hrefOf={hrefOf} />
      </Card>
    </AppMain>
  );
}
