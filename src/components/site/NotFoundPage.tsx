import Link from "next/link";
import styles from "./site.module.css";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { Accent, Asterisk, Eyebrow, cx } from "./ui";

// The page for an address that doesn't exist, in the site's own style: the header and footer every public page has, the mark in its ring, the
// big capitals heading with its accent word, one line saying what happened, and the ways back (home first, then each product).
export function NotFoundPage() {
  return (
    <div className={styles.site}>
      <SiteHeader fromRoot />
      <main>
        <section className={cx(styles.wrap, styles.closeProd)} aria-labelledby="not-found-title">
          <div className={styles.closeHub}>
            <Asterisk size={48} />
          </div>
          <Eyebrow>404 · Not found</Eyebrow>
          <h1 id="not-found-title" className={cx(styles.disp, styles.h2CloseProd)}>
            Page not <Accent>found.</Accent>
          </h1>
          <p className={styles.closeSub}>The page you’re looking for doesn’t exist or has moved.</p>
          <div className={styles.ctaRow} style={{ justifyContent: "center" }}>
            <Link href="/" className={cx(styles.btn, styles.btnAccent, styles.btnMobFull)}>
              Back to home
            </Link>
            <Link href="/products/signal" className={cx(styles.btn, styles.btnPaper, styles.btnMobFull)}>
              Explore Signal
            </Link>
            <Link href="/products/outlier" className={cx(styles.btn, styles.btnPaper, styles.btnMobFull)}>
              Explore Outlier
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter variant="product" />
    </div>
  );
}
