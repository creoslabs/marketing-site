import type { ReactNode } from "react";
import styles from "./site.module.css";
import { Accent, Asterisk, Avatar, AvatarStack, Eyebrow, Mono, TEAMS_HREF, cx } from "./ui";
import { GetCreosForm } from "@/components/GetCreosForm";
import { PRICE_BASIS, PRO_PER_CLIENT, SIGNAL_PLANS, WORKSPACE_POINTS } from "./signal-plans";

type Product = "outlier" | "signal";

const PRODUCTS: Record<Product, { name: string; blurb: string; emoji: string }> = {
  outlier: { name: "Outlier", blurb: "Content intelligence", emoji: "🔭" },
  signal: { name: "Signal", blurb: "Creative analysis", emoji: "🎯" },
};

// Early-access section: invite-only while the products are being tested, so
// no pricing is shown anywhere. The three rows say what an invitation covers;
// the card is the one place a visitor leaves their email.
export function PricingSection({ product, teamsCopy }: { product: Product; teamsCopy: string }) {
  const other: Product = product === "outlier" ? "signal" : "outlier";
  const rows = [PRODUCTS[product], PRODUCTS[other]];

  return (
    <section id="access" className={styles.pricingSec}>
      <div className={styles.wrap}>
        <Eyebrow>Early access</Eyebrow>
        <h2 className={cx(styles.disp, styles.h2)}>
          {PRODUCTS[product].name} is invite-only <Accent>while we test.</Accent>
        </h2>
        <div className={styles.priceRow}>
          <div className={styles.includes}>
            {rows.map((r) => (
              <div key={r.name} className={styles.include}>
                <Avatar>{r.emoji}</Avatar>
                <div className={styles.includeText}>
                  <span className={styles.disp}>{r.name}</span>
                  <span>{r.blurb}</span>
                </div>
                <Mono className={styles.includeTag}>Early access</Mono>
              </div>
            ))}
            <div className={cx(styles.include, styles.includeLab)}>
              <Avatar>🧪</Avatar>
              <div className={styles.includeText}>
                <span className={styles.disp}>???</span>
                <span>Something new is forming in the lab</span>
              </div>
              <Mono className={styles.includeTag}>Next in line</Mono>
            </div>
          </div>

          <div className={styles.priceCol}>
            <div className={styles.priceCard}>
              <Mono>Early access</Mono>
              <div className={styles.priceAmt}>
                <span className={styles.disp}>By invitation</span>
              </div>
              <p className={styles.priceNote}>We&apos;re letting people in a few at a time. Leave your email and we&apos;ll be in touch when a spot opens.</p>
              <GetCreosForm />
              <Mono className={styles.priceFine}>Limited spots while we test.</Mono>
            </div>
          </div>
        </div>

        <div className={styles.teams}>
          <div className={styles.teamsLeft}>
            <AvatarStack people={["👩🏻", "🧔🏾", "👩🏼‍🦰"]} />
            <span>{teamsCopy}</span>
          </div>
          <a href={TEAMS_HREF} className={styles.teamsLink}>
            Talk to us →
          </a>
        </div>
      </div>
    </section>
  );
}

export function ProductClose({ children, sub }: { children: ReactNode; sub: string }) {
  return (
    <section className={cx(styles.wrap, styles.closeProd)}>
      <div className={styles.closeHub}>
        <Asterisk size={48} />
      </div>
      <h2 className={cx(styles.disp, styles.h2CloseProd)}>{children}</h2>
      <p className={styles.closeSub}>{sub}</p>
      <a href="#access" className={cx(styles.btn, styles.btnAccent, styles.btnMobFull)}>
        Request early access
      </a>
    </section>
  );
}

