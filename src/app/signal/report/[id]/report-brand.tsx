"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, StatusBadge } from "@/components/app/ui";
import { TYPE } from "./report-type";
import { useToast } from "@/components/ws-toast";
import type { AlignmentStatus } from "@/lib/signal/brand";
import type { BrandReportData } from "@/lib/signal/brand-server";
import { calendarDate } from "../../dates";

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
  // The day it was checked, in UTC on the server and in the browser alike (dates.ts, rule 1).
  const checked = data.checkedAt ? calendarDate(data.checkedAt) : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* One compact row: the title, the state, and the action. Nothing is checked until someone asks. */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <h3 style={TYPE.sub}>Brand alignment</h3>
          <span style={TYPE.meta}>
            {data.result ? `Against brand profile v${data.version}${checked ? `, checked ${checked}` : ""}` : `Not checked · brand profile v${data.version}. Separate from the readiness score.`}
          </span>
        </div>
        {canCheck && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => check(Boolean(data.result))}>
            {busy ? "Checking…" : data.result ? "Check again" : "Check brand alignment"}
          </Button>
        )}
      </div>
      {data.result && (
        <div>
          {data.result.dimensions.map((d) => (
            <div key={d.key} style={{ display: "flex", gap: 14, padding: "12px 0", borderTop: "1px solid var(--ws-hairline)" }}>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <span style={TYPE.sub}>{d.label}</span>
                <span style={{ ...TYPE.meta, lineHeight: "20px" }}>{d.evidence}</span>
              </div>
              <StatusBadge tone={TONE[d.status]} unverified={d.status === "unverified" || d.status === "na"}>
                {WORD[d.status]}
              </StatusBadge>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
