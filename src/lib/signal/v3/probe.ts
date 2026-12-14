// File facts for technical compliance (methodology 3.0.0): container, codecs, frame rate, bitrate and size, read by ffprobe.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { stat } from "node:fs/promises";
import ffprobePath from "@ffprobe-installer/ffprobe";
import sharp from "sharp";
import type { FileFacts } from "./evidence";
import { displaySize, type ProbedVideoStream } from "../video-rotation";
import { shownVideoSize } from "../media";

const run = promisify(execFile);

type ProbeStream = { codec_type?: string; codec_name?: string; width?: number; height?: number; pix_fmt?: string; avg_frame_rate?: string; r_frame_rate?: string; duration?: string; bit_rate?: string } & Pick<ProbedVideoStream, "tags" | "side_data_list" | "sample_aspect_ratio">;
type ProbeJson = { streams?: ProbeStream[]; format?: { format_name?: string; duration?: string; bit_rate?: string; size?: string } };

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};
function rate(v: string | undefined): number | null {
  if (!v) return null;
  const [a, b] = v.split("/").map(Number);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
  return Math.round((a / b) * 100) / 100;
}

// Exported for tests: turns ffprobe's JSON into file facts.
export function factsFromProbe(p: ProbeJson, sizeBytes: number | null): FileFacts {
  const v = p.streams?.find((s) => s.codec_type === "video");
  const a = p.streams?.find((s) => s.codec_type === "audio");
  if (!v) throw new Error("No video stream found in uploaded file.");
  const duration = num(p.format?.duration) ?? num(v.duration);
  const size = sizeBytes ?? num(p.format?.size);
  const bitrate = num(p.format?.bit_rate) ?? (size && duration ? (size * 8) / duration : null);
  return {
    // As shown, not as stored: a rotated phone recording keeps its portrait size (../video-rotation.ts).
    ...displaySize(v),
    durationSeconds: duration,
    sizeBytes: size,
    container: p.format?.format_name ?? null,
    videoCodec: v.codec_name ?? null,
    audioCodec: a?.codec_name ?? null,
    pixelFormat: v.pix_fmt ?? null,
    frameRate: rate(v.avg_frame_rate) ?? rate(v.r_frame_rate),
    bitrateKbps: bitrate ? Math.round(bitrate / 1000) : null,
  };
}

export async function probeVideoFile(filePath: string): Promise<FileFacts> {
  const [{ stdout }, s] = await Promise.all([run(ffprobePath.path, ["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", filePath]), stat(filePath).catch(() => null)]);
  const facts = factsFromProbe(JSON.parse(stdout) as ProbeJson, s?.size ?? null);
  // Checked against a decoded frame, which is always the right way up, in case the rotation metadata was in a form not read above.
  return { ...facts, ...(await shownVideoSize(filePath, { width: facts.width, height: facts.height })) };
}

export async function probeImageFile(filePath: string): Promise<FileFacts> {
  const [m, s] = await Promise.all([sharp(filePath).metadata(), stat(filePath).catch(() => null)]);
  if (!m.width || !m.height) throw new Error("Could not read image dimensions.");
  return { width: m.width, height: m.height, durationSeconds: null, sizeBytes: s?.size ?? null, container: m.format ?? null, videoCodec: null, audioCodec: null, pixelFormat: m.space ?? null, frameRate: null, bitrateKbps: null };
}
