import Link from "next/link";
import { AppMain, PageHeader } from "@/components/app/ui";
import { ActionButton, Callout, Panel, PanelHead } from "@/components/signal/signal-ui";
import type { ProductTarget } from "@/lib/product-links";
import type { WorkspaceOverview } from "@/lib/workspace/overview-server";
import { ActivityList } from "./activity-list";
import { ProductCard } from "./product-card";
import w from "./workspace-home.module.css";

// The workspace home, from data already loaded (nothing here reads the database): a greeting, anything that needs the account's
// attention, the products, and recent activity.
export function WorkspaceHome({ overview, greeting, hrefOf, homeOf }: { overview: WorkspaceOverview; greeting: string; hrefOf: (target: ProductTarget, path: string) => string; homeOf: (key: string) => string }) {
  return (
    <AppMain>
      <div className={w.page}>
        <PageHeader eyebrow={overview.org ? `Organisation · ${overview.org.name}` : "Creos Labs"} line1={greeting} sub={overview.org ? `Your products, team and subscriptions for ${overview.org.name}.` : "Your products and account."} />

        {overview.notices.length > 0 && (
          <div className={w.notices}>
            {overview.notices.map((n) => (
              <Callout key={n.id} tone={n.tone === "warn" ? "amber" : "neutral"} title={n.title}>
                <span className={w.notice}>
                  <span>{n.body}</span>
                  {n.href && n.action && (
                    <ActionButton variant="secondary" href={hrefOf(n.href.target, n.href.path)}>
                      {n.action}
                    </ActionButton>
                  )}
                </span>
              </Callout>
            ))}
          </div>
        )}

        <section aria-labelledby="products-h" className={w.section}>
          <div className={w.sectionHead}>
            <h2 id="products-h" className={w.sectionTitle}>
              Your products
            </h2>
            <Link href="/workspace/products" className={w.sectionLink}>
              All products
            </Link>
          </div>
          <div className={w.products}>
            {overview.products.map((p) => (
              <ProductCard key={p.key} data={p} hrefOf={hrefOf} homeHref={homeOf(p.key)} />
            ))}
          </div>
        </section>

        <Panel>
          <PanelHead overline="Activity" title="Recent activity" />
          <ActivityList events={overview.activity} hrefOf={hrefOf} />
        </Panel>
      </div>
    </AppMain>
  );
}
