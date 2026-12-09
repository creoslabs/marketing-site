import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Alert, Button, Card, CardHead, Chip, PageHeader, StatusBadge, appStyles as s } from "@/components/app/ui";
import { EmptyState } from "@/components/ws-empty-state";
import { RowListSkeleton } from "@/components/app/skeletons";
import { Preview } from "./preview";

export const metadata: Metadata = { title: "Design system preview", robots: { index: false, follow: false } };

// A development-only sheet of the shared primitives on the shared surface that Signal, Outlier and /workspace all use.
// It does not exist in production: the route returns 404 there. Used to check shared changes visually without a session.
export default function DesignSystemPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="ws" style={{ minHeight: "100vh", padding: "32px clamp(16px,3.2vw,40px)" }}>
      <div style={{ maxWidth: 1240, margin: "0 auto", display: "flex", flexDirection: "column", gap: 32 }}>
        <PageHeader eyebrow="Development preview" line1="Design system" sub="Shared primitives, as used by Signal, Outlier and the workspace pages." />

        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Buttons</h2>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <Button variant="primary">Primary</Button>
            <Button variant="paper">Paper</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="ink">Ink</Button>
            <Button variant="danger">Danger</Button>
            <Button variant="link">Link</Button>
            <Button variant="primary" disabled>
              Disabled
            </Button>
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <Button variant="primary" size="sm">
              Small primary
            </Button>
            <Button variant="ghost" size="sm" icon="copy">
              Small with icon
            </Button>
          </div>
        </section>

        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Controls</h2>
          <Preview />
        </section>

        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Status</h2>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <StatusBadge tone="good">Strong</StatusBadge>
            <StatusBadge tone="amber">Opportunity</StatusBadge>
            <StatusBadge tone="bad">Weak</StatusBadge>
            <StatusBadge tone="neutral" unverified>
              Unable to verify
            </StatusBadge>
            <StatusBadge tone="neutral">Not applicable</StatusBadge>
            <Chip variant="outline">Outline</Chip>
            <Chip variant="soft">Soft</Chip>
            <Chip variant="accent">Accent</Chip>
            <Chip variant="fail">Fail</Chip>
          </div>
        </section>

        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Surfaces</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
            <Card>
              <CardHead label="Card" />
              <p style={{ margin: 0, color: "var(--ws-ink-60)", fontSize: 14 }}>A flat surface separated by a hairline.</p>
            </Card>
            <Card paper>
              <CardHead label="Paper card" />
              <p style={{ margin: 0, fontSize: 14 }}>The light surface used sparingly for emphasis.</p>
            </Card>
            <Alert title="Alert">Something needs attention before this can continue.</Alert>
          </div>
        </section>

        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Empty and loading</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
            <Card>
              <EmptyState title="Nothing here yet" description="When there is something to show it appears here." action={<Button variant="primary">Do the next thing</Button>} />
            </Card>
            <RowListSkeleton rows={3} height={48} />
          </div>
        </section>

        <p className={s.mono} style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
          Development only. Returns 404 in production.
        </p>
      </div>
    </div>
  );
}
