import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain } from "@/components/app/ui";
import { Welcome } from "@/app/signal/welcome/welcome";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "Welcome fixture", robots: { index: false, follow: false } };

// The first-run setup on synthetic data, inside the real shell, with no session or database. Saving a step calls the real endpoints,
// which fail without a backend. Development only: 404 in production.
export default function WelcomeFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <SignalFrame>
      <AppMain>
        <Welcome firstName="Alex" agencyName="" existingClient={null} />
      </AppMain>
    </SignalFrame>
  );
}
