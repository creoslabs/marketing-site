import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Welcome } from "@/app/signal/welcome/welcome";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "Welcome fixture", robots: { index: false, follow: false } };

// The first-run setup on synthetic data, with no session or database and no shell around it (as in the file). `?step=1` to `?step=4`
// shows each step. Saving a step calls the real endpoints, which fail without a backend. Development only: 404 in production.
export default async function WelcomeFixture({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { step } = await searchParams;
  const n = Number(Array.isArray(step) ? step[0] : step);
  const initialStep = n === 2 || n === 3 || n === 4 ? ((n - 1) as 1 | 2 | 3) : 0;
  return (
    <SignalFrame bare>
      <Welcome agencyName="Northline Studio" email="alex@northline.co" workspaceId="fixture-org" initialStep={initialStep} />
    </SignalFrame>
  );
}
