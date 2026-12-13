import styles from "./site.module.css";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { HomeHero } from "./HomeHero";
import { TryLink } from "./TryLink";
import { IntegrationsBand } from "./IntegrationsBand";
import { Accent, Asterisk, Avatar, AvatarStack, Emoji, Eyebrow, Mono, cx } from "./ui";
import { Shot } from "./Shot";
import { PLATFORM_NAMES } from "./SignalPlatforms";
import scoreCard from "../../../public/marketing/signal-score-card.webp";

// The placements come from the product's own list (SignalPlatforms), so this line can't name fewer or more than Signal assesses.
const PILLS_SIGNAL = ["Video + static", PLATFORM_NAMES.join(" · "), "Pre-publish"];
const PILLS_OUTLIER = ["Creator watchlists", "Auto-transcribed", "No account connection"];

const WATCHLIST = [
  { who: "🧔🏾", handle: "@creator_one · Reel", quote: "“Nobody tells you this about…”", mult: "6.2×", fill: 92, hot: true },
  { who: "👩🏼‍🦰", handle: "@creator_two · Carousel", quote: "“3 things I’d do differently”", mult: "1.4×", fill: 21 },
  { who: "👩🏻", handle: "@creator_three · Reel", quote: "“Day in the life, honest version”", mult: "0.9×", fill: 13 },
];

export function HomePage() {
  return (
    <div className={styles.site}>
      <SiteHeader />
      <main>
        <HomeHero />

        <section id="how" className={styles.howHome}>
          <div className={styles.wrap}>
            <Eyebrow tone="dim">01. How it works</Eyebrow>
            <div className={styles.howGrid}>
              <div className={styles.howCard}>
                <div className={styles.howIcon} aria-hidden="true">
                  <Avatar>🧑🏽‍💻</Avatar>
                  <Avatar>👩🏻‍💼</Avatar>
                </div>
                <div className={styles.howBody}>
                  <h3 className={styles.disp}>Your people.</h3>
                  <p>Your team, your creators, your data. The messy inputs every marketing function already has.</p>
                </div>
              </div>
              <div className={cx(styles.howCard, styles.howCardHot)}>
                <div className={styles.hubIcon} aria-hidden="true">
                  <Asterisk size={28} />
                </div>
                <div className={styles.howBody}>
                  <h3 className={styles.disp}>Our system.</h3>
                  <p>Tools built by marketers, ready to use the day you sign up.</p>
                </div>
              </div>
              <div className={styles.howCard}>
                <div className={styles.howIcon} aria-hidden="true">
                  <Avatar>🏆</Avatar>
                </div>
                <div className={styles.howBody}>
                  <h3 className={styles.disp}>Better calls.</h3>
                  <p>Clear answers on what’s working, so you scale winners instead of guessing.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="products" className={styles.sec}>
          <div className={styles.wrap}>
            <div className={styles.productsHead}>
              <div className={styles.productsTitle}>
                <Eyebrow tone="dim">02. Products</Eyebrow>
                <h2 className={cx(styles.disp, styles.h2Products)}>
                  Two tools.
                  <br />
                  <Accent>More coming.</Accent>
                </h2>
              </div>
              <div className={styles.productsAside}>
                <p>Check your creative before it runs. Study what’s working for everyone else. Use one, or both.</p>
                <div className={styles.foundRow}>
                  <AvatarStack people={["👩🏻", "🧔🏾", "👩🏼‍🦰"]} />
                  <Mono>Early access · by invitation</Mono>
                </div>
              </div>
            </div>

            <div className={styles.productGrid}>
              {/* SIGNAL */}
              <article className={styles.pcard}>
                <div className={styles.pcardTop}>
                  <div className={styles.pcardTitleBox}>
                    <Mono className={styles.pcardKicker}>01 · Ad creative intelligence</Mono>
                    <h3 className={cx(styles.disp, styles.pcardTitle)}>Signal</h3>
                  </div>
                  <Emoji className={styles.pcardEmoji}>🎯</Emoji>
                </div>
                <p className={styles.pcardDesc}>
                  Score your ads against platform best practice <span>before you spend a dollar on them.</span>
                </p>

                <Shot src={scoreCard} className={styles.pcardShot} tone="light" alt="A Signal readiness score of 81 with what to fix first and what is working well" caption="Example report on illustrative data." />

                <div className={styles.pillRow}>
                  {PILLS_SIGNAL.map((p) => (
                    <Mono key={p} className={styles.pillTag}>
                      {p}
                    </Mono>
                  ))}
                </div>
                <div className={styles.pcardFoot}>
                  <Mono className={styles.pcardHost}>signal.creos-labs.com</Mono>
                  <TryLink product="signal">Try Signal →</TryLink>
                </div>
              </article>

              {/* OUTLIER */}
              <article className={styles.pcard}>
                <div className={styles.pcardTop}>
                  <div className={styles.pcardTitleBox}>
                    <Mono className={styles.pcardKicker}>02 · Competitive content intelligence</Mono>
                    <h3 className={cx(styles.disp, styles.pcardTitle)}>Outlier</h3>
                  </div>
                  <Emoji className={styles.pcardEmoji}>🔭</Emoji>
                </div>
                <p className={styles.pcardDesc}>
                  Watch the creators you care about and catch the posts that break out <span>— transcribed and ready to learn from.</span>
                </p>

                <div className={cx(styles.preview, styles.watch)}>
                  <div className={styles.watchHead}>
                    <Mono>
                      Watchlist · vs<span className={styles.deskOnly}> creator</span> median
                    </Mono>
                    <Mono className={styles.watchBadge}>1 outlier</Mono>
                  </div>
                  {WATCHLIST.map((w) => (
                    <div key={w.handle} className={cx(styles.watchRow, w.hot && styles.watchRowHot)}>
                      <div className={styles.watchLine}>
                        <Avatar>{w.who}</Avatar>
                        <div className={styles.watchText}>
                          <span>{w.handle}</span>
                          <span>{w.quote}</span>
                        </div>
                        <span className={cx(styles.disp, styles.watchMult, w.hot && styles.watchMultHot)}>{w.mult}</span>
                      </div>
                      <div className={styles.meter} aria-hidden="true">
                        <div className={cx(styles.meterFill, w.hot && styles.meterFillHot)} style={{ width: `${w.fill}%` }} />
                        <div className={styles.meterMark} style={{ left: "15%" }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className={styles.pillRow}>
                  {PILLS_OUTLIER.map((p) => (
                    <Mono key={p} className={styles.pillTag}>
                      {p}
                    </Mono>
                  ))}
                </div>
                <div className={styles.pcardFoot}>
                  <Mono className={styles.pcardHost}>outlier.creos-labs.com</Mono>
                  <TryLink product="outlier">Try Outlier →</TryLink>
                </div>
              </article>
            </div>
          </div>
        </section>

        <IntegrationsBand />

        <section className={cx(styles.wrap, styles.closeHome)}>
          <div className={styles.closeAvatars} aria-hidden="true">
            <Avatar>👩🏻</Avatar>
            <Avatar>🧔🏾</Avatar>
            <Avatar className={styles.avatarHot}>🤝</Avatar>
            <Avatar>👩🏼‍🦰</Avatar>
            <Avatar>👨🏻‍🦱</Avatar>
          </div>
          <h2 className={cx(styles.disp, styles.h2Close)}>
            Ready to see what’s working<Accent>?</Accent>
          </h2>
          <a href="#products" className={styles.closeBtn}>
            Explore products
          </a>
        </section>
      </main>
      <SiteFooter variant="home" />
    </div>
  );
}
