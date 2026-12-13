import Link from "next/link";
import { headers } from "next/headers";
import styles from "./site.module.css";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { Faq, type FaqItem } from "./Faq";
import { Journey, type JourneyStage } from "./Journey";
import { PricingSection, ProductClose } from "./ProductSections";
import { SignalPlans } from "./SignalPlans";
import { PlatformSection } from "./SignalPlatforms";
import { IntegrationsLine } from "./IntegrationsBand";
import { Shot } from "./Shot";
import reportHero from "../../../public/marketing/signal-report-score.webp";
import scoreCard from "../../../public/marketing/signal-score-card.webp";
import libraryShot from "../../../public/marketing/signal-library.webp";
import { Accent, Avatar, Emoji, Eyebrow, Grey, HeroCtas, Mono, PillLinks, ProductBadge, TEAMS_HREF, cx } from "./ui";
import { serverProductHref, serverDashboardHref } from "@/lib/product-links";
import { getUser } from "@/lib/supabase/data";

const SCATTER: Array<[number, number]> = [
  [4, 6],
  [12, 14],
  [20, 4],
  [28, 18],
  [36, 10],
  [44, 22],
  [52, 8],
  [60, 16],
  [68, 26],
  [76, 12],
];

const JOURNEY: JourneyStage[] = [
  {
    label: "01 · Upload",
    caption: "One asset or a whole round, before it goes live.",
    card: (
      <>
        <div className={styles.stageUser}>
          <Emoji className={styles.fileThumb}>🧴</Emoji>
          <div className={styles.stageName}>
            <b>serum_15s.mp4</b>
            <small>9:16 · before launch</small>
          </div>
        </div>
        <div className={styles.uploadBar} />
      </>
    ),
  },
  {
    label: "02 · Score",
    caption: "Checked tier by tier against format-specific criteria.",
    card: (
      <>
        <div className={styles.stageBigRow}>
          <span className={cx(styles.disp, styles.stageBig)}>82</span>
          <Mono>/100</Mono>
        </div>
        <div className={styles.countPills}>
          <span>6 pass</span>
          <span>2 partial</span>
          <span>1 fail</span>
        </div>
      </>
    ),
  },
  {
    label: "03 · Benchmark",
    caption: "Agency plans: placed against the brand’s own history in that format.",
    card: (
      <>
        <div className={styles.scatter} aria-hidden="true">
          {SCATTER.map(([left, bottom]) => (
            <i key={left} style={{ left: `${left}%`, bottom }} />
          ))}
          <i className={styles.scatterMe} style={{ left: "88%", bottom: 20 }} />
        </div>
        <span className={styles.quote} style={{ fontSize: 11 }}>
          Top 10% of your 24 other 9:16 assets
        </span>
      </>
    ),
  },
  {
    label: "04 · Fix",
    caption: "Know what to change, and where, before you spend a dollar.",
    card: (
      <>
        <div className={styles.stageFix}>
          <span className={styles.fixOld}>Two offers in the last 3 s</span>
          <span className={styles.fixNew}>→ One clear CTA</span>
        </div>
        <Mono className={styles.fixBeat}>Beat 12–15 s</Mono>
      </>
    ),
  },
];

const STEPS = [
  { emoji: "🎯", title: "Score", body: "Every asset assessed against criteria for its format and the placements you choose." },
  {
    emoji: "📊",
    title: "Benchmark (Agency plans)",
    body: "On Agency plans, every score is placed against the other creative analysed for that brand in the same format and scoring method, so a number means something concrete.",
  },
  { emoji: "🗂️", title: "Review", body: "Upload a whole round of creative at once and see every score land side by side." },
];

