"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ActionButton, Row, TextInput } from "@/components/signal/signal-ui";

const CONFIG_ERROR = "Supabase isn't configured yet — add your project URL and anon key to .env.local.";

// createClient() throws synchronously if Supabase isn't configured (invalid
// placeholder URL). Without this guard that throw happens mid-handler, after
// setSaving(true), leaving the button stuck on "Saving…" forever.
function tryCreateClient(): { client: ReturnType<typeof createClient> } | { error: string } {
  try {
    return { client: createClient() };
  } catch {
    return { error: CONFIG_ERROR };
  }
}

function Actions({ saving, onCancel }: { saving: boolean; onCancel: () => void }) {
  return (
    <>
      <ActionButton type="submit" disabled={saving}>
        {saving ? "Saving…" : "Save"}
      </ActionButton>
      <ActionButton variant="secondary" onClick={onCancel}>
        Cancel
      </ActionButton>
    </>
  );
}

export function EditableNameRow({ initialValue }: { initialValue: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(initialValue);
  const [draft, setDraft] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      setError("Name can't be empty.");
      return;
    }
    setSaving(true);
    setError("");
    const result = tryCreateClient();
    if ("error" in result) {
      setSaving(false);
      setError(result.error);
      return;
    }
    const { error: updateError } = await result.client.auth.updateUser({ data: { full_name: trimmed } });
    setSaving(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setValue(trimmed);
    setEditing(false);
    router.refresh();
  }

  return (
    <Row
      label="Name"
      action={
        <ActionButton variant="link" onClick={() => setEditing(true)}>
          Edit
        </ActionButton>
      }
      note={error ? { tone: "error", text: error } : null}
      form={
        editing ? (
          <form onSubmit={handleSave} style={{ display: "contents" }}>
            <TextInput autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Name" />
            <Actions
              saving={saving}
              onCancel={() => {
                setDraft(value);
                setError("");
                setEditing(false);
              }}
            />
          </form>
        ) : undefined
      }
    >
      {value}
    </Row>
  );}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function EditableEmailRow({ initialValue }: { initialValue: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!EMAIL_PATTERN.test(trimmed)) {
      setError("Enter a valid email address.");
      return;
    }
    if (trimmed === initialValue) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setError("");
    const result = tryCreateClient();
    if ("error" in result) {
      setSaving(false);
      setError(result.error);
      return;
    }
    const { error: updateError } = await result.client.auth.updateUser({ email: trimmed });
    setSaving(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setPendingEmail(trimmed);
    setEditing(false);
  }

  return (
    <Row
      label="Email"
      action={
        <ActionButton
          variant="link"
          onClick={() => {
            setDraft(initialValue);
            setEditing(true);
          }}
        >
          Edit
        </ActionButton>
      }
      note={error ? { tone: "error", text: error } : pendingEmail ? { tone: "ok", text: `Confirmation sent to ${pendingEmail}. Your sign-in email won’t change until you confirm it.` } : null}
      form={
        editing ? (
          <form onSubmit={handleSave} style={{ display: "contents" }}>
            <TextInput autoFocus type="email" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Email" />
            <Actions
              saving={saving}
              onCancel={() => {
                setDraft(initialValue);
                setError("");
                setEditing(false);
              }}
            />
          </form>
        ) : undefined
      }
    >
      {initialValue || "—"}
    </Row>
  );}

export function EditablePasswordRow() {
  const [editing, setEditing] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setSaving(true);
    setError("");
    const result = tryCreateClient();
    if ("error" in result) {
      setSaving(false);
      setError(result.error);
      return;
    }
    const { error: updateError } = await result.client.auth.updateUser({ password });
    setSaving(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setPassword("");
    setConfirm("");
    setEditing(false);
    setSuccess(true);
    setTimeout(() => setSuccess(false), 4000);
  }

  return (
    <Row
      label="Password"
      action={
        <ActionButton variant="link" onClick={() => setEditing(true)}>
          Change
        </ActionButton>
      }
      note={error ? { tone: "error", text: error } : success ? { tone: "ok", text: "Password updated." } : null}
      form={
        editing ? (
          <form onSubmit={handleSave} style={{ display: "contents" }}>
            <TextInput autoFocus type="password" placeholder="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="New password" />
            <TextInput type="password" placeholder="Confirm" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label="Confirm new password" />
            <Actions
              saving={saving}
              onCancel={() => {
                setPassword("");
                setConfirm("");
                setError("");
                setEditing(false);
              }}
            />
          </form>
        ) : undefined
      }
    >
      ••••••••••
    </Row>
  );}
