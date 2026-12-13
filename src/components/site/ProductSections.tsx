import type { ReactNode } from "react";
import styles from "./site.module.css";
import { Accent, Asterisk, AvatarStack, Eyebrow, Mono, TEAMS_HREF, cx } from "./ui";
import { GetCreosForm } from "@/components/GetCreosForm";

type Product = "outlier" | "signal";

const PRODUCTS: Record<Product, { name: string }> = {
  outlier: { name: "Outlier" },
  signal: { name: "Signal" },
};

// Early-access section: invite-only while the products are being tested. (The Signal page also shows its plans and prices above this,
// so a visitor can see what they would be asking for; the plans' own buttons point here.) The card is the one place a visitor leaves
// their email. The words are on the left and the form on the right; they stack, words first, when the page is narrow.
export function PricingSection({ product, teamsCopy }: { product: Product; teamsCopy: string }) {
  return (
    <section id="access" className={styles.pricingSec}>
      <div className={styles.wrap}>
        <div className={styles.priceRow}>
          <div className={styles.priceCopy}>
            <Eyebrow>Early access</Eyebrow>
            <h2 className={cx(styles.disp, styles.h2)}>
              {PRODUCTS[product].name} is <span style={{ whiteSpace: "nowrap" }}>invite-only</span> <Accent>while we test.</Accent>
            </h2>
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
