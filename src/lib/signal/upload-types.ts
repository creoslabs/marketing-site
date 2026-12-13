// What Signal accepts as a creative, in one place: the upload screen, the upload and analyse routes, the analysis itself and the
// storage bucket's own list (migration 0039) all agree on it. Pure and client-safe.

export type UploadFormat = "video" | "static";

// Extension -> the media type the file is stored with and what kind of creative it is.
const TYPES: Record<string, { mime: string; format: UploadFormat }> = {
  mp4: { mime: "video/mp4", format: "video" },
  mov: { mime: "video/quicktime", format: "video" },
  webm: { mime: "video/webm", format: "video" },
  jpg: { mime: "image/jpeg", format: "static" },
  jpeg: { mime: "image/jpeg", format: "static" },
  png: { mime: "image/png", format: "static" },
  gif: { mime: "image/gif", format: "static" },
  webp: { mime: "image/webp", format: "static" },
};

// For a file picker's `accept`: the types above, by media type and by extension (a few browsers report no type for .mov).
export const UPLOAD_ACCEPT = "video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/gif,image/webp,.mp4,.mov,.webm,.jpg,.jpeg,.png,.gif,.webp";

// The storage key the upload route makes: `<user id>/<uuid>/<file name>`. Anything else (another folder, a `..` or `.` segment, deeper
// folders) is not one of this person's uploads, and must never be read, analysed or deleted with the service role.
export const isOwnUploadPath = (path: string, userId: string): boolean =>
  path.startsWith(`${userId}/`) && !path.split("/").some((part) => part === "." || part === "..") && /^[^/]+\/[0-9a-f-]{36}\/[^/]+$/i.test(path);

export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
export const SUPPORTED_TYPES_TEXT = "MP4, MOV, WebM, JPG, PNG, GIF or WebP";
export const UNSUPPORTED_FILE_MESSAGE = `This file isn't a supported video or image, or it is damaged, so it wasn't analysed and doesn't count towards your analyses. Upload an ${SUPPORTED_TYPES_TEXT} file.`;

export const extensionOf = (filename: string): string => {
  const base = filename.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
};

// The kind of creative a file name says it is, or null when Signal does not take that type.
export const uploadKind = (filename: string): { mime: string; format: UploadFormat } | null => TYPES[extensionOf(filename)] ?? null;

// What the bytes say it is, from the file's own header: a renamed document or a damaged file does not pass. Null when the header is
// not one of the supported formats.
export function sniffFormat(head: Uint8Array): UploadFormat | null {
  const at = (i: number, ...bytes: number[]) => bytes.every((b, k) => head[i + k] === b);
  const ascii = (i: number, text: string) => [...text].every((c, k) => head[i + k] === c.charCodeAt(0));
  if (at(0, 0xff, 0xd8, 0xff)) return "static"; // JPEG
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "static"; // PNG
  if (ascii(0, "GIF87a") || ascii(0, "GIF89a")) return "static"; // GIF
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "static"; // WebP
  if (at(0, 0x1a, 0x45, 0xdf, 0xa3)) return "video"; // WebM / Matroska
  // MP4 and QuickTime: a box whose type sits at byte 4 ("ftyp" for most files; older QuickTime may begin with another box).
  if (["ftyp", "moov", "mdat", "free", "wide", "skip", "pnot"].some((box) => ascii(4, box))) return "video";
  return null;
}

// The media types the storage bucket accepts: the creative types above, plus the images used for workspace logos and the frames
// Signal saves from a video.
export const BUCKET_MIME_TYPES = ["video/mp4", "video/quicktime", "video/webm", "image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml"];
