import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { clientInOrg } from "@/lib/signal/brand-server";
import { MAX_PDF_BYTES, readPdf } from "@/lib/signal/pdf-text";

// Add a brand-guidelines PDF to a workspace. Only the text that could actually be read is kept (as untrusted reference material);
// the file itself is not stored. What could not be read is reported back, never hidden.
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Set up your organisation first." }, { status: 409 });
  const form = await request.formData().catch(() => null);
  const clientId = String(form?.get("clientId") ?? "");
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a PDF." }, { status: 400 });
  const admin = createAdminClient();
  if (!/^[0-9a-f-]{36}$/i.test(clientId) || !(await clientInOrg(admin, auth.org.id, clientId))) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  if (file.size > MAX_PDF_BYTES) return NextResponse.json({ error: "That PDF is over 8 MB. Paste the relevant text instead." }, { status: 413 });

  const read = await readPdf(new Uint8Array(await file.arrayBuffer()));
  if (read.status !== "ok" && read.status !== "partial") return NextResponse.json({ error: read.note, status: read.status }, { status: 422 });
  const name = file.name.replace(/[^\w .()-]/g, "").slice(0, 120) || "Brand guidelines.pdf";
  const { error } = await admin.from("signal_brand_documents").insert({ client_id: clientId, org_id: auth.org.id, filename: name, text_content: read.text, created_by: auth.user.id });
  if (error) return NextResponse.json({ error: "Couldn't save that. The latest database update may not have been run." }, { status: 503 });
  return NextResponse.json({ ok: true, status: read.status, note: read.note, chars: read.text.length });
}
