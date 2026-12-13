"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { identifyForAnalytics, resetAnalyticsIdentity } from "@/lib/analytics-client";
import { usePathname, useRouter } from "next/navigation";
import styles from "./app.module.css";
import { Icon } from "./icons";
import { Avatar, cx } from "./ui";
import { BrandLockup, BrandMark } from "@/components/brand";
import { NotificationBell } from "@/components/notification-bell";
import { useCommandPalette } from "@/components/ws-command-palette";
import { createClient } from "@/lib/supabase/client";
import { useProductHref, useDashboardHref } from "@/lib/use-product-href";

export type AppTab = { href: string; label: string; exact?: boolean; badge?: number };
export type AppProduct = "workspace" | "outlier" | "signal";

const PRODUCT_LABEL: Record<Exclude<AppProduct, "workspace">, string> = { outlier: "Outlier", signal: "Signal" };

function isActive(tab: AppTab, pathname: string) {
  return tab.exact ? pathname === tab.href : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
}

export function useOutside(ref: React.RefObject<HTMLElement | null>, onOutside: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onOutside();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onOutside();
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, onOutside, active]);
}

// "/ [Product ▾]" — switches between Workspace, Outlier and Signal. Each
// entry lands on that product's app (the signed-in dashboard), never its
// public landing page.
// The apps a person can go to. One list, used by the header switcher and the sidebar switcher.
export function useProductEntries(showOutlier: boolean) {
  const workspaceHref = useProductHref("root", "/workspace");
  const outlierHref = useDashboardHref("outlier");
  const signalHref = useDashboardHref("signal");
  // Outlier is always listed. Where the person is not allowed in yet it is "coming soon" and is not a link.
  return {
    home: { key: "workspace", label: "Workspace home", href: workspaceHref as string },
    apps: [
      { key: "signal", label: "Signal", href: signalHref as string | null, soon: false },
      { key: "outlier", label: "Outlier", href: showOutlier ? outlierHref : null, soon: !showOutlier },
    ],
  };
}

// The menu both switchers open: the workspace home first, then a titled list of the apps, the one the person is in marked. One component, so the
// two switchers cannot drift apart.
export function ProductMenuItems({ entries, current, onNavigate }: { entries: ReturnType<typeof useProductEntries>; current: string; onNavigate: () => void }) {
  const titleId = useId();
  return (
    <>
      <Link href={entries.home.href} role="menuitem" onClick={onNavigate} className={cx(styles.menuItem, current === "workspace" && styles.menuItemCurrent)} aria-current={current === "workspace" ? "true" : undefined}>
        {entries.home.label}
        {current === "workspace" && <span className={styles.menuCurrentDot} aria-hidden="true" />}
      </Link>
      <div className={styles.menuRule} role="separator" />
      <p id={titleId} className={styles.menuSection}>
        Apps
      </p>
      <div role="group" aria-labelledby={titleId}>
        {entries.apps.map((e) =>
          e.href === null ? (
            <span key={e.key} role="menuitem" aria-disabled="true" className={cx(styles.menuItem, styles.menuItemMuted)} style={{ cursor: "not-allowed", opacity: 0.6 }}>
              {e.label}
              <span style={{ fontSize: 11 }}>Coming soon</span>
            </span>
          ) : (
            <Link key={e.key} href={e.href} role="menuitem" onClick={onNavigate} className={cx(styles.menuItem, e.key === current && styles.menuItemCurrent)} aria-current={e.key === current ? "true" : undefined}>
              {e.label}
              {e.key === current && <span className={styles.menuCurrentDot} aria-hidden="true" />}
            </Link>
          ),
        )}
      </div>
    </>
  );
}

