"use client";

import { useState } from "react";
import { useToast } from "@/components/ws-toast";
import { Button } from "@/components/app/ui";
import { Switch } from "@/components/app/controls";
import r from "./repurpose.module.css";

// Public sharing for a repurposed script: a labelled switch, and (while public) a secondary pill that copies the link.
export function ShareToggle({ repurposeId, initialPublic }: { repurposeId: string; initialPublic: boolean }) {
  const toast = useToast();
  const [isPublic, setIsPublic] = useState(initialPublic);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);

  async function toggle() {
    setPending(true);
    const next = !isPublic;
    const res = await fetch(`/api/outlier/repurposes/${repurposeId}/share`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublic: next }),
    });
    setPending(false);
    if (res.ok) {
      setIsPublic(next);
      toast(next ? "Anyone with the link can now view this." : "Link disabled — no longer viewable.", "success");
    } else {
      toast("Couldn't update sharing.", "error");
    }
  }

  async function copyLink() {
    const url = `${window.location.origin}/share/repurpose/${repurposeId}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <>
      <label className={r.switchLabel}>
        <Switch checked={isPublic} onChange={toggle} label="Public link" disabled={pending} />
        <span aria-hidden="true">Public link</span>
      </label>
      {isPublic && (
        <Button variant="ghost" icon={copied ? "check" : "copy"} onClick={copyLink}>
          {copied ? "Link copied" : "Copy link"}
        </Button>
      )}
    </>
  );
}
