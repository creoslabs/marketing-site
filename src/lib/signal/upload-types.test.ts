import { describe, expect, it } from "vitest";
import { UNSUPPORTED_FILE_MESSAGE, extensionOf, sniffFormat, uploadKind } from "./upload-types";
import { errorClassOf, retryDecision } from "./request-guards";

const bytes = (...b: number[]) => Uint8Array.from([...b, ...new Array(16).fill(0)]);
const text = (offset: number, s: string) => {
  const a = new Uint8Array(24);
  [...s].forEach((c, i) => (a[offset + i] = c.charCodeAt(0)));
  return a;
};

describe("which file names are accepted", () => {
  it("takes the supported video and image types, in any case", () => {
    for (const [name, format] of [["clip.mp4", "video"], ["Clip.MOV", "video"], ["a.webm", "video"], ["p.jpg", "static"], ["p.JPEG", "static"], ["p.png", "static"], ["p.gif", "static"], ["p.webp", "static"]] as const) {
      expect(uploadKind(name)?.format, name).toBe(format);
    }
  });
  it("refuses everything else, including double extensions and no extension", () => {
    for (const name of ["doc.pdf", "archive.zip", "page.html", "image.svg", "script.js", "clip.mp4.exe", "noextension", ".mp4", "clip."]) expect(uploadKind(name), name).toBeNull();
  });
  it("reads the extension from the last path segment only", () => {
    expect(extensionOf("../../a.b/c.mp4")).toBe("mp4");
    expect(extensionOf("a\\b\\c.PNG")).toBe("png");
  });
});

describe("what a file's own header says", () => {
  it("recognises each supported format", () => {
    expect(sniffFormat(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("static");
    expect(sniffFormat(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("static");
    expect(sniffFormat(text(0, "GIF89a"))).toBe("static");
    const webp = text(0, "RIFF");
    [..."WEBP"].forEach((c, i) => (webp[8 + i] = c.charCodeAt(0)));
    expect(sniffFormat(webp)).toBe("static");
    expect(sniffFormat(bytes(0x1a, 0x45, 0xdf, 0xa3))).toBe("video");
    expect(sniffFormat(text(4, "ftyp"))).toBe("video");
    expect(sniffFormat(text(4, "moov"))).toBe("video");
  });
  it("refuses a renamed document, a script, an empty or a damaged file", () => {
    expect(sniffFormat(text(0, "%PDF-1.7"))).toBeNull();
    expect(sniffFormat(text(0, "<html><script>"))).toBeNull();
    expect(sniffFormat(text(0, "PK\u0003\u0004"))).toBeNull();
    expect(sniffFormat(new Uint8Array(0))).toBeNull();
    expect(sniffFormat(new Uint8Array(24))).toBeNull();
    expect(sniffFormat(text(0, "RIFF"))).toBeNull(); // RIFF but not WebP (a WAV, say)
  });
});

describe("a rejected file", () => {
  it("is a failure inside the analysis, never retried automatically", () => {
    expect(errorClassOf(UNSUPPORTED_FILE_MESSAGE)).toBe("analysis");
    expect(retryDecision({ attempts: 1, errorClass: errorClassOf(UNSUPPORTED_FILE_MESSAGE), now: new Date() })).toEqual({ retry: false, reason: "permanent" });
  });
});
