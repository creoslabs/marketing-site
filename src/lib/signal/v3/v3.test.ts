import { describe, expect, it } from "vitest";
import { boxLookupOf } from "./view";
import { CATEGORIES, COMPONENT_WEIGHTS, categoriesOf, isV3, timingLevel } from "./config";
import { clearanceOf, coverageOf, planFrameTimesV3 } from "./evidence";
import { fixtureEvidence, fixtureJudgements } from "./fixtures";
import { isAbsenceOnly, validateJudgements, withoutForbiddenClaims } from "./judgements";
import { assembleV3, assessmentKey } from "./pipeline";
import { readinessFrom, safeZoneCheck, scoreV3 } from "./score";
import { reconcileStoredTechnical, technicalCompliance, technicalStatusOf } from "./technical";
import type { Platform } from "@/app/signal/data";

const REELS: Platform = "Facebook & Instagram Reels";
const FEED: Platform = "Facebook & Instagram Feed";
const keys = { evidence: "e", assessment: "a" };

describe("config", () => {
  it("each component's category weights sum to 100 and components to 1", () => {
    expect(categoriesOf("platform").reduce((a, c) => a + c.weight, 0)).toBe(100);
    expect(categoriesOf("strategy").reduce((a, c) => a + c.weight, 0)).toBe(100);
    expect(COMPONENT_WEIGHTS.platform + COMPONENT_WEIGHTS.strategy).toBeCloseTo(1);
    expect(CATEGORIES).toHaveLength(14);
  });
  it("recognises v3 versions only", () => {
    expect(isV3("3.0.0")).toBe(true);
    expect(isV3("2.5.0")).toBe(false);
    expect(isV3(null)).toBe(false);
  });
  it("grades timing by the window", () => {
    expect(timingLevel(1, 3)).toBe(4);
    expect(timingLevel(3, 3)).toBe(3);
    expect(timingLevel(5, 3)).toBe(2);
    expect(timingLevel(9, 3)).toBe(1);
  });
});

