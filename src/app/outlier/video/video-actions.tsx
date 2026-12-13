"use client";

import { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import posthog from "posthog-js";
import { useToast } from "@/components/ws-toast";
import { usePaletteActions } from "@/components/ws-command-palette";
import { Button } from "@/components/app/ui";
import { OutlierModal } from "@/components/outlier/outlier-modal";
import { Field, TextArea } from "@/components/signal/signal-ui";
import a from "./video-actions.module.css";

// The post page's actions as Signal pills: secondary (ghost) for Favourite and Open on platform, one primary for the next step. No glyphs
// stand in for words: state is a word ("Saved") with a check icon.

export function FavouriteButton({ postId, initialFavourited }: { postId: string; initialFavourited: boolean }) {
  const toast = useToast();
  const [saved, setSaved] = useState(initialFavourited);
  const [pending, setPending] = useState(false);

  // The star flips the instant it's clicked and is put back if the save fails.
  // Nothing else on this page shows favourite state, so there's nothing to
  // refresh: the server clears its cached lists before it answers (see the
  // favourite route), so the Favourites page is already current whenever it's
  // opened next.
  async function handleClick() {
    const next = !saved;
    setSaved(next);
    setPending(true);
    const res = await fetch(`/api/outlier/posts/${postId}/favourite`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ favourited: next }),
    });
    const data = await res.json().catch(() => null);
    setPending(false);
    if (!res.ok) {
      setSaved(!next);
      toast(data?.error ?? "Couldn't update favourite.", "error");
      return;
    }
    posthog.capture("post_favourite_toggled", { favourited: next });
    toast(next ? "Added to Favourites." : "Removed from Favourites.", "success");
  }

  // Registered while this button is mounted (i.e. while viewing this
  // post) — the same toggle the button itself triggers, so the palette
  // action and the visible star can never disagree about what "saved"
  // means.
  const paletteActions = useMemo(
    () => [
      {
        key: `favourite-${postId}`,
        label: saved ? "Remove from Favourites" : "Add to Favourites",
        sublabel: "This post",
        run: handleClick,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleClick closes over `saved`/`pending` intentionally; re-created each render is fine here
    [postId, saved]
  );
  usePaletteActions(paletteActions);

  return (
    <Button variant="ghost" icon={saved ? "check" : "plus"} onClick={handleClick} disabled={pending} aria-pressed={saved}>
      {saved ? "Saved" : "Favourite"}
    </Button>
  );
}

export function OpenOnPlatformButton({ label, url }: { label: string; url: string }) {
  const toast = useToast();
  const text = (
    <>
      <span className={a.srOnly}>Open on </span>
      {label}
    </>
  );
  if (!url) {
    return (
      <Button variant="ghost" icon="external" onClick={() => toast("No link for this post yet.")}>
        {text}
      </Button>
    );
  }
  return (
    <Button variant="ghost" icon="external" href={url} external newTab>
      {text}
    </Button>
  );
}

export function RepurposeButton({ postId, ready }: { postId: string; ready: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState("");
  const [generating, setGenerating] = useState(false);
  const formId = useId();

  function handleOpen() {
    if (!ready) {
      toast("Analyse this post first — repurposing borrows its hook and beat structure.");
      return;
    }
    setOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    const res = await fetch(`/api/outlier/posts/${postId}/repurpose`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic: topic.trim() }),
    });
    const data = await res.json().catch(() => null);
    setGenerating(false);
    if (res.ok) {
      posthog.capture("repurpose_script_generated", { batch: false });
      setOpen(false);
      router.push(`/outlier/repurpose/${data.id}`);
    } else {
      toast(data?.error ?? "Couldn't generate a script.", "error");
    }
  }

  // The one primary on the page once the post is analysed. Before that the next step is "Transcribe & analyse", so this stays secondary
  // (clicking it still explains why it is not ready yet).
  return (
    <>
      <Button variant={ready ? "primary" : "ghost"} onClick={handleOpen}>
        Repurpose into a script
      </Button>
      {open && (
        <OutlierModal
          title="Repurpose this post"
          width={440}
          busy={generating}
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={generating}>
                Cancel
              </Button>
              <Button type="submit" form={formId} variant="primary" disabled={generating || !topic.trim()}>
                {generating ? "Writing…" : "Generate script"}
              </Button>
            </>
          }
        >
          <form id={formId} onSubmit={handleSubmit} className={a.form}>
            <p className={a.lede}>We’ll write an original script for your own content, modelled on this post’s hook and beat structure, not a copy of its words.</p>
            <Field label="What’s your content about?" htmlFor={`${formId}-topic`} hint="For example: budgeting tips for freelancers.">
              <TextArea id={`${formId}-topic`} autoFocus value={topic} onChange={(e) => setTopic(e.target.value)} rows={3} />
            </Field>
          </form>
        </OutlierModal>
      )}
    </>
  );
}

export function AnalyzePostButton({ postId, status }: { postId: string; status: "none" | "analyzing" | "done" | "failed" }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState(false);

  async function handleAnalyze() {
    setPending(true);
    const res = await fetch(`/api/outlier/posts/${postId}/analyze`, { method: "POST" });
    const data = await res.json().catch(() => null);
    setPending(false);
    if (res.ok) {
      toast("Transcript and structure are ready.", "success");
      router.refresh();
    } else {
      toast(data?.error ?? "Couldn't analyse this post.", "error");
      router.refresh();
    }
  }

  if (status === "done") return null;

  const busy = pending || status === "analyzing";
  return (
    <Button variant="primary" onClick={handleAnalyze} disabled={busy}>
      {busy ? "Transcribing & analysing…" : status === "failed" ? "Retry analysis" : "Transcribe & analyse"}
    </Button>
  );
}
