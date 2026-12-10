import type { ReactNode } from "react";
import { AppMain, PageHeader } from "@/components/app/ui";
import { LinkTabs } from "@/components/signal/signal-ui";
import { adminTabItems } from "../admin-screen";
import styles from "./dashboard.module.css";

// Product analytics: the page frame (header and the admin tab strip) around the dashboard, so the page and the fixture share it.
export function AnalyticsScreen({ children, adminBase = "/workspace/admin" }: { children: ReactNode; adminBase?: string }) {
  return (
    <AppMain className={styles.wide}>
      <div className={styles.frame}>
        <PageHeader eyebrow="Platform admin" line1="Product analytics" sub="How people and organisations use Signal, read from PostHog. Only you can see this page." />
        <LinkTabs label="Admin sections" items={adminTabItems(adminBase)} current="/workspace/admin/analytics" />
        {children}
      </div>
    </AppMain>
  );
}
