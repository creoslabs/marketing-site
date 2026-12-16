import { describe, expect, it } from "vitest";
import { emptyFields, hasBrandContent, type BrandFields } from "./brand";
import { approveDraft, approvedProfile, clearProfile, documentTexts, extractionsToday, listProfiles, saveDraft } from "./brand-server";
import { assembleV3, assessmentKey, evidenceCacheKey, transcriptionVocabulary, usableBrand } from "./v3/pipeline";
import { fixtureEvidence, fixtureJudgements } from "./v3/fixtures";
import { spellingHint } from "./v3/speech-quality";
import type { Platform } from "@/app/signal/data";

// Brand profiles belong to one workspace, start blank, can be cleared, and only ever reach an analysis through that workspace's own
// approved profile. Made-up brands throughout; no customer data.

type Row = Record<string, unknown>;
type Filter = { col: string; op: "eq" | "in"; val: unknown };

// A small in-memory stand-in for the Supabase client: the calls brand-server.ts makes, and nothing more.
function fakeDb(seed: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = { signal_brand_profiles: [], signal_brand_documents: [], signal_brand_alignments: [], ...structuredClone(seed) };
  let n = 0;
  class Query {
    private filters: Filter[] = [];
    private orderBy: { col: string; asc: boolean } | null = null;
    private max: number | null = null;
    private returning = false;
    constructor(
      private table: string,
      private op: "select" | "update" | "insert" | "delete",
      private payload?: Row,
    ) {}
    select() {
      this.returning = true;
      return this;
    }
    eq(col: string, val: unknown) {
      this.filters.push({ col, op: "eq", val });
      return this;
    }
    in(col: string, val: unknown[]) {
      this.filters.push({ col, op: "in", val });
      return this;
    }
    order(col: string, o?: { ascending?: boolean }) {
      this.orderBy = { col, asc: o?.ascending !== false };
      return this;
    }
    limit(k: number) {
      this.max = k;
      return this;
    }
    private match = (r: Row) => this.filters.every((f) => (f.op === "eq" ? r[f.col] === f.val : (f.val as unknown[]).includes(r[f.col])));
    private run(): { data: Row[] | null; error: null } {
      const t = (tables[this.table] ??= []);
      if (this.op === "insert") {
        const row = { id: `id-${++n}`, created_at: `2026-12-16T00:00:${String(n).padStart(2, "0")}Z`, approved_at: null, ...structuredClone(this.payload) };
        t.push(row);
        return { data: [structuredClone(row)], error: null };
      }
      const hit = t.filter(this.match);
      if (this.op === "update") {
        for (const r of hit) Object.assign(r, structuredClone(this.payload));
        return { data: this.returning ? structuredClone(hit) : null, error: null };
      }
      if (this.op === "delete") {
        tables[this.table] = t.filter((r) => !hit.includes(r));
        return { data: this.returning ? structuredClone(hit) : null, error: null };
      }
      let out = [...hit];
      if (this.orderBy) {
        const { col, asc } = this.orderBy;
        out.sort((a, b) => ((a[col] as number) > (b[col] as number) ? 1 : -1) * (asc ? 1 : -1));
      }
      if (this.max !== null) out = out.slice(0, this.max);
      return { data: structuredClone(out), error: null };
    }
    maybeSingle() {
      const r = this.run();
      return Promise.resolve({ data: r.data?.[0] ?? null, error: null });
    }
    then<T>(resolve: (v: { data: Row[] | null; error: null }) => T) {
      return Promise.resolve(this.run()).then(resolve);
    }
  }
  const client = {
    from: (table: string) => ({
      select: () => new Query(table, "select").select(),
      update: (payload: Row) => new Query(table, "update", payload),
      insert: (payload: Row) => new Query(table, "insert", payload),
      delete: () => new Query(table, "delete"),
    }),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a stand-in for the untyped Supabase client brand-server.ts takes.
  return { db: client as any, tables };
}

const ORG = "org-1";
const OTHER_ORG = "org-2";
const A = "workspace-a";
const B = "workspace-b";
const NEW = "workspace-new";
const fields = (over: Partial<BrandFields>): BrandFields => ({ ...emptyFields(), ...over });
const ACME = fields({ description: "Acme sells rockets.", productsServices: ["Acme Rocket", "Acme Anvil"], categories: ["Rocketry, Anvils, Desert supplies"], audiences: ["Coyotes"], logoUrl: "https://acme.example/logo.png" });
const ZEN = fields({ description: "Zen sells tea.", productsServices: ["Zen Matcha"], audiences: ["Tea drinkers"] });
const retrieved = new Date(Date.now() - 3_600_000).toISOString();

const profile = (over: Row): Row => ({ org_id: ORG, website: "https://acme.example", inferred: ["description", "productsServices"], sources: [{ kind: "website", url: "https://acme.example", retrieved_at: retrieved }], approved_at: null, created_at: "2026-12-10T00:00:00Z", ...over });
function seeded() {
  return fakeDb({
    signal_brand_profiles: [
      profile({ id: "a1", client_id: A, version: 1, status: "superseded", fields: ACME }),
      profile({ id: "a2", client_id: A, version: 2, status: "approved", fields: ACME, approved_at: "2026-12-11T00:00:00Z" }),
      profile({ id: "a3", client_id: A, version: 3, status: "draft", fields: { ...ACME, positioning: "Fast." } }),
      profile({ id: "b1", client_id: B, version: 2, status: "approved", fields: ZEN, website: "https://zen.example", sources: [{ kind: "manual", retrieved_at: retrieved }], approved_at: "2026-12-12T00:00:00Z" }),
    ],
    signal_brand_documents: [
      { id: "da", client_id: A, org_id: ORG, filename: "Acme guidelines", text_content: "Acme voice: loud.", created_at: "2026-12-10T00:00:00Z" },
      { id: "db", client_id: B, org_id: ORG, filename: "Zen guidelines", text_content: "Zen voice: calm.", created_at: "2026-12-10T00:00:00Z" },
    ],
    signal_brand_alignments: [
      { id: "al-a", asset_id: "asset-a", org_id: ORG, profile_id: "a2", result: { dimensions: [] } },
      { id: "al-b", asset_id: "asset-b", org_id: ORG, profile_id: "b1", result: { dimensions: [] } },
    ],
    // What Clear must never touch: the organisation's own report branding, the workspaces, and their analyses.
    organisations: [{ id: ORG, name: "Northline Studio", report_branding: { mode: "co", agencyName: "Northline Studio", logoUrl: "https://northline.example/logo.png" } }],
    signal_clients: [{ id: A, org_id: ORG, name: "Acme" }, { id: B, org_id: ORG, name: "Zen" }],
    signal_assets: [{ id: "asset-a", client_id: A, org_id: ORG, score: 58, analysis_meta: { v3Brand: { version: 2, audiences: ["Coyotes"] } } }],
  });
}

describe("brand profile: blank by default and per workspace", () => {
  it("a new workspace has no profile, no documents and nothing approved, whatever its organisation's other workspaces hold", async () => {
    const { db } = seeded();
    expect(await listProfiles(db, NEW)).toEqual([]);
    expect(await approvedProfile(db, NEW)).toBeNull();
    expect(await documentTexts(db, NEW)).toEqual([]);
    expect(await extractionsToday(db, NEW)).toBe(0);
  });

  it("each workspace reads only its own profile and documents", async () => {
    const { db } = seeded();
    expect((await listProfiles(db, A)).map((p) => p.id)).toEqual(["a3", "a2", "a1"]);
    expect((await listProfiles(db, B)).map((p) => p.id)).toEqual(["b1"]);
    expect((await approvedProfile(db, B))?.fields.productsServices).toEqual(["Zen Matcha"]);
    expect(await documentTexts(db, B)).toEqual(["Zen voice: calm."]);
    expect(await extractionsToday(db, B)).toBe(0);
    expect(await extractionsToday(db, A)).toBe(3);
  });

  it("a first draft in a new workspace starts at version 1 with only what was entered", async () => {
    const { db, tables } = seeded();
    const draft = await saveDraft(db, { orgId: ORG, userId: "u", clientId: NEW, website: null, fields: fields({ productsServices: ["Nova Kit"] }), inferred: [], sources: [{ kind: "manual" }] });
    expect(draft?.version).toBe(1);
    expect(draft?.fields).toEqual(fields({ productsServices: ["Nova Kit"] }));
    // Workspace A's open draft is untouched.
    expect(tables.signal_brand_profiles.find((r) => r.id === "a3")?.fields).toEqual({ ...ACME, positioning: "Fast." });
  });

  it("a draft can't be approved from another workspace or organisation", async () => {
    const { db } = seeded();
    expect(await approveDraft(db, { orgId: ORG, userId: "u", clientId: B, profileId: "a3" })).toEqual({ ok: false, error: "Profile not found." });
    expect(await approveDraft(db, { orgId: OTHER_ORG, userId: "u", clientId: A, profileId: "a3" })).toEqual({ ok: false, error: "Profile not found." });
    expect((await approvedProfile(db, B))?.id).toBe("b1");
  });
});

describe("brand profile: Clear", () => {
  const now = () => new Date("2026-12-16T09:00:00Z");

  it("removes the approved and draft information and every earlier version's, and nothing of another workspace", async () => {
    const { db, tables } = seeded();
    const before = structuredClone(tables.signal_brand_profiles.filter((r) => r.client_id === B));
    const r = await clearProfile(db, { orgId: ORG, clientId: A, now });
    expect(r).toEqual({ ok: true, versions: 3, documents: 1 });
    const rows = tables.signal_brand_profiles.filter((x) => x.client_id === A);
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.status).toBe("superseded");
      expect(row.fields).toEqual({});
      expect(row.website).toBeNull();
      expect(row.inferred).toEqual([]);
      // What the daily drafting limit counts stays (kind and time), but not the address it was read from.
      expect(JSON.stringify(row.sources)).not.toContain("acme.example");
      expect((row.sources as { kind: string }[]).map((s) => s.kind)).toEqual(["website", "cleared"]);
    }
    expect(await approvedProfile(db, A)).toBeNull();
    expect((await listProfiles(db, A)).some((p) => p.status === "draft" || p.status === "approved")).toBe(false);
    expect(await documentTexts(db, A)).toEqual([]);
    expect(tables.signal_brand_alignments.map((x) => x.id)).toEqual(["al-b"]);
    expect(await extractionsToday(db, A)).toBe(3);
    // Report branding, workspaces and analyses (including the record of which profile version an analysis used) are untouched.
    expect(tables.organisations).toEqual(seeded().tables.organisations);
    expect(tables.signal_clients).toEqual(seeded().tables.signal_clients);
    expect(tables.signal_assets).toEqual(seeded().tables.signal_assets);
    // Workspace B is exactly as it was.
    expect(tables.signal_brand_profiles.filter((x) => x.client_id === B)).toEqual(before);
    expect(await documentTexts(db, B)).toEqual(["Zen voice: calm."]);
  });

  it("is safe to repeat, and the next profile continues the version numbers", async () => {
    const { db, tables } = seeded();
    await clearProfile(db, { orgId: ORG, clientId: A, now });
    await clearProfile(db, { orgId: ORG, clientId: A, now });
    for (const row of tables.signal_brand_profiles.filter((x) => x.client_id === A)) expect((row.sources as { kind: string }[]).filter((s) => s.kind === "cleared")).toHaveLength(1);
    const next = await saveDraft(db, { orgId: ORG, userId: "u", clientId: A, website: null, fields: fields({ productsServices: ["Acme Jetpack"] }), inferred: [], sources: [{ kind: "manual" }] });
    expect(next?.version).toBe(4);
  });

  it("does nothing for a workspace outside the caller's organisation", async () => {
    const { db, tables } = seeded();
    const before = structuredClone(tables);
    expect(await clearProfile(db, { orgId: OTHER_ORG, clientId: A, now })).toEqual({ ok: true, versions: 0, documents: 0 });
    expect(tables).toEqual(before);
  });
});

