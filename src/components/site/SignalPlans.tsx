import styles from "./site.module.css";
import { Accent, Eyebrow, Mono, cx } from "./ui";
import {
  AGENCY_PER_CLIENT,
  AGENCY_VALUE,
  AGENCY_WORKSPACES,
  COMING_SOON,
  COMPARE,
  ENTERPRISE,
  PER_CLIENT_RANGE,
  PLAN_ASSURANCES,
  PRICE_BASIS,
  PRO_PER_CLIENT,
  PRO_WORKSPACES,
  SIGNAL_PLANS,
  WORKSPACE_POINTS,
  perClient,
  type Cell,
  type PlanCard,
} from "./signal-plans";

function Tick({ className }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="9" fill="currentColor" opacity="0.16" />
      <path d="M5.2 9.3 7.8 11.9 12.8 6.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CompareCell({ cell }: { cell: Cell }) {
  if (cell === true) return <Tick className={styles.cmpTick} />;
  if (cell === false) return <span className={styles.cmpNo} aria-label="Not included">—</span>;
  return <span>{cell}</span>;
}

const WORDS = ["", "one", "two", "three", "four", "five"];

// What the plan works out to per brand when every workspace is in use. Shown as
// context for the price above it, never as a second price.
function PerClient({ plan }: { plan: PlanCard }) {
  if (plan.workspaces < 2) return null;
  const count = WORDS[plan.workspaces] ?? String(plan.workspaces);
  return (
    <div className={styles.perClient}>
      <Mono className={styles.perClientLbl}>Works out to</Mono>
      <span className={cx(styles.disp, styles.perClientNum)}>A${perClient(plan)}</span>
      <span className={styles.perClientText}>
        per client, per month when all {count} workspaces are in use. Included in the plan price.
      </span>
    </div>
  );
}

// Signal's pricing: plans scale with the number of brands served and the total
// analyses needed, never with the number of people. Allowances are pooled across
// the whole account.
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
                <Mono className={styles.planTagline}>{p.tagline}</Mono>
                <p className={styles.planValue}>{p.headline}</p>
                <p className={styles.planBlurb}>
                  {p.audience} {p.value}
                </p>

                <div className={styles.planPrice}>
                  <span className={styles.disp}>A${p.price}</span>
                  <span>/ month</span>
                </div>

                <div className={styles.planStats}>
                  <div>
                    <span className={cx(styles.disp, styles.planStatNum)}>{p.workspaces}</span>
                    <Mono className={styles.planStatLbl}>Dedicated brand {p.workspaces === 1 ? "workspace" : "workspaces"}</Mono>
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
                        <span>{f.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <PerClient plan={p} />

                <a href="#access" className={cx(styles.btn, p.featured ? styles.btnInk : styles.btnOutline, styles.btnMobFull)}>
                  Request early access
                </a>
              </div>
            ))}
          </div>

          <div className={styles.plansNotes}>
            <p className={styles.poolNote}>
              Your monthly analysis allowance is shared across all your brand workspaces, giving your team the flexibility to allocate usage wherever it&apos;s needed most.
            </p>
            <ul className={styles.assure}>
              {PLAN_ASSURANCES.map((t) => (
                <li key={t}>
                  <Tick className={styles.planTick} />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
            <Mono className={styles.gstLine}>{PRICE_BASIS}</Mono>
            <p className={styles.soonNote}>On the way for every plan: {COMING_SOON.join(" and ")}.</p>
          </div>

          <div className={styles.enterprise}>
            <div className={styles.entHead}>
              <Mono className={styles.entLbl}>Enterprise · Custom pricing</Mono>
              <span className={cx(styles.disp, styles.entTitle)}>{ENTERPRISE.headline}</span>
              <p className={styles.planBlurb}>{ENTERPRISE.copy}</p>
            </div>
            <ul className={styles.entList}>
              {ENTERPRISE.points.map((t) => (
                <li key={t}>
                  <Tick className={styles.planTick} />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
            <a href={salesHref} className={cx(styles.btn, styles.btnOutline, styles.btnMobFull)}>
              Contact sales
            </a>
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
                <span className={styles.wsPointTitle}>{w.title}</span>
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
                Expand your service offering. <Accent>Not your headcount.</Accent>
              </h2>
              <p className={cx(styles.leadD, styles.plansLead)}>
                Turn creative intelligence into additional client value. Deliver strategic creative assessments, actionable revision briefs and professional white-label reports under your own agency brand.
              </p>
              <p className={cx(styles.leadD, styles.plansLead)}>
                Introduce creative quality assurance as a new billable service, or enhance the value of your existing client retainers.
              </p>
            </div>
            <div className={styles.agencyCalc}>
              <Mono className={styles.agencyCalcLbl}>Agency Pro at full use</Mono>
              <span className={cx(styles.disp, styles.agencyCalcNum)}>A${PRO_PER_CLIENT}</span>
              <span className={styles.agencyCalcText}>per client, per month, when all {PRO_WORKSPACES} brand workspaces are in use.</span>
              <div className={styles.agencyCalcAlt}>
                <span className={cx(styles.disp, styles.agencyCalcAltNum)}>A${AGENCY_PER_CLIENT}</span>
                <span>on Agency, with {AGENCY_WORKSPACES} workspaces.</span>
              </div>
              <Mono className={styles.agencyCalcSum}>{PER_CLIENT_RANGE} per brand, per month</Mono>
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
