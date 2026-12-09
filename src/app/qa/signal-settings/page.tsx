import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain } from "@/components/app/ui";
import { SignalFrame } from "../signal-frame";
import { SettingsDemo } from "./settings-demo";

export const metadata: Metadata = { title: "Settings (design system demo)", robots: { index: false, follow: false } };

// A screen with NO Figma frame (Settings: Team and permissions), composed only from the Signal design system, to show the system can
// carry a new screen. Made-up people. Development only: 404 in production.
export default async function SettingsDemoPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state } = await searchParams;
  return (
    <SignalFrame>
      <AppMain>
        <SettingsDemo empty={state === "empty"} />
      </AppMain>
    </SignalFrame>
  );
}
