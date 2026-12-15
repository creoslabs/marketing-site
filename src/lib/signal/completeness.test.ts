import { describe, expect, it, vi } from "vitest";
import type { Asset, Criterion, Platform } from "@/app/signal/data";
import { assess } from "@/app/signal/methodology";
import { completenessOfRow, completenessOfV2, completenessOfV3, scoredOnly } from "./completeness";
import { assembleV3 } from "./v3/assemble";
import { fixtureEvidence, fixtureJudgements } from "./v3/fixtures";
import { frameTimeOf, sanitiseFrames } from "./v3/evidence";
import { evidenceProblem, parseEvidence } from "./v3/evidence-prompt";
import { validateJudgements } from "./v3/judgements";
import { health, averagesByFormat, scoreDistribution } from "./dashboard";
import { applyLibraryFilter, parseLibraryFilter } from "./library-filter";
import { recoverIncomplete } from "./recover-run";

// Synthetic analyses only. The two shapes from the live audit: a static scored 100 with 0 of 7 strategy categories assessed, and a video
// scored 71 with 0 of 8.

const REELS: Platform = "Facebook & Instagram Reels";
const STORIES: Platform = "Facebook & Instagram Stories";
const keys = { evidence: "e", assessment: "a" };
const ALL_STRATEGY_MISSING = { hook: { status: "insufficient_evidence" as const, level: null }, message_clarity: { status: "insufficient_evidence" as const, level: null }, value_proposition: { status: "insufficient_evidence" as const, level: null }, product_brand: { status: "insufficient_evidence" as const, level: null }, audience_relevance: { status: "insufficient_evidence" as const, level: null }, credibility: { status: "insufficient_evidence" as const, level: null }, cta_objective: { status: "insufficient_evidence" as const, level: null }, narrative: { status: "insufficient_evidence" as const, level: null } };

describe("completeness (3.x)", () => {
  it("a full assessment is complete and scored", () => {
    const v3 = assembleV3({ evidence: fixtureEvidence(), judgements: fixtureJudgements([REELS]), placements: [REELS], objective: "sales", brand: null, keys });
    const c = completenessOfV3(v3);
    expect(c.scored).toBe(true);
    expect(["complete", "limited"]).toContain(c.state);
  });
  it("zero creative-strategy categories assessed is incomplete, never a perfect or any score", () => {
    const v3 = assembleV3({ evidence: fixtureEvidence(), judgements: fixtureJudgements([STORIES, REELS], ALL_STRATEGY_MISSING), placements: [STORIES, REELS], objective: "sales", brand: null, keys });
    expect(v3.strategyScore).toBeNull();
    const c = completenessOfV3(v3);
    expect(c.state).toBe("incomplete");
    expect(c.scored).toBe(false);
    expect(c.reasons.map((r) => r.code)).toContain("no_strategy");
    expect(c.recoverable).toBe(true);
  });
  it("an unestablished offering blocks a score even with coverage", () => {
    const e = fixtureEvidence();
    const v3 = assembleV3({ evidence: { ...e, understanding: null }, judgements: fixtureJudgements([REELS]), placements: [REELS], objective: "sales", brand: null, keys });
    expect(completenessOfV3(v3).scored).toBe(false);
  });
  it("unreadable evidence is a processing failure", () => {
    const v3 = assembleV3({ evidence: fixtureEvidence(), judgements: fixtureJudgements([REELS]), placements: [REELS], objective: "sales", brand: null, keys });
    expect(completenessOfV3(v3, { framesRead: 0 }).state).toBe("failed");
  });
  it("a not-applicable category does not lower coverage", () => {
    const v3 = assembleV3({ evidence: fixtureEvidence({ format: "static", frames: fixtureEvidence().frames.slice(0, 1).map((f) => ({ ...f, t: 0 })) }), judgements: fixtureJudgements([REELS]), placements: [REELS], objective: "general", brand: null, keys });
    const c = completenessOfV3(v3);
    // Narrative and pacing are not applicable to a still: they are out of the denominator, not missing.
    expect(c.missing).not.toContain("Narrative structure");
  });
});

