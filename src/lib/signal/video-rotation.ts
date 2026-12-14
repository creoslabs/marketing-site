// The size a video is shown at, not the size it is stored at. Phones usually store a portrait recording as landscape pixels plus a
// rotation flag; players (and ffmpeg, when it extracts frames) apply the flag, so a 1920×3413 clip is stored as 3413×1920 with a
// 90° rotation. Reading the stored size alone made such a video look 16:9 to the report and to the analysis. ffprobe reports the
// flag in one of two places depending on its version: the stream's `rotate` tag, or a display-matrix side data entry's `rotation`.
export type ProbedVideoStream = {
  width?: number | string;
  height?: number | string;
  tags?: { rotate?: string | number };
  side_data_list?: { rotation?: number | string }[];
};

export function rotationOf(stream: ProbedVideoStream): number {
  const fromSideData = stream.side_data_list?.find((d) => d.rotation !== undefined && d.rotation !== null && d.rotation !== "")?.rotation;
  const raw = Number(fromSideData ?? stream.tags?.rotate ?? 0);
  if (!Number.isFinite(raw)) return 0;
  return ((Math.round(raw) % 360) + 360) % 360;
}

export function displaySize(stream: ProbedVideoStream): { width: number; height: number } {
  const width = Number(stream.width) || 0;
  const height = Number(stream.height) || 0;
  const quarterTurn = rotationOf(stream) % 180 === 90;
  return quarterTurn ? { width: height, height: width } : { width, height };
}