export async function SignalPage() {
  const headerList = await headers();
  const loginHref = serverProductHref(headerList, "root", "/login");
  const dashboardHref = serverDashboardHref(headerList, "signal");
  const isLoggedIn = Boolean(await getUser());

  const faqs: FaqItem[] = [
    {
      q: "Which formats can Signal score?",
      a: "Static images and video ads — each format is scored against its own criteria, so a video score and a static score are never averaged together.",
    },
    {
      q: "What does the score compare against?",
      a: "The score rates the creative against best-practice criteria for the placements you choose. On Agency plans it is also set against the other creative analysed for that brand in the same format and scoring method. It is a rating of readiness, not a prediction of results.",
    },
    {
      q: "Does Signal connect to my advertising accounts?",
      a: "No. Signal assesses the creative files you upload. It doesn’t connect to your advertising accounts or publish anything.",
    },
    {
      q: "Can I review a whole campaign at once?",
      a: "Yes. Upload a round of creative together and every score lands side by side.",
    },
    {
      q: "Already using Signal?",
      a: isLoggedIn ? (
        <>
          You’re signed in. <Link href={dashboardHref}>Go to Dashboard →</Link>
        </>
      ) : (
        <>
          Sign in with your Creos Labs account. <Link href={loginHref}>Log in →</Link>
        </>
      ),
    },
  ];

  return (
    <div className={styles.site}>
      <SiteHeader product="signal" isLoggedIn={isLoggedIn} />
      <main>
        <section className={cx(styles.wrap, styles.pHero)}>
          <div className={styles.pHeroRow}>
            <div className={styles.pHeroCopy}>
              <ProductBadge emoji="🎯">Signal / Creative analysis</ProductBadge>
              <h1 className={cx(styles.disp, styles.h1Prod)}>
                Know <Accent>before</Accent> you spend.
              </h1>
              <p className={styles.pLede}>
                Upload creative before you publish. Every asset is assessed against criteria for its format and placement, with a prioritised
                revision plan. Agency plans add beat-by-beat analysis and benchmarking against each brand’s own history.
              </p>
              <HeroCtas secondary={{ href: "/examples/signal", label: "See an example report" }} />
              <PillLinks
                links={[
                  { href: "#how", label: "How it works" },
                  { href: "#demo", label: "See a breakdown" },
                  { href: "#pricing", label: "Pricing" },
                ]}
              />
            </div>

            <div className={styles.pHeroCard}>
              <Shot src={scoreCard} alt="A Signal readiness score of 87, ready for review, with what to fix first and what is working well" caption="Example report on illustrative data." priority />
            </div>
          </div>

          <Journey title="One ad, from upload to fix" stages={JOURNEY} />
        </section>

        <IntegrationsLine needs={["slack", "notion", "sheets"]}>Share scorecards to Slack, Notion or Sheets so the team sees the fails before launch.</IntegrationsLine>

        <section id="demo" className={cx(styles.sec, styles.secRule)}>
          <div className={styles.wrap}>
            <div className={styles.split}>
              <div className={styles.col}>
                <Eyebrow>See it in action</Eyebrow>
                <h2 className={cx(styles.disp, styles.h2)}>
                  Your ads have more to say than <Accent>ROAS.</Accent>
                </h2>
                <p className={styles.leadD}>
                  Upload creative before you publish. Signal checks it against what tends to hold attention and tells you what to change. On
                  Agency plans it also breaks the video down beat by beat and benchmarks the score against the brand’s earlier work.
                </p>
                <a href="#access" className={cx(styles.btn, styles.btnPaper, styles.btnMobFull)} style={{ alignSelf: "flex-start" }}>
                  Request access ↗
                </a>
              </div>

              <div className={cx(styles.col, styles.colWide)}>
                <Shot src={reportHero} alt="A Signal report: the creative, its readiness score, the score broken into best practice and technical checks, and what to fix first" caption="Example report on illustrative data." />
                <a href="/examples/signal" className={cx(styles.btn, styles.btnPaper, styles.btnMobFull, styles.shotLink)}>
                  Open the example report ↗
                </a>
              </div>
            </div>
          </div>
        </section>

        <PlatformSection />

        <section id="how" className={cx(styles.stepsSec, styles.secLight)}>
          <div className={styles.wrap}>
            <Eyebrow tone="light">How it works</Eyebrow>
            <h2 className={cx(styles.disp, styles.h2)}>
              Check it before <Grey>the market does.</Grey>
            </h2>
            <div className={styles.stepsGrid}>
              {STEPS.map((s, i) => (
                <div key={s.title} className={styles.step}>
                  <div className={styles.stepTop}>
                    <span className={cx(styles.disp, styles.stepNum)}>{String(i + 1).padStart(2, "0")}</span>
                    <Avatar>{s.emoji}</Avatar>
                  </div>
                  <h3 className={styles.disp}>{s.title}</h3>
                  <p>{s.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="round" className={cx(styles.feedSec, styles.secLight)}>
          <div className={styles.wrap}>
            <div className={styles.feedHead}>
              <div className={styles.feedTitle}>
                <Eyebrow tone="light">Review a round</Eyebrow>
                <h2 className={cx(styles.disp, styles.h2)}>
                  Every asset. <Grey>Side by side.</Grey>
                </h2>
              </div>
              <p className={cx(styles.leadL, styles.feedIntro)}>
                Upload a whole round of creative at once, then compare any two side by side and see what is holding the weaker one back.
              </p>
            </div>
            <Shot src={libraryShot} tone="light" alt="The Signal creative library: every analysed creative at its own shape, with its readiness score and band" caption="The creative library, on illustrative example data." />
          </div>
        </section>

        <SignalPlans salesHref={TEAMS_HREF} />

        <PricingSection
          product="signal"
          teamsCopy="Reviewing creative for multiple brands? We’re working with selected teams and agencies."
        />

        <Faq items={faqs} />

        <ProductClose sub="Outlier, Signal, and everything we’re experimenting with next.">
          Check it.
          <br />
          <Accent>Then ship it.</Accent>
        </ProductClose>
      </main>
      <SiteFooter variant="product" product="signal" isLoggedIn={isLoggedIn} />
    </div>
  );
}
