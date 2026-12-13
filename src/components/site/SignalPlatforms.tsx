import styles from "./site.module.css";
import { Accent, Emoji, Eyebrow, cx } from "./ui";
import { CUT_PACE_THRESHOLDS, HOOK_WINDOW_SECONDS, PLATFORMS, SAFE_ZONE_THRESHOLDS, type Platform } from "@/app/signal/data";

// The platforms and placements Signal can assess, taken from the product's own
// list (PLATFORMS in app/signal/data.ts) so this section can't claim more, or
// less, than the app does. Every Platform has to be placed below: TypeScript fails
// the build if the app gains a placement this page doesn't show, or a group names
// one the app doesn't have.
type GroupId = "meta" | "tiktok" | "youtube" | "snapchat" | "pinterest";

// Where each placement appears on this page, and what it is called there.
const PLACEMENT: Record<Platform, { group: GroupId; label: string; order: number }> = {
  "Meta Feed": { group: "meta", label: "Feed", order: 0 },
  Meta: { group: "meta", label: "Reels", order: 1 },
  "Meta Stories": { group: "meta", label: "Stories", order: 2 },
  TikTok: { group: "tiktok", label: "In-feed", order: 0 },
  "YouTube Shorts": { group: "youtube", label: "Shorts", order: 0 },
  "YouTube Demand Gen": { group: "youtube", label: "Demand Gen", order: 1 },
  "YouTube In-Stream": { group: "youtube", label: "In-stream", order: 2 },
  Snapchat: { group: "snapchat", label: "Snapchat ads", order: 0 },
  Pinterest: { group: "pinterest", label: "Pinterest ads", order: 0 },
};

// Facebook and Instagram share one standard per placement, so Signal assesses Meta
// by placement rather than by app. One group, both logos.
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

// The platforms by name, for other pages that list them.
export const PLATFORM_NAMES = GROUPS.map((g) => g.name);

const placementsFor = (group: GroupId) =>
  PLATFORMS.filter((p) => PLACEMENT[p].group === group)
    .sort((a, b) => PLACEMENT[a].order - PLACEMENT[b].order)
    .map((p) => PLACEMENT[p].label);

// An example of one creative judged differently per placement. The scores are
// illustrative, and said to be. The opportunities are real: each is built from the
// numbers the product actually uses for that placement, so they can't drift from it.
const EXAMPLE: { platform: Platform; logo: string; name: string; score: number; opportunity: string }[] = [
  {
    platform: "Meta",
    logo: "instagram",
    name: "Meta Reels",
    score: 82,
    opportunity: `Keep captions out of the bottom ${SAFE_ZONE_THRESHOLDS.Meta.bottomPct}% that the Reels interface covers.`,
  },
  {
    platform: "TikTok",
    logo: "tiktok",
    name: "TikTok",
    score: 74,
    opportunity: `Land the hook inside ${HOOK_WINDOW_SECONDS.TikTok} seconds, and cut every ${CUT_PACE_THRESHOLDS.TikTok.fastSeconds} seconds or faster.`,
  },
  {
    platform: "YouTube Shorts",
    logo: "youtube",
    name: "YouTube Shorts",
    score: 68,
    opportunity: `Keep key text clear of the top ${SAFE_ZONE_THRESHOLDS["YouTube Shorts"].topPct}% and bottom ${SAFE_ZONE_THRESHOLDS["YouTube Shorts"].bottomPct}% of the frame.`,
  },
];

const WORD: Record<number, string> = { 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten" };
const asWord = (n: number) => WORD[n] ?? String(n);

// A logo drawn in the page's text colour, so the set reads as one family.
function Logo({ file, alt, size }: { file: string; alt: string; size: number }) {
  const url = `url(/brand/platforms/${file}.svg)`;
  return <span role="img" aria-label={alt} className={styles.platLogo} style={{ width: size, height: size, WebkitMaskImage: url, maskImage: url }} />;
}

export function PlatformSection() {
  const placements = PLATFORMS.length;
  const platforms = GROUPS.length;
  return (
    <section id="platforms" className={cx(styles.platSec, styles.secRule)}>
      <div className={styles.wrap}>
        <div className={styles.platTop}>
          <div className={styles.platHead}>
            <Eyebrow>Platform-specific intelligence</Eyebrow>
            <h2 className={cx(styles.disp, styles.platH2)}>
              Every platform.
              <br />
              <Accent>Different rules.</Accent>
            </h2>
          </div>
          <p className={cx(styles.leadD, styles.platLead)}>
            One creative. Multiple placements. Signal evaluates every asset against the unique technical requirements and creative best practices of each advertising environment.
          </p>
        </div>

        <ul className={styles.platRow} aria-label="Supported platforms and their placements">
          {GROUPS.map((g) => (
            <li key={g.id} className={styles.platItem}>
              <div className={styles.platLogos}>
                {g.logos.map((l) => (
                  <Logo key={l.file} file={l.file} alt={l.alt} size={g.logos.length > 1 ? 30 : 36} />
                ))}
              </div>
              <span className={styles.platName}>{g.name}</span>
              <span className={styles.platSub}>{g.sub ?? " "}</span>
              <span className={styles.platPlacements}>{placementsFor(g.id).join(" · ")}</span>
            </li>
          ))}
        </ul>

        {/* One creative, three placements, three different results. */}
        <div className={styles.platDemo} aria-label="Example: one creative assessed on three placements">
          <div className={styles.platCreative}>
            <div className={styles.platThumb}>
              <Emoji className={styles.platThumbEmoji}>🧴</Emoji>
            </div>
            <div className={styles.platCreativeMeta}>
              <span className={styles.platCreativeName}>serum_15s.mp4</span>
              <span className={styles.platCreativeSub}>One creative · 9:16</span>
              <span className={styles.platCreativeSub}>Illustrative example scores</span>
            </div>
          </div>
          <ol className={styles.platRows}>
            {EXAMPLE.map((r) => (
              <li key={r.platform} className={styles.platRowItem}>
                <span className={styles.platRowWho}>
                  <Logo file={r.logo} alt="" size={18} />
                  <span>{r.name}</span>
                </span>
                <span className={styles.platScore}>
                  <span className={styles.platBar} aria-hidden="true">
                    <i style={{ width: `${r.score}%` }} />
                  </span>
                  <b>{r.score}</b>
                  <span className={styles.platOf}>/100</span>
                </span>
                <span className={styles.platOpp}>{r.opportunity}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className={styles.platCallout}>
          <svg className={styles.platCheck} width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
            <circle cx="13" cy="13" r="13" fill="var(--accent)" />
            <path d="M7.6 13.4 11.3 17 18.4 9.6" stroke="#0b0b0a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className={styles.platCalloutText}>
            <span className={styles.platCalloutTitle}>Every supported platform. Every subscription.</span>
            <span className={styles.platCalloutBody}>
              Access all {asWord(placements)} supported placements across {asWord(platforms)} advertising platforms, regardless of your subscription.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
