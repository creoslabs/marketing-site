"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import type { ChecklistItem } from "@/lib/signal/onboarding";

// What's left to set up on a new account, on the library until it's done or dismissed. One slim row showing progress and the next step;
// the full list opens on request. Ticks come from real data.
export function SetupChecklist({ items }: { items: ChecklistItem[] }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  if (hidden) return null;
  const done = items.filter((i) => i.done).length;
  const next = items.find((i) => !i.done);

  async function dismiss() {
    setHidden(true);
    await fetch("/api/signal/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "dismiss" }) });
    router.refresh();
  }

  return (
    <div style={{ borderRadius: "var(--ws-radius)", border: "1px solid var(--ws-hairline)", background: "var(--ws-surface)", padding: "10px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>Finish setting up</span>
        <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--ws-ink-60)" }}>
          <span aria-hidden="true" style={{ width: 56, height: 4, borderRadius: 2, background: "var(--ws-hairline-strong)", overflow: "hidden", display: "inline-block" }}>
            <span style={{ display: "block", width: `${(done / items.length) * 100}%`, height: "100%", background: "var(--ws-accent)" }} />
          </span>
          {done} of {items.length}
        </span>
        {next && (
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)", flex: "1 1 200px", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            Next: {next.label}
          </span>
        )}
        <span style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center" }}>
          {next && (
            <Button variant="paper" size="sm" href={next.href}>
              {next.cta}
            </Button>
          )}
          <button type="button" aria-expanded={open} aria-label={open ? "Hide the steps" : "Show all steps"} onClick={() => setOpen((v) => !v)} style={{ all: "unset", cursor: "pointer", padding: 6, color: "var(--ws-ink-60)", display: "flex" }}>
            <Icon name="chevronDown" size={14} style={{ transform: open ? "rotate(180deg)" : "none" }} />
          </button>
          <button type="button" onClick={() => void dismiss()} style={{ all: "unset", cursor: "pointer", fontSize: 13, color: "var(--ws-ink-45)", padding: "4px 6px" }}>
            Hide
          </button>
        </span>
      </div>
      {open && (
        <ul style={{ listStyle: "none", margin: 0, padding: "4px 0 2px", display: "flex", flexDirection: "column", gap: 2 }}>
          {items.map((i) => (
            <li key={i.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "5px 0", fontSize: 13 }}>
              <span aria-hidden="true" style={{ width: 18, height: 18, flex: "none", borderRadius: "50%", border: i.done ? "none" : "1.5px solid var(--ws-hairline-strong)", background: i.done ? "var(--ws-accent)" : "transparent", color: "#000", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                {i.done && <Icon name="check" size={11} />}
              </span>
              <span style={{ flex: 1, minWidth: 0, color: i.done ? "var(--ws-ink-45)" : "var(--ws-ink)", textDecoration: i.done ? "line-through" : "none" }}>
                {i.label}
                {!i.done && <span style={{ color: "var(--ws-ink-60)" }}> — {i.hint}</span>}
              </span>
              {!i.done && (
                <Button variant="ghost" size="sm" href={i.href}>
                  {i.cta}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