function ProductSwitcher({ current, showOutlier }: { current: Exclude<AppProduct, "workspace">; showOutlier: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);
  const entries = useProductEntries(showOutlier);

  return (
    <div ref={ref} style={{ position: "relative", display: "flex", alignItems: "center", gap: 12 }}>
      <button
        type="button"
        className={styles.switcherBtn}
        style={{ border: "none", paddingLeft: 0, gap: 10 }}
        aria-label={`${PRODUCT_LABEL[current]} by Creos Labs. Switch app`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <BrandMark size={26} />
        <span className={cx(styles.disp, styles.switcherName)} style={{ fontSize: 20, letterSpacing: "0.01em" }}>
          {PRODUCT_LABEL[current]}
        </span>
        <Icon name="chevronDown" size={14} style={{ color: "var(--ws-ink-45)" }} />
      </button>
      {open && (
        <div className={cx(styles.menu, styles.menuLeft)} style={{ left: 24, top: "calc(100% + 8px)", minWidth: 190 }} role="menu">
          <ProductMenuItems entries={entries} current={current} onNavigate={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

function AccountMenu({ name, email, initials, product, attention }: { name: string; email: string; initials: string; product: AppProduct; attention?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);
  const accountHref = useProductHref("root", "/workspace/account");
  const billingHref = useProductHref("root", "/workspace/billing");
  const workspaceIntegrationsHref = useProductHref("root", "/workspace/integrations");
  const integrationsHref = product === "workspace" ? workspaceIntegrationsHref : `/${product}/integrations`;

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    resetAnalyticsIdentity();
    router.push("/login");
    router.refresh();
  }

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" className={styles.accountBtn} aria-label="Account menu" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Avatar initials={initials.slice(0, 1)} size={28} paper />
        <span className={styles.accountName}>{name}</span>
        {attention && <span className={styles.unreadDot} style={{ top: 2, right: 2, background: "var(--ws-warn)" }} aria-label="An integration needs attention" />}
      </button>
      {open && (
        <div className={styles.menu} role="menu">
          <p className={styles.menuEmail}>{email}</p>
          <div className={styles.menuRule} />
          <Link href={accountHref} role="menuitem" className={styles.menuItem} onClick={() => setOpen(false)}>
            Account
          </Link>
          <Link href={billingHref} role="menuitem" className={styles.menuItem} onClick={() => setOpen(false)}>
            Billing
          </Link>
          <Link href={integrationsHref} role="menuitem" className={styles.menuItem} onClick={() => setOpen(false)}>
            Integrations
            {attention && <span className={styles.attentionDot} aria-label="Needs attention" />}
          </Link>
          <div className={styles.menuRule} />
          <button type="button" role="menuitem" className={styles.menuItem} onClick={signOut}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

// The one header for every signed-in screen: lockup, "/ product" switcher on
// product screens, uppercase nav with a 2px accent underline on the active
// item, ⌘K search, notifications, account. Sticky. Below 900px the nav moves
// behind a menu button.
export function AppHeader({
  product,
  tabs,
  user,
  pulledLabel,
  context,
  workspace,
  primary,
  showOutlier = false,
}: {
  product: AppProduct;
  tabs: AppTab[];
  user: { name: string; email: string; initials: string };
  pulledLabel?: string | null;
  // A slim bar under the header: where the person is working, and the page's
  // primary action. Signal uses it for the workspace and client.
  context?: React.ReactNode;
  // Wide screens: the workspace switcher beside the brand, and the primary
  // action at the right of the header row. Narrow screens use `context` instead.
  workspace?: React.ReactNode;
  primary?: React.ReactNode;
  // Outlier is hidden from customers for now; the layout decides per person.
  showOutlier?: boolean;
}) {
  const pathname = usePathname();
  // The integrations "needs attention" dot is fetched after render so the
  // query never blocks a page navigation.
  const [attention, setAttention] = useState(false);
  // Covers people who are already signed in (the sign-in form only runs for a fresh sign-in).
  useEffect(() => {
    void identifyForAnalytics();
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/integrations/attention")
      .then((r) => (r.ok ? r.json() : { count: 0 }))
      .then((d: { count?: number }) => {
        if (!cancelled) setAttention((d.count ?? 0) > 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const openPalette = useCommandPalette();
  const homeHref = useProductHref("root", "/workspace");
  // Tied to the pathname it was opened on, so navigating closes it without
  // an effect.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const mobileOpen = openAt === pathname;
  const setMobileOpen = (fn: (v: boolean) => boolean) => setOpenAt(fn(mobileOpen) ? pathname : null);

  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <div className={styles.brand}>
          {/* In an app the brand is the app: the mark and its name, which opens the
              app switcher. "Creos Labs" is one entry in that menu, not a second label. */}
          {product === "workspace" ? (
            <Link href={homeHref} aria-label="Creos Labs workspace" style={{ display: "flex", alignItems: "center" }}>
              <span className={styles.brandFull}>
                <BrandLockup height={22} />
              </span>
              <span className={styles.brandCompact}>
                <BrandMark size={26} />
              </span>
            </Link>
          ) : (
            <ProductSwitcher current={product} showOutlier={showOutlier} />
          )}
          {workspace && <div className={styles.workspaceInline}>{workspace}</div>}
        </div>

        <nav className={styles.nav} aria-label="Main">
          {tabs.map((tab) => {
            const active = isActive(tab, pathname);
            return (
              <Link key={tab.href} href={tab.href} className={cx(styles.navLink, active && styles.navLinkActive)} aria-current={active ? "page" : undefined}>
                {tab.label}
                {tab.badge ? <span className={styles.navBadge}>{tab.badge}</span> : null}
              </Link>
            );
          })}
        </nav>

        {primary && <div className={styles.primaryInline}>{primary}</div>}

        <div className={styles.headerRight}>
          {pulledLabel && <span className={styles.pulled}>Pulled {pulledLabel}</span>}
          <button type="button" className={styles.search} onClick={openPalette}>
            <Icon name="searchGlass" />
            <span>Search</span>
            <span className={cx(styles.mono, styles.kbd)}>⌘K</span>
          </button>
          <NotificationBell />
          <AccountMenu {...user} product={product} attention={attention} />
          <button
            type="button"
            className={cx(styles.iconBtn, styles.menuToggle)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            <Icon name={mobileOpen ? "close" : "more"} />
          </button>
        </div>
      </div>

      {context && (
        <div className={styles.contextBar}>
          <div className={styles.contextInner}>{context}</div>
        </div>
      )}

      {mobileOpen && (
        <nav className={styles.mobileNav} aria-label="Menu">
          {tabs.map((tab) => (
            <Link key={tab.href} href={tab.href} aria-current={isActive(tab, pathname) ? "page" : undefined}>
              {tab.label}
              {tab.badge ? <span className={styles.navBadge}>{tab.badge}</span> : null}
            </Link>
          ))}
          <button type="button" onClick={openPalette} style={{ all: "unset", padding: "14px 4px", color: "var(--ws-ink-60)", cursor: "pointer" }}>
            Search
          </button>
        </nav>
      )}
    </header>
  );
}
