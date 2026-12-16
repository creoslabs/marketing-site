import type { Metadata } from "next";
import { getUser } from "@/lib/supabase/data";
import { track } from "@/lib/analytics";
import { notFound } from "next/navigation";
import { comparablePeers, findingsForPage, getAssetDetail, getClients, getFormatScores } from "../../live-data";
import { benchmarkOf } from "@/lib/signal/report-facts";
import { getActiveOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { getActiveShare } from "@/lib/signal/shares";
import { clampMode, PLAN_LABEL } from "../../report-branding";
import { getReportSettings } from "@/lib/signal/branding";
import { assetTitle } from "../../presentation";
import { isDefaultOrgName } from "@/lib/signal/roles";
import { reportTabTitle } from "@/lib/signal/report-meta";
import { FigmaReport } from "./figma-report";
import { getAnalysisStatus, getCreativeLabels } from "@/lib/signal/review-server";

// "[Creative name] | [Workspace] | Signal". The creative's own name, never the upload's filename dumped raw;
// the workspace is the client it belongs to, falling back to the organisation. Missing parts are left out, not guessed.
export async function generateMetadata(props: PageProps<"/signal/report/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const [live, clients, org] = await Promise.all([getAssetDetail(id), getClients().catch(() => []), getActiveOrg().catch(() => null)]);
  const workspace = live ? clients.find((c) => c.id === live.asset.clientId)?.name ?? (org && !isDefaultOrgName(org.org.name) ? org.org.name : null) : null;
  return {
    title: live ? { absolute: reportTabTitle({ creative: assetTitle(live.asset), workspace }) } : "Report | Signal",
    robots: { index: false, follow: false },
  };
}

export default async function ReportPage(props: PageProps<"/signal/report/[id]">) {
  const { id } = await props.params;

  // Independent of each other — run together rather than waterfalling.
  const [live, scores, org, clients, share, analysisStatus, labels] = await Promise.all([getAssetDetail(id), getFormatScores(), getActiveOrg(), getClients(), getActiveShare(id), getAnalysisStatus(id).catch(() => "in_progress" as const), getCreativeLabels(id).catch(() => null)]);
  if (!live) notFound();
  const viewer = await getUser();
  if (viewer) track({ event: "report_viewed", userId: viewer.id, orgId: org?.org.id ?? null, email: viewer.email ?? null, properties: { format: live.asset.format, surface: "report" }, dedupe: [viewer.id, id, new Date().toISOString().slice(0, 10)] });

  // Sharing needs a workspace (so not before the database migration) and a
  // member-or-above role. The link is only looked up for people who may use it.
  const canShare = org ? can.share(org.role) : false;
  const clientName = clients.find((c) => c.id === live.asset.clientId)?.name ?? null;

  // Measured against the same client's other work, not the whole workspace.
  // Same client, method, objective and placements (comparablePeers); fewer than enough and no benchmark is shown.
  const peers = comparablePeers(scores, { clientId: live.asset.clientId, methodologyVersion: live.asset.methodologyVersion, objective: live.asset.objective ?? null, platforms: live.asset.platforms });
  const benchmarks = live.access.advancedBenchmarking;
  // An analysis that could not be scored has no place in a ranking.
  const benchmark = benchmarks && live.asset.score !== null ? benchmarkOf(live.asset.score, peers.filter((a) => a.format === live.asset.format).map((a) => a.score), live.asset.format) : null;

  // Which branding treatments the export dialog offers: what the workspace's
  // plan includes, starting from the one it last chose.
  const settings = org ? await getReportSettings(org.org.id) : null;
  const plan = settings?.plan ?? "brand";
  const allowedModes = settings?.allowedModes ?? ["signal" as const];
  const access = live.access;
  const pdf = { allowed: allowedModes, defaultMode: clampMode(settings?.prefs.mode ?? "signal", allowedModes), plan: PLAN_LABEL[plan], technical: access.technicalPdf, upgradeTo: access.upgradeTo };

  return (
    <FigmaReport
      v3={live.v3 ?? null}
      completeness={live.completeness ?? null}
      availability={live.availability ?? null}
      asset={live.asset}
      assessments={live.assessments}
      exec={live.exec}
      recommendations={live.recommendations}
      recStatus={live.recStatus}
      frames={live.asset.format === "video" ? live.frames : undefined}
      durationSeconds={live.asset.format === "video" ? live.durationSeconds : null}
      momentum={live.asset.format === "video" ? live.momentum : undefined}
      findings={live.asset.format === "video" ? findingsForPage(live.findings as import("../../data").VideoFinding[]) : undefined}
      slides={live.asset.format === "carousel" ? live.slides : undefined}
      slideFindings={live.asset.format === "carousel" ? findingsForPage(live.findings as import("../../data").StaticFinding[]) : undefined}
      benchmark={benchmark}
      testIdeas={live.testIdeas}
      assetUrl={live.assetUrl}
      pdf={pdf}
      canShare={canShare}
      share={canShare ? share : null}
      canEdit={org ? can.share(org.role) : true}
      analysisStatus={analysisStatus}
      clientName={clientName}
      placementInfo={live.placementInfo}
      // Labels are inferred from the frames: none when the frames could not be read (lib/signal/completeness.ts reasons).
      labels={live?.availability && !live.availability.frames ? null : labels}
    />
  );
}
