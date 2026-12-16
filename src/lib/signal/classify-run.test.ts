import { describe, expect, it, vi } from "vitest";
import { classifyAsset, MAX_BACKFILL_PER_DAY } from "./classify-run";
import { combineClassifications, resolveClassification, TAXONOMY_VERSION, type Classification } from "./taxonomy";
import { classificationGap, classificationGapText, classificationState } from "./library-filter";

// Classifying creative from its kept frames: once per creative, only when a person asks, filling only what is missing, and keeping
// every label the analysis already has. Made-up creatives; no model or network.

type Row = Record<string, unknown>;
function fakeDb(assets: Row[], classifications: Row[] = []) {
  const tables: Record<string, Row[]> = { signal_assets: structuredClone(assets), signal_asset_classifications: structuredClone(classifications) };
  const query = (table: string) => {
    const filters: [string, string, unknown][] = [];
    let counting = false;
    const rows = () => tables[table].filter((r) => filters.every(([op, c, v]) => (op === "eq" ? r[c] === v : String(r[c]) >= String(v))));
    const q = {
      select: (_c?: string, o?: { count?: string }) => ((counting = Boolean(o?.count)), q),
      eq: (c: string, v: unknown) => (filters.push(["eq", c, v]), q),
      gte: (c: string, v: unknown) => (filters.push(["gte", c, v]), q),
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      then: (res: (v: unknown) => unknown) => Promise.resolve(counting ? { count: rows().length, error: null } : { data: rows(), error: null }).then(res),
    };
    return q;
  };
  const db = {
    from: (table: string) => ({
      select: (c?: string, o?: { count?: string }) => query(table).select(c, o),
      insert: async (row: Row) => {
        if (table === "signal_asset_classifications" && tables[table].some((r) => r.asset_id === row.asset_id)) return { error: { code: "23505", message: "duplicate" } };
        tables[table].push({ created_at: new Date().toISOString(), ...structuredClone(row) });
        return { error: null };
      },
    }),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a stand-in for the untyped Supabase client classify-run.ts takes.
  return { db: db as any, tables };
}

const label = (value: string, confidence: "high" | "medium" | "low" = "high") => ({ value, confidence });
const own = (inferred: Record<string, { value: string; confidence: "high" | "medium" | "low" }>) => ({ taxonomyVersion: TAXONOMY_VERSION, inferred });
const asset = (id: string, classification: unknown) => ({ id, org_id: "org-1", format: "video", storage_path: `p/${id}.mp4`, analysis_meta: classification ? { classification } : {} });
const ctx = { orgId: "org-1", userId: "u-1" };
const frames = async () => [{ t: 0, buffer: Buffer.from("frame") }];
const deps = (classify: () => Promise<Classification | null>) => ({ frames, classify: vi.fn(classify), keyPresent: () => true });

describe("classifying a partly labelled creative", () => {
  it("fills only the missing labels, keeps the analysis's own, and is never asked twice", async () => {
    const { db, tables } = fakeDb([asset("a1", own({ hookTactic: label("question") }))]);
    const d = deps(async () => own({ messagingAngle: label("problem_solution"), visualFormat: label("ugc"), hookTactic: label("curiosity") }));
    expect(await classifyAsset(db, ctx, "a1", d)).toEqual({ status: "classified", labels: 2, framesUsed: 1 });
    expect(d.classify).toHaveBeenCalledTimes(1);
    // The analysis record itself is not changed.
    expect(tables.signal_assets[0].analysis_meta).toEqual({ classification: own({ hookTactic: label("question") }) });
    // Read together, the analysis's own hook tactic wins over the later answer.
    const combined = combineClassifications(own({ hookTactic: label("question") }) as Classification, tables.signal_asset_classifications[0].classification as Classification);
    expect(combined?.inferred.hookTactic?.value).toBe("question");
    expect(combined?.inferred.messagingAngle?.value).toBe("problem_solution");
    // Asked again: the recorded answer, no second model call.
    expect(await classifyAsset(db, ctx, "a1", d)).toEqual({ status: "already" });
    expect(d.classify).toHaveBeenCalledTimes(1);
  });

  it("records a look that found nothing new, and does not look again", async () => {
    const { db, tables } = fakeDb([asset("a2", own({ hookTactic: label("question") }))]);
    const d = deps(async () => own({ hookTactic: label("question") }));
    expect(await classifyAsset(db, ctx, "a2", d)).toEqual({ status: "nothing_found", framesUsed: 1 });
    expect(tables.signal_asset_classifications).toHaveLength(1);
    expect(await classifyAsset(db, ctx, "a2", d)).toEqual({ status: "nothing_found", framesUsed: 1 });
    expect(d.classify).toHaveBeenCalledTimes(1);
  });

  it("a fully labelled creative is never sent to the model", async () => {
    const { db } = fakeDb([asset("a3", own({ messagingAngle: label("problem_solution"), visualFormat: label("ugc") }))]);
    const d = deps(async () => null);
    expect(await classifyAsset(db, ctx, "a3", d)).toEqual({ status: "already" });
    expect(d.classify).not.toHaveBeenCalled();
  });

  it("a failed request stores nothing, so the next request is a genuine retry", async () => {
    const { db, tables } = fakeDb([asset("a4", null)]);
    let n = 0;
    const d = deps(async () => {
      if (n++ === 0) throw Object.assign(new Error("busy"), { status: 429 });
      return own({ messagingAngle: label("price_value"), visualFormat: label("montage") });
    });
    expect(await classifyAsset(db, ctx, "a4", d)).toMatchObject({ status: "failed", retryable: true });
    expect(tables.signal_asset_classifications).toHaveLength(0);
    expect(await classifyAsset(db, ctx, "a4", d)).toEqual({ status: "classified", labels: 2, framesUsed: 1 });
  });

  it("stops at the daily limit without a model call", async () => {
    const since = new Date().toISOString();
    const { db } = fakeDb([asset("a5", null)], Array.from({ length: MAX_BACKFILL_PER_DAY }, (_, i) => ({ asset_id: `x${i}`, org_id: "org-1", classification: {}, frames_used: 1, created_at: since })));
    const d = deps(async () => null);
    expect(await classifyAsset(db, ctx, "a5", d)).toEqual({ status: "limit", limit: MAX_BACKFILL_PER_DAY });
    expect(d.classify).not.toHaveBeenCalled();
  });
});

describe("classification states on the opportunities page", () => {
  const isV3 = (v: string | null | undefined) => Boolean(v?.startsWith("3."));
  const partial = { classification: resolveClassification(own({ hookTactic: label("question") }) as Classification, null), methodologyVersion: "3.0.2" };
  it("offers one look for a partly labelled creative, then points to the report", () => {
    expect(classificationState(partial)).toBe("partial");
    expect(classificationGap(partial, isV3)).toBe("partial");
    expect(classificationGap({ ...partial, classificationChecked: true }, isV3)).toBe("partial_checked");
    expect(classificationGapText(["partial"], 40)).toMatch(/^It has some labels but no messaging angle or visual format\. Signal can look at the frames it kept once more/);
    expect(classificationGapText(["partial"], 40)).toMatch(/the labels already there stay as they are/);
    expect(classificationGapText(["partial_checked"], 40)).toMatch(/^It still has no messaging angle or visual format after Signal looked again: set it on the creative's report/);
    expect(classificationGapText(["partial_checked"], 40)).not.toMatch(/Signal can classify/);
    expect(classificationGapText(["earlier", "partial", "partial_checked"], 40)).toMatch(/Signal can classify the other 2 .*only when you ask/);
  });
  it("a person's correction still wins over every inferred label", () => {
    const combined = combineClassifications(own({ hookTactic: label("question") }) as Classification, own({ messagingAngle: label("price_value"), visualFormat: label("ugc") }) as Classification);
    expect(resolveClassification(combined, { visualFormat: "testimonial" }).visualFormat).toMatchObject({ value: "testimonial", source: "user", inferredValue: "ugc" });
  });
});
