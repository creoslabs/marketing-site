import type { Metadata } from "next";
import { getUser } from "@/lib/supabase/data";
import { track } from "@/lib/analytics";
import { notFound } from "next/navigation";
import { getReviewData } from "@/lib/signal/review-server";
import { brandForReport } from "@/lib/signal/brand-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { reviewCan } from "@/lib/signal/review";
import { getAssetDetail, getClients, getFormatScores, medianOf, peersOf, percentileWithin } from "../../live-data";
import { getActiveOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { getActiveShare } from "@/lib/signal/shares";
import { hasEnoughPeers } from "../../methodology";
import { clampMode, PLAN_LABEL } from "../../report-branding";
import { getReportSettings } from "@/lib/signal/branding";
import { assetTitle } from "../../presentation";
import { isDefaultOrgName } from "@/lib/signal/roles";
import { reportTabTitle } from "@/lib/signal/report-meta";
import { VideoReport } from "./video-report";
import { StaticReport } from "./static-report";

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
  const [live, scores, org, clients, share] = await Promise.all([getAssetDetail(id), getFormatScores(), getActiveOrg(), getClients(), getActiveShare(id)]);
  const review = live ? await getReviewData(id, org?.org.id ?? null).catch(() => null) : null;
  const brand = live ? await brandForReport(createAdminClient(), live.asset.clientId, id).catch(() => null) : null;
  const canReview = org ? reviewCan.review(org.role) : true;
  const canApprove = org ? reviewCan.approve(org.role) : true;
  if (!live) notFound();
  const viewer = await getUser();
  if (viewer) track({ event: "report_viewed", userId: viewer.id, orgId: org?.org.id ?? null, email: viewer.email ?? null, properties: { format: live.asset.format, surface: "report" }, dedupe: [viewer.id, id, new Date().toISOString().slice(0, 10)] });

  // Sharing needs a workspace (so not before the database migration) and a
  // member-or-above role. The link is only looked up for people who may use it.
  const canShare = org ? can.share(org.role) : false;
  const clientName = clients.find((c) => c.id === live.asset.clientId)?.name ?? null;

  // Measured against the same client's other work, not the whole workspace.
  const peers = peersOf(scores, live.asset.clientId, live.asset.methodologyVersion);
  // The list includes this asset, so its peers are the rest. With fewer than
  // three the "median" would just be this asset's own score.
  const sameFormat = peers.filter((a) => a.format === live.asset.format);
  const benchmarks = live.access.advancedBenchmarking;
  const median = benchmarks && hasEnoughPeers(sameFormat.length - 1) ? medianOf(sameFormat.map((a) => a.score)) : null;
  const percentile = benchmarks ? percentileWithin(live.asset.score, live.asset.format, peers) : null;

  // Which branding treatments the export dialog offers: what the workspace's
  // plan includes, starting from the one it last chose.
  const settings = org ? await getReportSettings(org.org.id) : null;
  const plan = settings?.plan ?? "brand";
  const allowedModes = settings?.allowedModes ?? ["signal" as const];
  const access = live.access;
  const pdf = { allowed: allowedModes, defaultMode: clampMode(settings?.prefs.mode ?? "signal", allowedModes), plan: PLAN_LABEL[plan], technical: access.technicalPdf, upgradeTo: access.upgradeTo };

  if (live.asset.format === "video") {
    return (
      <VideoReport
        asset={live.asset}
        criteria={live.criteria}
        platformScores={live.platformScores}
        findings={live.findings as import("../../data").VideoFinding[]}
        topFix={live.topFix}
        median={median}
        percentile={percentile}
        frames={live.frames}
        durationSeconds={live.durationSeconds}
        previousVersion={live.previousVersion}
        nextVersion={live.nextVersion}
        versionTrail={live.versionTrail}
        clientName={clientName}
        canShare={canShare}
        share={canShare ? share : null}
        beats={live.beats}
        momentum={live.momentum}
        fixPlan={live.fixPlan}
        creativeContext={live.creativeContext}
        silentFile={live.silentFile}
        contextCorrection={live.contextCorrection}
        testIdeas={live.testIdeas}
        assessments={live.assessments}
        exec={live.exec}
        safeZoneFrames={live.safeZoneFrames}
        pdf={pdf}
        access={access}
        recStatus={live.recStatus}
        recommendations={live.recommendations}
        canEdit={org ? can.share(org.role) : true}
        review={review}
        brand={brand}
        canReview={canReview}
        canApprove={canApprove}
      />
    );
  }
  return (
    <StaticReport
      asset={live.asset}
      criteria={live.criteria}
      platformScores={live.platformScores}
      findings={live.findings as import("../../data").StaticFinding[]}
      topFix={live.topFix}
      median={median}
      percentile={percentile}
      assetUrl={live.assetUrl}
      previousVersion={live.previousVersion}
      nextVersion={live.nextVersion}
      versionTrail={live.versionTrail}
      clientName={clientName}
      canShare={canShare}
      share={canShare ? share : null}
      fixPlan={live.fixPlan}
      creativeContext={live.creativeContext}
      contextCorrection={live.contextCorrection}
      testIdeas={live.testIdeas}
      assessments={live.assessments}
      exec={live.exec}
      pdf={pdf}
      access={access}
      recStatus={live.recStatus}
        recommendations={live.recommendations}
      canEdit={org ? can.share(org.role) : true}
      review={review}
        brand={brand}
      canReview={canReview}
      canApprove={canApprove}
    />
  );
}
