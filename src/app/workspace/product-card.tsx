import { Button, Card, Chip, appStyles as s } from "@/components/app/ui";
import { Icon, type IconName } from "@/components/app/icons";
import { STATE_LABEL, type ProductCardData, type ProductKey } from "@/lib/workspace/overview-model";
import type { ProductTarget } from "@/lib/product-links";

const MARK: Record<ProductKey, IconName> = { signal: "chart", outlier: "layers" };

// One product, in whatever state the account is actually in. Driven entirely
// by ProductCardData, so a new product needs no new card. Links are resolved by
// the caller (they depend on the host), and nothing is shown that the data
// doesn't carry: no usage row without usage, no stats for an empty product.
export function ProductCard({
  data,
  hrefOf,
  homeHref,
  detailed,
}: {
  data: ProductCardData;
  hrefOf: (target: ProductTarget, path: string) => string;
  homeHref: string;
  detailed?: boolean;
}) {
  const u = data.usage;
  const fraction = u && u.limit ? Math.min(1, u.used / u.limit) : 0;
  const resets = u ? new Date(u.resetsOn).toLocaleDateString("en-AU", { day: "numeric", month: "short" }) : null;
  const subscribed = data.state !== "not_subscribed" && data.state !== "coming_soon";
  return (
    <Card as="article" style={{ padding: 20, gap: 16, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <span aria-hidden="true" style={{ width: 36, height: 36, flex: "none", borderRadius: 9, background: "var(--ws-accent-tint)", border: "1px solid var(--ws-accent-tint-border)", color: "var(--ws-accent-text)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          <Icon name={MARK[data.key]} size={18} />
        </span>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
          <h3 className={s.disp} style={{ margin: 0, fontSize: 20, letterSpacing: "-0.01em" }}>
            {data.name}
          </h3>
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>{data.positioning}</span>
        </div>
        <Chip variant={data.state === "active" || data.state === "early_access" ? "soft" : "outline"}>{STATE_LABEL[data.state]}</Chip>
      </div>

      {detailed && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>{data.description}</p>}

      {data.unavailable ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--ws-ink-60)" }}>This product’s data couldn’t be read just now. Open it directly, or try again shortly.</p>
      ) : (
        <>
          {data.plan && <span style={{ fontSize: 13, fontWeight: 600 }}>{data.plan}</span>}

          {u && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <span style={{ color: "var(--ws-ink-60)" }}>Analyses this month</span>
                <span style={{ fontWeight: 700 }}>{u.limit === null ? `${u.used.toLocaleString("en-AU")} · no cap` : `${u.used.toLocaleString("en-AU")} of ${u.limit.toLocaleString("en-AU")}`}</span>
              </div>
              {u.limit !== null && (
                <div style={{ height: 6, borderRadius: 3, background: "var(--ws-surface-header)", overflow: "hidden" }} role="progressbar" aria-valuemin={0} aria-valuemax={u.limit} aria-valuenow={u.used} aria-label={`${data.name} analyses used this month`}>
                  <div style={{ width: `${Math.round(fraction * 100)}%`, height: "100%", borderRadius: 3, background: u.state === "ok" ? "var(--ws-accent)" : "var(--ws-warn)" }} />
                </div>
              )}
              <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
                {u.remaining === null ? "Shared across your brand workspaces" : u.state === "exhausted" ? "Limit reached" : `${u.remaining.toLocaleString("en-AU")} remaining`} · resets {resets}
              </span>
            </div>
          )}

          {data.stats.length > 0 && (
            <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 12 }}>
              {data.stats.map((st) => (
                <div key={st.label} style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                  <dt style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{st.label}</dt>
                  <dd style={{ margin: 0, fontSize: 15, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{st.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {data.empty && <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: "var(--ws-ink-60)" }}>{data.empty}</p>}
        </>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: "auto" }}>
        {subscribed ? (
          <>
            <Button variant="primary" size="sm" href={homeHref}>
              Open {data.name}
            </Button>
            {data.shortcut && (
              <Button variant="ghost" size="sm" icon={data.key === "signal" ? "plus" : undefined} href={hrefOf(data.shortcut.target, data.shortcut.path)}>
                {data.shortcut.label}
              </Button>
            )}
          </>
        ) : (
          <Button variant="ghost" size="sm" href={`mailto:hello@creos-labs.com?subject=${encodeURIComponent(`${data.name} access`)}`}>
            Ask about {data.name}
          </Button>
        )}
      </div>
    </Card>
  );
}
