import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SignalFrame } from "../signal-frame";
import { DialogsFixture } from "./dialogs-fixture";

export const metadata: Metadata = { title: "Dialogs fixture", robots: { index: false, follow: false } };

// Signal's dialogs, confirms and toasts, opened already: ?view=rename|share|share-live|export|confirm|confirm-danger|toast|long. Development only: 404 in production.
export default async function DialogsFixturePage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { view } = await searchParams;
  return (
    <SignalFrame bare>
      <DialogsFixture view={typeof view === "string" ? view : "rename"} />
    </SignalFrame>
  );
}