describe("completeness (2.x and library rows)", () => {
  const crit = (name: string, verdict: Criterion["verdict"]): Criterion => ({ name, tier: 2, evidence: "fixture", verdict });
  it("a 2.x analysis with checks assessed is scored; low coverage reads as limited, never hidden", () => {
    const a = assess({ platform: REELS, format: "video", objective: "general", criteria: [crit("Message clarity in hook window", "pass"), crit("Product first appearance", "fail")], width: 1080, height: 1920, durationSeconds: 20, audio: "detected", methodologyVersion: "2.5.0" });
    expect(completenessOfV2(a).scored).toBe(true);
  });
  it("reads stored completeness, and judges 3.x rows from their stored strategy score", () => {
    expect(completenessOfRow({ methodologyVersion: "3.0.1", stored: { state: "incomplete" } }).scored).toBe(false);
    expect(completenessOfRow({ methodologyVersion: "3.0.0", v3Present: true, v3Coverage: 0.14, v3StrategyScore: null, v3Offering: "Whitening kit" }).state).toBe("incomplete");
    expect(completenessOfRow({ methodologyVersion: "3.0.0", v3Present: true, v3Coverage: 0.92, v3StrategyScore: 74, v3Offering: "Whitening kit" }).state).toBe("complete");
    expect(completenessOfRow({ methodologyVersion: "2.5.0" }).scored).toBe(true);
  });
});

describe("the upstream evidence failure", () => {
  it("matches frame times given as strings, near misses, or anything for a single image", () => {
    expect(frameTimeOf("12", [0, 6, 12])).toBe(12);
    expect(frameTimeOf(12.4, [0, 6, 12])).toBe(12);
    expect(frameTimeOf("0", [0])).toBe(0);
    expect(frameTimeOf(undefined, [0])).toBe(0);
    expect(frameTimeOf(9, [0, 6, 12])).toBeNull();
  });
  it("reads frames, text and elements written as JSON strings (the cause of 'no on-screen text observed')", () => {
    const raw = JSON.stringify([{ t: "0", description: "A headline over the product box.", text: JSON.stringify([{ text: "WHITER IN 1 WEEK", role: "headline", box: { x: 10, y: 10, w: 80, h: 10 }, sizePct: 6, contrast: "high" }]), elements: [], brandVisible: true, productVisible: true }]);
    const frames = sanitiseFrames(raw, [0]);
    expect(frames).toHaveLength(1);
    expect(frames[0].text[0].text).toBe("WHITER IN 1 WEEK");
  });
  it("names evidence that cannot support an assessment", () => {
    const empty = parseEvidence({ frames: [], understanding: null }, [0], { status: "not_measured", reason: "" }, null, { input: 0, output: 0 });
    expect(evidenceProblem(empty, 1)).toBe("no_frames");
  });
  it("reads judgements written as a JSON string (the cause of '0 of 8 strategy categories')", () => {
    const e = fixtureEvidence();
    const j = validateJudgements({ judgements: JSON.stringify([{ key: "hook", placement: null, status: "assessed", level: "3", evidenceIds: ["F@0"], observation: "o", rationale: "r", issues: "[]" }]), alternativeTests: [] }, { evidence: e, placements: [REELS], objective: "sales" });
    expect(j.items.find((x) => x.key === "hook")?.status).toBe("assessed");
    expect(j.items.find((x) => x.key === "hook")?.level).toBe(3);
  });
});

