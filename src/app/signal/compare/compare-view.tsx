import Link from "next/link";
import { PLATFORM_LABEL } from "../data";
import { assetShapeLabel, assetTitle } from "../presentation";
import { objectiveLabel } from "../methodology";
import { getAssetDetail, getClients, getLibrary, signPreviews } from "../live-data";
import { AssetPicker, ExportCompareButton, SwapButton } from "./compare-controls";
import { Thumb } from "../library-grid";
import { RenameButton } from "../rename-asset";
import { AppMain, Button, Card, Chip, Mono, PageHeader, appStyles as s } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import { EmptyState } from "@/components/ws-empty-state";
import { getActiveOrg } from "@/lib/signal/org";
import { atLeast } from "@/lib/signal/roles";
import { compare, type Gap, type Side } from "@/lib/signal/compare";

const MAX_LIST = 8;

function GapList({ title, tone, items, empty }: { title: string; tone: "good" | "amber" | "bad" | "neutral"; items: Gap[]; empty: string }) {
  const colour = { good: "var(--ws-success)", amber: "var(--ws-amber)", bad: "var(--ws-error)", neutral: "var(--ws-ink-60)" }[tone];
  return (
    <Card style={{ padding: 16, gap: 8 }}>
      <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13, fontWeight: 700, color: colour }}>
        {title}
        <span className={s.tabular}>{items.length}</span>
      </span>
      {items.length === 0 ? (
        <span style={{ fontSize: 13, color: "var(--ws-ink-45)", lineHeight: 1.45 }}>{empty}</span>
      ) : (
        <ul style={{ margin: 0, paddingLeft: 16, display: "flex", flexDirection: "column", gap: 4, fontSize: 13, lineHeight: 1.4 }}>
          {items.slice(0, MAX_LIST).map((g) => (
            <li key={g.name}>
              {g.label} <span style={{ color: "var(--ws-ink-45)" }}>{g.a === g.b ? `(${g.a})` : `(${g.a} → ${g.b})`}</span>
            </li>
          ))}
          {items.length > MAX_LIST && <li style={{ listStyle: "none", color: "var(--ws-ink-45)" }}>and {items.length - MAX_LIST} more</li>}
        </ul>
      )}
    </Card>
  );
}

