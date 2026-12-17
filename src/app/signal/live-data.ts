import { isV3 } from "@/lib/signal/v3/config";
import type { V3Assessment } from "@/lib/signal/v3/types";
import { VALIDATION_VERSION } from "@/lib/signal/rec-refine";
import { withClosedReferences, withJoinedFragments, withoutDamagedClauses, withRepairedMoments } from "@/lib/signal/editorial";
import { accountForWeaknesses, withWeaknessCoverage, type CoverageEntry } from "@/lib/signal/v3/coverage";
import { ensureHeading } from "@/lib/signal/rec-refine";
import { boxLookupOf, evidenceExtrasOf, readStoredV3, type BoxLookup, transcriptOf, v3Assessments, v3Exec, v3Recommendations, v3TestIdeas, type V3Detail } from "@/lib/signal/v3/view";
import { MOMENT_LABEL } from "@/lib/signal/v3/evidence";
import { rederiveV3 } from "@/lib/signal/v3/assemble";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getActiveOrg } from "@/lib/signal/org";
import type { AudioStatus } from "@/lib/signal/audio-evidence";
import { sanitiseContext, type CreativeContext } from "@/lib/signal/applicability";
import { applyCorrection, sanitiseStored, type StoredCorrection } from "@/lib/signal/context-correction";
import { normaliseStatus } from "@/lib/signal/review";
import { combineClassifications, readStoredClassification, resolveClassification } from "@/lib/signal/taxonomy";
import { validateRecommendations, validateReportConsistency, type IntegrityReport } from "@/lib/signal/integrity";
import { brandEntities, normaliseBrandMentions } from "@/lib/signal/v3/brand-names";
import { completeQuotes, withoutLeadingSentence } from "@/lib/signal/editorial";
import { corpusOf, humaniseRefs, refineRecommendations, safeCopyLines, safeTestIdeas, withoutPerformancePromises, withoutUnconfirmedSpeech, withoutUnsupportedClaims } from "@/lib/signal/rec-refine";
import { availabilityOf, type Availability, completenessOfV2, completenessOfV3, ELIGIBILITY_COLUMNS, ELIGIBILITY_META_COLUMNS, eligibilityFactsFromMeta, eligibilityFactsFromRow, recoveryAction, resolveEligibility, type Completeness, type EligibilityRow } from "@/lib/signal/completeness";
import { buildRecommendations, reportCounts, styleIsDeliberate, testIdeasOf, topFixView, type Recommendation } from "./presentation";
import { FULL_ACCESS, gateAssetDetail, type AccessFlags } from "@/lib/signal/entitlements";
import { getOrgEntitlements, type OrgEntitlements } from "@/lib/signal/entitlements-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatClock } from "./format";
import { displayName } from "./labels";
import { scoringFormat } from "./data";
import { assessCarousel } from "@/lib/signal/carousel-assess";
import { applyStoredScores, assess, buildExecSummary, hasEnoughPeers, isObjective, LEGACY_METHODOLOGY_VERSION, MIN_PEERS_FOR_COMPARISON, PLACEMENTS_SINCE, versionAtLeast, type Assessment, type ExecSummary, type Objective, type UnverifiedCheck } from "./methodology";
import { sanitisePlacementRecord, type PlacementRecord } from "./placements";
import type { SignalClient, Asset, Beat, Criterion, FailureStreak, FailureTheme, FixPlan, AssetFormat, CarouselSlideView, MomentumPoint, Platform, PlatformScore, StaticFinding, VideoFinding } from "./data";

// Links to stored previews are signed with the service role rather than the
// signed-in person's own session: Storage only lets people read files in their
// own folder, so a teammate's upload couldn't be previewed otherwise. This is
// only ever called for paths taken from rows the workspace rules already allow
// the person to see, so it doesn't widen what they can reach.
function signer(userClient: Awaited<ReturnType<typeof createClient>>) {
  try {
    return createAdminClient().storage;
  } catch {
    return userClient.storage;
  }
}

function isSupabaseConfigured() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return Boolean(url && /^https?:\/\//.test(url));
}

