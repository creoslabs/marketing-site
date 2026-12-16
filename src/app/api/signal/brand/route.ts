import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { normaliseWebsite } from "@/lib/signal/brand-fetch";
import { sanitiseFields } from "@/lib/signal/brand";
import { BrandError, brandSchemaReady, MIGRATION_MESSAGE, runExtraction } from "@/lib/signal/brand-run";
import { approveDraft, clearProfile, clientInOrg, listProfiles, saveDraft } from "@/lib/signal/brand-server";

// Brand profile actions for one workspace: draft from a website, save a draft by hand, approve, clear, add or remove guideline text.
// Members of the organisation may do all of it; every action re-checks that the workspace is theirs.
export const maxDuration = 60;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(request: Request) {
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Set up your organisation first." }, { status: 409 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const clientId = text(body?.clientId, 40);
  const admin = createAdminClient();
  if (!/^[0-9a-f-]{36}$/i.test(clientId) || !(await clientInOrg(admin, auth.org.id, clientId))) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  const ctx = { orgId: auth.org.id, userId: auth.user.id, clientId };
  // Without migration 0033 nothing here can work; say so rather than failing on the first write.
  if (!(await brandSchemaReady(admin))) return NextResponse.json({ error: MIGRATION_MESSAGE, code: "migration" }, { status: 503 });

  switch (body?.action) {
    case "extract": {
      try {
        const { profile, filled } = await runExtraction(admin, ctx, text(body.website, 300));
        return NextResponse.json({ profile, filled });
      } catch (e) {
        if (e instanceof BrandError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
        console.error("[brand] unexpected failure:", e);
        return NextResponse.json({ error: "Something unexpected went wrong while drafting the profile. Nothing was saved.", code: "unexpected" }, { status: 500 });
      }
    }
    case "save": {
      const existing = (await listProfiles(admin, clientId)).find((p) => p.status === "draft");
      const next = sanitiseFields(body.fields);
      // A field the person has changed is theirs now, not inferred.
      const inferred = (existing?.inferred ?? []).filter((k) => JSON.stringify((existing?.fields as unknown as Record<string, unknown>)[k]) === JSON.stringify((next as unknown as Record<string, unknown>)[k]));
      // An emptied website field clears the website; an address that can't be used leaves the saved one as it was.
      const site = text(body.website, 300);
      const website = site ? (normaliseWebsite(site)?.origin ?? existing?.website ?? null) : null;
      const draft = await saveDraft(admin, { ...ctx, website, fields: next, inferred, sources: existing?.sources?.length ? existing.sources : [{ kind: "manual", retrieved_at: new Date().toISOString() }] });
      return draft ? NextResponse.json({ profile: draft }) : NextResponse.json({ error: "Couldn't save the draft." }, { status: 500 });
    }
    case "approve": {
      const r = await approveDraft(admin, { ...ctx, profileId: text(body.profileId, 40) });
      return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 400 });
    }
    case "clear": {
      // Removes this workspace's brand information (every version's fields, its guideline documents and the alignments made against
      // them). Analyses already made keep their results. The screen asks for confirmation first.
      const r = await clearProfile(admin, { orgId: auth.org.id, clientId });
      return r.ok ? NextResponse.json({ ok: true, versions: r.versions, documents: r.documents }) : NextResponse.json({ error: r.error }, { status: 500 });
    }
    case "document": {
      const filename = text(body.filename, 120) || "Pasted guidelines";
      const content = typeof body.text === "string" ? body.text.replace(/\u0000/g, "").trim().slice(0, 40000) : "";
      if (content.length < 20) return NextResponse.json({ error: "Paste or upload the guidelines as text." }, { status: 400 });
      const { error } = await admin.from("signal_brand_documents").insert({ client_id: clientId, org_id: auth.org.id, filename, text_content: content, created_by: auth.user.id });
      return error ? NextResponse.json({ error: "Couldn't save that." }, { status: 500 }) : NextResponse.json({ ok: true });
    }
    case "delete_document": {
      await admin.from("signal_brand_documents").delete().eq("id", text(body.documentId, 40)).eq("client_id", clientId).eq("org_id", auth.org.id);
      return NextResponse.json({ ok: true });
    }
    default:
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
}
