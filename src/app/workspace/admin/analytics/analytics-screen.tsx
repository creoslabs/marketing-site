import Link from "next/link";
import type { ReactNode } from "react";
import { AppMain, PageHeader } from "@/components/app/ui";
import { LinkTabs } from "@/components/signal/signal-ui";
import { adminTabItems } from "../admin-screen";
import styles from "./dashboard.module.css";

export type AnalyticsProduct = "signal" | "outlier";

const SUB: Record<AnalyticsProduct, string> = {
  signal: "How people and organisations use Signal, read from PostHog. Only you can see this page.",
  outlier: "How people and organisations use Outlier, read from PostHog. Only you can see this page.",
};

// Product analytics: the page frame (header, the admin tab strip and the product switch) around a dashboard, so the
// pages and the fixtures share it. Signal's dashboard is at the analytics root, Outlier's at /outlier beneath it.
export function AnalyticsScreen({ children, adminBase = "/workspace/admin", analyticsBase = "/workspace/admin/analytics", product = "signal" }: { children: ReactNode; adminBase?: string; analyticsBase?: string; product?: AnalyticsProduct }) {
  return (
    <AppMain className={styles.wide}>
      <div className={styles.frame}>
        <PageHeader eyebrow="Platform admin" line1="Product analytics" sub={SUB[product]} />
        <LinkTabs label="Admin sections" items={adminTabItems(adminBase)} current="/workspace/admin/analytics" />
        <nav className={`${styles.seg} ${styles.productSwitch}`} aria-label="Product">
          <Link href={analyticsBase} className={styles.segBtn} aria-current={product === "signal" ? "page" : undefined}>
            Signal
          </Link>
          <Link href={`${analyticsBase}/outlier`} className={styles.segBtn} aria-current={product === "outlier" ? "page" : undefined}>
            Outlier
          </Link>
        </nav>
        {children}
      </div>
    </AppMain>
  );
}
