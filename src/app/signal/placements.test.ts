import { describe, expect, it } from "vitest";
import { assess, assessTechnical, overallReadinessOf } from "./methodology";
import { clearanceInPlacement, currentPlacements, fitInPlacement, groupsOf, placementContextOf, placementRecord, placementsProblem, recommendedPlacements, sanitisePlacementRecord, suitabilityOf } from "./placements";
import { consolidateFindings, overallReadiness } from "@/lib/signal/report-facts";

const video = (width: number, height: number, durationSeconds = 15) => ({ format: "video" as const, width, height, durationSeconds });
const still = (width: number, height: number) => ({ format: "static" as const, width, height });

describe("the placements offered", () => {
  it("are the supported placements only, Meta grouped as Feeds, Stories and Reels", () => {
    expect(groupsOf("meta").map((g) => [g.name, g.items.map((i) => i.id)])).toEqual([
      ["Feeds", ["Facebook Feed", "Instagram Feed"]],
      ["Stories", ["Facebook Stories", "Instagram Stories"]],
      ["Reels", ["Facebook Reels", "Instagram Reels"]],
    ]);
    expect(groupsOf("tiktok")[0].items.map((i) => i.id)).toEqual(["TikTok"]);
    expect(groupsOf("youtube")[0].items.map((i) => i.id)).toEqual(["YouTube In-Stream", "YouTube In-Feed", "YouTube Shorts"]);
  });
  it("never include Demand Gen (a campaign type) or Spark Ads (an ad format)", () => {
    expect(placementsProblem(["YouTube Demand Gen"], "video")).toMatch(/isn't a placement/);
    const labels = [...groupsOf("meta"), ...groupsOf("tiktok"), ...groupsOf("youtube")].flatMap((g) => g.items.map((i) => i.label)).join(" ");
    expect(labels).not.toMatch(/Demand Gen|Spark/);
  });
});

describe("suitability from the creative's own facts", () => {
  it("16:9 video: In-Stream and In-Feed recommended, Shorts may need adapting", () => {
    expect(recommendedPlacements("youtube", video(1920, 1080))).toEqual(["YouTube In-Stream", "YouTube In-Feed"]);
    expect(suitabilityOf("YouTube Shorts", video(1920, 1080)).level).toBe("adapt");
  });
  it("9:16 video: Stories, Reels, TikTok and Shorts recommended; Facebook Feed does not accept 9:16", () => {
    expect(recommendedPlacements("meta", video(1080, 1920))).toEqual(["Instagram Feed", "Facebook Stories", "Instagram Stories", "Facebook Reels", "Instagram Reels"]);
    expect(suitabilityOf("Facebook Feed", video(1080, 1920))).toMatchObject({ level: "adapt" });
    expect(suitabilityOf("Facebook Feed", video(1080, 1920)).reasons[0]).toMatch(/accepts/);
    expect(recommendedPlacements("tiktok", video(1080, 1920))).toEqual(["TikTok"]);
    expect(recommendedPlacements("youtube", video(1080, 1920))).toEqual(["YouTube In-Stream", "YouTube Shorts"]);
  });
  it("1:1 and 4:5 stills suit the feeds; a still is not supported on video-only placements", () => {
    expect(recommendedPlacements("meta", still(1080, 1080))).toEqual(["Facebook Feed", "Instagram Feed"]);
    expect(recommendedPlacements("meta", still(1080, 1350))).toEqual(["Facebook Feed", "Instagram Feed"]);
    expect(suitabilityOf("TikTok", still(1080, 1920)).level).toBe("unsupported");
    expect(suitabilityOf("YouTube In-Stream", still(1920, 1080))).toEqual({ level: "unsupported", reasons: ["In-Stream runs video only."] });
  });
  it("a carousel runs only in Meta's feeds", () => {
    expect(suitabilityOf("Facebook Feed", { format: "carousel", width: 1080, height: 1080 }).level).toBe("recommended");
    expect(suitabilityOf("Instagram Stories", { format: "carousel", width: 1080, height: 1080 }).level).toBe("unsupported");
  });
  it("length: over a hard limit or past what Shorts plays needs adapting; over Signal's guideline is only a note", () => {
    expect(suitabilityOf("Facebook Stories", video(1080, 1920, 200)).level).toBe("adapt");
    expect(suitabilityOf("YouTube Shorts", video(1080, 1920, 90))).toMatchObject({ level: "adapt", reasons: ["Only the first 60 seconds play in Shorts."] });
    const tiktok = suitabilityOf("TikTok", video(1080, 1920, 45));
    expect(tiktok.level).toBe("recommended");
    expect(tiktok.reasons[0]).toMatch(/guideline/);
  });
});

describe("the analyse route's checks", () => {
  it("need at least one confirmed placement, from one platform, that runs the media type", () => {
    expect(placementsProblem([], "video")).toBe("Choose at least one placement.");
    expect(placementsProblem(["Instagram Reels", "TikTok"], "video")).toBe("Choose placements from one platform.");
    expect(placementsProblem(["YouTube Shorts"], "static")).toBe("Shorts runs video only.");
    expect(placementsProblem(["Instagram Reels"], "carousel")).toBe("Instagram Reels doesn't run carousels.");
    expect(placementsProblem(["YouTube In-Stream"], "video")).toBeNull();
  });
  it("give a revision of an earlier analysis today's equivalents of its placements", () => {
    expect(currentPlacements(["Meta", "Meta Feed"])).toEqual(["Facebook Reels", "Instagram Reels", "Facebook Feed", "Instagram Feed"]);
    expect(currentPlacements(["YouTube In-Stream", "YouTube Demand Gen", "YouTube Shorts"])).toEqual(["YouTube In-Stream", "YouTube Shorts"]);
    expect(currentPlacements(["Snapchat"])).toEqual([]);
  });
});

describe("the creative in the placement's frame", () => {
  it("is shown whole: a 16:9 video in Shorts is letterboxed, as Google says, and never cropped", () => {
    const fit = fitInPlacement("YouTube Shorts", 1920, 1080);
    expect(fit).toMatchObject({ mode: "letterbox", basis: "official" });
    expect(fit.contentWidthPct).toBe(100);
    expect(fit.contentHeightPct).toBeCloseTo(31.64, 1);
    // A lower third 10% from the bottom of the picture is ~37% from the bottom of the Shorts frame.
    expect(clearanceInPlacement(fit, 18, 10).bottomPct).toBeCloseTo(37.3, 0);
  });
  it("where no page says how a shape is shown, the preview shows it whole and the safe zone stays in the creative's frame", () => {
    const fit = fitInPlacement("Instagram Stories", 1920, 1080);
    expect(fit.basis).toBe("assumed");
    expect(fit.note).toMatch(/never cropped/);
    expect(clearanceInPlacement(fit, 18, 10)).toEqual({ topPct: 18, bottomPct: 10, adjusted: false });
  });
  it("matching shapes are native", () => {
    expect(fitInPlacement("Instagram Reels", 1080, 1920).mode).toBe("native");
    expect(fitInPlacement("Instagram Feed", 1080, 1350).mode).toBe("native");
  });
});

describe("history is never recalculated", () => {
  it("an analysis made under 2.2.0 keeps the Shorts limits it was assessed against (6 to 60 seconds); 2.3.0 reads Google's 3 minutes", () => {
    const m = { width: 1080, height: 1920, durationSeconds: 90 };
    expect(assessTechnical("YouTube Shorts", "video", m, "2.2.0").find((t) => t.name === "Video length limits")?.status).toBe("fail");
    expect(assessTechnical("YouTube Shorts", "video", m, "2.3.0").find((t) => t.name === "Video length limits")?.status).toBe("pass");
    expect(assessTechnical("YouTube Shorts", "video", m, "2.2.0")[2].verifiedOn).toBe("2026-12-07");
  });
  it("before 2.3.0 the headline is the first placement's score, whatever the others scored", () => {
    const parts = [
      { readiness: 80, strategicScore: 78, technicalScore: 100 },
      { readiness: 40, strategicScore: 40, technicalScore: null },
    ];
    expect(overallReadinessOf(parts, "2.2.0")).toMatchObject({ readiness: 80, basis: "primary" });
    expect(overallReadinessOf(parts, "2.3.0")).toMatchObject({ readiness: 60, strategicScore: 59, technicalScore: 100, basis: "average" });
    expect(overallReadinessOf([parts[0]], "2.3.0")).toMatchObject({ readiness: 80, basis: "primary" });
  });
  it("an analysis with no saved selection says its placements came with the platform", () => {
    expect(placementContextOf(null, ["Meta", "Meta Stories"]).chosen).toBe(false);
    const rec = placementRecord(["YouTube In-Stream", "YouTube Shorts"], video(1920, 1080));
    expect(sanitisePlacementRecord(JSON.parse(JSON.stringify(rec)))).toEqual(rec);
    expect(placementContextOf(rec, rec.selected).text).toMatch(/YouTube Shorts was chosen although/);
    expect(sanitisePlacementRecord({ version: 2 })).toBeNull();
  });
});

describe("findings across placements", () => {
  const base = { format: "video" as const, width: 1920, height: 1080, durationSeconds: 15, methodologyVersion: "2.3.0" };
  const criteria = [{ name: "Product first appearance", tier: 2 as const, verdict: "fail" as const, evidence: "Late" }, { name: "Safe-zone overlap across full runtime", tier: 1 as const, verdict: "pass" as const, evidence: "Clear" }];
  it("say a shared finding once and keep a difference per placement", () => {
    const a = assess({ ...base, platform: "YouTube In-Stream", criteria });
    const b = assess({ ...base, platform: "YouTube Shorts", criteria: [criteria[0], { ...criteria[1], verdict: "fail" }] });
    const { shared, differing } = consolidateFindings([a, b]);
    expect(shared.map((s) => s.name)).toEqual(["Product first appearance"]);
    const diff = differing.find((d) => d.name === "Safe-zone overlap across full runtime")!;
    expect(diff.byPlacement.map((x) => [x.platform, x.status])).toEqual([["YouTube In-Stream", "strong"], ["YouTube Shorts", "weak"]]);
    expect(differing.some((d) => d.name === "Aspect ratio fit")).toBe(true);
  });
  it("show the overall readiness as an average only when it is one", () => {
    const a = assess({ ...base, platform: "YouTube In-Stream", criteria });
    expect(overallReadiness([a], 70, "average").note).toBeNull();
    expect(overallReadiness([a, a], 70, "average").note).toMatch(/^Average of 2 placements/);
    expect(overallReadiness([a, a], 70, "primary").note).toBeNull();
  });
});
