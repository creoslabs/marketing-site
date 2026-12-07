import { Chip } from "./ui";
import type { Allowance } from "@/lib/signal/usage";

// How much of this month's analysis allowance an agency account has used, shared by all its client workspaces. Used on the
// analyse page (where the limit bites) and on the billing page.
export function UsageMeter({ allowance, compact }: { allowance: Allowance; compact?: boolean }) {
  const resets = new Date(allowance.resetsOn).toLocaleDateString("en-US", { month: "long", day: "numeric" });
  const tone = allowance.state === "exhausted" ? "var(--ws-warn)" : allowance.state === "warning" ? "var(--ws-warn)" : "var(--ws-accent)";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
        <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }} title="Shared by all your client workspaces">Analyses this month</span>
        <span style={{ fontSize: compact ? 13 : 15, fontWeight: 700 }}>
          {allowance.unlimited ? `${allowance.used} · Unlimited` : `${allowance.used} of ${allowance.limit.toLocaleString("en-AU")}`}
        </span>
      </div>
      <div style={{ height: 8, borderRadius: 4, background: "var(--ws-surface-header)", overflow: "hidden" }} role="progressbar" aria-valuemin={0} aria-valuemax={allowance.limit} aria-valuenow={allowance.used} aria-label="Analyses used this month">
        <div style={{ width: allowance.unlimited ? "100%" : `${Math.round(allowance.fraction * 100)}%`, height: "100%", background: allowance.unlimited ? "var(--ws-hairline-strong)" : tone, borderRadius: 4 }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", fontSize: 12, color: "var(--ws-ink-45)" }}>
        <span>Resets {resets}. Re-analysing a file you&rsquo;ve already analysed is free.</span>
        {allowance.state === "exhausted" ? (
          <Chip variant="fail">Limit reached</Chip>
        ) : allowance.state === "warning" ? (
          <Chip variant="outline">{allowance.remaining} left</Chip>
        ) : null}
      </div>
    </div>
  );
}