describe("unscored analyses never enter workspace figures", () => {
  const mk = (i: number, score: number, scored = true): Asset => ({ id: `a${i}`, filename: `f${i}`, format: "video", platforms: [REELS], score, failedChecks: 0, postedAt: "", createdAtIso: `2026-12-0${i + 1}T00:00:00Z`, clientId: null, criteria: [], methodologyVersion: "3.0.1", contentHash: `h${i}`, completeness: { state: scored ? "complete" : "incomplete", scored } }) as unknown as Asset;
  const assets = [mk(0, 60), mk(1, 70), mk(2, 80), mk(3, 100, false)];
  it("is left out of averages, distributions and ready counts, but stays in the library", () => {
    const h = health(assets);
    expect(h.average).toBe(70);
    expect(h.readyToTest).toBe(0);
    expect(h.incomplete).toBe(1);
    expect(averagesByFormat(assets)[0].average).toBe(70);
    expect(scoreDistribution(assets).reduce((t, b) => t + b.count, 0)).toBe(3);
    expect(scoredOnly(assets)).toHaveLength(3);
    expect(applyLibraryFilter(assets, parseLibraryFilter({}))).toHaveLength(4);
    expect(applyLibraryFilter(assets, parseLibraryFilter({ band: "incomplete" })).map((a) => a.id)).toEqual(["a3"]);
    // Never ranked first, even with a stored 100.
    expect(applyLibraryFilter(assets, parseLibraryFilter({ sort: "highest" }))[0].id).toBe("a2");
    expect(applyLibraryFilter(assets, parseLibraryFilter({ band: "ready" }))).toHaveLength(0);
  });
});

describe("retrying an incomplete analysis", () => {
  // A minimal stand-in for the database: one analysis row, and the update that claims it.
  function db(row: Record<string, unknown>) {
    let status = row.status as string;
    const updates: Record<string, unknown>[] = [];
    const chain = (result: unknown) => {
      const c: Record<string, unknown> = {};
      for (const m of ["select", "eq", "in", "is", "gte", "neq", "order", "limit"]) c[m] = () => c;
      c.maybeSingle = async () => ({ data: result });
      c.then = (r: (v: unknown) => unknown) => Promise.resolve({ data: result, error: null }).then(r);
      return c;
    };
    return {
      updates,
      from: () => ({
        select: () => chain({ ...row, status }),
        update: (u: Record<string, unknown>) => {
          updates.push(u);
          const c: Record<string, unknown> = {};
          let wantStatus: string | null = null;
          c.eq = (k: string, v: string) => { if (k === "status") wantStatus = v; return c; };
          c.select = async () => {
            if (wantStatus && wantStatus !== status) return { data: [] };
            if (u.status) status = u.status as string;
            return { data: [{ id: row.id }] };
          };
          c.then = (r: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(r);
          return c;
        },
        delete: () => ({ eq: async () => ({}) }),
      }),
      storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: "x" }, error: null }) }) },
    };
  }
  const base = { id: "x1", org_id: "o1", user_id: "u1", status: "done", format: "video", filename: "a.mp4", storage_path: "p", platforms: [REELS], platform: null, objective: "sales", revision_of: null, attempts: 1, methodology_version: "3.0.1", completeness: { state: "incomplete" }, v3Coverage: 0.14, v3StrategyScore: null, v3Offering: null, recoveries: null };
  it("does not pretend a deleted video can be re-read", async () => {
    const out = await recoverIncomplete(db(base) as never, { assetId: "x1", orgId: "o1", user: { id: "u1", email: null }, schedule: () => {} });
    expect(out).toMatchObject({ ok: false, code: "reupload" });
  });
  it("refuses an analysis that is already scored, another workspace's, or past its retry limit", async () => {
    expect(await recoverIncomplete(db({ ...base, completeness: { state: "complete" } }) as never, { assetId: "x1", orgId: "o1", user: { id: "u1", email: null }, schedule: () => {} })).toMatchObject({ code: "already_scored" });
    expect(await recoverIncomplete(db(base) as never, { assetId: "x1", orgId: "other", user: { id: "u1", email: null }, schedule: () => {} })).toMatchObject({ code: "not_found" });
    expect(await recoverIncomplete(db({ ...base, format: "static", recoveries: "2" }) as never, { assetId: "x1", orgId: "o1", user: { id: "u1", email: null }, schedule: () => {} })).toMatchObject({ code: "limit" });
  });
  it("cannot run twice at once", async () => {
    expect(await recoverIncomplete(db({ ...base, format: "static", status: "processing" }) as never, { assetId: "x1", orgId: "o1", user: { id: "u1", email: null }, schedule: () => {} })).toMatchObject({ code: "busy" });
  });
});

vi.mock("./usage", () => ({ checkAllowance: async () => ({ ok: true }) }));
vi.mock("./run-analysis", () => ({ runAnalysis: async () => ({ ok: true, body: {} }) }));
