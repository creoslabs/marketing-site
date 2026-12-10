import { Icon, type IconName } from "@/components/app/icons";
import { ActionButton, Callout, Panel, Pill } from "@/components/signal/signal-ui";
import { STATE_LABEL, type ProductCardData, type ProductKey } from "@/lib/workspace/overview-model";
import type { ProductTarget } from "@/lib/product-links";
import w from "./workspace-home.module.css";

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
  const comingSoon = data.state === "coming_soon";
  const subscribed = data.state !== "not_subscribed" && !comingSoon;
  return (
    <Panel as="article" className={w.card}>
      <div className={w.cardHead}>
        <span aria-hidden="true" className={w.mark}>
          <Icon name={MARK[data.key]} size={18} />
        </span>
        <div className={w.name}>
          <h3 className={w.productName}>{data.name}</h3>
          <span className={w.positioning}>{data.positioning}</span>
        </div>
        <Pill tone={data.state === "active" || data.state === "early_access" ? "accent" : "neutral"}>{STATE_LABEL[data.state]}</Pill>
      </div>

      {(detailed || comingSoon) && <p className={w.desc}>{data.description}</p>}

      {data.unavailable ? (
        <Callout tone="amber">This product’s data couldn’t be read just now. Open it directly, or try again shortly.</Callout>
      ) : (
        <>
          {data.plan && <span className={w.plan}>{data.plan}</span>}

          {u && (
            <div className={w.usage}>
              <div className={w.usageRow}>
                <span>Analyses this month</span>
                <span className={w.usageNum}>{u.limit === null ? `${u.used.toLocaleString("en-AU")} · no cap` : `${u.used.toLocaleString("en-AU")} of ${u.limit.toLocaleString("en-AU")}`}</span>
              </div>
              {u.limit !== null && (
                <div className={w.track} role="progressbar" aria-valuemin={0} aria-valuemax={u.limit} aria-valuenow={u.used} aria-label={`${data.name} analyses used this month`}>
                  <span className={`${w.fill} ${u.state === "ok" ? "" : w.fillWarn}`} style={{ width: `${Math.round(fraction * 100)}%` }} />
                </div>
              )}
              <span className={w.note}>
                {u.remaining === null ? "Shared across your brand workspaces" : u.state === "exhausted" ? "Limit reached" : `${u.remaining.toLocaleString("en-AU")} remaining`} · resets {resets}
              </span>
            </div>
          )}

          {data.stats.length > 0 && (
            <dl className={w.stats}>
              {data.stats.map((st) => (
                <div key={st.label} className={w.stat}>
                  <dt>{st.label}</dt>
                  <dd>{st.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {data.empty && <p className={w.desc}>{data.empty}</p>}
        </>
      )}

      <div className={w.actions}>
        {comingSoon ? (
          <ActionButton variant="secondary" disabled aria-disabled="true">
            Coming soon
          </ActionButton>
        ) : subscribed ? (
          <>
            <ActionButton href={homeHref}>Open {data.name}</ActionButton>
            {data.shortcut && (
              <ActionButton variant="secondary" href={hrefOf(data.shortcut.target, data.shortcut.path)}>
                {data.shortcut.label}
              </ActionButton>
            )}
          </>
        ) : (
          <ActionButton variant="secondary" href={`mailto:hello@creos-labs.com?subject=${encodeURIComponent(`${data.name} access`)}`}>
            Ask about {data.name}
          </ActionButton>
        )}
      </div>
    </Panel>
  );
}
