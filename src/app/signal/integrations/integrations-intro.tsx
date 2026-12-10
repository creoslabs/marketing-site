import { LinkTabs } from "@/components/signal/signal-ui";
import { settingsTabItems } from "../team/settings-view";
import s from "./signal-integrations.module.css";

// The heading block from the file's Integrations frame, then the Settings tab strip: Integrations is a page of Settings, and the strip is
// the way back to the other sections (the file's frame has no strip; this was added so the page is not a dead end).
export function IntegrationsIntro() {
  return (
    <>
      <div className={s.intro}>
        <p className={s.kicker}>WORKSPACE SETTINGS</p>
        <h1 className={s.title}>Integrations</h1>
        <p className={s.lede}>Bring creatives into Signal and share analysis with the tools your team already uses.</p>
      </div>
      <LinkTabs label="Settings sections" items={settingsTabItems()} current="/signal/integrations" />
    </>
  );
}
