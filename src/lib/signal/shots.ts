// Shot-boundary and motion measurement from the file's own frames.
//
// The original detector asked ffmpeg for frames whose `scene` score exceeded 0.3. That score is dominated by
// brightness change, so two clearly different shots of similar brightness scored near zero and were not counted
// (measured: 5 of 32 cuts found on such footage). This module instead reads small colour frames at a fixed rate and
// compares neighbours on three things that change at a cut and mostly do not change when the camera moves or the
// light changes: the layout of the picture, the colour distribution, and how many regions changed at once.
//
// The signal extraction (ffmpeg) is separate from the decision (pure functions below), so the decision can be
// tested and tuned without a video.

import { spawn } from "node:child_process";
import ffmpegPath from "@ffmpeg-installer/ffmpeg";

export const SIGNAL_FPS = 15;
const W = 64;
const H = 36;
const FRAME_BYTES = W * H * 3;
const BLOCKS_X = 8;
const BLOCKS_Y = 6;

// What is compared between one frame and the next.
export type PairSignal = {
  // Time of the later frame.
  t: number;
  // 1 minus the correlation of the two pictures' layout (brightness-normalised): ~0 same picture, ~1 unrelated.
  structure: number;
  // Distance between colour histograms, 0 to 1.
  colour: number;
  // Share of picture regions whose average colour changed noticeably, 0 to 1.
  regions: number;
  // Mean absolute pixel change, 0 to 1 (used to tell a jump from a flicker).
  change: number;
  // The same with each picture's overall brightness removed, so a light turning on or off is not movement.
  motion: number;
  // How many frames later the picture came back to what it was before this pair (1 to 3), or 0 if it did not. A flash
  // of light is a jump that returns; a cut is a jump that stays.
  returnsAfter: number;
};

function gray(buf: Buffer, off: number): Float64Array {
  const g = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) g[i] = 0.299 * buf[off + i * 3] + 0.587 * buf[off + i * 3 + 1] + 0.114 * buf[off + i * 3 + 2];
  return g;
}

function ncc(a: Float64Array, b: Float64Array): number {
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < a.length; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= a.length;
  mb /= b.length;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] - ma;
    const y = b[i] - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  // A flat picture has no layout: two flat pictures have the same (empty) layout.
  if (da < 1e-6 && db < 1e-6) return 1;
  if (da < 1e-6 || db < 1e-6) return 0;
  return num / Math.sqrt(da * db);
}

function histogram(buf: Buffer, off: number): Float64Array {
  const h = new Float64Array(64);
  for (let i = 0; i < W * H; i++) {
    const r = buf[off + i * 3] >> 6;
    const g = buf[off + i * 3 + 1] >> 6;
    const b = buf[off + i * 3 + 2] >> 6;
    h[(r << 4) | (g << 2) | b]++;
  }
  for (let i = 0; i < 64; i++) h[i] /= W * H;
  return h;
}

function blockMeans(buf: Buffer, off: number): Float64Array {
  const bw = W / BLOCKS_X;
  const bh = H / BLOCKS_Y;
  const out = new Float64Array(BLOCKS_X * BLOCKS_Y * 3);
  for (let by = 0; by < BLOCKS_Y; by++)
    for (let bx = 0; bx < BLOCKS_X; bx++)
      for (let c = 0; c < 3; c++) {
        let s = 0;
        for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) s += buf[off + (((by * bh + y) * W + bx * bw + x) * 3 + c)];
        out[(by * BLOCKS_X + bx) * 3 + c] = s / (bw * bh);
      }
  return out;
}

export function pairSignals(frames: Buffer, fps: number = SIGNAL_FPS): PairSignal[] {
  const n = Math.floor(frames.length / FRAME_BYTES);
  const out: PairSignal[] = [];
  let pg = n > 0 ? gray(frames, 0) : null;
  let ph = n > 0 ? histogram(frames, 0) : null;
  let pb = n > 0 ? blockMeans(frames, 0) : null;
  for (let i = 1; i < n; i++) {
    const off = i * FRAME_BYTES;
    const g = gray(frames, off);
    const h = histogram(frames, off);
    const b = blockMeans(frames, off);
    let colour = 0;
    for (let k = 0; k < 64; k++) colour += Math.abs(h[k] - ph![k]);
    let changed = 0;
    for (let k = 0; k < BLOCKS_X * BLOCKS_Y; k++) {
      const d = (Math.abs(b[k * 3] - pb![k * 3]) + Math.abs(b[k * 3 + 1] - pb![k * 3 + 1]) + Math.abs(b[k * 3 + 2] - pb![k * 3 + 2])) / 3;
      if (d > 20) changed++;
    }
    let sum = 0;
    const o0 = (i - 1) * FRAME_BYTES;
    for (let k = 0; k < FRAME_BYTES; k++) sum += Math.abs(frames[off + k] - frames[o0 + k]);
    let ma = 0;
    let mb = 0;
    for (let k = 0; k < g.length; k++) {
      ma += pg![k];
      mb += g[k];
    }
    ma /= g.length;
    mb /= g.length;
    let mot = 0;
    for (let k = 0; k < g.length; k++) mot += Math.abs(pg![k] - ma - (g[k] - mb));
    out.push({ t: i / fps, structure: 1 - Math.max(0, ncc(pg!, g)), colour: colour / 2, regions: changed / (BLOCKS_X * BLOCKS_Y), change: sum / FRAME_BYTES / 255, motion: mot / g.length / 255, returnsAfter: 0 });
    pg = g;
    ph = h;
    pb = b;
  }
  // Pair k compares frames k and k+1. If frame k+1+j matches frame k (the one before the jump), the jump came back.
  // Only pairs that jumped are checked, so this costs almost nothing.
  for (let k = 0; k < out.length; k++) {
    if (out[k].structure < 0.3 && out[k].colour < 0.15) continue;
    for (const j of [1, 2, 3]) {
      if (k + 1 + j < n && sameAs(frames, k, k + 1 + j)) {
        out[k].returnsAfter = j;
        break;
      }
    }
  }
  return out;
}

