"use client";

import { useState } from "react";
import { Avatar, Button, PageHeader } from "@/components/app/ui";
import { EmptyState } from "@/components/ws-empty-state";
import { Cell, Field, Panel, PanelHead, Pill, SelectInput, Table, TableHead, TableRow, TextInput } from "@/components/signal/signal-ui";
import { Tabs } from "@/components/signal/signal-tabs";
import d from "./settings-demo.module.css";

const SECTIONS = [
  { value: "general", label: "General" },
  { value: "team", label: "Team" },
  { value: "branding", label: "Report branding" },
  { value: "billing", label: "Billing and usage" },
] as const;

type Section = (typeof SECTIONS)[number]["value"];

const MEMBERS = [
  { name: "Alex Morgan", email: "alex@northline.co", initials: "AM", role: "Owner", tone: "accent" as const, active: "Today" },
  { name: "Priya Shah", email: "priya@northline.co", initials: "PS", role: "Admin", tone: "neutral" as const, active: "Yesterday" },
  { name: "Jonas Weber", email: "jonas@northline.co", initials: "JW", role: "Member", tone: "neutral" as const, active: "Dec 6" },
  { name: "Mia Torres", email: "mia@northline.co", initials: "MT", role: "Viewer", tone: "neutral" as const, active: "Invited" },
];

export function SettingsDemo({ empty }: { empty: boolean }) {
  const [section, setSection] = useState<Section>("team");
  const members = empty ? [] : MEMBERS;
  return (
    <div className={d.page}>
      <PageHeader eyebrow="Settings" line1="Team and permissions" sub="Who can analyse creative and see reports in this organisation." />
      <Tabs label="Settings sections" value={section} onChange={setSection} idPrefix="settings" options={SECTIONS.map((s) => ({ value: s.value, label: s.label }))} />

      <div className={d.body} role="tabpanel" id={`settings-panel-${section}`} aria-labelledby={`settings-${section}`}>
        {section !== "team" ? (
          <Panel>
            <EmptyState title="Not part of this demo" description="This sheet shows one section only: Team." />
          </Panel>
        ) : (
          <>
            <Panel flush>
              <PanelHead overline="Members" title={`${members.length} ${members.length === 1 ? "person" : "people"}`} sub="Owners and admins can change roles." />
              {members.length === 0 ? (
                <EmptyState title="No teammates yet" description="Invite people below to share analyses and reports." />
              ) : (
                <Table label="Team members" columns="minmax(0, 3fr) minmax(0, 1fr) minmax(0, 1fr) 30px">
                  <TableHead>
                    <Cell header>Name</Cell>
                    <Cell header>Role</Cell>
                    <Cell header>Last active</Cell>
                    <Cell header />
                  </TableHead>
                  {members.map((m) => (
                    <TableRow key={m.email}>
                      <Cell main>
                        <span className={d.person}>
                          <Avatar initials={m.initials} size={28} />
                          <span className={d.personText}>
                            <span>{m.name}</span>
                            <small>{m.email}</small>
                          </span>
                        </span>
                      </Cell>
                      <Cell>
                        <Pill tone={m.tone}>{m.role}</Pill>
                      </Cell>
                      <Cell>{m.active}</Cell>
                      <Cell>
                        <button type="button" className={d.more} aria-label={`Actions for ${m.name}`}>
                          •••
                        </button>
                      </Cell>
                    </TableRow>
                  ))}
                </Table>
              )}
            </Panel>

            <Panel>
              <PanelHead overline="Invite" title="Add a teammate" sub="They get an email with a link to join." />
              <form className={d.form} onSubmit={(e) => e.preventDefault()}>
                <Field label="Email address" htmlFor="invite-email">
                  <TextInput id="invite-email" type="email" placeholder="name@company.com" />
                </Field>
                <Field label="Role" htmlFor="invite-role">
                  <SelectInput id="invite-role" defaultValue="member">
                    <option value="admin">Admin</option>
                    <option value="member">Member</option>
                    <option value="viewer">Viewer</option>
                  </SelectInput>
                </Field>
                <Button variant="primary" type="submit">
                  Send invite
                </Button>
              </form>
            </Panel>
          </>
        )}
      </div>
    </div>
  );
}