describe("evidence", () => {
  it("samples the opening densely, the ending, and lands body frames on shot changes", () => {
    const ts = planFrameTimesV3(60, 5, [17.2, 31.6, 44.9]);
    expect(ts.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(ts).toContain(59);
    expect(ts).toContain(57);
    expect(ts.length).toBeLessThanOrEqual(16);
    expect(ts.some((t) => t === 18 || t === 32 || t === 45)).toBe(true);
  });
  it("samples short clips every second", () => {
    expect(planFrameTimesV3(8.2, 3)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
  it("reports coverage gaps per part", () => {
    const c = coverageOf([0, 1, 2, 3, 10, 20, 27, 29], 30, 3);
    expect(c.openingMaxGap).toBe(1);
    expect(c.endingMaxGap).toBeLessThanOrEqual(2);
  });
  it("derives edge clearance from key content boxes, ignoring legal text", () => {
    const c = clearanceOf({ t: 0, description: "", brandVisible: false, productVisible: false, elements: [], text: [
      { text: "Hello", role: "headline", box: { x: 10, y: 20, w: 50, h: 10 }, sizePct: 4, contrast: "high" },
      { text: "T&Cs apply", role: "legal", box: { x: 0, y: 98, w: 100, h: 2 }, sizePct: 1, contrast: "low" },
    ] });
    expect(c).toEqual({ top: 20, bottom: 70, left: 10, right: 40 });
  });
});

describe("judgement validation", () => {
  const e = fixtureEvidence();
  it("discards a level that cites no recorded evidence", () => {
    const v = validateJudgements({ judgements: [{ key: "hook", status: "assessed", level: 4, evidenceIds: ["F@99", "made-up"], observation: "", rationale: "", issues: [] }] }, { evidence: e, placements: [REELS], objective: "sales" });
    expect(v.items[0].status).toBe("insufficient_evidence");
    expect(v.items[0].level).toBeNull();
  });
  it("removes issues resting only on an absent optional technique and restores the level", () => {
    const v = validateJudgements({ judgements: [{ key: "credibility", status: "assessed", level: 1, evidenceIds: ["F@0"], observation: "", rationale: "", issues: [{ problem: "There is no social proof such as reviews.", edit: "Add a customer review at 0:10.", evidenceIds: ["F@0"], severity: "major" }] }] }, { evidence: e, placements: [REELS], objective: "sales" });
    expect(v.items[0].issues).toHaveLength(0);
    expect(v.items[0].level).toBe(3);
    expect(v.items[0].adjustments.length).toBeGreaterThan(0);
  });
  it("never accepts a missing hard CTA as an issue for awareness creative", () => {
    expect(isAbsenceOnly({ problem: "The ad has no call to action.", edit: "Add a Shop now button.", evidenceIds: [], severity: "major" }, { format: "video", objective: "awareness" })).toBe(true);
    expect(isAbsenceOnly({ problem: "The ad has no call to action.", edit: "Add a Shop now button.", evidenceIds: [], severity: "major" }, { format: "video", objective: "sales" })).toBe(false);
  });
  it("caps the hook when the evidence records no hook mechanism", () => {
    const flat = fixtureEvidence({ understanding: { ...fixtureEvidence().understanding!, hookType: "none" } });
    const v = validateJudgements({ judgements: [{ key: "hook", status: "assessed", level: 4, evidenceIds: ["F@0"], observation: "A face appears at 0:00.", rationale: "", issues: [] }] }, { evidence: flat, placements: [REELS], objective: "general" });
    expect(v.items[0].level).toBe(2);
  });
  it("strips predicted-performance claims", () => {
    expect(withoutForbiddenClaims("Clear message. This will increase ROAS by 20%.").text).toBe("Clear message.");
  });
  it("drops platform_native for a placement that was not chosen", () => {
    const v = validateJudgements({ judgements: [{ key: "platform_native", placement: "TikTok", status: "assessed", level: 4, evidenceIds: ["F@0"], observation: "", rationale: "", issues: [] }] }, { evidence: e, placements: [REELS], objective: "general" });
    expect(v.items).toHaveLength(0);
  });
});

describe("scoring", () => {
  it("is deterministic and combines 40/60", () => {
    const e = fixtureEvidence();
    const j = fixtureJudgements([REELS]);
    const a = assembleV3({ evidence: e, judgements: j, placements: [REELS], objective: "sales", brand: null, keys });
    const b = assembleV3({ evidence: e, judgements: j, placements: [REELS], objective: "sales", brand: null, keys });
    expect(a).toEqual(b);
    const p = a.placements[0];
    expect(p.readiness).toBe(readinessFrom(p.platformScore, a.strategyScore));
    expect(a.readiness).toBe(p.readiness);
  });
  it("redistributes weight across a component when categories are set aside", () => {
    const e = fixtureEvidence();
    const a = assembleV3({ evidence: e, judgements: fixtureJudgements([REELS]), placements: [REELS], objective: "general", brand: null, keys });
    const strategyWeights = a.strategy.reduce((s, k) => s + k.effectiveWeight, 0);
    expect(strategyWeights).toBeCloseTo(60, 0);
    const platformWeights = a.placements[0].platform.reduce((s, k) => s + k.effectiveWeight, 0);
    expect(platformWeights).toBeCloseTo(40, 0);
  });
  it("does not score audience relevance without an approved profile, and does with one", () => {
    const e = fixtureEvidence();
    const without = assembleV3({ evidence: e, judgements: fixtureJudgements([REELS]), placements: [REELS], objective: "sales", brand: null, keys });
    const aud = without.strategy.find((k) => k.id === "audience_relevance")!;
    expect(aud.status).toBe("unverified");
    expect(aud.reason).toMatch(/inferred from the creative, not verified/);
    const withProfile = assembleV3({ evidence: e, judgements: fixtureJudgements([REELS]), placements: [REELS], objective: "sales", brand: { version: 2, fields: { description: "", productsServices: [], positioning: "", colours: [], toneOfVoice: "", valuePropositions: [], differentiators: [], audiences: ["Phone owners"], categories: [], websiteClaims: [], requirements: [], prohibited: [], logoUrl: "" } }, keys });
    expect(withProfile.strategy.find((k) => k.id === "audience_relevance")!.status).toBe("assessed");
    expect(withProfile.brand).toEqual({ profileVersion: 2, audienceVerified: true });
  });
  it("sets credibility aside for an awareness creative with no claims", () => {
    const e = fixtureEvidence({ understanding: { ...fixtureEvidence().understanding!, claims: [], persuasion: [] } });
    const a = assembleV3({ evidence: e, judgements: fixtureJudgements([REELS]), placements: [REELS], objective: "awareness", brand: null, keys });
    expect(a.strategy.find((k) => k.id === "credibility")!.status).toBe("not_applicable");
  });
  it("does not assess sound for a silent file, or timing, sound and pace for a still image", () => {
    const silent = fixtureEvidence({ audio: { status: "no_track" }, speech: { status: "not_measured", reason: "no audio" } });
    const a = assembleV3({ evidence: silent, judgements: fixtureJudgements([REELS]), placements: [REELS], objective: "general", brand: null, keys });
    expect(a.placements[0].platform.find((k) => k.id === "sound_experience")!.status).toBe("not_applicable");
    const still = fixtureEvidence({ format: "static", file: { ...fixtureEvidence().file, durationSeconds: null, width: 1080, height: 1350 }, frames: [fixtureEvidence().frames[0]].map((f) => ({ ...f, t: 0 })) });
    const s = assembleV3({ evidence: still, judgements: fixtureJudgements([FEED]), placements: [FEED], objective: "general", brand: null, keys });
    const na = s.placements[0].platform.filter((k) => k.status === "not_applicable").map((k) => k.id).sort();
    expect(na).toEqual(["opening_window", "pacing_duration", "sound_experience"]);
    expect(s.strategy.find((k) => k.id === "narrative")!.status).toBe("not_applicable");
  });
  it("keeps placements apart and reports the range", () => {
    const e = fixtureEvidence();
    const a = assembleV3({ evidence: e, judgements: fixtureJudgements([REELS, FEED], { platform_native: { level: 1 } }), placements: [REELS, FEED], objective: "sales", brand: null, keys });
    expect(a.placements).toHaveLength(2);
    expect(a.range).not.toBeNull();
    expect(a.range!.min).toBeLessThanOrEqual(a.range!.max);
  });
  it("blocks a placement on a failing requirement whatever its readiness", () => {
    const e = fixtureEvidence();
    const a = assembleV3({ evidence: e, judgements: fixtureJudgements([REELS, FEED]), placements: [REELS, FEED], objective: "sales", brand: null, keys });
    const feed = a.placements.find((p) => p.placement === FEED)!;
    expect(feed.technicalStatus).toBe("not_ready");
    expect(a.technical.notReady).toContain(FEED);
    expect(a.findings[0].class).toBe("mandatory");
  });
  it("marks the score provisional when too little applicable weight was assessed", () => {
    const e = fixtureEvidence();
    const none = fixtureJudgements([REELS], { hook: { level: null }, message_clarity: { level: null }, value_proposition: { level: null }, cta_objective: { level: null }, product_brand: { level: null } });
    const a = assembleV3({ evidence: e, judgements: none, placements: [REELS], objective: "sales", brand: null, keys });
    expect(a.provisional).toBe(true);
    expect(a.reasons.join(" ")).toMatch(/could be assessed/);
  });
  it("measures safe zones from the evidence, per placement", () => {
    const e = fixtureEvidence();
    const s = scoreV3({ evidence: e, judgements: fixtureJudgements([REELS]), placements: [REELS], objective: "sales", brand: null });
    const framing = s.placements[0].platform.find((k) => k.id === "framing_safe_zones")!;
    // The CTA button sits 12% from the bottom; Reels covers the bottom 35%.
    expect(framing.checks.find((c) => c.id === "safe_zone")!.level).toBe(0);
  });
});

describe("findings", () => {
  it("classifies and evidences every scored finding", () => {
    const e = fixtureEvidence();
    const a = assembleV3({ evidence: e, judgements: fixtureJudgements([REELS]), placements: [REELS], objective: "sales", brand: null, keys });
    const classes = new Set(a.findings.map((f) => f.class));
    expect(classes.has("strategic")).toBe(true);
    expect(classes.has("alternative")).toBe(true);
    for (const f of a.findings.filter((x) => x.class === "strategic" || x.class === "execution")) {
      expect(f.category).not.toBeNull();
      expect(f.evidenceIds.length).toBeGreaterThan(0);
    }
  });
  it("moves a concept-replacing edit to alternative tests", () => {
    const e = fixtureEvidence({ context: { ...fixtureEvidence().context!, archetype: "brand_storytelling", productionStyle: "animation", presentation: "animation_graphic" } });
    const j = fixtureJudgements([REELS], { hook: { level: 2, issues: [{ problem: "The opening is slow.", edit: "Add a presenter who introduces the product at 0:00.", evidenceIds: ["F@0"], severity: "major" }] } });
    const a = assembleV3({ evidence: e, judgements: j, placements: [REELS], objective: "awareness", brand: null, keys });
    expect(a.findings.some((f) => f.class === "alternative" && /presenter/i.test(f.edit))).toBe(true);
    expect(a.findings.some((f) => f.class !== "alternative" && /presenter/i.test(f.edit))).toBe(false);
  });
});

describe("findings per placement", () => {
  it("names only the placements a measured check fell short in, and never repeats a technical failure", () => {
    const e = fixtureEvidence();
    const a = assembleV3({ evidence: e, judgements: fixtureJudgements([REELS, "TikTok", FEED]), placements: [REELS, "TikTok", FEED], objective: "sales", brand: null, keys });
    const shape = a.findings.find((f) => f.id.endsWith("shape_fit"));
    // 9:16 is recommended for Reels and TikTok; for Feed it is not accepted, which is the mandatory aspect-ratio issue already.
    expect(shape).toBeUndefined();
    expect(a.findings.filter((f) => f.class === "mandatory" && f.requirement === "Aspect ratio")).toHaveLength(1);
    const safe = a.findings.find((f) => f.id.endsWith("safe_zone"))!;
    expect(safe.placements).not.toContain(FEED);
  });
});

describe("technical compliance", () => {
  it("enforces TikTok's documented file limits and never presents an undocumented one as a gap or a pass", () => {
    const e = fixtureEvidence();
    const t = technicalCompliance("TikTok", "video", { ...e.file, sizeBytes: 600 * 1024 * 1024, bitrateKbps: 400 });
    expect(t.find((r) => r.name === "File size")!.status).toBe("fail");
    expect(t.find((r) => r.name === "Bitrate")!.status).toBe("fail");
    expect(t.find((r) => r.name === "File format")!.status).toBe("na");
    const m = technicalCompliance(REELS, "video", e.file);
    const size = m.find((r) => r.name === "File size")!;
    expect(size.status).toBe("na");
    // The measurement is still shown.
    expect(size.evidence).toMatch(/MB/);
  });
  it("a measured 1080×1920, 35 MB, 56 s MP4 has no fundamental property reported as uncertain", () => {
    const file = { ...fixtureEvidence().file, width: 1080, height: 1920, durationSeconds: 56, sizeBytes: 35 * 1024 * 1024 };
    const stories = technicalCompliance("Facebook & Instagram Stories", "video", file);
    const reels = technicalCompliance(REELS, "video", file);
    const tiktok = technicalCompliance("TikTok", "video", file);
    expect(stories.find((r) => r.name === "Aspect ratio")!.status).toBe("pass");
    expect(reels.find((r) => r.name === "File size")!.status).not.toBe("unverified");
    expect(tiktok.find((r) => r.name === "File format")!.status).not.toBe("unverified");
    for (const list of [stories, reels, tiktok]) expect(list.filter((r) => r.status === "unverified")).toEqual([]);
    expect(technicalStatusOf(stories)).toBe("ready");
  });
  it("reads analyses stored under the old rules with today's technical states", () => {
    const stored = [
      { kind: "technical" as const, name: "Aspect ratio", status: "unverified" as const, evidence: "1080×1920 (9:16). The accepted ratios could not be checked: Meta's Ads Guide requires 9:16 …", source: "measured" as const, references: [], verifiedOn: null },
      { kind: "technical" as const, name: "File size", status: "unverified" as const, evidence: "35.0 MB. No official Meta Reels page Signal has read states a file size limit.", source: "measured" as const, references: [], verifiedOn: null },
    ];
    const out = reconcileStoredTechnical("Facebook & Instagram Stories", stored);
    expect(out[0].status).toBe("pass");
    expect(out[1].status).toBe("na");
    expect(out[1].evidence).toMatch(/^35\.0 MB\./);
  });
});

describe("cache keys", () => {
  it("change with every piece of context and not otherwise", () => {
    const base = { contentHash: "h", placements: [REELS, FEED] as Platform[], objective: "sales" as const, brand: null };
    const profile = { description: "", productsServices: [], positioning: "", colours: [], toneOfVoice: "", valuePropositions: [], differentiators: [], audiences: ["Phone owners"], categories: [], websiteClaims: [], requirements: [], prohibited: [], logoUrl: "" };
    const k = assessmentKey(base).key;
    expect(assessmentKey({ ...base, placements: [FEED, REELS] }).key).toBe(k);
    expect(assessmentKey({ ...base, objective: "awareness" }).key).not.toBe(k);
    expect(assessmentKey({ ...base, placements: [REELS] }).key).not.toBe(k);
    expect(assessmentKey({ ...base, brand: { version: 3, fields: profile } }).key).not.toBe(k);
    expect(assessmentKey({ ...base, contentHash: "other" }).key).not.toBe(k);
  });
});

describe("safe zones (3.0.1)", () => {
  const fr = (t: number, text: { text: string; role: "caption" | "label" | "other" | "headline"; y: number }[]) => ({ t, description: "fixture", text: text.map((x) => ({ text: x.text, role: x.role, box: { x: 20, y: x.y, w: 60, h: 5 }, sizePct: 3, contrast: "high" as const })), elements: [], brandVisible: false, productVisible: false });
  const ev = (frames: ReturnType<typeof fr>[]) => fixtureEvidence({ frames });
  it("does not penalise incidental text on packaging or signage", () => {
    const c = safeZoneCheck(ev([fr(0, [{ text: "net wt 30g", role: "label", y: 92 }]), fr(1, [{ text: "street sign", role: "other", y: 93 }])]), REELS);
    expect(c.level).toBe(4);
  });
  it("flags a caption that sits under the interface in several frames, naming it", () => {
    const c = safeZoneCheck(ev([fr(10, [{ text: "Shop the kit", role: "caption", y: 85 }]), fr(11, [{ text: "Shop the kit", role: "caption", y: 85 }])]), REELS);
    expect(c.level).toBeLessThanOrEqual(1);
    expect(c.evidence).toMatch(/caption “Shop the kit”/);
    expect(c.evidence).toMatch(/Meta Reels/);
    expect(c.evidence).toMatch(/2 of 2 sampled frames/);
  });
  it("treats a shortfall in a single sampled frame as a minor risk", () => {
    const c = safeZoneCheck(ev([fr(0, [{ text: "Hi", role: "headline", y: 40 }]), fr(5, [{ text: "Quick flash", role: "caption", y: 88 }]), fr(9, [{ text: "Hi", role: "headline", y: 40 }])]), REELS);
    expect(c.level).toBeGreaterThanOrEqual(3);
    expect(c.evidence).toMatch(/single sampled frame/);
  });
  it("keeps 3.0.0's rule for analyses scored under it", () => {
    const e = ev([fr(0, [{ text: "net wt 30g", role: "label", y: 92 }])]);
    expect(safeZoneCheck(e, REELS, "3.0.0").level).toBeLessThan(4);
  });
});

describe("static regions", () => {
  it("returns the recorded box for a text reference and nothing it cannot back", () => {
    const lookup = boxLookupOf({ frames: [{ t: 0, text: [{ text: "SHOP NOW", role: "cta", box: { x: 20, y: 80, w: 60, h: 8 } }] }] });
    expect(lookup("T@0#1")).toMatchObject({ top: 80, left: 20, width: 60, height: 8, label: "the cta “SHOP NOW”" });
    expect(lookup("T@0#2")).toBeNull();
    expect(lookup("F@0")).toBeNull();
    expect(boxLookupOf({ frames: [{ t: 0, text: [{ text: "x", box: { x: 1, y: 1, w: 0, h: 5 } }] }] })("T@0#1")).toBeNull();
  });
});
