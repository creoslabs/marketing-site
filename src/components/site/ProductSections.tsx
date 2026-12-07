import type { ReactNode } from "react";
import styles from "./site.module.css";
import { Accent, Asterisk, Avatar, AvatarStack, Eyebrow, Mono, TEAMS_HREF, cx } from "./ui";
import { GetCreosForm } from "@/components/GetCreosForm";
import { AGENCY_VALUE, COMPARE, ENTERPRISE, EVERY_PLAN, PRICE_BASIS, PRO_PER_CLIENT, PRO_PRICE, PRO_WORKSPACES, SIGNAL_PLANS, WORKSPACE_POINTS } from "./signal-plans";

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

function Tick({ className }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="9" fill="currentColor" opacity="0.16" />
      <path d="M5.2 9.3 7.8 11.9 12.8 6.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CompareCell({ cell }: { cell: boolean | string | { soon: true } }) {
  if (cell === true) return <Tick className={styles.cmpTick} />;
  if (cell === false) return <span className={styles.cmpNo} aria-label="Not included">—</span>;
  if (typeof cell === "string") return <span>{cell}</span>;
  return <Mono className={styles.planSoon}>Soon</Mono>;
}

// Signal's pricing: plans scale with the number of brands served and the total
// analyses needed, never with the number of people. Allowances are pooled
// across the whole account.
export function SignalPlans({ salesHref }: { salesHref: string }) {
  return (
    <>
      <section id="pricing" className={styles.plansSec}>
        <div className={styles.plansWrap}>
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
              <div key={p.id} className={cx(styles.plan, p.featured && styles.planFeatured)}>
                <div className={styles.planTop}>
                  <span className={cx(styles.disp, styles.planName)}>{p.name}</span>
                  {p.featured && <Mono className={styles.planTag}>Recommended</Mono>}
                </div>
                <p className={styles.planBlurb}>{p.blurb}</p>

                <div className={styles.planPrice}>
                  <span className={styles.disp}>A${p.price}</span>
                  <span>/ month</span>
                </div>

                <div className={styles.planStats}>
                  <div>
                    <span className={cx(styles.disp, styles.planStatNum)}>{p.workspaces}</span>
                    <Mono className={styles.planStatLbl}>Brand {p.workspaces === 1 ? "workspace" : "workspaces"}</Mono>
                  </div>
                  <div>
                    <span className={cx(styles.disp, styles.planStatNum)}>{p.analyses}</span>
                    <Mono className={styles.planStatLbl}>{p.pooled ? "Shared analyses a month" : "Analyses a month"}</Mono>
                  </div>
                </div>

                <div className={styles.planIncl}>
                  <Mono className={styles.planInclLbl}>What&apos;s included</Mono>
                  <ul className={styles.planList}>
                    {p.included.map((f) => (
                      <li key={f.text}>
                        <Tick className={styles.planTick} />
                        <span>
                          {f.text}
                          {f.soon && <Mono className={styles.planSoon}>Soon</Mono>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a href="#access" className={cx(styles.btn, p.featured ? styles.btnInk : styles.btnOutline, styles.btnMobFull)}>
                  Request early access
                </a>
              </div>
            ))}
          </div>

          <details className={styles.compare}>
            <summary className={styles.compareBtn}>
              <span>Compare all features</span>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <path d="M3 5.2 7 9l4-3.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </summary>
            <div className={styles.cmpScroll}>
              <table className={styles.cmp}>
                <thead>
                  <tr>
                    <th scope="col">
                      <span className={styles.srOnly}>Feature</span>
                    </th>
                    {SIGNAL_PLANS.map((p) => (
                      <th key={p.id} scope="col" className={cx(p.featured && styles.cmpFeat)}>
                        <span className={styles.disp}>{p.name}</span>
                        <span className={styles.cmpPrice}>A${p.price} / month</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                {COMPARE.map((g) => (
                  <tbody key={g.title}>
                    <tr>
                      <th scope="colgroup" colSpan={4} className={styles.cmpGroup}>
                        {g.title}
                      </th>
                    </tr>
                    {g.rows.map((r) => (
                      <tr key={r.label}>
                        <th scope="row">{r.label}</th>
                        {r.cells.map((c, i) => (
                          <td key={i} className={cx(SIGNAL_PLANS[i].featured && styles.cmpFeat)}>
                            <CompareCell cell={c} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          </details>

          <div className={styles.enterprise}>
            <div className={styles.entHead}>
              <span className={cx(styles.disp, styles.planName)}>{ENTERPRISE.name}</span>
              <p className={styles.planBlurb}>{ENTERPRISE.blurb}</p>
              <span className={cx(styles.disp, styles.entPrice)}>Custom pricing</span>
            </div>
            <ul className={styles.entList}>
              {ENTERPRISE.points.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <a href={salesHref} className={cx(styles.btn, styles.btnOutline, styles.btnMobFull)}>
              Contact sales
            </a>
          </div>

          <div className={styles.plansNotes}>
            <div>
              <Mono className={styles.noteLbl}>Pooled allowance</Mono>
              <p>
                Your monthly analysis allowance is shared across all brand workspaces, so your team can use it wherever it&apos;s needed most. It isn&apos;t split between workspaces.
              </p>
            </div>
            <div>
              <Mono className={styles.noteLbl}>No per-seat fees</Mono>
              <p>Unlimited team members on every plan. You&apos;re never charged for the number of people using Signal.</p>
            </div>
            <div>
              <Mono className={styles.noteLbl}>Currency and GST</Mono>
              <p>{PRICE_BASIS}</p>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.everySec}>
        <div className={styles.plansWrap}>
          <div className={styles.everyHead}>
            <h2 className={cx(styles.disp, styles.h3Plans)}>
              Every plan. <Accent>The full picture.</Accent>
            </h2>
          </div>
          <ul className={styles.everyList}>
            {EVERY_PLAN.map((f) => (
              <li key={f.text}>
                {f.text}
                {f.soon && <Mono className={styles.planSoon}>Coming soon</Mono>}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={cx(styles.wsValueSec, styles.secLight)}>
        <div className={styles.plansWrap}>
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
        <div className={styles.plansWrap}>
          <div className={styles.agencyTop}>
            <div className={styles.agencyCopy}>
              <Eyebrow>For agencies</Eyebrow>
              <h2 className={cx(styles.disp, styles.h2)}>
                Expand your services. <Accent>Not your headcount.</Accent>
              </h2>
              <p className={cx(styles.leadD, styles.plansLead)}>
                Give performance and creative agencies a way to deliver strategic creative assessments, white-label reports and pre-launch quality assurance, as part of the services you already sell or as a new billable offering.
              </p>
            </div>
            <div className={styles.agencyCalc}>
              <Mono className={styles.agencyCalcLbl}>Agency Pro</Mono>
              <span className={cx(styles.disp, styles.agencyCalcNum)}>A${PRO_PER_CLIENT}</span>
              <span className={styles.agencyCalcText}>per client, per month, when all {PRO_WORKSPACES} brand workspaces are in use.</span>
              <Mono className={styles.agencyCalcSum}>A${PRO_PRICE} ÷ {PRO_WORKSPACES} workspaces</Mono>
            </div>
          </div>
          <ol className={styles.agencyProps}>
            {AGENCY_VALUE.map((v, i) => (
              <li key={v.title}>
                <Mono className={styles.agencyPropNum}>{String(i + 1).padStart(2, "0")}</Mono>
                <span className={styles.agencyPropTitle}>{v.title}</span>
                <span className={styles.agencyPropBody}>{v.body}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
