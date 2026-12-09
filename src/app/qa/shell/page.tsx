import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ReportFixtureBody, fixtureVersions } from "../report/page";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "Shell fixture", robots: { index: false, follow: false } };

// The real Signal shell (sidebar, header, workspace switcher) around the report fixture, with made-up workspace and usage data and no
// session. Development only: 404 in production.
export default async function ShellFixture({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { versions } = await searchParams;
  return (
    <SignalFrame>
      <ReportFixtureBody versions={fixtureVersions(versions)} />
    </SignalFrame>
  );
}