function formatDuration(seconds: number) {
  return formatClock(seconds);
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function medianOf(nums: number[]) {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
}

// Returns null when there's no real peer set to compare against yet (this
// is the only asset of its format) — showing "0th percentile" in that case
// would misleadingly read as the worst possible score rather than "no data".
export function percentileWithin(
  score: number,
  format: AssetFormat,
  assets: { score: number; format: AssetFormat }[]
): number | null {
  const scores = assets.filter((a) => a.format === format).map((a) => a.score);
  // `assets` includes the one being measured, so its peers are the rest. A
  // percentile against one or two others says nothing.
  if (!hasEnoughPeers(scores.length - 1)) return null;
  const below = scores.filter((s) => s < score).length;
  return Math.round((below / scores.length) * 100);
}

// Same reasoning and threshold as Outlier's computeMedianTrend: fewer than
// six assets isn't enough to trust a "recent half vs older half" split, so
// this returns null (shown as "not enough history yet") rather than a
// trend that's really just noise from one or two assets.
export function computeScoreTrend(scoresMostRecentFirst: number[]): number | null {
  if (scoresMostRecentFirst.length < 6) return null;
  const half = Math.floor(scoresMostRecentFirst.length / 2);
  const recentMedian = medianOf(scoresMostRecentFirst.slice(0, half));
  const olderMedian = medianOf(scoresMostRecentFirst.slice(half));
  if (olderMedian === 0) return null;
  return Math.round(((recentMedian - olderMedian) / olderMedian) * 100);
}

// The same comparison in readiness points, as Insights shows it ("+2"), so the two screens never give one trend in two units.
export function computeScorePointTrend(scoresMostRecentFirst: number[]): number | null {
  if (scoresMostRecentFirst.length < 6) return null;
  const half = Math.floor(scoresMostRecentFirst.length / 2);
  return medianOf(scoresMostRecentFirst.slice(0, half)) - medianOf(scoresMostRecentFirst.slice(half));
}

type LibraryRow = {
  id: string;
  user_id?: string | null;
  filename: string;
  format: AssetFormat;
  platforms: Platform[] | null;
  score: number | null;
  failed_checks: number | null;
  duration_seconds: number | null;
  created_at: string;
  status: string;
  storage_path: string;
  client_id?: string | null;
  campaign?: string | null;
  width?: number | null;
  height?: number | null;
  objective?: string | null;
  methodology_version?: string | null;
  revision_of?: string | null;
  content_hash?: string | null;
  display_name?: string | null;
  // Migration 0032.
  review_status?: string | null;
  strategic_score?: number | null;
  technical_score?: number | null;
  archived_at?: string | null;
  concept_id?: string | null;
  version_label?: string | null;
  classification?: unknown;
  completeness?: unknown;
  v3Version?: unknown;
  v3Coverage?: unknown;
  v3StrategyScore?: unknown;
  v3Offering?: unknown;
  v3EvidenceFormat?: unknown;
  v3FirstFrame?: unknown;
  v3EvidenceProblem?: unknown;
};

// Which workspace and (optionally) client a query is limited to. `orgId` is
// null before migration 0024, when there is just one library per person.
// `clientId`: undefined = every client, null = assets with no client, a string =
// that client only.
async function activeOrgId(): Promise<string | null> {
  return (await getActiveOrg())?.org.id ?? null;
}

// Signal reads from Supabase once it's configured and has at least one
// completed analysis; otherwise it shows the fixture data so the UI is
// still fully demonstrable before the pipeline is wired up.
// cache() dedupes repeat calls within one request (e.g. if a future caller
// needs the full library more than once), same reasoning as getUser().

// `signFor` decides whose thumbnails are prepared, because each is a request to storage: "all" (every creative), "none" (a page that shows few or
// no thumbnails and signs those itself with signPreviews), or a client workspace id (only that workspace's, which is all a page for one workspace needs).
// What a report page sends of the stored findings: where each is (time, slide, region) and what it is about. Their text is not shown on
// the page (the recommendations carry each edit), and a stored finding can hold internal references (transcript ids such as "S11"), so
// it is left out rather than sent and hidden. The PDF and the export read the findings on the server.
export function findingsForPage<T extends { body: string }>(findings: T[]): T[] {
  return findings.map((f) => ({ ...f, body: "" }));
}

// loadedAt: when the rows were read, so a library page restored from history can tell it may be out of date (library-view.tsx).
export const getLibrary = cache(async (signFor: string = "all"): Promise<{ assets: Asset[]; isLive: boolean; loadedAt?: number }> => {
  if (!isSupabaseConfigured()) return { assets: [], isLive: false };

  const supabase = await createClient();
  const orgId = await activeOrgId();
  const LIBRARY_COLUMNS = "id, user_id, filename, format, platforms, score, failed_checks, duration_seconds, created_at, status, storage_path";
  // client_id and campaign arrive with migration 0024; if they aren't there yet
  // the first query errors and the original columns are used.
  const build = (columns: string) => {
    let q = supabase.from("signal_assets").select(columns).order("created_at", { ascending: false });
    if (orgId) q = q.eq("org_id", orgId);
    return q.returns<LibraryRow[]>();
  };
  // Newer columns arrive with later migrations; each query falls back to the
  // ones before it, so an older database still loads.
  let { data, error } = await build(`${LIBRARY_COLUMNS}, client_id, campaign, width, height, revision_of, objective, methodology_version, content_hash, display_name, review_status, strategic_score, technical_score, archived_at, concept_id, version_label, classification:analysis_meta->classification, ${ELIGIBILITY_META_COLUMNS}`);
  // Without migration 0034 there is no display_name: the same columns without it.
  if (error) ({ data, error } = await build(`${LIBRARY_COLUMNS}, client_id, campaign, width, height, revision_of, objective, methodology_version, content_hash, review_status, strategic_score, technical_score, archived_at, concept_id, version_label, classification:analysis_meta->classification`));
  if (error) ({ data, error } = await build(`${LIBRARY_COLUMNS}, client_id, campaign, width, height, revision_of, objective, methodology_version, content_hash`));
  if (error) ({ data, error } = await build(`${LIBRARY_COLUMNS}, client_id, campaign, width, height, revision_of, objective, methodology_version`));
  if (error) ({ data, error } = await build(`${LIBRARY_COLUMNS}, client_id, campaign, width, height, revision_of`));
  if (error) ({ data, error } = await build(`${LIBRARY_COLUMNS}, client_id, campaign`));
  if (error) ({ data, error } = await build(LIBRARY_COLUMNS));

  if (error || !data) return { assets: [], isLive: false };

  const doneRows = data.filter((row) => row.status === "done");
  const toSign = doneRows.filter((row) => signFor === "all" || (signFor !== "none" && row.client_id === signFor));
  const staticRows = toSign.filter((row) => row.format !== "video");
  const videoRows = toSign.filter((row) => row.format === "video");

  // Statics keep their original file as the preview. Videos no longer have
  // one (the source is deleted after analysis) — one of the persisted
  // keyframes stands in as the thumbnail instead. Signed one at a time
  // (Promise.all) rather than via the batched createSignedUrls — its
  // returned path strings aren't guaranteed to match the input strings
  // byte-for-byte, which silently broke path-based matching.
  const [signedStaticUrls, { data: frameRows }] = await Promise.all([
    Promise.all(staticRows.map((row) => signer(supabase).from("signal-assets").createSignedUrl(row.storage_path, 60 * 60))),
    videoRows.length > 0
      ? supabase
          .from("signal_frames")
          .select("asset_id, t, storage_path")
          .in(
            "asset_id",
            videoRows.map((row) => row.id)
          )
          .order("t")
      : Promise.resolve({ data: [] as { asset_id: string; t: number; storage_path: string }[] }),
  ]);

  // A carousel's slides are kept (they are the report's pictures); the library only needs how many there are.
  const carouselIds = doneRows.filter((row) => row.format === "carousel").map((row) => row.id);
  const slideCounts = new Map<string, number>();
  if (carouselIds.length > 0) {
    const { data: slideRows } = await supabase.from("signal_asset_slides").select("asset_id").in("asset_id", carouselIds).returns<{ asset_id: string }[]>();
    for (const row of slideRows ?? []) slideCounts.set(row.asset_id, (slideCounts.get(row.asset_id) ?? 0) + 1);
  }

  const urlByStaticPath = new Map(
    staticRows.map((row, i) => [row.storage_path, signedStaticUrls[i]?.data?.signedUrl ?? null])
  );

  // Use the earliest sampled frame (t=0) per video as its thumbnail — the
  // query below is ordered by t ascending, so frames[0] is that frame.
  const framesByAsset = new Map<string, { t: number; storage_path: string }[]>();
  for (const frame of frameRows ?? []) {
    framesByAsset.set(frame.asset_id, [...(framesByAsset.get(frame.asset_id) ?? []), frame]);
  }
  const previewFrames = [...framesByAsset.entries()].map(([assetId, frames]) => ({
    assetId,
    path: frames[0].storage_path,
  }));
  // One createSignedUrl call per frame rather than a single batched
  // createSignedUrls — the batched endpoint's returned path strings aren't
  // guaranteed to match the input strings byte-for-byte, which silently
  // broke path-based matching. Promise.all's result order is a language
  // guarantee, so pairing by array index here is actually safe.
  const signedPreviewUrls = await Promise.all(
    previewFrames.map((p) => signer(supabase).from("signal-assets").createSignedUrl(p.path, 60 * 60))
  );
  const previewUrlByAssetId = new Map(
    previewFrames.map((p, i) => [p.assetId, signedPreviewUrls[i]?.data?.signedUrl ?? null])
  );

  // Tags and people's corrections to the inferred classification (migration 0032). Missing tables read as none.
  const doneIds = doneRows.map((r) => r.id);
  const [tagRows, overrideRows, backfillRows] = doneIds.length
    ? await Promise.all([
        supabase.from("signal_asset_tags").select("asset_id, tag").in("asset_id", doneIds).returns<{ asset_id: string; tag: string }[]>(),
        supabase.from("signal_classification_overrides").select("asset_id, dimension, value").in("asset_id", doneIds).returns<{ asset_id: string; dimension: string; value: string | null }[]>(),
        // Creative classified after the fact (migration 0034). Fills only the dimensions the analysis itself left without a label.
        supabase.from("signal_asset_classifications").select("asset_id, classification").in("asset_id", doneIds).returns<{ asset_id: string; classification: unknown }[]>(),
      ])
    : [null, null, null];
  const backfillByAsset = new Map((backfillRows?.data ?? []).map((r) => [r.asset_id, r.classification]));
  const tagsByAsset = new Map<string, string[]>();
  for (const t of tagRows?.data ?? []) tagsByAsset.set(t.asset_id, [...(tagsByAsset.get(t.asset_id) ?? []), t.tag]);
  const overridesByAsset = new Map<string, Record<string, string | null>>();
  for (const o of overrideRows?.data ?? []) overridesByAsset.set(o.asset_id, { ...(overridesByAsset.get(o.asset_id) ?? {}), [o.dimension]: o.value });

  const assets: Asset[] = doneRows.map((row) => ({
    id: row.id,
    uploadedBy: row.user_id ?? null,
    filename: row.filename,
    format: row.format,
    ...(row.format === "carousel" ? { slideCount: slideCounts.get(row.id) ?? 0 } : {}),
    platforms: row.platforms && row.platforms.length > 0 ? row.platforms : ["Meta"],
    // Null when the analysis does not carry a score (one decision, lib/signal/completeness.ts): never the stored number, never zero.
    score: resolveEligibility(eligibilityFactsFromRow(row as EligibilityRow)).scored && typeof row.score === "number" ? row.score : null,
    failedChecks: row.failed_checks ?? 0,
    postedAt: formatDate(row.created_at),
    createdAtIso: row.created_at,
    clientId: row.client_id ?? null,
    campaign: row.campaign ?? null,
    duration: row.duration_seconds ? formatDuration(row.duration_seconds) : undefined,
    width: row.width ?? null,
    height: row.height ?? null,
    durationSeconds: row.duration_seconds ?? null,
    objective: isObjective(row.objective) ? row.objective : null,
    methodologyVersion: row.methodology_version ?? LEGACY_METHODOLOGY_VERSION,
    revisionOf: row.revision_of ?? null,
    contentHash: row.content_hash ?? null,
    displayName: row.display_name ?? null,
    strategicScore: typeof row.strategic_score === "number" ? row.strategic_score : null,
    technicalScore: typeof row.technical_score === "number" ? row.technical_score : null,
    reviewStatus: normaliseStatus(row.review_status),
    archivedAt: row.archived_at ?? null,
    tags: tagsByAsset.get(row.id) ?? [],
    classification: resolveClassification(combineClassifications(readStoredClassification(row.classification), readStoredClassification(backfillByAsset.get(row.id))), overridesByAsset.get(row.id)),
    // Signal has already looked at the kept frames for labels (one pass only; classify-run.ts).
    classificationChecked: backfillByAsset.has(row.id),
    conceptId: row.concept_id ?? null,
    versionLabel: row.version_label ?? null,
    // Whether it carries a score (lib/signal/completeness.ts): an incomplete analysis is listed, never averaged, ranked or compared.
    completeness: (() => {
      // The one eligibility decision (lib/signal/completeness.ts). Rows read without the eligibility columns (an older database) have
      // no facts and resolve as scored, never as incomplete.
      const e = resolveEligibility(eligibilityFactsFromRow(row as EligibilityRow));
      return { state: e.state === "processing" || e.state === "failed_run" ? ("failed" as const) : e.state, scored: e.scored };
    })(),
    recovery: (() => {
      const e = resolveEligibility(eligibilityFactsFromRow(row as EligibilityRow));
      const r = row as EligibilityRow & { format?: unknown };
      return recoveryAction({ scored: e.scored, format: r.format, methodologyVersion: r.methodology_version, completeness: r.completeness, evidenceProblem: r.v3EvidenceProblem, recoveries: r.recoveries });
    })(),
    offering: typeof row.v3Offering === "string" && row.v3Offering.trim() ? row.v3Offering.trim() : null,
    criteria: [],
    assetUrl:
      row.format === "video" ? previewUrlByAssetId.get(row.id) ?? null : urlByStaticPath.get(row.storage_path) ?? null,
  }));

  return { assets, isLive: true, loadedAt: Date.now() };
});

// For median/percentile math the caller only needs score+format, not the
// full asset objects with per-item signed preview URLs — calling the full
// getLibrary() for this (as the report page originally did) meant every
// report view paid for a signed-URL request for the *entire* library just
// to compute one number.
// Only analyses that carry a score (lib/signal/completeness.ts) are returned: an incomplete one is never anyone's peer.
export const getFormatScores = cache(async (): Promise<{ score: number; format: AssetFormat; clientId: string | null; methodologyVersion: string; objective: Objective | null; platforms: Platform[] }[]> => {
  if (!isSupabaseConfigured()) return [];

  const supabase = await createClient();
  const orgId = await activeOrgId();
  // client_id arrives with migration 0024; without it every asset reads as
  // "no client" and the median is simply the whole library's, as before.
  type Row = EligibilityRow & { score: number | null; format: AssetFormat; client_id?: string | null; methodology_version?: string | null; objective?: string | null; platforms?: Platform[] | null };
  const build = (columns: string) => {
    let q = supabase.from("signal_assets").select(columns).eq("status", "done");
    if (orgId) q = q.eq("org_id", orgId);
    return q.returns<Row[]>();
  };
  const withCompleteness = await build(`score, format, client_id, objective, platforms, ${ELIGIBILITY_COLUMNS}`);
  const first = withCompleteness.error ? await build("score, format, client_id, methodology_version, objective, platforms") : withCompleteness;
  const second = first.error ? await build("score, format, client_id") : null;
  const data = first.error ? (second!.error ? (await build("score, format")).data : second!.data) : first.data;

  return (data ?? [])
    .filter((row) => typeof row.score === "number" && resolveEligibility(eligibilityFactsFromRow(row)).scored)
    .map((row) => ({ score: row.score as number, format: row.format, clientId: row.client_id ?? null, methodologyVersion: row.methodology_version ?? LEGACY_METHODOLOGY_VERSION, objective: isObjective(row.objective) ? row.objective : null, platforms: row.platforms ?? [] }));
});

// The scores an asset should be measured against: other assets of the same
// client (or, for an asset with no client, other assets with none). A score
// only means something against that client's own work.
// Scores made under different scoring methods are not comparable, so when the asset's own method is given only analyses
// made under the same method count as peers.
export function peersOf<T extends { clientId: string | null; methodologyVersion?: string | null }>(rows: T[], clientId: string | null, method?: string | null): T[] {
  return rows.filter((r) => r.clientId === clientId && (method === undefined || (r.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION) === (method ?? LEGACY_METHODOLOGY_VERSION)));
}

// The analyses one creative's score can fairly be ranked against (the report's and the PDF's benchmark): the same client, the same
// scoring method, the same campaign objective and the same set of assessed placements (each placement has its own requirements, and
// from 2.3.0 a score of several placements is their average). Rows that predate a recorded objective count as "general".
export function comparablePeers<T extends { clientId: string | null; methodologyVersion?: string | null; objective?: Objective | null; platforms?: Platform[] }>(
  rows: T[],
  of: { clientId: string | null; methodologyVersion?: string | null; objective?: Objective | null; platforms: Platform[] }
): T[] {
  const key = (ps: Platform[] | undefined) => [...(ps ?? [])].sort().join("|");
  const want = key(of.platforms);
  const objective = of.objective ?? "general";
  return peersOf(rows, of.clientId, of.methodologyVersion ?? null).filter((r) => (r.objective ?? "general") === objective && key(r.platforms) === want);
}

// For views that summarise a whole library: the analyses made under the newest scoring method that has enough of them to
// compare (earlier methods' scores are not mixed in). With none that qualify, the newest method's analyses, which then
// report too little to compare rather than a blend.
export function comparableByMethod<T extends { methodologyVersion?: string | null }>(assets: T[]): T[] {
  const version = (a: T) => a.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION;
  const count = new Map<string, number>();
  for (const a of assets) count.set(version(a), (count.get(version(a)) ?? 0) + 1);
  const order = [...count.keys()].sort((x, y) => (versionAtLeast(x, y) ? (versionAtLeast(y, x) ? 0 : -1) : 1));
  const pick = order.find((v) => (count.get(v) ?? 0) >= MIN_PEERS_FOR_COMPARISON) ?? order[0];
  return pick === undefined ? [] : assets.filter((a) => version(a) === pick);
}

// The Workspace Overview card needs only these three counts, not the full
// library — a lighter query than getLibrary() for the same reason as
// getFormatScores() above.
export const getSignalSummary = cache(
  async (): Promise<{ total: number; failing: number; lastAnalyzedAt: string | null }> => {
    if (!isSupabaseConfigured()) return { total: 0, failing: 0, lastAnalyzedAt: null };

    const supabase = await createClient();
    const orgId = await activeOrgId();
    let q = supabase.from("signal_assets").select("failed_checks, created_at").eq("status", "done").order("created_at", { ascending: false });
    if (orgId) q = q.eq("org_id", orgId);
    const { data } = await q.returns<{ failed_checks: number | null; created_at: string }[]>();

    const rows = data ?? [];
    return {
      total: rows.length,
      failing: rows.filter((r) => (r.failed_checks ?? 0) > 0).length,
      lastAnalyzedAt: rows[0]?.created_at ?? null,
    };
  }
);

type VersionLink = { id: string; filename: string; score: number | null };

// One step in a creative's revision history, oldest first.
// score is null when a version has no score yet (for example, its analysis didn't finish), never 0.
export type VersionStep = { id: string; filename: string; score: number | null; postedAt: string; current: boolean };

export type AssetDetail = {
  // SIG-028: the versions the analysis was made with (stored at generation), and the validation rules its text is presented with now.
  // A historical report is re-presented, never regenerated: the two are kept apart so neither is mistaken for the other.
  versions?: { generated: Record<string, string> | null; presentation: { validation: string } };
  asset: Asset;
  criteria: Criterion[];
  // Only present for platforms beyond the primary one (asset.platforms[0]) —
  // the primary's score/criteria are already on `asset`/`criteria` above.
  platformScores: PlatformScore[];
  findings: VideoFinding[] | StaticFinding[];
  topFix: { title: string; clears: number; refinement?: boolean; criteria: string[]; body: string; timestamps?: number[]; benefit?: string; priority?: "high" | "medium" | "low" | null };
  // How each placement did, the primary first. Technical requirements and
  // strategic best practice are kept apart; see methodology.ts.
  assessments: Assessment[];
  exec: ExecSummary;
  // The scoring method this asset's score came from. "1.0.0" for assets
  // analysed before objectives and the technical/strategic split existed.
  methodologyVersion: string;
  // Where each recommendation stands (migration 0026); empty until used.
  recStatus: Record<string, string>;
  // Per-frame safe-zone clearance (video, new analyses). Empty for older assets.
  safeZoneFrames: { t: number; topClearancePct: number; bottomClearancePct: number; leftClearancePct?: number; rightClearancePct?: number }[];
  assetUrl: string | null;
  // A carousel's slides in order (absent for anything else).
  slides?: CarouselSlideView[];
  frames?: { t: number; url: string }[];
  durationSeconds: number | undefined;
  // A simple predecessor/successor link, not a full version tree — "what
  // did I try right before this" is the useful question here.
  previousVersion: VersionLink | null;
  nextVersion: VersionLink | null;
  // The whole revision chain this asset sits in (oldest first), so the report
  // can show how the score moved from one attempt to the next.
  versionTrail: VersionStep[];
  // Video only. Empty when the asset was analysed before beats existed (or
  // before migration 0022 was run) — the report shows an "unlock" state.
  beats: Beat[];
  momentum: MomentumPoint[];
  fixPlan: FixPlan | null;
  // The revision brief: built once, here, from the analysis, validated, and then limited to what the
  // account's plan includes. The report, the PDF and the share link all read this and nothing else,
  // so they cannot disagree about what the recommendations are.
  recommendations: Recommendation[];
  // What the creative was read as (production style, archetype, audio intent...). Null on analyses that recorded none.
  creativeContext: CreativeContext | null;
  // What the team has told Signal about the creative, with who and when. Null when nothing was corrected.
  contextCorrection: StoredCorrection | null;
  // The file has no audio track or is silent throughout (measured from the file).
  silentFile: boolean;
  // Alternative concepts to test: hypotheses, never deficiencies, never counted in the score.
  testIdeas: string[];
  // What validation found (before any plan limit). Errors are also on the recommendation's `review`.
  integrity: IntegrityReport;
  // What this account's plan includes. The deeper outputs it doesn't include have
  // already been withheld from this object, on the server.
  access: AccessFlags;
  // How the placements were decided (chosen one by one from 2.3.0, with each one's suitability for the file; null before), and how
  // the headline readiness was made from them: their average (2.3.0, several placements) or the first placement's own score.
  // Optional so fixtures and analyses made before it read as before.
  placementInfo?: { record: PlacementRecord | null; overallBasis: "average" | "primary" };
  // Methodology 3.0.0: the canonical assessment the rest of this object is projected from (v3/view.ts). Absent on earlier analyses.
  v3?: V3Detail | null;
  // Whether the analysis is supported well enough to carry a score, and why not (lib/signal/completeness.ts). Every surface that shows a
  // number reads this first. Optional so fixtures made before it read as complete.
  completeness?: Completeness;
  // What evidence the analysis had (file, frames, transcript, audio): one answer every surface reads (completeness.ts availabilityOf).
  availability?: Availability;
};

// cache() dedupes this across generateMetadata and the page component,
// which both need the same asset — without it, every report view paid for
// this whole function's queries twice.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type DbClient = SupabaseClient<any>;

// Loads everything a report shows for one asset. Takes the Supabase client to
// read with, so the signed-in report (the person's own session, with workspace
// rules applied) and the public share page (the service role, after the share
// token has been checked) run the exact same code. `history` is the revision
// trail and neighbouring versions: useful to the team, not something to show a
// client.
async function loadAssetDetail(supabase: DbClient, id: string, options: { history: boolean }): Promise<AssetDetail | null> {
  // The account's entitlements are read as soon as the asset is known, in parallel
  // with the report's other queries, so gating adds no round trip of its own.
  let entitlements: Promise<OrgEntitlements> | null = null;
  const detail = await loadRawAssetDetail(supabase, id, options, (orgId) => {
    if (orgId) entitlements = getOrgEntitlements(orgId);
  });
  if (!detail) return null;
  const withBrief = withRecommendations(detail);
  // Every route to a report comes through here: the signed-in page, the PDF and
  // the public share link. Gating once, at the source, means none of them can
  // hand out more than the owning account's plan includes.
  if (!entitlements) return gateAssetDetail(withBrief, FULL_ACCESS);
  const resolved = await (entitlements as Promise<OrgEntitlements>);
  return gateAssetDetail(withBrief, resolved.entitlements, resolved.plan);
}

// A loaded analysis before its brief is built. `claimCorpus` is what the analysis observed the creative saying or showing, used only to
// tell a claim the creative already makes from one a recommendation would introduce; it never leaves the server.
// `boxOf` finds the recorded box behind an evidence id on a still creative (never sent to the browser as a function: it is used here).
// recordedText: each line of on-screen text the analysis recorded, whole, so a quotation stored cut short can be completed from it.
type RawAssetDetail = Omit<AssetDetail, "access" | "recommendations" | "integrity" | "testIdeas"> & { claimCorpus?: string; boxOf?: BoxLookup; brandNames?: string[]; visualsRead?: boolean; recordedText?: string[] };

// When the sampled frames could not be read, a recommendation that rests on what is on screen has nothing behind it. What stays: the
// technical requirements and file measurements, and edits whose only evidence is what was said.
const VISUAL_EVIDENCE = /^(?:Frame at|The image:|On-screen text|Brand first|Product first|Logo first|Text first)|\(sampled frame\)|\bfirst observed in the frame\b|\bframe at \d/i;
const VISUAL_EDIT = /\b(?:on-?screen|overlay|caption|subtitle|logo|wordmark|frame|shot|visual|cutaway|insert|graphic|text card|end card|safe zone|layout|composition|crop|close-up|packshot|b-roll|lighting|colou?r|payoff|reveal|demonstration|demo|before[- ]and[- ]after|footage|on camera|visible|teeth result|result shot)\b/i;
export function restsOnUnreadVisuals(r: Recommendation): boolean {
  if (r.kind === "technical" || /pacing_duration-duration/.test(r.id)) return false;
  const lines = [...r.evidenceRefs.map((e) => e.evidence), r.summary, r.issue];
  if (lines.some((l) => VISUAL_EVIDENCE.test(l ?? ""))) return true;
  return r.actions.some((a) => VISUAL_EDIT.test(a.text)) || VISUAL_EDIT.test(r.title);
}

// Builds and validates the revision brief from a loaded analysis. Pure: no model call, no query. When the sampled frames could not be
// read, nothing visual is presented as observed: no "working well" verdicts, no visual-momentum peak, and each category's observation
// says why it is missing (the recommendations are filtered the same way, below).
// The last check before anything is shown (SIG-030): every heading is complete, and Fix First names the same heading as the first
// recommendation. The report, the shared page and the PDF all read through here.
function gateHeadings<T extends { recommendations: Recommendation[]; topFix?: { title: string } }>(d: T): T {
  const before = d.recommendations.map((r) => r.title);
  let changed = false;
  const recommendations = d.recommendations.map((r) => {
    const g = ensureHeading(r);
    changed ||= g.rebuilt;
    // Every sentence Signal wrote is whole (SIG-031): a damaged last clause is left out rather than shown.
    const fix = (t: string) => {
      const closed = withClosedReferences(t);
      const moments = withRepairedMoments(closed.text);
      const joined = withJoinedFragments(moments.text);
      const x = withoutDamagedClauses(joined.text);
      changed ||= x.repaired || closed.repaired || moments.repaired || joined.repaired;
      return x.text;
    };
    const rec = g.rec;
    return { ...rec, issue: fix(rec.issue), summary: fix(rec.summary), edit: fix(rec.edit), benefit: fix(rec.benefit), actions: rec.actions.map((a) => ({ ...a, text: fix(a.text) })) };
  });
  if (!changed) return d;
  const topFix = d.topFix && recommendations[0] && d.topFix.title === before[0] ? { ...d.topFix, title: recommendations[0].title } : d.topFix;
  return { ...d, recommendations, ...(d.topFix ? { topFix } : {}) };
}

// The stored assessment with its measured findings rewritten from today's re-derivation (SIG-020, SIG-033), only when that re-derivation
// scores exactly as the record did; otherwise the record as it is. Exported for testing.
export function withCurrentMeasuredFindings(stored: V3Assessment, again: V3Assessment | null): V3Assessment {
  if (!again || again.readiness !== stored.readiness) return stored;
  const scoresMatch = stored.placements.every((p) => again.placements.find((q) => q.placement === p.placement)?.readiness === p.readiness);
  if (!scoresMatch) return stored;
  const fresh = again.findings.filter((f) => f.source === "measured");
  const kept = stored.findings.filter((f) => f.source !== "measured");
  return { ...stored, findings: [...kept, ...fresh] };
}

export function withRecommendations(raw: RawAssetDetail): Omit<AssetDetail, "access"> {
  const out = gateHeadings(withoutUnconfirmedText(forDisplay(briefOf(raw), { still: raw.asset.format !== "video", recorded: raw.recordedText ?? [] })));
  if (raw.visualsRead !== false) return out;
  const unread = "Not assessed: the sampled frames could not be read.";
  const assessments = out.assessments.map((a) => ({ ...a, strategic: a.strategic.map((x) => ({ ...x, evidence: /^Said at/i.test(x.evidence ?? "") ? x.evidence : unread })) }));
  // A check shown as not assessed is never the check a recommendation is filed under: unavailable evidence is not a failed check. A
  // length guideline measured from the file stays (the duration is known), as a placement guideline rather than a pacing verdict.
  const notAssessed = new Set(assessments.flatMap((a) => a.strategic.filter((x) => x.evidence === unread).map((x) => x.name)));
  const unfiled = (names: string[]) => names.filter((n) => !notAssessed.has(n) && !notAssessed.has(displayName(n)));
  return {
    ...out,
    exec: { ...out.exec, strengths: [] },
    momentum: [],
    assessments,
    recommendations: out.recommendations.map((r) => ({ ...r, criteria: unfiled(r.criteria), criteriaRaw: unfiled(r.criteriaRaw) })),
  };
}
// A still image has no timeline: a reference to "the on-screen text at 0:00" or "the frame at 0:00" written before the format was known
// names the text or the image instead, and a lone "(at 0:00)" is dropped.
export function stillWording(t: string, still: boolean): string {
  if (!still || !t) return t;
  return t
    // An evidence line recorded for the picture ("Frame at 0:00: A dark background image …") names the image.
    .replace(/\bFrame at 0:00:\s*/g, "The image: ")
    .replace(/\bOn-screen text at 0:00:\s*/g, "On-screen text: ")
    .replace(/\bthe (on-screen text|text) at 0:00\b/gi, "the $1")
    .replace(/\bthe frame at 0:00\b/gi, "the image")
    .replace(/\s*\(at 0:00\)/g, "")
    // "(at 0:00, 'Results may vary')" and "… (at 0:00) is stated": a still has no time, wherever one was written.
    .replace(/\(at 0:00,\s*/g, "(")
    .replace(/,?\s+at 0:00\b(?!\s*[-–:])/g, "")
    .replace(/[-–]#\d+\b/g, "")
    // The last step for a still, so nothing an earlier step left of a block number is shown: "the on-screen text-11", "at 0:00#3",
    // and "the on-screen text the on-screen text" from an id written after its own description.
    .replace(/\b(the on-screen text|on-screen text)(?:\s+at\s+0:00)?(?:[-–]#?|#)\d+\b/gi, "$1")
    .replace(/\b(\d{1,2}:\d{2})#\d+\b/g, "$1")
    .replace(/\b(the on-screen text),?\s+(?:the\s+)?on-screen text\b/gi, "$1");
}
// What leaves the server once the brief is built. The stored assessment's raw recommendations, summary and reading of the creative
// were turned into the brief above (claims checked, references resolved, headings written); the page never needs them, so they are
// not sent, and the text the page does show from the assessment passes the same reference clean-up. Scores are untouched.
// Speech the screen could not confirm is read by the checks in briefOf (anything quoting it is withheld) and then dropped: it is never sent
// to the browser, a shared report's page source included (SIG-001).
export function withoutUnconfirmedText(d: Omit<AssetDetail, "access">): Omit<AssetDetail, "access"> {
  if (!d.v3?.uncertainText) return d;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- taken out of what is sent, not used here
  const { uncertainText: _unconfirmed, ...v3 } = d.v3;
  return { ...d, v3 };
}
export function forDisplay(d: Omit<AssetDetail, "access">, opts: { still: boolean; recorded: string[] } = { still: false, recorded: [] }): Omit<AssetDetail, "access"> {
  const tx = d.v3?.transcript;
  // One rule for every sentence the page, the share page and the PDF show: references as moments (no time on a still), quotations
  // whole or visibly shortened, completed from the recorded text when they were stored cut short (lib/signal/editorial.ts).
  const tidy = (t: string) => (t ? completeQuotes(stillWording(humaniseRefs(t, tx ?? [], { still: opts.still }), opts.still), opts.recorded) : t);
  const recs = d.recommendations.map((r) => ({
    ...r,
    title: tidy(r.title),
    summary: tidy(r.summary),
    issue: tidy(r.issue),
    edit: tidy(r.edit),
    benefit: tidy(r.benefit),
    actions: r.actions.map((a) => ({ ...a, text: tidy(a.text) })),
    evidenceRefs: r.evidenceRefs.map((e) => ({ ...e, evidence: tidy(e.evidence) })),
    ...(r.region ? { region: { ...r.region, label: tidy(r.region.label) } } : {}),
  }));
  d = { ...d, recommendations: recs };
  const cat = <C extends { observation?: string; rationale?: string; checks?: { evidence: string }[] }>(c: C): C => ({ ...c, ...(c.observation !== undefined ? { observation: tidy(c.observation) } : {}), ...(c.rationale !== undefined ? { rationale: tidy(c.rationale) } : {}), ...(c.checks ? { checks: c.checks.map((k) => ({ ...k, evidence: tidy(k.evidence) })) } : {}) });
  const assessments = d.assessments.map((a) => ({ ...a, strategic: a.strategic.map((x) => ({ ...x, evidence: tidy(x.evidence) })), technical: a.technical.map((x) => ({ ...x, evidence: tidy(x.evidence) })) }));
  // The summary's strengths and the timeline's moments read the same way: transcript ids as moments, never as ids.
  // Every line of the summary and the Fix First card, not only its strengths (17 Dec: a still's priorities showed "(at 0:00, …)").
  const exec = {
    ...d.exec,
    assessment: tidy(d.exec.assessment),
    highestImpact: tidy(d.exec.highestImpact),
    strengths: d.exec.strengths.map((x) => ({ ...x, detail: tidy(x.detail) })),
    priorities: d.exec.priorities.map((x) => ({ ...x, name: tidy(x.name), detail: tidy(x.detail) })),
  };
  d = { ...d, topFix: { ...d.topFix, title: tidy(d.topFix.title), body: tidy(d.topFix.body) } };
  if (!d.v3) return { ...d, assessments, exec };
  const a = d.v3.assessment;
  return {
    ...d,
    assessments,
    exec,
    v3: { ...d.v3, moments: d.v3.moments?.map((m) => ({ ...m, what: tidy(m.what) })), assessment: { ...a, findings: [], summary: "", understanding: null, strategy: a.strategy.map(cat), placements: a.placements.map((p) => ({ ...p, platform: p.platform.map(cat) })) } },
  };
}
function briefOf(raw: RawAssetDetail): Omit<AssetDetail, "access"> {
  // The recorded text is read in forDisplay (above) and never sent to the browser.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- taken out of what is sent, not used here
  const { claimCorpus = "", boxOf, brandNames = [], visualsRead = true, recordedText: _recorded, ...detail } = raw;
  // Every summary passes the same output checks as the recommendations: internal references resolved, no claim the creative does not
  // make, no promise of campaign results (lib/signal/rec-refine.ts).
  const summaryText = (t: string) => spell(withoutPerformancePromises(withoutUnsupportedClaims(humaniseRefs(t, detail.v3?.transcript ?? []), claimCorpus)));
  // Only edits the evidence can support (above).
  const supported = (recs: Recommendation[]) => (visualsRead ? recs : recs.filter((r) => !restsOnUnreadVisuals(r)));
  // Every sentence the report shows spells a recognised brand as the creative does (lib/signal/v3/brand-names.ts).
  const spell = (t: string) => (brandNames.length && t ? normaliseBrandMentions(t, brandNames).text : t);
  const spellRec = (r: Recommendation): Recommendation => (brandNames.length ? { ...r, title: spell(r.title), summary: spell(r.summary), issue: spell(r.issue), edit: spell(r.edit), benefit: spell(r.benefit), actions: r.actions.map((a) => ({ ...a, text: spell(a.text) })), evidenceRefs: r.evidenceRefs.map((e) => ({ ...e, evidence: spell(e.evidence) })) } : r);
  const primary = detail.assessments[0];
  const objective = detail.asset.objective ?? null;
  // The last step before anything is shown: safeguards, duplicates, contradictions and ordering (lib/signal/rec-refine.ts).
  const refine = (recs: Recommendation[]) => refineSpelled(recs);
  const refineSpelled = (recs: Recommendation[]) => {
    const out = refineRecommendations(recs, { assessment: primary, assessments: detail.assessments, objective, durationSeconds: detail.durationSeconds, corpus: claimCorpus, transcript: detail.v3?.transcript, uncertainSpeech: detail.v3?.uncertainText, uncertainSpans: detail.v3?.uncertainSpeech, format: detail.asset.format, silent: detail.silentFile, deliberateStyle: styleIsDeliberate(detail.creativeContext) });
    return { recs: supported(out.recs).map(spellRec), notes: out.notes };
  };
  // Alternative lines and concepts pass the same claim and disclosure safeguards.
  const fixPlan = detail.fixPlan ? { ...detail.fixPlan, hookLines: safeCopyLines(detail.fixPlan.hookLines, claimCorpus), ctaLines: safeCopyLines(detail.fixPlan.ctaLines, claimCorpus) } : null;
  // 3.0.0: the findings were classified, evidenced and validated when the analysis was made (v3/judgements.ts, recommendations.ts).
  // They are read as they were stored; the 2.x brief builder would re-derive them from 2.x criteria that a 3.0.0 analysis does not have.
  if (detail.v3) {
    // Every material scored weakness is accounted for by a recommended change (v3/coverage.ts), with one bounded retry when the output
    // checks removed the action that addressed it. The reasons are recorded with the report's integrity notes.
    const toRecs = (a: V3Assessment) => refine(v3Recommendations(a, objective, (detail.frames ?? []).map((f) => f.t), detail.asset.format === "static" ? boxOf : undefined));
    const first = withWeaknessCoverage(detail.v3.assessment);
    let assessment = first.assessment;
    let added = first.added;
    let refined = toRecs(assessment);
    let accounted = accountForWeaknesses(refined.recs, assessment);
    const missing = accounted.entries.filter((e) => e.status === "unaddressed").map((e) => e.category);
    if (missing.length) {
      const again = withWeaknessCoverage(assessment, missing);
      assessment = again.assessment;
      added = [...added, ...again.added];
      refined = toRecs(assessment);
      accounted = accountForWeaknesses(refined.recs, assessment);
    }
    const recs = accounted.recs;
    const notes = [...refined.notes, ...coverageNotes(added, accounted.entries)];
    const top = recs[0];
    return {
      ...detail,
      fixPlan,
      topFix: top ? { ...detail.topFix, title: top.title, body: top.summary, criteria: top.criteriaRaw, clears: top.criteriaRaw.length, timestamps: top.timestamps, priority: top.priority } : detail.topFix,
      exec: { ...detail.exec, assessment: withoutLeadingSentence(summaryText(detail.exec.assessment), detail.exec.tier), highestImpact: top?.title ?? detail.exec.highestImpact, priorities: recs.filter((r) => !r.optional).slice(0, 3).map((r) => ({ name: r.title, detail: r.summary })) },
      recommendations: recs,
      testIdeas: visualsRead ? safeTestIdeas(v3TestIdeas(assessment), claimCorpus).map(withoutPerformancePromises) : [],
      integrity: { issues: notes.map((n) => ({ severity: "warning" as const, code: "RECONCILED" as const, message: n.message, recId: n.recId })), errors: 0, warnings: notes.length },
    };
  }
  const built = buildRecommendations({
    assessment: primary,
    assessments: detail.assessments,
    topFix: detail.topFix,
    fixPlan: detail.fixPlan,
    format: scoringFormat(detail.asset.format),
    frameTimes: (detail.frames ?? []).map((f) => f.t),
    durationSeconds: detail.durationSeconds,
    objective,
    context: detail.creativeContext,
    silentFile: detail.silentFile,
  });
  const ctx = { assessment: primary, durationSeconds: detail.durationSeconds, platforms: detail.asset.platforms, objective };
  const validated = validateRecommendations(built, ctx);
  const { recs, notes } = refine(validated.recs);
  const report = validated.report;
  // The first recommendation after ordering is the one to do first: the highest-impact card and the summary say what it says.
  const first = recs[0];
  const topCard = first ? { ...topFixView(detail.topFix, recs), title: first.title, body: first.issue || first.summary || detail.topFix.body, criteria: first.criteriaRaw, clears: first.criteriaRaw.length, refinement: first.type === "refinement", timestamps: first.timestamps } : topFixView(detail.topFix, recs);
  const consistency = validateReportConsistency({ recs: first ? [{ ...first, kind: "top" as const }, ...recs.slice(1).map((r) => (r.kind === "top" ? { ...r, kind: "edit" as const } : r))] : recs, summaryHighestImpact: first?.title ?? detail.exec.highestImpact, topCardTitle: topCard.title, topCardClears: topCard.clears, counts: reportCounts(primary, recs) });
  const reconciled = notes.map((n) => ({ severity: "warning" as const, code: "RECONCILED" as const, message: n.message, recId: n.recId }));
  return {
    ...detail,
    fixPlan,
    // The highest-impact card and the summary both say what the first recommendation says.
    topFix: topCard,
    exec: { ...detail.exec, assessment: withoutLeadingSentence(summaryText(detail.exec.assessment), detail.exec.tier), highestImpact: first?.title ?? detail.exec.highestImpact, priorities: recs.filter((r) => !r.optional).slice(0, 3).map((r) => ({ name: r.title, detail: r.summary })) },
    recommendations: recs,
    // Different concepts to try, kept apart from the revision brief and never scored.
    testIdeas: safeTestIdeas(testIdeasOf(detail.fixPlan, detail.creativeContext, [
      // Historic readings can still carry these as weak. For a silent or deliberately produced creative they are things to try, not corrections.
      ...(detail.silentFile && primary.strategic.some((r) => r.name === "Hook window audio onset" && (r.status === "weak" || r.status === "opportunity")) ? ["Test a version with music or a voiceover from the first second"] : []),
      ...(styleIsDeliberate(detail.creativeContext) && primary.strategic.some((r) => r.name === "Native feel vs polished ad" && (r.status === "weak" || r.status === "opportunity")) ? ["Test a version with real-world product footage alongside the animation"] : []),
    ]), claimCorpus).map(withoutPerformancePromises),
    integrity: { issues: [...report.issues, ...consistency, ...reconciled], errors: report.errors + consistency.filter((i) => i.severity === "error").length, warnings: report.warnings + consistency.filter((i) => i.severity === "warning").length + reconciled.length },
  };
}

async function loadRawAssetDetail(supabase: DbClient, id: string, options: { history: boolean }, onOwner?: (orgId: string | null) => void): Promise<RawAssetDetail | null> {
  const { data: assetRow } = await supabase.from("signal_assets").select("*").eq("id", id).eq("status", "done").single();
  if (!assetRow) return null;
  onOwner?.((assetRow.org_id as string | null | undefined) ?? null);

  const isVideo = assetRow.format === "video";
  const isCarousel = assetRow.format === "carousel";

  // Independent of each other once assetRow is known — run together instead
  // of waterfalling sequential round-trips. Videos no longer have a source
  // file to sign (deleted after analysis) — they get their persisted
  // keyframes instead; statics still sign their one original file.
  const [{ data: criteriaRows }, { data: findingRows }, { data: signedUrlData }, { data: frameRows }, { data: platformScoreRows }, { data: beatRows }] =
    await Promise.all([
      supabase.from("signal_criteria").select("*").eq("asset_id", id).order("sort_order"),
      supabase.from("signal_findings").select("*").eq("asset_id", id).order("sort_order"),
      isVideo
        ? Promise.resolve({ data: null })
        : signer(supabase).from("signal-assets").createSignedUrl(assetRow.storage_path, 60 * 60),
      isVideo
        ? supabase.from("signal_frames").select("*").eq("asset_id", id).order("t")
        : Promise.resolve({ data: [] as { t: number; storage_path: string; momentum?: number | null }[] }),
      supabase.from("signal_platform_scores").select("*").eq("asset_id", id),
      // Added by migration 0022 — a missing table just comes back as an error
      // with no data, which reads as "no beats yet".
      isVideo ? supabase.from("signal_beats").select("*").eq("asset_id", id).order("sort_order") : Promise.resolve({ data: null }),
    ]);

  // A carousel's slides, in order, each with its own picture and what was judged and measured about it.
  let slides: CarouselSlideView[] | undefined;
  if (isCarousel) {
    const { data: slideRows } = await supabase.from("signal_asset_slides").select("position, filename, storage_path, width, height, analysis").eq("asset_id", id).order("position");
    const signedSlides = await Promise.all((slideRows ?? []).map((row) => signer(supabase).from("signal-assets").createSignedUrl(row.storage_path as string, 60 * 60)));
    const verdictOf = (v: unknown): "pass" | "partial" | "fail" | null => (v === "pass" || v === "partial" || v === "fail" ? v : null);
    const check = (name: string, raw: unknown) => {
      const c = (raw ?? {}) as { verdict?: unknown; evidence?: unknown };
      return { name, verdict: verdictOf(c.verdict), evidence: typeof c.evidence === "string" ? c.evidence : "" };
    };
    slides = (slideRows ?? []).map((row, i) => {
      const a = (row.analysis ?? {}) as Record<string, unknown>;
      return {
        position: row.position as number,
        filename: row.filename as string,
        url: signedSlides[i]?.data?.signedUrl ?? null,
        width: (row.width as number | null) ?? null,
        height: (row.height as number | null) ?? null,
        checks: row.analysis ? [check("Message", a.message), check("Text legibility", a.legibility), check("Product framing", a.product)] : [],
        topClearancePct: typeof a.topClearancePct === "number" ? a.topClearancePct : null,
        bottomClearancePct: typeof a.bottomClearancePct === "number" ? a.bottomClearancePct : null,
      };
    });
  }

  let frames: { t: number; url: string }[] | undefined;
  if (isVideo && frameRows && frameRows.length > 0) {
    // One createSignedUrl call per frame, not the batched createSignedUrls —
    // see getLibrary() above for why the batched endpoint's path-matching
    // can't be trusted.
    const signedFrameUrls = await Promise.all(
      frameRows.map((f) => signer(supabase).from("signal-assets").createSignedUrl(f.storage_path, 60 * 60))
    );
    frames = frameRows
      .map((f, i) => ({ t: f.t, url: signedFrameUrls[i]?.data?.signedUrl ?? "" }))
      .filter((f) => f.url);
  }

  const momentum: MomentumPoint[] = (frameRows ?? [])
    .filter((f: { momentum?: number | null }) => typeof f.momentum === "number")
    .map((f: { t: number; momentum?: number | null }) => ({ t: f.t, momentum: f.momentum as number }));
  const beats: Beat[] = (beatRows ?? []).map((b: { name: string; start_s: number | string; end_s: number | string; score: number; summary: string }) => ({
    name: b.name,
    start: Number(b.start_s),
    end: Number(b.end_s),
    score: b.score,
    summary: b.summary,
  }));
  const fixPlan: FixPlan | null =
    assetRow.fix_plan && Array.isArray(assetRow.fix_plan.changes)
      ? {
          changes: assetRow.fix_plan.changes,
          hookLines: Array.isArray(assetRow.fix_plan.hookLines) ? assetRow.fix_plan.hookLines : [],
          ctaLines: Array.isArray(assetRow.fix_plan.ctaLines) ? assetRow.fix_plan.ctaLines : [],
        }
      : null;

  // The one eligibility decision (lib/signal/completeness.ts), from the same facts the library, dashboard, Benchmarks, Compare and the
  // percentile read. An analysis that cannot be scored has no readiness score here: never the stored number, never zero.
  const eligibility = resolveEligibility(eligibilityFactsFromMeta(assetRow));
  const storedScore = typeof assetRow.score === "number" && Number.isFinite(assetRow.score) ? assetRow.score : null;
  const asset: Asset = {
    id: assetRow.id,
    filename: assetRow.filename,
    format: assetRow.format,
    platforms: assetRow.platforms && assetRow.platforms.length > 0 ? assetRow.platforms : ["Meta"],
    score: eligibility.scored ? storedScore : null,
    failedChecks: assetRow.failed_checks ?? 0,
    postedAt: formatDate(assetRow.created_at),
    createdAtIso: assetRow.created_at,
    clientId: assetRow.client_id ?? null,
    campaign: assetRow.campaign ?? null,
    duration: assetRow.duration_seconds ? formatDuration(assetRow.duration_seconds) : undefined,
    width: assetRow.width ?? null,
    height: assetRow.height ?? null,
    durationSeconds: assetRow.duration_seconds ?? null,
    objective: isObjective(assetRow.objective) ? assetRow.objective : null,
    methodologyVersion: assetRow.methodology_version ?? LEGACY_METHODOLOGY_VERSION,
    displayName: assetRow.display_name ?? null,
    ...(slides ? { slideCount: slides.length } : {}),
    criteria: [],
  };

  // Only the additional (non-primary) platforms are surfaced here — the
  // primary's own row duplicates asset.score/failedChecks/criteria above.
  // Only the placements the person chose for this asset, in the order they
  // chose them. A stale row for any other placement never reaches a report,
  // the PDF or the share page.
  const platformScores: PlatformScore[] = asset.platforms
    .slice(1)
    .map((platform) => (platformScoreRows ?? []).find((r) => r.platform === platform))
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
    .map((r) => ({
      platform: r.platform,
      score: r.score,
      failedChecks: r.failed_checks,
      criteria: r.criteria,
    }));

  const criteria: Criterion[] = (criteriaRows ?? []).map((r) => ({
    name: r.name,
    tier: r.tier,
    evidence: r.evidence,
    verdict: r.verdict,
  }));

  const topFix = {
    title: assetRow.top_fix_title ?? "",
    clears: assetRow.top_fix_clears ?? 0,
    criteria: assetRow.top_fix_criteria ?? [],
    body: assetRow.top_fix_body ?? "",
    timestamps: Array.isArray(assetRow.top_fix_timestamps) ? (assetRow.top_fix_timestamps as number[]) : [],
    benefit: assetRow.top_fix_benefit ?? "",
    priority: (assetRow.top_fix_priority as "high" | "medium" | "low" | null) ?? null,
  };

  // Technical and strategic results for every placement, derived from the
  // stored criteria and the measured file. Re-derived on every read, so assets
  // analysed under earlier rules get the same separation as new ones.
  const objective: Objective = asset.objective ?? "general";
  // How the sound was measured, when the analysis recorded it (newer analyses do).
  const audioMeta = assetRow.analysis_meta?.audio;
  const audioStatus = audioMeta?.status;
  const measured = {
    width: asset.width,
    height: asset.height,
    durationSeconds: asset.durationSeconds,
    audio: (["detected", "silent", "too_quiet", "no_track", "failed", "unavailable"] as const).includes(audioStatus) ? (audioStatus as AudioStatus) : null,
    audioReason: typeof audioMeta?.reason === "string" ? audioMeta.reason : null,
    audioPeakDb: typeof audioMeta?.peakDb === "number" ? audioMeta.peakDb : null,
  };
  // Opening elements the sampled frames could not place either side of a platform's hook window.
  const hookUnverifiedFor = (platform: string): UnverifiedCheck[] => {
    const raw = (assetRow.analysis_meta?.unverifiedChecks ?? assetRow.analysis_meta?.hookUnverified)?.[platform];
    return Array.isArray(raw) ? raw.filter((u: unknown): u is UnverifiedCheck => !!u && typeof (u as UnverifiedCheck).name === "string" && typeof (u as UnverifiedCheck).evidence === "string") : [];
  };
  // The scoring method the analysis was made under decides how it is read: earlier analyses keep their rules, and only an
  // analysis that recorded what the creative was has applicability applied.
  const rules = { methodologyVersion: asset.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION, context: applyCorrection(sanitiseContext(assetRow.analysis_meta?.creativeContext), sanitiseStored(assetRow.analysis_meta?.contextCorrection)?.current) };
  // A carousel is read with its own rules (every slide measured, the sequence checked); everything else by its format.
  const slideSizes = (slides ?? []).filter((sl) => sl.width && sl.height).map((sl) => ({ width: sl.width as number, height: sl.height as number }));
  const assessFor = (platform: Platform, list: Criterion[]): Assessment =>
    isCarousel
      ? assessCarousel({ platform, objective, criteria: list, slides: slideSizes, context: rules.context, methodologyVersion: rules.methodologyVersion })
      : assess({ platform, format: scoringFormat(asset.format), objective, criteria: list, ...measured, ...rules, unverified: hookUnverifiedFor(platform) });
  const assessments: Assessment[] = [
    assessFor(asset.platforms[0], criteria),
    ...platformScores.filter((p) => p.criteria.length > 0).map((p) => assessFor(p.platform, p.criteria)),
  ];
  // The version saved with the analysis is authoritative everywhere. The
  // assessments are grouped and labelled with today's wording, but they never
  // claim to have been scored under a method the asset wasn't.
  for (const a of assessments) a.methodologyVersion = asset.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION;
  // Every readiness number on a report is the one stored with the analysis: the headline, the placement table and the matrix all read it.
  // Re-reading stored evidence can differ slightly (for example an earlier audio reading is now shown as unable to verify), and then the
  // difference is recorded on the assessment and explained on the Methodology tab, never swapped in silently.
  // From 2.3.0 an analysis of several placements stores their average as its headline score, so the first placement's own stored score
  // is read from its own row. Earlier analyses stored the first placement's score as the headline, and keep being read that way.
  const averaged = versionAtLeast(asset.methodologyVersion, PLACEMENTS_SINCE) && asset.platforms.length > 1;
  const primaryRowScore = (platformScoreRows ?? []).find((r) => r.platform === asset.platforms[0])?.score;
  applyStoredScores(assessments, (platform) => (platform === asset.platforms[0] ? (averaged ? primaryRowScore : storedScore) : platformScores.find((p) => p.platform === platform)?.score));
  // The summary's wording is built from the stored analysis; for an analysis without a score no screen shows its readiness or tier.
  let exec = buildExecSummary({
    assessment: assessments[0],
    score: storedScore ?? undefined,
    topFixTitle: topFix.title,
    aiAssessment: assetRow.assessment,
  });
  // Methodology 3.0.0 stores one canonical assessment; everything on the report is projected from it, never re-scored by 2.x rules.
  // Today's re-derivation from the stored evidence and judgements is kept beside it, and shown only if it differs.
  const recordedV3 = isV3(asset.methodologyVersion) ? readStoredV3(assetRow.analysis_meta?.v3) : null;
  let brandNames: string[] = [];
  let v3: V3Detail | null = null;
  if (recordedV3) {
    const spoken = transcriptOf(assetRow.analysis_meta?.v3Evidence);
    // What is shown never quotes speech that could not be confirmed (SIG-001); the score is re-derived from the record as it was saved.
    const storedV3 = withoutUnconfirmedSpeech(recordedV3, spoken.uncertainText);
    assessments.splice(0, assessments.length, ...v3Assessments(storedV3, asset.platforms));
    exec = v3Exec(storedV3, storedScore ?? storedV3.readiness ?? 0);
    const again = rederiveV3(assetRow.analysis_meta, recordedV3);
    // A brand the transcriber wrote as the words it sounds like ("High Smiles") is spelled as the creative shows it on screen. The stored
    // transcript is unchanged; a corrected line keeps what was heard (lib/signal/v3/brand-names.ts).
    const ev = (assetRow.analysis_meta?.v3Evidence ?? {}) as { understanding?: { brandName?: string | null } | null; frames?: { text?: { text?: string }[] }[] };
    brandNames = brandEntities([ev.understanding?.brandName, storedV3.understanding?.brandName], (ev.frames ?? []).flatMap((f) => (f.text ?? []).map((t) => t.text ?? "")).join(" \n "));
    const extras = evidenceExtrasOf(assetRow.analysis_meta?.v3Evidence, MOMENT_LABEL);
    const fix = (t: string) => normaliseBrandMentions(t, brandNames).text;
    const transcript = spoken.segments.map((seg) => {
      const n = normaliseBrandMentions(seg.text, brandNames);
      return n.changed.length ? { ...seg, text: n.text, heardAs: seg.text } : seg;
    });
    // Signal's own measured findings (safe zones, length, timing) are written by the current rules from the stored evidence, when that
    // re-derivation gives the same score as the record: the score stays the stored one, only the wording follows today's rules (the
    // report says which version presents it, SIG-028). Model findings stay as recorded.
    const presented = withCurrentMeasuredFindings(storedV3, again);
    v3 = { assessment: presented, transcript, speechNote: spoken.note, uncertainSpeech: spoken.uncertain, uncertainText: spoken.uncertainText, derivedReadiness: again && again.readiness !== storedV3.readiness ? again.readiness : null, ...extras, moments: extras.moments?.map((m) => ({ ...m, what: fix(m.what) })) };
    if (v3.derivedReadiness != null && assessments[0]) assessments[0].derivedReadiness = v3.derivedReadiness;
  }

  // Stored with analyses made since completeness was introduced; otherwise read from the stored assessment (never rewritten).
  const storedCompleteness = assetRow.analysis_meta?.completeness as Completeness | undefined;
  const framesRead = Array.isArray(assetRow.analysis_meta?.v3Evidence?.frames) ? (assetRow.analysis_meta.v3Evidence.frames as unknown[]).length : null;
  // The state is the one eligibility decision every other surface makes from the same facts; the full analysis only adds the reasons
  // and what is missing, for the report to say.
  const described: Completeness = recordedV3 ? completenessOfV3(recordedV3, { evidenceProblem: (assetRow.analysis_meta?.v3Evidence?.problem as string | undefined) ?? null, framesRead }) : storedCompleteness && typeof storedCompleteness.state === "string" ? storedCompleteness : completenessOfV2(assessments[0]);
  const state = eligibility.state === "processing" || eligibility.state === "failed_run" ? "failed" : eligibility.state;
  const completeness: Completeness = { ...described, state, scored: eligibility.scored, recoverable: eligibility.scored ? false : described.recoverable || state === "failed" };
  // Whether the sampled frames were read. If not, nothing visual is claimed: no "seen" moment, no visual recommendation, no labels.
  const availability = availabilityOf({ completeness, width: assetRow.width, height: assetRow.height, durationSeconds: assetRow.duration_seconds, isVideo: assetRow.format === "video", transcriptLines: v3?.transcript.length ?? 0, silentFile: measured.audio === "no_track" || measured.audio === "silent" });
  const visualsRead = availability.frames;
  if (!visualsRead && v3?.moments) v3 = { ...v3, moments: v3.moments.map((m) => ({ ...m, seenAt: null })) };
  asset.completeness = { state: completeness.state, scored: completeness.scored };
  // The same action the library offers (completeness.ts recoveryAction): retry from what Signal kept, or upload again.
  asset.recovery = recoveryAction({ scored: completeness.scored, format: assetRow.format, methodologyVersion: asset.methodologyVersion, completeness, evidenceProblem: assetRow.analysis_meta?.v3Evidence?.problem ?? null, recoveries: assetRow.analysis_meta?.recoveries ?? 0 });

  const findings =
    assetRow.format === "video"
      ? ((findingRows ?? []).map((r) => ({
          id: r.id,
          t: r.t,
          criterion: r.criterion_name,
          tier: r.tier,
          failure: r.failure,
          body: r.body,
        })) as VideoFinding[])
      : ((findingRows ?? []).map((r) => ({
          id: r.id,
          marker: r.marker,
          criterion: r.criterion_name,
          tier: r.tier,
          body: r.body,
          region: { top: r.region_top, left: r.region_left, width: r.region_width, height: r.region_height },
          ...(isCarousel && typeof r.slide === "number" ? { slide: r.slide } : {}),
        })) as StaticFinding[]);

  // Every score shown for another version passes the same eligibility decision (lib/signal/completeness.ts).
  type LinkRow = EligibilityRow & { id: string; filename: string; score: number | null };
  const readinessOfRow = (r: EligibilityRow & { score: number | null }) => (typeof r.score === "number" && resolveEligibility(eligibilityFactsFromRow(r)).scored ? r.score : null);
  const [{ data: previousRow }, { data: nextRow }] = await Promise.all([
    options.history && assetRow.revision_of
      ? supabase.from("signal_assets").select(`id, filename, score, ${ELIGIBILITY_COLUMNS}`).eq("id", assetRow.revision_of).maybeSingle<LinkRow>()
      : Promise.resolve({ data: null }),
    options.history
      ? supabase.from("signal_assets").select(`id, filename, score, ${ELIGIBILITY_COLUMNS}`).eq("revision_of", id).order("created_at", { ascending: false }).limit(1).maybeSingle<LinkRow>()
      : Promise.resolve({ data: null }),
  ]);
  const previousVersion: VersionLink | null = previousRow ? { id: previousRow.id, filename: previousRow.filename, score: readinessOfRow(previousRow) } : null;
  const nextVersion: VersionLink | null = nextRow ? { id: nextRow.id, filename: nextRow.filename, score: readinessOfRow(nextRow) } : null;

  // Walk the chain both ways from this asset (a handful of hops at most —
  // nobody revises one ad dozens of times) to show the score moving from one
  // attempt to the next. Sequential on purpose: each hop depends on the last.
  type TrailRow = EligibilityRow & { id: string; filename: string; score: number | null; created_at: string; revision_of: string | null };
  const MAX_HOPS = 8;
  const earlier: TrailRow[] = [];
  let cursor: string | null = options.history ? assetRow.revision_of : null;
  for (let hop = 0; cursor && hop < MAX_HOPS; hop++) {
    const { data: row } = await supabase.from("signal_assets").select(`id, filename, score, created_at, revision_of, ${ELIGIBILITY_COLUMNS}`).eq("id", cursor).eq("status", "done").maybeSingle<TrailRow>();
    if (!row) break;
    earlier.unshift(row);
    cursor = row.revision_of;
  }
  const later: TrailRow[] = [];
  let forward: string = id;
  for (let hop = 0; hop < (options.history ? MAX_HOPS : 0); hop++) {
    const { data: row } = await supabase.from("signal_assets").select(`id, filename, score, created_at, revision_of, ${ELIGIBILITY_COLUMNS}`).eq("revision_of", forward).eq("status", "done").order("created_at", { ascending: false }).limit(1).maybeSingle<TrailRow>();
    if (!row) break;
    later.push(row);
    forward = row.id;
  }
  const toStep = (r: TrailRow, current = false): VersionStep => ({ id: r.id, filename: r.filename, score: readinessOfRow(r), postedAt: formatDate(r.created_at), current });
  const versionTrail: VersionStep[] =
    earlier.length === 0 && later.length === 0
      ? []
      : [...earlier.map((r) => toStep(r)), { id: assetRow.id, filename: assetRow.filename, score: asset.score, postedAt: formatDate(assetRow.created_at), current: true }, ...later.map((r) => toStep(r))];

  return {
    asset,
    creativeContext: rules.context,
    contextCorrection: sanitiseStored(assetRow.analysis_meta?.contextCorrection),
    silentFile: measured.audio === "no_track" || measured.audio === "silent",
    criteria,
    platformScores,
    findings,
    topFix,
    assessments,
    exec,
    methodologyVersion: asset.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION,
    recStatus: assetRow.recommendation_status && typeof assetRow.recommendation_status === "object" ? assetRow.recommendation_status : {},
    safeZoneFrames: Array.isArray(assetRow.analysis_meta?.safeZoneFrames) ? assetRow.analysis_meta.safeZoneFrames : [],
    assetUrl: signedUrlData?.signedUrl ?? null,
    ...(slides ? { slides } : {}),
    frames,
    durationSeconds: assetRow.duration_seconds ?? undefined,
    previousVersion,
    nextVersion,
    versionTrail,
    beats,
    momentum,
    fixPlan,
    placementInfo: {
      record: sanitisePlacementRecord(assetRow.placement_selection ?? assetRow.analysis_meta?.placements),
      overallBasis: averaged ? "average" : "primary",
    },
    ...(v3 ? { v3 } : {}),
    completeness,
    ...(assetRow.format === "static" && recordedV3 ? { boxOf: boxLookupOf(assetRow.analysis_meta?.v3Evidence) } : {}),
    brandNames,
    visualsRead,
    availability,
    // Only what was observed in the creative. Signal's own writing (the summary, recommendations, the top fix) never counts: a claim a
    // recommendation suggested would otherwise read as one the creative already makes, and pass. Before 3.0.0 no transcript or
    // on-screen text was kept, so the recorded evidence lines stand in for it.
    // Each recorded line of on-screen text, whole: a quotation stored cut short is completed from it when the report is read.
    recordedText: recordedScreenText(assetRow.analysis_meta?.v3Evidence),
    versions: { generated: (assetRow.analysis_meta?.versions as Record<string, string> | undefined) ?? null, presentation: { validation: VALIDATION_VERSION } },
    claimCorpus: corpusOf(
      observedText(assetRow.analysis_meta?.v3Evidence).length > 0
        ? observedText(assetRow.analysis_meta?.v3Evidence)
        : [...assessments.flatMap((a) => [...a.strategic.map((r) => r.evidence), ...a.technical.map((r) => r.evidence)]), ...beats.map((b) => b.summary)],
    ),
  };
}

// Everything the 3.0.0 evidence recorded the creative itself saying or showing: on-screen text, the transcript, the claims read.
function recordedScreenText(raw: unknown): string[] {
  const e = (raw ?? {}) as { frames?: { text?: { text?: string }[] }[] };
  return [...new Set((e.frames ?? []).flatMap((f) => (f.text ?? []).map((t) => (t.text ?? "").trim())).filter((x) => x.length > 0))];
}

function observedText(raw: unknown): string[] {
  const e = (raw ?? {}) as { frames?: { description?: string; text?: { text?: string }[] }[]; speech?: { segments?: { text?: string }[] }; understanding?: { claims?: string[]; valueProposition?: string | null; primaryMessage?: string | null } | null };
  return [
    ...(e.frames ?? []).flatMap((f) => [f.description ?? "", ...(f.text ?? []).map((t) => t.text ?? "")]),
    // Confirmed speech only: text Whisper wrote over music is not something the creative says (speech-quality.ts).
    ...transcriptOf(raw).segments.map((s) => s.text),
    ...(e.understanding?.claims ?? []),
    e.understanding?.valueProposition ?? "",
    e.understanding?.primaryMessage ?? "",
  ].filter((x) => typeof x === "string" && x.length > 0);
}

export const getAssetDetail = cache(async (id: string): Promise<AssetDetail | null> => {
  if (!isSupabaseConfigured()) return null;
  return loadAssetDetail(await createClient(), id, { history: true });
});

// For the public share page only: read with the service role, because the
// visitor has no session, and leave out the revision history. The caller must
// have verified the share token before asking for an asset.
export async function getSharedAssetDetail(id: string): Promise<AssetDetail | null> {
  if (!isSupabaseConfigured()) return null;
  return loadAssetDetail(createAdminClient(), id, { history: false });
}

// Only the top few most-frequent failures, and only ones that have failed
// more than once — a single failure isn't a "recurring" theme, it's just
// one asset's report.
const MIN_RECURRING_FAILURES = 2;

// Criteria rows of scored analyses (scoredScope) belonging to the workspace (and client) being looked at. The
// criteria table has no workspace of its own, so it is filtered through its
// asset. Before migration 0024 there is no workspace to filter by.
async function criteriaRowsFor(verdict: "pass" | "fail", clientId: string | null | undefined, assetIds?: string[]) {
  const supabase = await createClient();
  const orgId = await activeOrgId();
  if (!orgId) {
    let legacy = supabase.from("signal_criteria").select("asset_id, name, tier").eq("verdict", verdict);
    if (assetIds) legacy = legacy.in("asset_id", assetIds);
    const [{ data }, scored] = await Promise.all([legacy.returns<{ asset_id: string; name: string; tier: 1 | 2 }[]>(), scoredScope(clientId)]);
    return (data ?? []).filter((r) => scored.has(r.asset_id));
  }
  let q = supabase.from("signal_criteria").select("asset_id, name, tier, signal_assets!inner(org_id, client_id)").eq("verdict", verdict).eq("signal_assets.org_id", orgId);
  if (clientId === null) q = q.is("signal_assets.client_id", null);
  else if (typeof clientId === "string") q = q.eq("signal_assets.client_id", clientId);
  if (assetIds) q = q.in("asset_id", assetIds);
  const [{ data }, scored] = await Promise.all([q.returns<{ asset_id: string; name: string; tier: 1 | 2 }[]>(), scoredScope(clientId)]);
  return (data ?? []).filter((r) => scored.has(r.asset_id));
}

// Assets in the workspace (and client) being looked at, newest first.
async function scopedAssets<T>(columns: string, clientId: string | null | undefined, ascending = false) {
  const supabase = await createClient();
  const orgId = await activeOrgId();
  let q = supabase.from("signal_assets").select(columns).eq("status", "done").order("created_at", { ascending });
  if (orgId) {
    q = q.eq("org_id", orgId);
    if (clientId === null) q = q.is("client_id", null);
    else if (typeof clientId === "string") q = q.eq("client_id", clientId);
  }
  const { data } = await q.returns<T[]>();
  return data ?? [];
}

// The analyses in scope that carry a score (the one eligibility decision, lib/signal/completeness.ts), with that score: the only analyses
// whose criteria enter a workspace pattern, a "weak in N of M" count (either number), a median or a streak. An incomplete analysis keeps
// its own report but never shapes a workspace figure. Read once per request; on a database without the eligibility columns every
// finished analysis counts, as everywhere else.
const scoredScope = cache(async (clientId: string | null | undefined): Promise<Map<string, number>> => {
  const supabase = await createClient();
  const orgId = await activeOrgId();
  type Row = { id: string; score: number | null } & EligibilityRow;
  const read = (columns: string) => {
    let q = supabase.from("signal_assets").select(columns).eq("status", "done");
    if (orgId) {
      q = q.eq("org_id", orgId);
      if (clientId === null) q = q.is("client_id", null);
      else if (typeof clientId === "string") q = q.eq("client_id", clientId);
    }
    return q.returns<Row[]>();
  };
  let { data, error } = await read(`id, score, ${ELIGIBILITY_COLUMNS}`);
  if (error) ({ data, error } = await read("id, score"));
  const scored = new Map<string, number>();
  for (const r of data ?? []) if (typeof r.score === "number" && resolveEligibility(eligibilityFactsFromRow(r)).scored) scored.set(r.id, r.score);
  return scored;
});

// How widely one criterion is rated Weak in the workspace (and client) being
// looked at: which assets, out of how many that were assessed on it at all.
// The second number matters: a video-only criterion can't be "weak" in a static.
export const getCriterionCoverage = cache(async (name: string, clientId?: string | null): Promise<{ weakIds: string[]; applicable: number }> => {
  if (!isSupabaseConfigured()) return { weakIds: [], applicable: 0 };
  const supabase = await createClient();
  const orgId = await activeOrgId();
  let q = supabase.from("signal_criteria").select("asset_id, verdict, signal_assets!inner(org_id, client_id, status)").eq("name", name).eq("signal_assets.status", "done");
  if (orgId) {
    q = q.eq("signal_assets.org_id", orgId);
    if (clientId === null) q = q.is("signal_assets.client_id", null);
    else if (typeof clientId === "string") q = q.eq("signal_assets.client_id", clientId);
  }
  const [{ data }, scored] = await Promise.all([q.returns<{ asset_id: string; verdict: string }[]>(), scoredScope(clientId)]);
  const rows = (data ?? []).filter((r) => scored.has(r.asset_id));
  return { weakIds: rows.filter((r) => r.verdict === "fail").map((r) => r.asset_id), applicable: rows.length };
});

// Every weakness found in the workspace (and client) being looked at, by the name people read, with the creatives it was found in.
// One index for every surface: the dashboard's and Insights' counts and the library's ?issue= filter all read it, so "10 creatives" and
// the creatives the link opens are the same set. Only live (not archived) analyses count, and a criterion is grouped by its display
// label so the same check stored under two methodologies' names is one weakness. Labels of things that are not creative weaknesses
// (the file's shape and resolution) are left out.
export type WeaknessEntry = { label: string; names: string[]; ids: string[]; applicable: number };
const NOT_A_CREATIVE_WEAKNESS = new Set(["Aspect ratio", "Resolution"]);
export const getWeaknessIndex = cache(async (clientId?: string | null): Promise<WeaknessEntry[]> => {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const orgId = await activeOrgId();
  let q = supabase.from("signal_criteria").select("asset_id, name, verdict, signal_assets!inner(org_id, client_id, status, archived_at)").eq("signal_assets.status", "done").is("signal_assets.archived_at", null);
  if (orgId) {
    q = q.eq("signal_assets.org_id", orgId);
    if (clientId === null) q = q.is("signal_assets.client_id", null);
    else if (typeof clientId === "string") q = q.eq("signal_assets.client_id", clientId);
  }
  const [{ data, error }, scored] = await Promise.all([q.returns<{ asset_id: string; name: string; verdict: string }[]>(), scoredScope(clientId)]);
  if (error || !data) return [];
  const byLabel = new Map<string, { names: Set<string>; ids: Set<string>; assessed: Set<string> }>();
  for (const r of data) {
    if (NOT_A_CREATIVE_WEAKNESS.has(r.name) || !scored.has(r.asset_id)) continue;
    const label = displayName(r.name);
    const e = byLabel.get(label) ?? { names: new Set<string>(), ids: new Set<string>(), assessed: new Set<string>() };
    e.names.add(r.name);
    e.assessed.add(r.asset_id);
    if (r.verdict === "fail") e.ids.add(r.asset_id);
    byLabel.set(label, e);
  }
  return [...byLabel.entries()]
    .map(([label, e]) => ({ label, names: [...e.names], ids: [...e.ids], applicable: e.assessed.size }))
    .filter((e) => e.ids.length > 0)
    .sort((a, b) => b.ids.length - a.ids.length || a.label.localeCompare(b.label));
});

export const getFailureThemes = cache(async (clientId?: string | null): Promise<FailureTheme[]> => {
  if (!isSupabaseConfigured()) return [];
  const data = await criteriaRowsFor("fail", clientId);

  const counts = new Map<string, FailureTheme>();
  for (const row of data) {
    const existing = counts.get(row.name);
    if (existing) existing.count += 1;
    else counts.set(row.name, { name: row.name, tier: row.tier, count: 1 });
  }

  return [...counts.values()]
    .filter((t) => t.count >= MIN_RECURRING_FAILURES)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
});

// The inverse of failure themes: what your above-median-scoring assets
// consistently nail. Restricted to above-median assets (not the whole
// library) so this reads as "what your best work does right," not just
// "what passes most often across everything" — most criteria pass most of
// the time regardless of asset quality, so unfiltered pass counts wouldn't
// say much.
export const getRecurringPasses = cache(async (clientId?: string | null): Promise<FailureTheme[]> => {
  if (!isSupabaseConfigured()) return [];

  const scored = [...(await scoredScope(clientId)).entries()].map(([id, score]) => ({ id, score }));
  if (scored.length === 0) return [];

  const med = medianOf(scored.map((a) => a.score));
  const topAssetIds = scored.filter((a) => a.score >= med).map((a) => a.id);
  if (topAssetIds.length === 0) return [];

  const data = await criteriaRowsFor("pass", clientId, topAssetIds);

  const counts = new Map<string, FailureTheme>();
  for (const row of data) {
    const existing = counts.get(row.name);
    if (existing) existing.count += 1;
    else counts.set(row.name, { name: row.name, tier: row.tier, count: 1 });
  }

  return [...counts.values()]
    .filter((t) => t.count >= MIN_RECURRING_FAILURES)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
});

const MIN_STREAK = 3;

// Walks each criterion backward from the most recent asset it applies to
// (skipping assets of a different format, since a criterion is
// format-specific) and stops counting the moment it hits anything other
// than a fail — a real "in a row," not just a high total.
export const getFailureStreaks = cache(async (clientId?: string | null): Promise<FailureStreak[]> => {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();

  const [all, scored] = await Promise.all([scopedAssets<{ id: string; created_at: string }>("id, created_at", clientId), scoredScope(clientId)]);
  // An incomplete analysis neither extends nor breaks a streak: its verdicts are not part of any workspace figure.
  const assets = all.filter((a) => scored.has(a.id));
  if (assets.length === 0) return [];
  const assetOrder = new Map(assets.map((a, i) => [a.id, i]));

  const { data: criteriaRows } = await supabase
    .from("signal_criteria")
    .select("name, tier, verdict, asset_id")
    .in(
      "asset_id",
      assets.map((a) => a.id)
    )
    .returns<{ name: string; tier: 1 | 2; verdict: string; asset_id: string }[]>();

  const byName = new Map<string, { tier: 1 | 2; verdictByIndex: Map<number, string> }>();
  for (const row of criteriaRows ?? []) {
    const idx = assetOrder.get(row.asset_id);
    if (idx === undefined) continue;
    let entry = byName.get(row.name);
    if (!entry) {
      entry = { tier: row.tier, verdictByIndex: new Map() };
      byName.set(row.name, entry);
    }
    entry.verdictByIndex.set(idx, row.verdict);
  }

  const streaks: FailureStreak[] = [];
  for (const [name, { tier, verdictByIndex }] of byName) {
    let streak = 0;
    for (let i = 0; i < assets.length; i++) {
      const verdict = verdictByIndex.get(i);
      if (verdict === undefined) continue; // a different-format asset — doesn't break the streak, just isn't part of it
      if (verdict === "fail") streak += 1;
      else break;
    }
    if (streak >= MIN_STREAK) streaks.push({ name, tier, streak });
  }

  return streaks.sort((a, b) => b.streak - a.streak).slice(0, 3);
});

// The workspace's clients, each with how many finished assets it has.
export const getClients = cache(async (): Promise<SignalClient[]> => {
  if (!isSupabaseConfigured()) return [];
  const orgId = await activeOrgId();
  if (!orgId) return [];
  const supabase = await createClient();
  // Archived workspaces are hidden here. Before migration 0031 there is no archive
  // column, so the plain read is used and every workspace is active.
  const listClients = async () => {
    const active = await supabase.from("signal_clients").select("id, name").eq("org_id", orgId).is("archived_at", null).order("name").returns<{ id: string; name: string }[]>();
    if (!active.error) return active;
    return supabase.from("signal_clients").select("id, name").eq("org_id", orgId).order("name").returns<{ id: string; name: string }[]>();
  };
  const [{ data: clients, error }, { data: assetRows }] = await Promise.all([
    listClients(),
    supabase.from("signal_assets").select("client_id").eq("org_id", orgId).eq("status", "done").not("client_id", "is", null).returns<{ client_id: string }[]>(),
  ]);
  if (error || !clients) return [];
  const counts = new Map<string, number>();
  for (const row of assetRows ?? []) counts.set(row.client_id, (counts.get(row.client_id) ?? 0) + 1);
  return clients.map((c) => ({ id: c.id, name: c.name, assetCount: counts.get(c.id) ?? 0 }));
});

// Just the totals the client switcher shows, without the previews or any signed
// URLs the full library needs.
export const getAssetCounts = cache(async (): Promise<{ total: number; noClient: number }> => {
  if (!isSupabaseConfigured()) return { total: 0, noClient: 0 };
  const orgId = await activeOrgId();
  if (!orgId) return { total: 0, noClient: 0 };
  const supabase = await createClient();
  const [{ count: total }, { count: noClient, error }] = await Promise.all([
    supabase.from("signal_assets").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("status", "done"),
    supabase.from("signal_assets").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("status", "done").is("client_id", null),
  ]);
  return { total: total ?? 0, noClient: error ? (total ?? 0) : (noClient ?? 0) };
});

// Campaign names already used in this workspace, for suggestions when
// uploading and for filtering the library.
export const getCampaigns = cache(async (): Promise<string[]> => {
  if (!isSupabaseConfigured()) return [];
  const orgId = await activeOrgId();
  if (!orgId) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("signal_assets").select("campaign").eq("org_id", orgId).not("campaign", "is", null).returns<{ campaign: string }[]>();
  if (error || !data) return [];
  return [...new Set(data.map((r) => r.campaign))].sort((a, b) => a.localeCompare(b));
});

// Workspaces that have been archived: out of the switcher and off the plan's count, but
// with everything in them kept so they can be restored.
export const getArchivedClients = cache(async (): Promise<SignalClient[]> => {
  if (!isSupabaseConfigured()) return [];
  const orgId = await activeOrgId();
  if (!orgId) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("signal_clients").select("id, name").eq("org_id", orgId).not("archived_at", "is", null).order("name").returns<{ id: string; name: string }[]>();
  if (error || !data) return [];
  const { data: assetRows } = await supabase.from("signal_assets").select("client_id").eq("org_id", orgId).eq("status", "done").in("client_id", data.map((c) => c.id)).returns<{ client_id: string }[]>();
  const counts = new Map<string, number>();
  for (const row of assetRows ?? []) counts.set(row.client_id, (counts.get(row.client_id) ?? 0) + 1);
  return data.map((c) => ({ id: c.id, name: c.name, assetCount: counts.get(c.id) ?? 0 }));
});

// Analyses that are running now (a "processing" row older than ten minutes is a crashed run, not a running one).
export const getPendingCount = cache(async (clientId?: string | null): Promise<number> => {
  if (!isSupabaseConfigured()) return 0;
  const supabase = await createClient();
  const orgId = await activeOrgId();
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  let q = supabase.from("signal_assets").select("id", { count: "exact", head: true }).eq("status", "processing").gte("created_at", since);
  if (orgId) q = q.eq("org_id", orgId);
  if (clientId) q = q.eq("client_id", clientId);
  const { count } = await q;
  return count ?? 0;
});


// Thumbnails for just these creatives, as signed addresses, using the same sources as the library (a static's own file, a video's first
// kept frame) so every page shows the same picture. For pages that show a handful of creatives and so don't sign the whole library.
export async function signPreviews(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const unique = [...new Set(ids)].slice(0, 60);
  if (unique.length === 0 || !isSupabaseConfigured()) return out;
  const supabase = await createClient();
  const [{ data: rows }, { data: frames }] = await Promise.all([
    supabase.from("signal_assets").select("id, format, storage_path").in("id", unique).returns<{ id: string; format: string; storage_path: string }[]>(),
    supabase.from("signal_frames").select("asset_id, t, storage_path").in("asset_id", unique).order("t").returns<{ asset_id: string; t: number; storage_path: string }[]>(),
  ]);
  const firstFrame = new Map<string, string>();
  for (const f of frames ?? []) if (!firstFrame.has(f.asset_id)) firstFrame.set(f.asset_id, f.storage_path);
  await Promise.all(
    (rows ?? []).map(async (r) => {
      const path = r.format === "video" ? firstFrame.get(r.id) : r.storage_path;
      if (!path) return;
      const { data } = await signer(supabase).from("signal-assets").createSignedUrl(path, 60 * 60);
      if (data?.signedUrl) out.set(r.id, data.signedUrl);
    })
  );
  return out;
}

// What the coverage step did, as the report's integrity notes: never a score, only which weakness got which action and why.
function coverageNotes(added: CoverageEntry[], entries: CoverageEntry[]): { code: string; message: string; recId?: string }[] {
  const out: { code: string; message: string; recId?: string }[] = [];
  for (const a of added) {
    if (a.status === "promoted_experiment") out.push({ code: "COVERAGE", message: `${a.label} scored level ${a.level} of 4 with no recommended change: the model's creative experiment on it was made one.`, recId: a.recId ?? undefined });
    if (a.status === "from_rationale") out.push({ code: "COVERAGE", message: `${a.label} scored level ${a.level} of 4 with no recommended change: one was written from the assessment's own rationale.`, recId: a.recId ?? undefined });
  }
  for (const e of entries) {
    if (e.status === "promoted_optional") out.push({ code: "COVERAGE", message: `${e.label} scored level ${e.level} of 4 and its only action was optional: it is now a recommended change.`, recId: e.recId ?? undefined });
    if (e.status === "unaddressed") out.push({ code: "COVERAGE_GAP", message: `${e.label} scored level ${e.level} of 4 and no action could be shown: ${e.reason ?? "no reason recorded"}.` });
  }
  return out;
}
