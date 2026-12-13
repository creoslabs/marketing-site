"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ws-toast";
import { Button, appStyles as s, cx } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import { TextInput } from "@/components/signal/signal-ui";
import css from "./collection-menu.module.css";
import type { Collection } from "./data";

function useOutside(onClose: () => void, active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose, active]);
  return ref;
}

// Toggle a post in/out of a collection. `trigger="button"` is the labelled
// header action on the post page; `trigger="icon"` is the compact tag button
// that overlays a favourites card.
export function CollectionMenu({ postId, collections, trigger = "button" }: { postId: string; collections: Collection[]; trigger?: "button" | "icon" }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  // What the person has just toggled, ahead of the server: collection id →
  // whether this post is in it. Lets the tick appear the moment it's clicked
  // instead of after a round trip and a full page refresh.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const isIn = (c: Collection) => (c.id in toggled ? toggled[c.id] : c.postIds.includes(postId));
  const ref = useOutside(() => setOpen(false), open);

  async function toggle(collection: Collection) {
    const inCollection = isIn(collection);
    setToggled((prev) => ({ ...prev, [collection.id]: !inCollection }));
    setPending(collection.id);
    const res = inCollection
      ? await fetch(`/api/outlier/collections/${collection.id}/posts/${postId}`, { method: "DELETE" })
      : await fetch(`/api/outlier/collections/${collection.id}/posts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ postId }),
        });
    setPending(null);
    if (!res.ok) {
      setToggled((prev) => ({ ...prev, [collection.id]: inCollection }));
      const data = await res.json().catch(() => null);
      toast(data?.error ?? "Couldn't update that collection.", "error");
      return;
    }
    // On a Favourites card the page may be filtered to a collection, so the
    // card can need to appear or disappear — that one still refreshes, in the
    // background. On the post page the tick above is all that changes.
    if (trigger === "icon") router.refresh();
  }

  return (
    <div ref={ref} className={css.anchor} onClick={(e) => e.preventDefault()}>
      {trigger === "button" ? (
        <Button variant="ghost" icon="plus" onClick={() => setOpen((v) => !v)}>
          Add to collection
        </Button>
      ) : (
        <button
          type="button"
          aria-label="Add to collection"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={css.overlayTrigger}
        >
          <Icon name="plus" size={14} />
        </button>
      )}
      {open && (
        <div className={s.menu} role="menu" aria-label="Collections">
          <p className={cx(s.menuLabel, css.label)} aria-hidden="true">
            Collections
          </p>
          {collections.length === 0 ? (
            <p className={css.empty}>No collections yet. Create one from Favourites.</p>
          ) : (
            collections.map((c) => {
              const checked = isIn(c);
              return (
                <button
                  key={c.id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={checked}
                  disabled={pending === c.id}
                  className={cx(s.menuItem, checked && css.itemOn)}
                  onClick={() => toggle(c)}
                >
                  {c.name}
                  {checked && <Icon name="check" size={14} className={css.itemCheck} />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

// "New collection" — a button that turns into an inline name field.
export function NewCollectionButton({ primary }: { primary?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const ref = useOutside(() => setOpen(false), open);

  async function handleCreate() {
    if (!name.trim()) return;
    setSaving(true);
    const res = await fetch("/api/outlier/collections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() }),
    });
    const data = await res.json().catch(() => null);
    setSaving(false);
    if (res.ok) {
      setOpen(false);
      setName("");
      router.refresh();
    } else {
      toast(data?.error ?? "Couldn't create that collection.", "error");
    }
  }

  if (!open) {
    return (
      <Button variant={primary ? "primary" : "ghost"} size={primary ? "md" : "sm"} icon="plus" onClick={() => setOpen(true)}>
        New collection
      </Button>
    );
  }

  return (
    <div ref={ref} className={css.create}>
      <TextInput
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleCreate()}
        placeholder="Collection name"
        className={css.createInput}
        aria-label="Collection name"
      />
      <Button variant="primary" size="sm" onClick={handleCreate} disabled={saving || !name.trim()}>
        {saving ? "Creating…" : "Create"}
      </Button>
    </div>
  );
}