// Does the picture at frame `later` match the picture at frame `earlier`, in layout and in colour?
function sameAs(frames: Buffer, earlier: number, later: number): boolean {
  const a = earlier * FRAME_BYTES;
  const b = later * FRAME_BYTES;
  const structure = 1 - Math.max(0, ncc(gray(frames, a), gray(frames, b)));
  const ha = histogram(frames, a);
  const hb = histogram(frames, b);
  let colour = 0;
  for (let q = 0; q < 64; q++) colour += Math.abs(ha[q] - hb[q]);
  return structure < 0.2 && colour / 2 < 0.1;
}

// The decision. A hard cut changes the whole picture at once, in layout or in colour. Camera movement changes the
// pixels but keeps the layout (high correlation); a lighting change moves brightness but keeps the layout; a
// local movement changes a few regions. A cut must also stand out from its neighbours so that flicker is not
// counted. Thresholds are set from the synthetic validation set (not from the real footage they are then tested on).
export const CUT_RULE = { structure: 0.55, colour: 0.2, regions: 0.5, prominence: 2.5 };

export type Cut = { t: number; kind: "hard" | "dissolve" };

export function decideCuts(pairs: PairSignal[], rule = CUT_RULE, minShotSeconds = 0.25): Cut[] {
  const cuts: Cut[] = [];
  for (let i = 0; i < pairs.length; i++) {
    const p = pairs[i];
    if (!(p.structure >= rule.structure || p.colour >= rule.colour) || p.regions < rule.regions) continue;
    // A cut is a single jump. A flash or flicker raises the pixel change on several neighbouring pairs too, so a
    // change that is not clearly larger than its neighbours' is not counted. (Measured on pixel change, not on the
    // layout score: a card that is almost flat has an unstable layout score on the pair after the cut.)
    const around = [pairs[i - 2], pairs[i - 1], pairs[i + 1], pairs[i + 2]].filter(Boolean).map((q) => q.change);
    const base = around.length ? Math.max(...around) : 0;
    if (base > 0.02 && p.change < rule.prominence * base) continue;
    // A jump that comes straight back is a flash of light, not a new shot: this pair and the one that returns are skipped.
    if (p.returnsAfter > 0) {
      i += p.returnsAfter;
      continue;
    }
    const last = cuts[cuts.length - 1];
    if (last && p.t - last.t < minShotSeconds) continue;
    cuts.push({ t: p.t - 0.5 / SIGNAL_FPS, kind: "hard" });
  }
  return cuts;
}

// Read the file as small colour frames. Returns null when the file could not be decoded.
export function readFrames(filePath: string, fps: number = SIGNAL_FPS): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const p = spawn(ffmpegPath.path, ["-v", "error", "-i", filePath, "-an", "-vf", `fps=${fps},scale=${W}:${H}:flags=area,format=rgb24`, "-f", "rawvideo", "-"], { stdio: ["ignore", "pipe", "ignore"] });
    const chunks: Buffer[] = [];
    p.stdout.on("data", (c: Buffer) => chunks.push(c));
    p.on("error", () => resolve(null));
    p.on("close", (code) => {
      const buf = Buffer.concat(chunks);
      resolve(code === 0 && buf.length >= FRAME_BYTES * 2 ? buf : null);
    });
  });
}

// ---------------------------------------------------------------------
// What the pipeline uses
// ---------------------------------------------------------------------

// Sustained movement: at least two of any three consecutive picture pairs (0.13 s) moving more than a still
// shot's noise. A fixed camera on a still scene measures exactly 0; real handheld and talking-head footage measures
// well above this (see docs/signal-engine-audit.md for the distributions this was set from).
export const MOTION_RULE = { perPair: 0.002, needed: 2, within: 3 };

export function firstMotion(pairs: PairSignal[], rule = MOTION_RULE): number | null {
  // A jump (a cut, or a flash of light and its return) is a change of picture, not movement within one.
  const jump = new Array<boolean>(pairs.length).fill(false);
  pairs.forEach((p, i) => {
    if (p.structure >= 0.3 || p.colour >= 0.15) {
      jump[i] = true;
      for (let j = 1; j <= p.returnsAfter; j++) jump[i + j] = true;
    }
  });
  const hot = pairs.map((p, i) => p.motion >= rule.perPair && !jump[i]);
  for (let i = 0; i + rule.within <= hot.length; i++) {
    if (hot.slice(i, i + rule.within).filter(Boolean).length >= rule.needed) return pairs[hot.findIndex((h, k) => k >= i && h)].t;
  }
  return null;
}

// Set true only when the cut detector has been validated on representative real footage (see the audit for the bar).
// Until then every cut count is a minimum: it can miss dissolves and subtle changes, so a count can show that edits are
// at least this frequent, never that they are no more frequent.
export const CUT_DETECTOR_VALIDATED = false;

export type ShotAnalysis = {
  // Hard cuts found, in seconds.
  cuts: number[];
  // When sustained movement first appears, in seconds; null when the file has none.
  motionOnsetSeconds: number | null;
};

// One decode serves both the cuts and the movement. Null when the file could not be read.
export async function analyseShots(filePath: string): Promise<ShotAnalysis | null> {
  const frames = await readFrames(filePath);
  if (!frames) return null;
  const pairs = pairSignals(frames);
  return { cuts: decideCuts(pairs).map((c) => c.t), motionOnsetSeconds: firstMotion(pairs) };
}