const REELS: Platform = "Facebook & Instagram Reels";
const keys = { evidence: "e", assessment: "a" };

describe("brand profile reaching an analysis", () => {
  it("an empty profile, or one holding only a logo, counts as no profile", () => {
    expect(hasBrandContent(emptyFields())).toBe(false);
    expect(hasBrandContent(fields({ logoUrl: "https://acme.example/logo.png" }))).toBe(false);
    expect(hasBrandContent(fields({ productsServices: ["Acme Rocket"] }))).toBe(true);
    expect(usableBrand(null)).toBeNull();
    expect(usableBrand(undefined)).toBeNull();
    expect(usableBrand({ version: 2, fields: emptyFields() })).toBeNull();
    expect(usableBrand({ version: 2, fields: fields({ logoUrl: "https://acme.example/logo.png" }) })).toBeNull();
  });

  it("sends no transcription hint without a usable profile, and only product names with one", () => {
    expect(transcriptionVocabulary(null)).toEqual([]);
    expect(transcriptionVocabulary({ version: 4, fields: emptyFields() })).toEqual([]);
    expect(spellingHint(transcriptionVocabulary({ version: 4, fields: emptyFields() }))).toEqual([]);
    const hint = spellingHint(transcriptionVocabulary({ version: 2, fields: ACME }));
    expect(hint).toEqual(["Acme Rocket", "Acme Anvil"]);
    // Categories and descriptions never reach the recogniser.
    expect(hint.join(" ")).not.toMatch(/Rocketry|Desert|sells/);
  });

  it("keys a video's cached evidence on the hint it was transcribed with", () => {
    expect(evidenceCacheKey("h", [])).toBe("h");
    const acme = evidenceCacheKey("h", ["Acme Rocket", "Acme Anvil"]);
    expect(acme).not.toBe("h");
    expect(evidenceCacheKey("h", ["Acme Rocket", "Acme Anvil"])).toBe(acme);
    expect(evidenceCacheKey("h", ["Zen Matcha"])).not.toBe(acme);
    expect(evidenceCacheKey("other", ["Acme Rocket", "Acme Anvil"])).not.toBe(acme);
    // Changing or clearing the profile changes the key, so the old transcript is never reused.
    expect(evidenceCacheKey("h", spellingHint(transcriptionVocabulary({ version: 3, fields: fields({ productsServices: ["Acme Jetpack"] }) })))).not.toBe(acme);
    expect(evidenceCacheKey("h", spellingHint(transcriptionVocabulary(null)))).not.toBe(acme);
  });

  it("keys a cached assessment on the brand information, not the version number alone", () => {
    const base = { contentHash: "h", placements: [REELS], objective: "sales" as const };
    // Two workspaces of one organisation, both on version 2, with different profiles: never the same cached assessment.
    expect(assessmentKey({ ...base, brand: { version: 2, fields: ACME } }).key).not.toBe(assessmentKey({ ...base, brand: { version: 2, fields: ZEN } }).key);
    // A profile cleared and remade can't match the old one either.
    expect(assessmentKey({ ...base, brand: { version: 4, fields: ACME } }).key).not.toBe(assessmentKey({ ...base, brand: { version: 4, fields: fields({ productsServices: ["Acme Jetpack"] }) } }).key);
    // The same information gives the same key.
    expect(assessmentKey({ ...base, brand: { version: 2, fields: ACME } }).key).toBe(assessmentKey({ ...base, brand: { version: 2, fields: { ...ACME } } }).key);
    // No profile and an empty one reach the assessment the same way.
    expect(assessmentKey({ ...base, brand: usableBrand({ version: 2, fields: emptyFields() }) }).key).toBe(assessmentKey({ ...base, brand: null }).key);
  });

  it("an empty brand profile costs no score", () => {
    const e = fixtureEvidence();
    const j = fixtureJudgements([REELS]);
    const none = assembleV3({ evidence: e, judgements: j, placements: [REELS], objective: "sales", brand: null, keys });
    // Even an empty profile that reached scoring directly (not through usableBrand) scores the same as none.
    const empty = assembleV3({ evidence: e, judgements: j, placements: [REELS], objective: "sales", brand: { version: 3, fields: emptyFields() }, keys });
    expect(empty.readiness).toBe(none.readiness);
    expect(empty.strategyScore).toBe(none.strategyScore);
    expect(empty.placements).toEqual(none.placements);
    expect(empty.strategy).toEqual(none.strategy);
    expect(empty.brand.audienceVerified).toBe(false);
  });
});

describe("the analysis cache is kept per client workspace (sprint 17 Dec, section 12)", async () => {
  const { cacheScope } = await import("./run-analysis");
  it("never shares a scope between two workspaces of one organisation", () => {
    expect(cacheScope("org-1", "client-a")).not.toBe(cacheScope("org-1", "client-b"));
    expect(cacheScope("org-1", "client-a")).toBe(cacheScope("org-1", "client-a"));
    expect(cacheScope("org-1", null)).toBe("org-1:none");
  });
});
