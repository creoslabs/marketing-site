"use client";

import { useId, useState } from "react";
import { useToast } from "@/components/ws-toast";
import { Button, Mono, appStyles as s } from "@/components/app/ui";
import { cleanName, MAX_CAMPAIGN_NAME, MAX_CLIENT_NAME, type SignalClient } from "./data";

const NEW_CLIENT = "__new__";

// Which client (brand) an upload is for, and which campaign it belongs to. A
// new client can be added on the spot, so nobody has to leave the upload
// screen to set one up.
export function ClientPicker({
  clients,
  onClientsChange,
  clientId,
  onClientId,
  campaign,
  onCampaign,
  campaigns,
  canCreate,
  disabled,
}: {
  clients: SignalClient[];
  onClientsChange: (clients: SignalClient[]) => void;
  clientId: string | null;
  onClientId: (id: string | null) => void;
  campaign: string;
  onCampaign: (value: string) => void;
  campaigns: string[];
  canCreate: boolean;
  disabled?: boolean;
}) {
  const toast = useToast();
  const listId = useId();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);

  async function addClient() {
    const name = cleanName(newName, MAX_CLIENT_NAME);
    if (!name) return;
    setSaving(true);
    const res = await fetch("/api/signal/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json().catch(() => null);
    setSaving(false);
    if (!res.ok || !data?.client) {
      toast(data?.error ?? "Couldn't add that client.", "error");
      return;
    }
    const created = data.client as SignalClient;
    // The same name (ignoring case) just selects the existing client.
    if (!clients.some((c) => c.id === created.id)) onClientsChange([...clients, created].sort((a, b) => a.name.localeCompare(b.name)));
    onClientId(created.id);
    setAdding(false);
    setNewName("");
  }

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end" }}>
      <label style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 220, flex: "1 1 220px" }}>
        <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
          Client
        </Mono>
        {adding ? (
          <span style={{ display: "flex", gap: 8 }}>
            <input
              autoFocus
              className={s.input}
              value={newName}
              maxLength={MAX_CLIENT_NAME}
              placeholder="Client name"
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addClient();
                }
                if (e.key === "Escape") setAdding(false);
              }}
              style={{ flex: 1, minWidth: 0 }}
              aria-label="New client name"
            />
            <Button variant="primary" size="sm" onClick={addClient} disabled={saving || !cleanName(newName, MAX_CLIENT_NAME)}>
              {saving ? "Adding…" : "Add"}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setAdding(false)} disabled={saving}>
              Cancel
            </Button>
          </span>
        ) : (
          <select
            className={s.input}
            value={clientId ?? ""}
            disabled={disabled}
            onChange={(e) => {
              if (e.target.value === NEW_CLIENT) setAdding(true);
              else onClientId(e.target.value || null);
            }}
          >
            <option value="">No client</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            {canCreate && <option value={NEW_CLIENT}>＋ New client…</option>}
          </select>
        )}
      </label>

      <label style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 220, flex: "1 1 220px" }}>
        <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
          Campaign (optional)
        </Mono>
        <input
          className={s.input}
          value={campaign}
          maxLength={MAX_CAMPAIGN_NAME}
          list={listId}
          disabled={disabled}
          placeholder="e.g. Spring launch"
          onChange={(e) => onCampaign(e.target.value)}
        />
        <datalist id={listId}>
          {campaigns.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>
    </div>
  );
}