// Signal's pricing: four plans that scale with the number of brands served and
// the total analyses needed, never with the number of people. Allowances are
// pooled across the whole account.
export function SignalPlans({ salesHref }: { salesHref: string }) {
  return (
    <>
      <section id="pricing" className={styles.plansSec}>
        <div className={styles.wrap}>
          <Eyebrow>Pricing</Eyebrow>
          <div className={styles.plansHead}>
            <h2 className={cx(styles.disp, styles.h2)}>
              Better creative. <Accent>At every scale.</Accent>
            </h2>
            <p className={cx(styles.leadD, styles.plansLead)}>
              Creative intelligence that scales with your business. For individual brands, ambitious agencies and everything in between.
            </p>
          </div>

          <div className={styles.plansGrid}>
            {SIGNAL_PLANS.map((p) => (
              <div key={p.id} className={cx(styles.plan, p.recommended && styles.planHot)}>
                {p.recommended && <Mono className={styles.planTag}>Recommended</Mono>}
                <span className={cx(styles.disp, styles.planName)}>{p.name}</span>
                <p className={styles.planBlurb}>{p.blurb}</p>
                <div className={styles.planPrice}>
                  {p.price !== null ? (
                    <>
                      <span className={styles.disp}>A${p.price}</span>
                      <span>/ month</span>
                    </>
                  ) : (
                    <span className={cx(styles.disp, styles.planPriceText)}>Custom pricing</span>
                  )}
                </div>

                <div className={styles.planStats}>
                  <div>
                    <span className={cx(styles.disp, styles.planStatNum)}>{p.workspaces}</span>
                    <Mono className={styles.planStatLbl}>{p.workspaces === "1" ? "Brand workspace" : "Brand workspaces"}</Mono>
                  </div>
                  <div>
                    <span className={cx(styles.disp, styles.planStatNum)}>{p.analyses}</span>
                    <Mono className={styles.planStatLbl}>{p.pooled ? "Shared analyses / month" : "Analyses / month"}</Mono>
                  </div>
                </div>

                <ul className={styles.planList}>
                  {p.features.map((f) => (
                    <li key={f.text}>
                      {f.text}
                      {f.soon && <Mono className={styles.planSoon}>Coming soon</Mono>}
                    </li>
                  ))}
                </ul>

                <a href={p.cta.href === "sales" ? salesHref : p.cta.href} className={cx(styles.btn, p.recommended ? styles.btnAccent : styles.btnOutline, styles.btnMobFull)}>
                  {p.cta.label}
                </a>
              </div>
            ))}
          </div>

          <div className={styles.plansFoot}>
            <p>
              Your monthly analysis allowance is shared across all brand workspaces, giving your team the flexibility to allocate usage wherever it&apos;s needed most. Unlimited team members on every plan.
            </p>
            <p>
              Analysis allowances are pooled across the whole organisation. They are not allocated to each workspace individually.
            </p>
            <Mono className={styles.plansGst}>{PRICE_BASIS}</Mono>
          </div>
        </div>
      </section>

      <section className={cx(styles.wsValueSec, styles.secLight)}>
        <div className={styles.wrap}>
          <Eyebrow tone="light">Brand workspaces</Eyebrow>
          <div className={styles.plansHead}>
            <h2 className={cx(styles.disp, styles.h2)}>
              Every brand deserves <span style={{ color: "var(--label-l)" }}>its own Signal.</span>
            </h2>
            <p className={cx(styles.leadL, styles.plansLead)}>
              Manage your entire client portfolio from one account, without mixing creative history, brand standards or benchmarks.
            </p>
          </div>
          <ul className={styles.wsPoints}>
            {WORKSPACE_POINTS.map((w) => (
              <li key={w.title}>
                <span className={styles.wsPointTitle}>
                  {w.title}
                  {w.soon && <Mono className={styles.planSoonLight}>Coming soon</Mono>}
                </span>
                <span className={styles.wsPointBody}>{w.body}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.agencySec}>
        <div className={styles.wrap}>
          <Eyebrow>For agencies</Eyebrow>
          <div className={styles.plansHead}>
            <h2 className={cx(styles.disp, styles.h2)}>
              Expand your service offering. <Accent>Not your headcount.</Accent>
            </h2>
            <p className={cx(styles.leadD, styles.plansLead)}>
              Deliver creative quality assurance, strategic recommendations and white-label reporting under your own agency brand. Introduce creative intelligence as a standalone billable service, or enhance the value of your existing retainers.
            </p>
          </div>
          <div className={styles.agencyCalc}>
            <span className={cx(styles.disp, styles.agencyCalcNum)}>~A${PRO_PER_CLIENT}</span>
            <span className={styles.agencyCalcText}>
              per client, per month, on Agency Pro when all 15 brand workspaces are in use.
            </span>
          </div>
        </div>
      </section>
    </>
  );
}
