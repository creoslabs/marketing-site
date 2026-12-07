"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import type { ChecklistItem } from "@/lib/signal/onboarding";

// What's left to set up on a new account, on the library until it's done or
// dismissed. Each step links to where it's done; ticks come from real data.
export function SetupChecklist({ items }: { items: ChecklistItem[] }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const done = items.filter((i) => i.done).length;

  async function dismiss() {
    setHidden(true);
    await fetch("/api/signal/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "dismiss" }) });
    router.refresh();
  }

  return (
    <Card style={{ gap: 14, padding: 20 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>Finish setting up</div>
          <div style={{ fontSize: 13, color: "var(--ws-ink-60)", marginTop: 2 }}>{done} of {items.length} done</div>
        </div>
        <Button variant="ghost" size="sm" onClick={() => void dismiss()}>Hide</Button>
      </div>
      <div style={{ height: 4, borderRadius: 2, background: "var(--ws-hairline-strong)", overflow: "hidden" }} aria-hidden="true">
        <div style={{ width: `${(done / items.length) * 100}%`, height: "100%", background: "var(--ws-accent)" }} />
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4 }}>
        {items.map((i) => (
          <li key={i.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 0" }}>
            <span aria-hidden="true" style={{ width: 22, height: 22, flex: "none", borderRadius: "50%", border: i.done ? "none" : "1.5px solid var(--ws-hairline-strong)", background: i.done ? "var(--ws-accent)" : "transparent", color: "#000", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
              {i.done && <Icon name="check" size={13} />}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: i.done ? "var(--ws-ink-45)" : "var(--ws-ink)", textDecoration: i.done ? "line-through" : "none" }}>{i.label}</span>
              {!i.done && <span style={{ display: "block", fontSize: 13, color: "var(--ws-ink-60)" }}>{i.hint}</span>}
            </span>
            {!i.done && <Button variant="paper" size="sm" href={i.href}>{i.cta}</Button>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
