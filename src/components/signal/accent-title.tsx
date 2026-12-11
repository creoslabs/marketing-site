import styles from "./accent-title.module.css";

// A page title's last word in the accent (Figma: "SCORE YOUR NEXT <creative>", "CREATIVE <library>"). The capitals and tracking come from the
// heading's own class; this only marks the word. A one-word title is left plain, as the file draws "INTEGRATIONS".
export function AccentTitle({ children }: { children: string }) {
  const words = children.trim().split(/\s+/);
  if (words.length < 2) return <>{children}</>;
  const last = words.pop();
  return (
    <>
      {words.join(" ")} <span className={styles.accent}>{last}</span>
    </>
  );
}
