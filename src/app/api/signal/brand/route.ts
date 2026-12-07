import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { allowedByRobots, fetchPublicPage, FetchRefused, normaliseWebsite } from "@/lib/signal/brand-fetch";
import { extractProfileDraft, filled, readPage, sanitiseFields } from "@/lib/signal/brand";
import { approveDraft, clientInOrg, documentTexts, extractionsToday, listProfiles, MAX_EXTRACTIONS_PER_DAY, saveDraft } from "@/lib/signal/brand-server";

// Brand profile actions for one workspace: draft from a website, save a draft by hand, approve, add or remove guideline text.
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

  switch (body?.action) {
    case "extract": {
      const site = normaliseWebsite(text(body.website, 300));
      if (!site) return NextResponse.json({ error: "Enter the website address, such as example.com." }, { status: 400 });
      if ((await extractionsToday(admin, clientId)) >= MAX_EXTRACTIONS_PER_DAY) return NextResponse.json({ error: `You've drafted ${MAX_EXTRACTIONS_PER_DAY} profiles from websites today for this workspace. Edit the draft by hand, or try again tomorrow.` }, { status: 429 });
      try {
        if (!(await allowedByRobots(site))) return NextResponse.json({ error: "That site asks not to be read automatically. Add the profile by hand or paste the brand guidelines instead." }, { status: 422 });
        const page = await fetchPublicPage(site);
        const read = readPage(page.body, page.url);
        if (read.text.length < 200) return NextResponse.json({ error: "There wasn't enough readable text on that page. Try the about page, or add the profile by hand." }, { status: 422 });
        const { fields } = await extractProfileDraft(read, await documentTexts(admin, clientId));
        const draft = await saveDraft(admin, { ...ctx, website: site.origin, fields, inferred: filled(fields), sources: [{ kind: "website", url: page.url, retrieved_at: new Date().toISOString() }] });
        return draft ? NextResponse.json({ profile: draft }) : NextResponse.json({ error: "Couldn't save the draft." }, { status: 500 });
      } catch (e) {
        if (e instanceof FetchRefused) return NextResponse.json({ error: e.message }, { status: 422 });
        console.warn("[brand] extraction failed:", e instanceof Error ? e.message : e);
        return NextResponse.json({ error: "Couldn't read that site. Add the profile by hand instead." }, { status: 502 });
      }
    }
    case "save": {
      const existing = (await listProfiles(admin, clientId)).find((p) => p.status === "draft");
      const next = sanitiseFields(body.fields);
      // A field the person has changed is theirs now, not inferred.
      const inferred = (existing?.inferred ?? []).filter((k) => JSON.stringify((existing?.fields as unknown as Record<string, unknown>)[k]) === JSON.stringify((next as unknown as Record<string, unknown>)[k]));
      const site = text(body.website, 300);
      const url = site ? normaliseWebsite(site) : null;
      const draft = await saveDraft(admin, { ...ctx, website: url?.origin ?? existing?.website ?? null, fields: next, inferred, sources: existing?.sources?.length ? existing.sources : [{ kind: "manual", retrieved_at: new Date().toISOString() }] });
      return draft ? NextResponse.json({ profile: draft }) : NextResponse.json({ error: "Couldn't save the draft." }, { status: 500 });
    }
    case "approve": {
      const r = await approveDraft(admin, { ...ctx, profileId: text(body.profileId, 40) });
      return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 400 });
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
