// The size a video is shown at, not the size it is stored at. Phones usually store a portrait recording as landscape pixels plus a
// rotation flag; players (and ffmpeg, when it extracts frames) apply the flag, so a 1920×3413 clip is stored as 3413×1920 with a
// 90° rotation. Reading the stored size alone made such a video look 16:9 to the report and to the analysis. ffprobe reports the
// flag in one of two places depending on its version: the stream's `rotate` tag, or a display-matrix side data entry's `rotation`.
//
// Pixels need not be square either. A file can store 1920×1080 pixels that are each meant to be shown taller than wide (a sample aspect
// ratio below 1), so it plays as 9:16; browsers report such a file as 1920×3413. Reading the stored pixels alone made it 16:9 here.
// The shown size grows the side the pixel shape stretches (as browsers do), so no resolution is lost from the stored side.
export type ProbedVideoStream = {
  width?: number | string;
  height?: number | string;
  sample_aspect_ratio?: string;
  tags?: { rotate?: string | number };
  side_data_list?: { rotation?: number | string }[];
};

export function rotationOf(stream: ProbedVideoStream): number {
  const fromSideData = stream.side_data_list?.find((d) => d.rotation !== undefined && d.rotation !== null && d.rotation !== "")?.rotation;
  const raw = Number(fromSideData ?? stream.tags?.rotate ?? 0);
  if (!Number.isFinite(raw)) return 0;
  return ((Math.round(raw) % 360) + 360) % 360;
}

// The pixel shape as a number (width over height of one pixel), or 1 when ffprobe gives none or a meaningless one ("0:1", "N/A").
export function pixelAspectOf(stream: ProbedVideoStream): number {
  const [a, b] = String(stream.sample_aspect_ratio ?? "").split(":").map(Number);
  return Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0 ? a / b : 1;
}

export function displaySize(stream: ProbedVideoStream): { width: number; height: number } {
  const stored = { width: Number(stream.width) || 0, height: Number(stream.height) || 0 };
  const sar = pixelAspectOf(stream);
  const width = sar > 1 ? Math.round(stored.width * sar) : stored.width;
  const height = sar < 1 ? Math.round(stored.height / sar) : stored.height;
  const quarterTurn = rotationOf(stream) % 180 === 90;
  return quarterTurn ? { width: height, height: width } : { width, height };
}

// A second check that needs no metadata at all: a frame ffmpeg decodes from the file comes out the way the video is shown (it applies
// the rotation itself). If that frame is portrait and the measured size is landscape, or the other way round, the frame is right and the
// measured size is swapped. A square on either side, or no frame, leaves the size as measured.
export function matchFrameOrientation(size: { width: number; height: number }, frame: { width: number; height: number } | null): { width: number; height: number } {
  if (!frame || !size.width || !size.height || frame.width === frame.height || size.width === size.height) return size;
  const framePortrait = frame.height > frame.width;
  const sizePortrait = size.height > size.width;
  return framePortrait === sizePortrait ? size : { width: size.height, height: size.width };
}
