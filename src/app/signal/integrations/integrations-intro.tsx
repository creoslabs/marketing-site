import s from "./signal-integrations.module.css";

// The heading block from the file's Integrations frame.
export function IntegrationsIntro() {
  return (
    <div className={s.intro}>
      <p className={s.kicker}>WORKSPACE SETTINGS</p>
      <h1 className={s.title}>Integrations</h1>
      <p className={s.lede}>Bring creatives into Signal and share analysis with the tools your team already uses.</p>
    </div>
  );
}
