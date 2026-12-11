import { AppMain, PageHeader } from "@/components/app/ui";
import { Callout, LinkTabs, Panel } from "@/components/signal/signal-ui";
import { settingsTabItems } from "../team/settings-view";
import { BrandEditor, type EditorDoc, type EditorProfile } from "./brand-editor";
import { brandEditorKey } from "./brand-editor-key";
import s from "../team/settings-view.module.css";

export type BrandScreenProps =
  | { state: "no-client" }
  | { state: "ready"; clientId: string; clientName: string; schemaReady: boolean; migrationMessage: string; profiles: EditorProfile[]; documents: EditorDoc[]; canEdit: boolean };

// Brand profile: a page of Settings, so it carries the Settings tab strip. One profile per client workspace.
export function BrandScreen(props: BrandScreenProps) {
  if (props.state === "no-client") {
    return (
      <AppMain>
        <div className={s.page}>
          <PageHeader eyebrow="Settings" line1="Brand profile" sub="A brand profile belongs to a client workspace." />
          <LinkTabs label="Settings sections" items={settingsTabItems()} current="/signal/brand" />
          <Panel>
            <p style={{ margin: 0 }}>Choose a client workspace from the sidebar (or add one in Settings, Client workspaces) to set up its brand profile.</p>
          </Panel>
        </div>
      </AppMain>
    );
  }
  const { clientId, clientName, schemaReady, migrationMessage, profiles, documents, canEdit } = props;
  const draft = profiles.find((p) => p.status === "draft") ?? null;
  const approved = profiles.find((p) => p.status === "approved") ?? null;
  return (
    <AppMain>
      <div className={s.page}>
        <PageHeader eyebrow={clientName} line1={`${clientName} brand`} line2="profile" sub="What Signal knows about this brand. It is context for checking creative against the brand, kept separate from platform readiness and the readiness score." />
        <LinkTabs label="Settings sections" items={settingsTabItems()} current="/signal/brand" />
        {!schemaReady && <Callout tone="amber">{migrationMessage}</Callout>}
        <BrandEditor key={`${clientId}:${brandEditorKey(draft ?? approved)}`} clientId={clientId} clientName={clientName} draft={draft} approved={approved} versions={profiles} documents={documents} canEdit={canEdit} />
      </div>
    </AppMain>
  );
}
