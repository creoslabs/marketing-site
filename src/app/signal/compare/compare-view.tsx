import { PLATFORM_LABEL } from "../data";
import { assetShapeLabel, assetTitle } from "../presentation";
import { objectiveLabel } from "../methodology";
import { getAssetDetail, getClients, getLibrary, signPreviews } from "../live-data";
import { getActiveOrg } from "@/lib/signal/org";
import { atLeast } from "@/lib/signal/roles";
import { compare, type Side } from "@/lib/signal/compare";
import { CompareScreen, type CompareSideView } from "./compare-screen";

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

  if (!format || ids.length < 2) return <CompareScreen state="empty" />;

  const [urls, detailsRaw] = await Promise.all([signPreviews(ids), Promise.all(ids.map((id) => getAssetDetail(id)))]);
  const details = detailsRaw.filter((d): d is NonNullable<typeof d> => Boolean(d));
  if (details.length < 2) return <CompareScreen state="missing" />;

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

  const views = sides.map((side, i): CompareSideView => {
    const d = detailOf(side.id);
    const lib = { ...(byId.get(side.id) ?? d.asset), assetUrl: urls.get(side.id) ?? null };
    const versionLabel = lib.versionLabel ?? (side.revisionOf ? "Revision" : null);
    const meta = [
      assetShapeLabel(d.asset),
      versionLabel,
      objectiveLabel(d.asset.objective),
      side.platforms.map((p) => PLATFORM_LABEL[p as keyof typeof PLATFORM_LABEL]).join(" + "),
      `Assessed ${d.asset.postedAt}`,
      `Scoring method v${side.methodologyVersion}`,
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      id: side.id,
      role: revision ? (i === 0 ? "Original" : "Revision") : `Creative ${i + 1}`,
      title: side.title,
      lib,
      ratio: d.asset.width && d.asset.height ? d.asset.width / d.asset.height : 16 / 9,
      meta,
      score: side.score,
      categories: cmp.categories ? cmp.categories.map((cat) => ({ label: cat.label, value: i === 0 ? cat.a : cat.b })) : null,
      displayName: d.asset.displayName ?? null,
      filename: d.asset.filename,
    };
  });

  return (
    <CompareScreen
      state="ready"
      cmp={cmp}
      sides={[views[0], views[1]]}
      options={options}
      crossClient={crossClient ? { a: clientName(details[0].asset.clientId), b: clientName(details[1].asset.clientId) } : null}
      summary={summary}
      csv={csv}
      canEdit={canEdit}
    />
  );
}
