// Deliberately NOT a client module: the server page calls this to build the editor's React key, and a function exported from a
// "use client" file cannot be called on the server.
//
// The editor copies the saved profile into form state once, when it mounts. A fresh draft arriving from the server (after "Draft from
// website", a refresh or a PDF) must therefore mount a fresh editor, or the form keeps showing what was there before and the new
// fields never appear. This key changes exactly when the saved content does, and not when only the person's unsaved typing does.
export function brandEditorKey(
  p: { id: string; version: number; website: string | null; fields: unknown; inferred: string[]; sources: unknown[] } | null | undefined,
): string {
  if (!p) return "none";
  const text = JSON.stringify([p.website, p.fields, p.inferred, p.sources.length]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `${p.id}:${p.version}:${(h >>> 0).toString(36)}`;
}
