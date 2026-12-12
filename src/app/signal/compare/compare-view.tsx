import { PLATFORM_LABEL } from "../data";
import { assetShapeLabel, assetTitle } from "../presentation";
import { objectiveLabel } from "../methodology";
import { getAssetDetail, getClients, getLibrary, signPreviews } from "../live-data";
import { getActiveOrg } from "@/lib/signal/org";
import { getUser } from "@/lib/supabase/data";
import { track } from "@/lib/analytics";
import { atLeast } from "@/lib/signal/roles";
import { compare, type Side } from "@/lib/signal/compare";
import { pickCompare } from "@/lib/signal/compare-select";
import { getClientScope } from "@/lib/signal/scope";
import { CompareScreen, type CompareSideView } from "./compare-screen";

export async function CompareView(props: PageProps<"/signal/compare">) {
  const { ids: idsParam, client: clientParam } = await props.searchParams;
  // Client workspaces are silos: Compare only starts from, offers and shows creative from the one the person is working in (the sidebar's
  // choice, or ?client=). See lib/signal/compare-select.ts.
  const scope = await getClientScope(clientParam);
  const requested = (typeof idsParam === "string" ? idsParam.split(",") : []).filter(Boolean);

  // The library rows carry each creative's preview, built once for the whole product: comparisons use the same thumbnails as the
  // library, not a second way of fetching them (the detail loader has no preview for a static, which is why those were blank).
  const [{ assets: library }, org, clients] = await Promise.all([getLibrary("none"), getActiveOrg(), getClients()]);
  const workspaceName = clients.find((c) => c.id === scope.clientId)?.name ?? null;
  const byId = new Map(library.map((a) => [a.id, a]));
  const canEdit = org ? atLeast(org.role, "member") : true;

  const { ids, format, options: scopedOptions } = pickCompare(library, requested, scope.clientId);
  const sameFormat = scopedOptions;

  if (!format || ids.length < 2) return <CompareScreen state="empty" workspaceName={workspaceName} />;

  const [urls, detailsRaw] = await Promise.all([signPreviews(ids), Promise.all(ids.map((id) => getAssetDetail(id)))]);
  // A second check on what was actually loaded: nothing from outside the active client workspace is ever shown.
  const details = detailsRaw.filter((d): d is NonNullable<typeof d> => Boolean(d) && (scope.clientId === undefined || d!.asset.clientId === scope.clientId));
  if (details.length < 2) return <CompareScreen state="missing" workspaceName={workspaceName} />;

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
  // A comparison someone actually looked at (counted once per person, pair and day).
  const viewer = await getUser();
  if (viewer) track({ event: "creative_comparison_completed", userId: viewer.id, orgId: org?.org.id ?? null, email: viewer.email ?? null, properties: { format }, dedupe: [viewer.id, details[0].asset.id, details[1].asset.id, new Date().toISOString().slice(0, 10)] });
  const sides = [cmp.a, cmp.b];
  const detailOf = (id: string) => details.find((d) => d.asset.id === id)!;
  const options = sameFormat.map((a) => ({ id: a.id, filename: assetTitle(a), score: a.score }));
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
      workspaceName={workspaceName}
      cmp={cmp}
      sides={[views[0], views[1]]}
      options={options}
      summary={summary}
      csv={csv}
      canEdit={canEdit}
    />
  );
}
