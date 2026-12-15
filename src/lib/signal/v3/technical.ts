// Methodology 3.0.0: technical compliance per placement.
//
// Objective requirements only, each Pass, Fail, Unable to verify or Not applicable, and only against what an official page states
// (docs/signal-placements.md). Aspect ratio, minimum resolution and length reuse the 2.x checks against today's requirements
// (specs.ts). 3.0.0 adds file size, bitrate, file format and encoding: TikTok's In-Feed page states a 500 MB ceiling and a 516 kbps
// floor, so those are enforced for TikTok. Where no page Signal has read states a requirement (accepted containers or codecs for any
// placement, a file size or bitrate for Meta or YouTube), there is no requirement to check: the measurement is shown and the check reads
// "Not applicable", never "Unable to verify" (which would suggest a gap in a file whose properties were measured) and never a pass.
// Nothing is invented.
//
// A placement with any failing requirement is "not ready", whatever its creative readiness.

import { assessTechnical, type TechnicalResult } from "@/app/signal/methodology";
import { PLATFORM_LABEL, type Platform } from "@/app/signal/data";
import { specsVerifiedOn, type SpecSource } from "@/app/signal/specs";
import { V3_VERSION } from "./config";
import type { FileFacts } from "./evidence";
import type { TechnicalStatus } from "./types";

const TIKTOK_PAGE: SpecSource = { label: "TikTok Auction In-Feed Ads specs", url: "https://ads.tiktok.com/help/article?aid=6669199281502552069" };

// File requirements an official page states, by placement. Video only.
export const FILE_REQUIREMENTS: Partial<Record<Platform, { maxBytes?: number; minBitrateKbps?: number; source: SpecSource }>> = {
  TikTok: { maxBytes: 500 * 1024 * 1024, minBitrateKbps: 516, source: TIKTOK_PAGE },
};

const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(bytes >= 100 * 1024 * 1024 ? 0 : 1)} MB`;

function result(name: string, status: TechnicalResult["status"], evidence: string, references: SpecSource[] = [], verifiedOn: string | null = null): TechnicalResult {
  return { kind: "technical", name, status, evidence, source: "measured", references, verifiedOn };
}

export function technicalCompliance(placement: Platform, format: "video" | "static" | "carousel", file: FileFacts, cards?: { width: number; height: number }[]): TechnicalResult[] {
  const label = PLATFORM_LABEL[placement];
  const scoring = format === "carousel" ? "static" : format;
  let base: TechnicalResult[];
  if (format === "carousel" && cards && cards.length > 0) {
    // Every card must meet the requirements; the worst card decides.
    const perCard = cards.map((c) => assessTechnical(placement, "static", { width: c.width, height: c.height }, V3_VERSION));
    base = perCard[0].map((first, i) => {
      const fails = perCard.map((r, n) => ({ r: r[i], n: n + 1 })).filter((x) => x.r.status === "fail");
      if (fails.length) return { ...fails[0].r, evidence: `Card ${fails.map((f) => f.n).join(", ")}: ${fails[0].r.evidence}` };
      return first;
    });
  } else {
    base = assessTechnical(placement, scoring, { width: file.width, height: file.height, durationSeconds: file.durationSeconds }, V3_VERSION);
  }
  const out = [...base];
  const req = FILE_REQUIREMENTS[placement];
  const none = `No ${label} requirement is recorded: no official page Signal has read states`;
  if (scoring === "static") {
    out.push(result("File size", "na", `${file.sizeBytes ? `${mb(file.sizeBytes)}. ` : ""}${none} a file size limit for images.`));
    out.push(result("Bitrate", "na", "Not applicable to a still image."));
  } else {
    if (req?.maxBytes != null) {
      out.push(file.sizeBytes == null ? result("File size", "unverified", "The file size was not recorded.") : result("File size", file.sizeBytes <= req.maxBytes ? "pass" : "fail", `${mb(file.sizeBytes)}. ${label} accepts up to ${mb(req.maxBytes)}.`, [req.source], specsVerifiedOn(placement, V3_VERSION)));
    } else {
      out.push(result("File size", "na", `${file.sizeBytes ? `${mb(file.sizeBytes)}. ` : ""}${none} a file size limit.`));
    }
    if (req?.minBitrateKbps != null) {
      out.push(file.bitrateKbps == null ? result("Bitrate", "unverified", "The bitrate could not be read from the file.") : result("Bitrate", file.bitrateKbps >= req.minBitrateKbps ? "pass" : "fail", `${file.bitrateKbps} kbps overall. ${label} needs at least ${req.minBitrateKbps} kbps.`, [req.source], specsVerifiedOn(placement, V3_VERSION)));
    } else {
      out.push(result("Bitrate", "na", `${file.bitrateKbps ? `${file.bitrateKbps} kbps. ` : ""}${none} a bitrate requirement.`));
    }
  }
  const container = file.container ? `${file.container.split(",")[0]}${file.videoCodec ? ` / ${file.videoCodec}` : ""}` : null;
  out.push(result("File format", "na", `${container ? `${container}. ` : ""}${none} which file formats it accepts.`));
  out.push(scoring === "static" ? result("Encoding", "na", "Not applicable to a still image.") : result("Encoding", "na", `${file.videoCodec ? `${file.videoCodec}${file.audioCodec ? ` with ${file.audioCodec} audio` : ""}${file.frameRate ? `, ${file.frameRate} fps` : ""}. ` : ""}${none} encoding requirements.`));
  return out;
}

// Analyses stored before these rules were settled recorded "Unable to verify" for checks that had no requirement to check against, and for
// a Meta Stories ratio every Meta page accepts. Read-time only: the stored analysis is not changed, and the readiness score never depended
// on these (3.0.0 keeps technical requirements outside the score).
const NO_RULE = /^(?:File size|Bitrate|File format|Encoding)$/;
export function reconcileStoredTechnical(placement: Platform, results: TechnicalResult[]): TechnicalResult[] {
  return results.map((r) => {
    if (r.status !== "unverified") return r;
    if (NO_RULE.test(r.name) && /No official .* page Signal has read states/.test(r.evidence)) {
      return { ...r, status: "na" as const, evidence: r.evidence.replace(/No official (.*?) page Signal has read states/, "No $1 requirement is recorded: no official page Signal has read states") };
    }
    if (r.name === "Aspect ratio") {
      const m = r.evidence.match(/(\d{2,5})\s*[×x]\s*(\d{2,5})/);
      if (m) {
        const fresh = assessTechnical(placement, "video", { width: Number(m[1]), height: Number(m[2]) }, V3_VERSION).find((t) => t.name === "Aspect ratio");
        if (fresh && fresh.status === "pass") return fresh;
      }
    }
    return r;
  });
}

export function technicalStatusOf(results: TechnicalResult[]): TechnicalStatus {
  if (results.some((r) => r.status === "fail")) return "not_ready";
  if (results.some((r) => r.status === "pass")) return "ready";
  return "unverified";
}
