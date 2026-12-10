import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Alert, AppMain, Button, Card, CardHead, Chip, PageHeader, StatusBadge, StatsRow, appStyles as s } from "@/components/app/ui";
import { SettingsRow, SettingsSection } from "@/components/app/settings";
import { EmptyState } from "@/components/ws-empty-state";
import { RowListSkeleton } from "@/components/app/skeletons";
import { Preview } from "../design-system/preview";
import { SignalFrame } from "../signal-frame";
import { TabsDemo } from "./tabs-demo";
import g from "./signal-system.module.css";

export const metadata: Metadata = { title: "Signal design system preview", robots: { index: false, follow: false } };

const SURFACES = ["ground", "sidebar", "inset", "field", "panel", "raised", "tile", "hover", "active"] as const;
const INKS: Array<[string, string]> = [
  ["--sg-ink-strong", "strong"],
  ["--ws-ink", "ink"],
  ["--ws-ink-60", "secondary"],
  ["--sg-ink-label", "label"],
  ["--sg-ink-muted", "muted (AA)"],
  ["--ws-ink-45", "file-muted"],
];
const TYPE: Array<[string, string, string]> = [
  ["display", "Score your next creative", "-0.8px"],
  ["title", "Fall Capsule · Hero 15s", "-0.5px"],
  ["heading", "Drop your creative here", "0"],
  ["body-strong", "Northline Studio", "0"],
  ["body", "Upload an ad and get platform-specific feedback.", "0"],
  ["label", "Primary platform", "0"],
  ["control", "Run analysis", "0"],
  ["caption", "42 analyses used this month", "0"],
  ["micro", "MP4, MOV, JPG, PNG or GIF · Up to 500 MB", "0"],
  ["overline", "WORKSPACE", "0.7px"],
  ["eyebrow", "NEW ANALYSIS", "1.3px"],
];

// A development-only reference sheet of the Signal tokens and the shared components as they render in Signal's theme, inside the real
// shell. Used to check the design system visually without a session. 404 in production.
export default function SignalSystemPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <SignalFrame>
      <AppMain>
        <div className={g.page}>
          <PageHeader eyebrow="Development preview" line1="Signal design system" sub="Tokens and shared components as they render in Signal's theme." />

          <section className={g.block}>
            <h2 className={g.h2}>Surfaces</h2>
            <div className={g.swatches}>
              {SURFACES.map((n) => (
                <div key={n} className={g.swatch}>
                  <span className={g.chip} style={{ background: `var(--sg-surface-${n})` }} />
                  <span className={g.cap}>surface-{n}</span>
                </div>
              ))}
              <div className={g.swatch}>
                <span className={g.chip} style={{ background: "var(--ws-card-bg)" }} />
                <span className={g.cap}>ws-card-bg</span>
              </div>
            </div>
            <div className={g.swatches}>
              {INKS.map(([v, n]) => (
                <div key={v} className={g.swatch}>
                  <span className={g.ink} style={{ color: `var(${v})` }}>
                    Aa
                  </span>
                  <span className={g.cap}>{n}</span>
                </div>
              ))}
              {(["accent", "success", "amber", "error"] as const).map((n) => (
                <div key={n} className={g.swatch}>
                  <span className={g.chip} style={{ background: `var(--ws-${n})` }} />
                  <span className={g.cap}>{n}</span>
                </div>
              ))}
            </div>
          </section>

          <section className={g.block}>
            <h2 className={g.h2}>Type roles</h2>
            <div className={g.types}>
              {TYPE.map(([role, sample, tracking]) => (
                <div key={role} className={g.typeRow}>
                  <span className={g.cap}>{role}</span>
                  <span style={{ font: `var(--sg-type-${role})`, letterSpacing: tracking, color: "var(--ws-ink)" }}>{sample}</span>
                </div>
              ))}
            </div>
          </section>

          <section className={g.block}>
            <h2 className={g.h2}>Buttons</h2>
            <div className={g.row}>
              <Button variant="primary" icon="plus">
                New analysis
              </Button>
              <Button variant="ghost">Choose file</Button>
              <Button variant="danger">Delete</Button>
              <Button variant="link">Link</Button>
              <Button variant="primary" disabled>
                Disabled
              </Button>
              <Button variant="primary" size="sm">
                Small
              </Button>
            </div>
          </section>

          <section className={g.block}>
            <h2 className={g.h2}>Tabs</h2>
            <TabsDemo />
          </section>

          <section className={g.block}>
            <h2 className={g.h2}>Controls</h2>
            <Preview />
          </section>

          <section className={g.block}>
            <h2 className={g.h2}>Status and chips</h2>
            <div className={g.row}>
              <StatusBadge tone="good">Strong</StatusBadge>
              <StatusBadge tone="amber">Opportunity</StatusBadge>
              <StatusBadge tone="bad">Weak</StatusBadge>
              <StatusBadge tone="neutral" unverified>
                Unable to verify
              </StatusBadge>
              <Chip variant="outline">Outline</Chip>
              <Chip variant="soft">Soft</Chip>
              <Chip variant="accent">Accent</Chip>
            </div>
          </section>

          <section className={g.block}>
            <h2 className={g.h2}>Surfaces and rows</h2>
            <div className={g.grid}>
              <Card>
                <CardHead label="Card" />
                <p className={g.p}>The shared Card in the Signal theme.</p>
              </Card>
              <StatsRow stats={[{ label: "Analyses", value: "42", note: "this month", accent: true }, { label: "Average", value: "78" }]} />
              <Alert title="Alert">Something needs attention before this can continue.</Alert>
            </div>
            <SettingsSection title="Settings section" description="Intro on the left, rows on the right.">
              <SettingsRow label="Workspace name">Northline Studio</SettingsRow>
              <SettingsRow label="Plan" muted>
                Pro
              </SettingsRow>
            </SettingsSection>
          </section>

          <section className={g.block}>
            <h2 className={g.h2}>Empty and loading</h2>
            <div className={g.grid}>
              <Card>
                <EmptyState title="Nothing here yet" description="When there is something to show it appears here." action={<Button variant="primary">Do the next thing</Button>} />
              </Card>
              <RowListSkeleton rows={3} height={48} />
            </div>
          </section>

          <p className={s.mono} style={{ color: "var(--sg-ink-muted)" }}>
            Development only. Returns 404 in production.
          </p>
        </div>
      </AppMain>
    </SignalFrame>
  );
}
