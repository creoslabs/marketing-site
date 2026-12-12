import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireOrg } from "@/lib/signal/org";
import { createAdminClient } from "@/lib/supabase/admin";

// Returns a signed Storage upload URL scoped to this user's own folder.
// The browser uploads the file bytes directly to Supabase from here —
// they never pass through this (or any) Vercel function, which matters
// since serverless function request bodies are capped well under the
// 500MB assets Signal is meant to accept.
export async function POST(request: Request) {
  // Uploading is for members and above — a viewer can look but not add.
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  const { user } = auth;

  const body = await request.json().catch(() => null);
  const filename = typeof body?.filename === "string" ? body.filename : null;
  if (!filename) {
    return NextResponse.json({ error: "Missing filename." }, { status: 400 });
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Not configured." }, { status: 503 });
  }

  // Only the file's own name goes into the storage key: a path, "../" or control characters from the browser are dropped, so the
  // key always stays inside this user's folder.
  const safeName = filename.split(/[\\/]/).pop()!.replace(/[\u0000-\u001f\u007f]/g, "").replace(/^\.+/, "").trim().slice(0, 150) || "upload";
  const path = `${user.id}/${randomUUID()}/${safeName}`;
  const { data, error } = await admin.storage.from("signal-assets").createSignedUploadUrl(path);

  if (error || !data) {
    return NextResponse.json({ error: error?.message ?? "Could not create upload URL." }, { status: 500 });
  }

  return NextResponse.json({ path: data.path, token: data.token });
}
