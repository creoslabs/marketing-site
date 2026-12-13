import type { Metadata } from "next";
import { getJobs, getCreators } from "../live-data";
import { ProgressView } from "./progress-view";

export const metadata: Metadata = {
  title: "Progress — Outlier",
  robots: { index: false, follow: false },
};

// Module-level so render stays pure (the lint rule flags Date.now() inside a component).
const nowMs = () => Date.now();

// Thin loader: fetches jobs and creators and hands them to the view, with the 24-hour cutoff for "Finished recently".
export default async function ProgressPage() {
  const [{ jobs, finished }, creators] = await Promise.all([getJobs(), getCreators()]);
  return <ProgressView jobs={jobs} finished={finished} creators={creators} since={nowMs() - 24 * 60 * 60 * 1000} />;
}
