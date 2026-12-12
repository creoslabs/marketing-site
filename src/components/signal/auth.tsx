import type { ReactNode } from "react";
import Link from "next/link";
import { BrandLockup } from "@/components/brand";
import { FollowSystemTheme } from "@/components/app/follow-system-theme";
import a from "./auth.module.css";

// Signal's frame for sign-in, password reset and invitations: Creos Labs lockup in a 72px bar, one centred form column, no panel.
// Server-compatible. Pattern and values: references/layout-and-patterns.md ("Focused task"), first-time setup frames.

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className={`ws ws-signal ${a.page}`} suppressHydrationWarning>
      <FollowSystemTheme />
      <header className={a.header}>
        <Link href="/" aria-label="Creos Labs home" className={a.home}>
          {/* The lockup is drawn for a dark ground and for a light one; the theme shows the right one. */}
          <BrandLockup height={22} className={a.lockDark} />
          <BrandLockup height={22} light className={a.lockLight} />
        </Link>
      </header>
      <main className={a.main}>
        <div className={a.column}>{children}</div>
      </main>
    </div>
  );
}

// Optional accent kicker, the page title (the screen's one heading) and one sentence.
export function AuthIntro({ kicker, title, lede }: { kicker?: string; title: ReactNode; lede?: ReactNode }) {
  return (
    <div className={a.intro}>
      {kicker && <p className={a.kicker}>{kicker}</p>}
      <h1 className={a.title}>{title}</h1>
      {lede && <p className={a.lede}>{lede}</p>}
    </div>
  );
}

export function AuthForm({ children, onSubmit, label }: { children: ReactNode; onSubmit?: React.FormEventHandler<HTMLFormElement>; label: string }) {
  return (
    <form className={a.form} onSubmit={onSubmit} aria-label={label} noValidate={false}>
      {children}
    </form>
  );
}

export function AuthFields({ children }: { children: ReactNode }) {
  return <div className={a.fields}>{children}</div>;
}

export function AuthLinks({ children }: { children: ReactNode }) {
  return <p className={a.links}>{children}</p>;
}

export function AuthLink({ href, children, strong, target }: { href: string; children: ReactNode; strong?: boolean; target?: string }) {
  return (
    <Link href={href} target={target} className={`${a.link} ${strong ? a.linkStrong : ""}`}>
      {children}
    </Link>
  );
}

// A failure the person can act on: red text, announced. Pass nothing to render nothing.
export function AuthError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p className={`${a.message} ${a.error}`} role="alert">
      {children}
    </p>
  );
}

// A neutral result that is not an error ("check your email").
export function AuthStatus({ children }: { children: ReactNode }) {
  return (
    <p className={`${a.message} ${a.status}`} role="status">
      {children}
    </p>
  );
}

export function AuthNote({ children }: { children: ReactNode }) {
  return <p className={a.note}>{children}</p>;
}
