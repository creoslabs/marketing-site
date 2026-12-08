import { existsSync } from "node:fs";
import path from "node:path";
import type { ReactNode } from "react";
import styles from "./site.module.css";
import { Reveal } from "@/components/Reveal";
import { Accent, Eyebrow, Mono, cx } from "./ui";
import { providerConfigured } from "@/lib/integrations/config";

// A provider is only described as working when its credentials are configured in this deployment: the app itself disables Connect for the
// others, so the site must not advertise them as available. Evaluated when the page is built, so a change needs a redeploy.
const liveLogos = () => LOGOS.filter((l) => providerConfigured(l.key));
const soonLogos = () => LOGOS.filter((l) => !providerConfigured(l.key));
const joinNames = (names: readonly string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

const LOGOS = [
  { key: "slack", name: "Slack" },
  { key: "email", name: "Gmail" },
  { key: "sheets", name: "Google Sheets" },
  { key: "notion", name: "Notion" },
] as const;

// "Works with" row: logos only, no labels. Muted by default; `colour` shows them
// in full colour always (the homepage band). Official logo files from
// public/brand/integrations/ (full colour, equal size, never redrawn) where
// they exist; the name alone as a fallback until a file is added. Never
// phrased as a partnership. Each logo keeps an accessible name.
function LogoRow({ small, colour, only = liveLogos() }: { small?: boolean; colour?: boolean; only?: readonly (typeof LOGOS)[number][] }) {
  return (
    <div className={cx(styles.integLogos, small && styles.integLogosSmall, colour && styles.integLogosColour)} role="list" aria-label={`Works with ${joinNames(only.map((l) => l.name))}`}>
      {only.map((l, i) => {
        const hasFile = existsSync(path.join(process.cwd(), "public/brand/integrations", `${l.key}.svg`));
        return (
          <Reveal key={l.key} delay={i * 90}>
            {hasFile ? (
              <span role="listitem" className={styles.integLogoTile} data-name={l.name}>
                {/* eslint-disable-next-line @next/next/no-img-element -- static brand SVG */}
                <img src={`/brand/integrations/${l.key}.svg`} alt={l.name} />
              </span>
            ) : (
              <span role="listitem" className={styles.integLogoName}>
                {l.name}
              </span>
            )}
          </Reveal>
        );
      })}
    </div>
  );
}

// A sample of what lands in Slack — the result, not just a logo.
function SlackMock() {
  return (
    <div className={styles.slackMock} aria-label="Example Slack message">
      <Mono className={styles.slackMockTag}>
        <b>Outlier</b> · Outlier detected · Sample
      </Mono>
      <div className={styles.slackMockBody}>
        <div className={styles.slackMockText}>
          <span className={cx(styles.disp, styles.slackMockHead)}>6.2× their median</span>
          <span>@creator_one · 412,000 views vs 66,000 median</span>
          <span>Hook: “Nobody tells you this about…”</span>
          <span className={styles.slackMockBtn}>Open in Outlier</span>
        </div>
        <div className={cx(styles.slackMockThumb, styles.emo)} aria-hidden="true">
          🎬
        </div>
      </div>
    </div>
  );
}

// Homepage band: after the Outlier and Signal sections, before the custom
// build section. Describes only what is switched on; the rest is labelled coming soon.
export function IntegrationsBand() {
  const live = liveLogos();
  const soon = soonLogos();
  return (
    <section id="integrations" className={styles.integBand}>
      <div className={styles.wrap}>
        <div className={styles.integInner}>
          <div className={styles.integText}>
            <Eyebrow>Integrations</Eyebrow>
            <h2 className={cx(styles.disp, styles.h2Integ)}>
              {live.length > 0 ? (
                <>
                  Works where your <Accent>team already does.</Accent>
                </>
              ) : (
                <>
                  Integrations are <Accent>coming soon.</Accent>
                </>
              )}
            </h2>
            <p className={styles.integSub}>
              {live.length > 0
                ? `Send Outlier alerts and Signal scores straight to ${joinNames(live.map((l) => l.name))}. No social logins required.`
                : "We’re building delivery of Outlier alerts and Signal scores to Slack, your inbox, Google Sheets and Notion. They aren’t switched on yet."}
              {live.length > 0 && soon.length > 0 ? ` ${joinNames(soon.map((l) => l.name))} ${soon.length === 1 ? "is" : "are"} coming soon.` : ""}
            </p>
            {live.length > 0 && <Mono className={styles.integFine}>Connect once with your Creos Labs account. It works across every Creos Labs product.</Mono>}
          </div>
          {live.length > 0 && (
            <div className={styles.integSide}>
              <LogoRow colour />
              {live.some((l) => l.key === "slack") && <SlackMock />}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// One line plus a smaller logo row on each product page. Shown as available only when every provider it names is switched on;
// otherwise it says coming soon, never that it works.
export function IntegrationsLine({ children, needs = ["slack", "email", "sheets", "notion"] }: { children: ReactNode; needs?: readonly (typeof LOGOS)[number]["key"][] }) {
  const named = LOGOS.filter((l) => needs.includes(l.key));
  const ready = named.every((l) => providerConfigured(l.key));
  return (
    <div className={styles.wrap}>
      <div className={styles.integLine}>
        <p>{ready ? children : `Delivery to ${joinNames(named.map((l) => l.name))} is coming soon.`}</p>
        {ready && <LogoRow small only={named} />}
      </div>
    </div>
  );
}

// Under the hero CTAs: a quiet "Works with" row, only for what is switched on. Nothing at all when nothing is.
export function HeroIntegrations() {
  const live = liveLogos();
  if (live.length === 0) return null;
  return (
    <div className={styles.heroWorks}>
      <Mono className={styles.heroWorksLabel}>Works with</Mono>
      <LogoRow small only={live} />
    </div>
  );
}
