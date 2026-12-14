import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain } from "@/components/app/ui";
import { AnalyzeDropzone, type AnalyzeFixture } from "@/app/signal/analyze/analyze-dropzone";
import { AnalyzeHeader } from "@/app/signal/analyze/analyze-header";
import a from "@/app/signal/analyze/analyze.module.css";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "Analyse fixture", robots: { index: false, follow: false } };

// The Analyse page on synthetic data, inside the real shell, with no session or database. Choosing a file does not upload or analyse
// anything here (no storage, no key). Development only: 404 in production.
// `?carousels=on` shows the carousel switch (it is off in the product until the carousel analysis is built).
// `?files=` puts files in the queue so the placement checklist can be seen: vertical (a 9:16 video), landscape (a 16:9 video), stills
// (two square images), carousel (three 4:5 images as one carousel). `?platforms=meta,tiktok,youtube` chooses the platforms.
const FILES: Record<string, AnalyzeFixture["files"]> = {
  vertical: [{ name: "spring-launch-9x16.mp4", format: "video", width: 1080, height: 1920, duration: 24 }],
  landscape: [{ name: "testimonial-16x9.mp4", format: "video", width: 1920, height: 1080, duration: 45 }],
  stills: [
    { name: "offer-square.jpg", format: "static", width: 1080, height: 1080, duration: null },
    { name: "offer-square-b.jpg", format: "static", width: 1080, height: 1080, duration: null },
  ],
  carousel: [1, 2, 3].map((n) => ({ name: `card-0${n}.jpg`, format: "static" as const, width: 1080, height: 1350, duration: null })),
};
const PLATFORMS = ["meta", "tiktok", "youtube"] as const;
export default async function AnalyzeFixture({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { carousels, files, platforms } = await searchParams;
  const chosen = typeof platforms === "string" ? PLATFORMS.filter((x) => platforms.split(",").includes(x)) : [];
  const fixture: AnalyzeFixture | undefined =
    typeof files === "string" && FILES[files] ? { files: FILES[files], carousel: files === "carousel", platforms: chosen.length ? chosen : undefined } : chosen.length ? { files: [], platforms: chosen } : undefined;
  return (
    <SignalFrame>
      <AppMain>
        <div className={a.page} data-appbar="inset">
          <AnalyzeHeader />
          <AnalyzeDropzone workspaceId="fixture-org" remaining={958} defaultClientId="c1" carousels={carousels === "on" || files === "carousel"} fixture={fixture} />
        </div>
      </AppMain>
    </SignalFrame>
  );
}