export async function CompareView(props: PageProps<"/signal/compare">) {
  const { ids: idsParam } = await props.searchParams;
  const requested = (typeof idsParam === "string" ? idsParam.split(",") : []).filter(Boolean);

  // The library rows carry each creative's preview, built once for the whole product: comparisons use the same thumbnails as the
  // library, not a second way of fetching them (the detail loader has no preview for a static, which is why those were blank).
  const [{ assets: library }, org, clients] = await Promise.all([getLibrary("none"), getActiveOrg(), getClients()]);
  const clientName = (id: string | null) => clients.find((c) => c.id === id)?.name ?? "No client";
  const byId = new Map(library.map((a) => [a.id, a]));
  const canEdit = org ? atLeast(org.role, "member") : true;

  // With nothing chosen, the page starts from the most recent creative that actually has a same-format partner in its own client. The
  // most recent creative overall can belong to a client with only one, which would show an empty state while another client has pairs.
  const live = library.filter((a) => !a.archivedAt);
  const hasPartner = (a: (typeof live)[number]) => live.some((b) => b.id !== a.id && b.format === a.format && b.clientId === a.clientId);
  const lead = requested.map((id) => byId.get(id)).find(Boolean) ?? live.find(hasPartner) ?? live[0];
  const format = lead?.format;
  const sameFormat = library.filter((a) => a.format === format && !a.archivedAt);
  let ids = [...new Set(requested)].filter((id) => byId.get(id)?.format === format).slice(0, 2);
  // A default pair is filled only from the lead creative's own client. Across clients is a choice someone makes (it is in the address),
  // never something the page does for them.
  const leadClient = (requested.map((id) => byId.get(id)).find(Boolean) ?? lead)?.clientId ?? null;
  if (ids.length < 2) ids = sameFormat.filter((a) => !ids.includes(a.id) && a.clientId === leadClient).slice(0, 2 - ids.length).map((a) => a.id).concat(ids).slice(0, 2);

  if (!format || ids.length < 2) {
    return (
      <AppMain>
        <PageHeader eyebrow="Workspace" line1="Compare creatives" sub="Two creatives side by side, or an original against its revision." />
        <EmptyState
          size="large"
          emoji="⚖️"
          title="You need two creatives of the same format"
          description="Analyse at least two videos or two statics. You can also select two in the library and choose Compare."
          action={
            <Button variant="primary" href="/signal">
              Open the library
            </Button>
          }
        />
      </AppMain>
    );
  }

  const [urls, detailsRaw] = await Promise.all([signPreviews(ids), Promise.all(ids.map((id) => getAssetDetail(id)))]);
  const details = detailsRaw.filter((d): d is NonNullable<typeof d> => Boolean(d));
  if (details.length < 2) {
    return (
      <AppMain>
        <PageHeader eyebrow="Workspace" line1="Compare creatives" />
        <EmptyState size="large" emoji="⚖️" title="Couldn’t load those creatives" description="One of them may have been deleted. Pick two from the library." action={<Button variant="primary" href="/signal">Open the library</Button>} />
      </AppMain>
    );
  }

  const toSide = (d: (typeof details)[number]): Side => ({
    id: d.asset.id,
    title: assetTitle(d.asset),
    format: d.asset.format,
    score: d.asset.score,
    methodologyVersion: d.asset.methodologyVersion ?? "1.0.0",
    objective: d.asset.objective ?? "general",
    platforms: d.asset.platforms,
    createdAtIso: d.asset.createdAtIso,
    revisionOf: byId.get(d.asset.id)?.revisionOf ?? d.asset.revisionOf ?? null,
    assessment: d.assessments[0],
  });
  const cmp = compare(toSide(details[0]), toSide(details[1]));
  const sides = [cmp.a, cmp.b];
  const shownIds = sides.map((x) => x.id);
  const detailOf = (id: string) => details.find((d) => d.asset.id === id)!;
  // The client beside each creative whenever the list spans more than one, so the person always knows whose work they are choosing.
  const spansClients = new Set(sameFormat.map((a) => a.clientId)).size > 1;
  const options = sameFormat.map((a) => ({ id: a.id, filename: spansClients ? `${assetTitle(a)} · ${clientName(a.clientId)}` : assetTitle(a), score: a.score }));
  const crossClient = details[0].asset.clientId !== details[1].asset.clientId;
  const revision = cmp.relationship === "revision";

  const summary = !cmp.compatible
    ? null
    : revision
      ? cmp.delta === 0
        ? `The revision scores the same as the original (${Math.round(cmp.a.score)}).`
        : `The revision scores ${Math.abs(cmp.delta!)} point${Math.abs(cmp.delta!) === 1 ? "" : "s"} ${cmp.delta! > 0 ? "higher" : "lower"} than the original.`
      : cmp.delta === 0
        ? `${cmp.a.title} and ${cmp.b.title} score the same.`
        : `${cmp.leader === cmp.b.id ? cmp.b.title : cmp.a.title} scores ${Math.abs(cmp.delta!)} point${Math.abs(cmp.delta!) === 1 ? "" : "s"} higher than ${cmp.leader === cmp.b.id ? cmp.a.title : cmp.b.title}.`;

  const csv = cmp.compatible
    ? [["Check", cmp.a.title, cmp.b.title], ...[...cmp.resolved, ...cmp.remaining, ...cmp.introduced, ...cmp.sharedStrengths].map((g) => [g.label, g.a, g.b])]
    : [["Check", "Not exported: these assessments are not comparable"]];

  return (
    <AppMain>
      <PageHeader
        eyebrow="Workspace"
        line1="Compare creatives"
        sub={revision ? "An original and its revision, in that order." : "Two creatives side by side. Scores are set against each other only when they were produced the same way."}
        actions={
          <>
            <SwapButton ids={shownIds} />
            {/* An export across two clients is not offered: it is too easy to send one client the other's work. */}
            {!crossClient && <ExportCompareButton rows={csv} filename="signal-compare.csv" />}
          </>
        }
      />

      {crossClient && (
        <div role="note" style={{ padding: "10px 14px", borderRadius: "var(--ws-radius-sm)", border: "1px solid var(--ws-amber)", fontSize: 14, lineHeight: 1.5 }}>
          <b>Organisation-level comparison.</b> These two creatives belong to different client workspaces: {clientName(details[0].asset.clientId)} and {clientName(details[1].asset.clientId)}. Export is switched off for this view so one client&rsquo;s work is not sent to another.
        </div>
      )}

      <div style={{ display: "grid", gap: 20, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))", alignItems: "start" }}>
        {sides.map((side, i) => {
          const d = detailOf(side.id);
          const lib = { ...(byId.get(side.id) ?? d.asset), assetUrl: urls.get(side.id) ?? null };
          const cats = cmp.categories ? cmp.categories.map((c) => ({ label: c.label, value: i === 0 ? c.a : c.b })) : null;
          const ratio = d.asset.width && d.asset.height ? d.asset.width / d.asset.height : 16 / 9;
          const role = revision ? (i === 0 ? "Original" : "Revision") : `Creative ${i + 1}`;
          return (
            <Card key={side.id} style={{ padding: 18, gap: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                <Mono className={s.cardLabel}>{role}</Mono>
                <AssetPicker current={side.id} position={i} ids={shownIds} options={options} />
              </div>
              <Link href={`/signal/report/${side.id}`} aria-label={`Open the report for ${side.title}`} style={{ display: "block" }}>
                <Thumb asset={lib} frame={{ width: "100%", aspectRatio: String(ratio), maxHeight: 380, borderRadius: "var(--ws-radius)", border: "1px solid var(--ws-hairline)" }} />
              </Link>
              <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
                <Link href={`/signal/report/${side.id}`} style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.25 }}>
                  {side.title}
                </Link>
                <RenameButton assetId={side.id} current={d.asset.displayName ?? null} filename={d.asset.filename} canEdit={canEdit} />
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                <Chip variant="outline">{assetShapeLabel(d.asset)}</Chip>
                {(lib.versionLabel ?? (side.revisionOf ? "Revision" : null)) && <Chip variant="soft">{lib.versionLabel ?? "Revision"}</Chip>}
                <Chip variant="outline">{objectiveLabel(d.asset.objective)}</Chip>
              </div>
              <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
                {side.platforms.map((p) => PLATFORM_LABEL[p as keyof typeof PLATFORM_LABEL]).join(" + ")} · Assessed {d.asset.postedAt} · Scoring method v{side.methodologyVersion}
              </span>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span className={s.disp} style={{ fontSize: 52, letterSpacing: "-0.04em", lineHeight: 0.9, color: cmp.leader === side.id ? "var(--ws-accent)" : undefined }}>
                  {Math.round(side.score)}
                </span>
                <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>readiness, as stored with this analysis</span>
              </div>
              {cats && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {cats.map((c) => (
                    <div key={c.label} style={{ display: "grid", gridTemplateColumns: "110px 1fr 30px", gap: 10, alignItems: "center", fontSize: 12, color: "var(--ws-ink-60)" }}>
                      <span>{c.label}</span>
                      <span style={{ height: 6, borderRadius: 3, background: "var(--ws-surface-header)", overflow: "hidden" }}>
                        <span style={{ display: "block", height: "100%", width: `${c.value ?? 0}%`, background: c.value === null ? "transparent" : "var(--ws-accent)" }} />
                      </span>
                      <b className={s.tabular} style={{ color: "var(--ws-ink)" }}>{c.value ?? "—"}</b>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {!cmp.compatible && (
        <Card style={{ padding: 20, gap: 12, borderColor: "var(--ws-amber)" }}>
          <span style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 16, fontWeight: 700 }}>
            <Icon name="alert" size={18} style={{ color: "var(--ws-amber)" }} />
            These two can’t be compared fairly yet
          </span>
          <span style={{ fontSize: 14, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>No winner, point difference or improvement is shown, because setting these scores against each other would mislead.</span>
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 10, fontSize: 14, lineHeight: 1.5 }}>
            {cmp.incompatibilities.map((i) => (
              <li key={i.code}>
                {i.text} <b>Next:</b> {i.next}
              </li>
            ))}
          </ul>
          <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>Each creative’s own report is unchanged and still shows its full assessment.</span>
        </Card>
      )}

      {cmp.compatible && (
        <>
          <Card paper ring style={{ padding: 22 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "#55534d" }}>{revision ? "What changed" : "What separates them"}</span>
            <span style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.4 }}>{summary}</span>
            <span style={{ fontSize: 14, color: "#46443f" }}>
              {revision
                ? `${cmp.resolved.length} issue${cmp.resolved.length === 1 ? "" : "s"} resolved, ${cmp.remaining.length} remaining, ${cmp.introduced.length} newly introduced.`
                : `${cmp.differences.length} check${cmp.differences.length === 1 ? "" : "s"} differ; ${cmp.sharedStrengths.length} are strong in both and ${cmp.sharedWeaknesses.length} are weak or an opportunity in both.`}
            </span>
          </Card>
          <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))" }}>
            {revision ? (
              <>
                <GapList title="Resolved" tone="good" items={cmp.resolved} empty="Nothing the original struggled with is now fixed." />
                <GapList title="Remaining" tone="amber" items={cmp.remaining} empty="Nothing carried over." />
                <GapList title="Newly introduced" tone="bad" items={cmp.introduced} empty="No new problems." />
                <GapList title="Strong in both" tone="neutral" items={cmp.sharedStrengths} empty="No shared strengths yet." />
              </>
            ) : (
              <>
                <GapList title="Differences" tone="amber" items={cmp.differences} empty="No check differs." />
                <GapList title="Shared strengths" tone="good" items={cmp.sharedStrengths} empty="No shared strengths." />
                <GapList title="Shared weaknesses" tone="bad" items={cmp.sharedWeaknesses} empty="No shared weaknesses." />
              </>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.5 }}>
            {cmp.caveats.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
        </>
      )}
    </AppMain>
  );
}
