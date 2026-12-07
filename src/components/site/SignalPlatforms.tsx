import styles from "./site.module.css";
import { Accent, Eyebrow, cx } from "./ui";
import { PLATFORMS, type Platform } from "@/app/signal/data";

// The platforms and placements Signal can assess, taken from the product's own
// list (PLATFORMS in app/signal/data.ts) so this section can't claim more, or
// less, than the app does. Every Platform has to be placed in a card below:
// TypeScript fails the build if the app gains a placement this page doesn't
// show, or a card names one the app doesn't have.
type GroupId = "meta" | "tiktok" | "youtube" | "snapchat" | "pinterest";

// Where each placement appears on this page, and what it is called there.
const PLACEMENT: Record<Platform, { group: GroupId; label: string; order: number }> = {
  "Meta Feed": { group: "meta", label: "Feed", order: 0 },
  Meta: { group: "meta", label: "Reels", order: 1 },
  "Meta Stories": { group: "meta", label: "Stories", order: 2 },
  TikTok: { group: "tiktok", label: "In-Feed", order: 0 },
  "YouTube Shorts": { group: "youtube", label: "Shorts", order: 0 },
  "YouTube Demand Gen": { group: "youtube", label: "Demand Gen", order: 1 },
  "YouTube In-Stream": { group: "youtube", label: "In-Stream", order: 2 },
  Snapchat: { group: "snapchat", label: "Snapchat ads", order: 0 },
  Pinterest: { group: "pinterest", label: "Pinterest ads", order: 0 },
};

// Facebook and Instagram share one standard per placement, so Signal assesses Meta
// by placement rather than by app. One card, both logos.
const GROUPS: { id: GroupId; name: string; sub?: string; logos: { file: string; alt: string }[] }[] = [
  {
    id: "meta",
    name: "Meta",
    sub: "Facebook and Instagram",
    logos: [
      { file: "facebook", alt: "Facebook" },
      { file: "instagram", alt: "Instagram" },
    ],
  },
  { id: "tiktok", name: "TikTok", logos: [{ file: "tiktok", alt: "TikTok" }] },
  { id: "youtube", name: "YouTube", logos: [{ file: "youtube", alt: "YouTube" }] },
  { id: "snapchat", name: "Snapchat", logos: [{ file: "snapchat", alt: "Snapchat" }] },
  { id: "pinterest", name: "Pinterest", logos: [{ file: "pinterest", alt: "Pinterest" }] },
];

const placementsFor = (group: GroupId) =>
  PLATFORMS.filter((p) => PLACEMENT[p].group === group)
    .sort((a, b) => PLACEMENT[a].order - PLACEMENT[b].order)
    .map((p) => PLACEMENT[p].label);

// A logo drawn in the page's text colour, so the set reads as one family.
function Logo({ file, alt }: { file: string; alt: string }) {
  const url = `url(/brand/platforms/${file}.svg)`;
  return <span role="img" aria-label={alt} className={styles.platLogo} style={{ WebkitMaskImage: url, maskImage: url }} />;
}

export function PlatformSection() {
  const total = PLATFORMS.length;
  return (
    <section id="platforms" className={cx(styles.platSec, styles.secRule)}>
      <div className={styles.wrap}>
        <div className={styles.platHead}>
          <Eyebrow>Platform-specific intelligence</Eyebrow>
          <h2 className={cx(styles.disp, styles.h2)}>
            Every platform.
            <br />
            <Accent>Different rules.</Accent>
          </h2>
          <p className={cx(styles.leadD, styles.platLead)}>
            What works on TikTok doesn&apos;t necessarily work on YouTube. Signal assesses your creative against the specific requirements and best practices of its intended placement.
          </p>
        </div>

        <div className={styles.platGrid}>
          {GROUPS.map((g) => (
            <div key={g.id} className={styles.platCard}>
              <div className={styles.platLogos}>
                {g.logos.map((l) => (
                  <Logo key={l.file} file={l.file} alt={l.alt} />
                ))}
              </div>
              <div className={styles.platName}>
                <span className={cx(styles.disp, styles.platTitle)}>{g.name}</span>
                {g.sub && <span className={styles.platSub}>{g.sub}</span>}
              </div>
              <ul className={styles.platPlacements} aria-label={`${g.name} placements`}>
                {placementsFor(g.id).map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className={styles.platFoot}>
          <p className={styles.platStatement}>
            All supported platforms. <Accent>Included on every plan.</Accent>
          </p>
          <p className={styles.platNote}>
            Each placement is assessed on its own, so you can see how the same creative needs to adapt for each advertising environment. {total} placements across {GROUPS.length} platforms. Signal assesses the files you upload; it doesn&apos;t connect to your ad accounts.
          </p>
        </div>
      </div>
    </section>
  );
}
