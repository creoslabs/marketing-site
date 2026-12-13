import Image, { type StaticImageData } from "next/image";
import styles from "./site.module.css";
import { Mono, cx } from "./ui";

// A screenshot of the product, as it is. Always says what the data is: the pictures on the public site are made from the product's own
// synthetic example data (never a customer's work), and the caption says so. Sized by its own dimensions, so nothing shifts as it loads.
export function Shot({ src, alt, caption, tone = "dark", priority = false, className }: { src: StaticImageData; alt: string; caption?: string; tone?: "dark" | "light"; priority?: boolean; className?: string }) {
  return (
    <figure className={cx(styles.shot, tone === "light" && styles.shotOnLight, className)}>
      <Image src={src} alt={alt} className={styles.shotImg} sizes="(max-width: 900px) 100vw, 640px" priority={priority} placeholder="empty" />
      {caption && <Mono className={cx(styles.shotCap, tone === "light" && styles.shotCapLight)}>{caption}</Mono>}
    </figure>
  );
}
