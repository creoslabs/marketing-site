// Methodology 3.0.0: the canonical assessment from evidence and judgements, and its re-derivation from what an analysis stored.
// Pure: no I/O, so it runs anywhere, and the same inputs always give the same assessment.
import type { Platform } from "@/app/signal/data";
import type { Objective } from "@/app/signal/methodology";
import type { BrandContext } from "./assess-prompt";
import { V3_VERSION } from "./config";
import { emptyMoments, type AssetEvidence } from "./evidence";
import type { Judgements } from "./judgements";
import { buildFindings } from "./recommendations";
import { scoreV3 } from "./score";
import type { V3Assessment } from "./types";

// The canonical assessment from evidence and judgements. Pure: the same inputs always give the same assessment, which is what lets a
// stored analysis be re-derived and checked.
export function assembleV3(args: { evidence: AssetEvidence; judgements: Judgements; placements: Platform[]; objective: Objective; brand: BrandContext; keys: { evidence: string; assessment: string }; methodologyVersion?: string }): V3Assessment {
  const audiences = args.brand?.fields.audiences ?? [];
  const scored = scoreV3({ evidence: args.evidence, judgements: args.judgements, placements: args.placements, objective: args.objective, brand: args.brand ? { profileVersion: args.brand.version, audiences } : null, methodologyVersion: args.methodologyVersion });
  const findings = buildFindings(scored, args.judgements, args.evidence);
  return {
    methodologyVersion: args.methodologyVersion ?? V3_VERSION,
    objective: args.objective,
    format: args.evidence.format,
    placements: scored.placements,
    strategy: scored.strategy,
    strategyScore: scored.strategyScore,
    platformScore: scored.platformScore,
    readiness: scored.readiness,
    range: scored.range,
    technical: scored.technical,
    coverage: scored.coverage,
    provisional: scored.provisional,
    reasons: scored.reasons,
    findings,
    summary: args.judgements.summary,
    understanding: args.evidence.understanding,
    timeline: scored.timeline,
    brand: { profileVersion: args.brand?.version ?? null, audienceVerified: audiences.length > 0 },
    keys: args.keys,
  };
}


// Re-derives a stored 3.0.0 analysis from the evidence and judgements it saved. Null when it did not save them.
export function rederiveV3(meta: Record<string, unknown> | null | undefined, stored: V3Assessment): V3Assessment | null {
  const ev = meta?.v3Evidence as (Partial<AssetEvidence> & { audioStatus?: string | null }) | undefined;
  const j = meta?.v3Judgements as Judgements | undefined;
  if (!ev || !j || !Array.isArray(j.items) || !Array.isArray(ev.frames) || !ev.file) return null;
  const brandMeta = meta?.v3Brand as { version: number; audiences: string[] } | null | undefined;
  const evidence: AssetEvidence = {
    evidenceVersion: "", aiVersion: "", format: ev.format ?? stored.format, file: ev.file, ...(ev.cards ? { cards: ev.cards } : {}),
    audio: ev.audioStatus ? ({ status: ev.audioStatus } as AssetEvidence["audio"]) : null,
    speech: ev.speech ?? { status: "not_measured", reason: "" }, cuts: ev.cuts ?? null, motionOnsetSeconds: ev.motionOnsetSeconds ?? null,
    coverage: ev.coverage ?? { frames: ev.frames.length, openingMaxGap: null, bodyMaxGap: null, endingMaxGap: null },
    frames: ev.frames, understanding: ev.understanding ?? null, moments: ev.moments ?? emptyMoments(), beats: [], momentum: [],
    context: (meta?.creativeContext as AssetEvidence["context"]) ?? null, classification: null, tokens: { input: 0, output: 0 },
  };
  const brand: BrandContext = brandMeta ? { version: brandMeta.version, fields: { description: "", productsServices: [], positioning: "", colours: [], toneOfVoice: "", valuePropositions: [], differentiators: [], audiences: brandMeta.audiences ?? [], categories: [], websiteClaims: [], requirements: [], prohibited: [], logoUrl: "" } } : null;
  return assembleV3({ evidence, judgements: j, placements: stored.placements.map((p) => p.placement), objective: stored.objective, brand, keys: stored.keys, methodologyVersion: stored.methodologyVersion });
}

export { V3_VERSION };
