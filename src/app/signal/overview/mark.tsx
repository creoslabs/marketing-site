import s from "./overview.module.css";

// A workspace's identity: its configured logo where there is one, otherwise its initial. Decorative (the name is always beside it).
export function Mark({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const initial = (name.trim()[0] ?? "?").toUpperCase();
  return (
    <span className={s.mark} aria-hidden="true">
      {logoUrl ? (
        // A signed storage URL of a small logo; next/image would need the storage host configured for no benefit at 28px.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" />
      ) : (
        initial
      )}
    </span>
  );
}
