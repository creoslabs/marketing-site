"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Mono, StatusBadge, appStyles as s } from "@/components/app/ui";
import { useToast } from "@/components/ws-toast";
import type { AlignmentStatus } from "@/lib/signal/brand";
import type { BrandReportData } from "@/lib/signal/brand-server";

const WORD: Record<AlignmentStatus, string> = { aligned: "Aligned", partial: "Partly aligned", misaligned: "Not aligned", unverified: "Unable to verify", na: "Not applicable" };
const TONE: Record<AlignmentStatus, "good" | "amber" | "bad" | "neutral"> = { aligned: "good", partial: "amber", misaligned: "bad", unverified: "neutral", na: "neutral" };

// Brand alignment: its own result against the approved brand profile, apart from platform readiness and from strategic effectiveness.
// It does not change the readiness score. A dimension that can't be judged says so rather than failing.
export function BrandTab({ assetId, data, canCheck }: { assetId: string; data: BrandReportData; canCheck: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function check(refresh: boolean) {
    setBusy(true);
    const res = await fetch("/api/signal/brand/alignment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assetId, refresh }) });
    const j = (await res.json().catch(() => null)) as { error?: string } | null;
    setBusy(false);
    if (!res.ok) return toast(j?.error ?? "That didn’t work.", "error");
    router.refresh();
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 820 }}>
      <Card style={{ padding: 18, gap: 8 }}>
        <Mono className={s.cardLabel}>Brand alignment</Mono>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>
          Whether this creative is consistent with the approved brand profile (version {data.version}). It is a separate result from platform readiness and from the strategic assessment, and it does not change the readiness score. It is checked from the sampled frames, so anything they don&rsquo;t show is marked unable to verify, not failed.
        </p>
        {canCheck && (
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <Button variant={data.result ? "ghost" : "primary"} disabled={busy} onClick={() => check(Boolean(data.result))}>
              {busy ? "Checking…" : data.result ? "Check again" : "Check brand alignment"}
            </Button>
            {data.checkedAt && <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Last checked {new Date(data.checkedAt).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })} against version {data.result?.profileVersion ?? data.version}. One check uses one model call.</span>}
          </div>
        )}
      </Card>
      {data.result && (
        <Card style={{ padding: "6px 18px" }}>
          {data.result.dimensions.map((d) => (
            <div key={d.key} style={{ display: "flex", gap: 14, padding: "13px 0", borderTop: "1px solid var(--ws-hairline)" }}>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{d.label}</span>
                <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>{d.evidence}</span>
              </div>
              <StatusBadge tone={TONE[d.status]} unverified={d.status === "unverified" || d.status === "na"}>
                {WORD[d.status]}
              </StatusBadge>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
