import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BrandScreen } from "@/app/signal/brand/brand-screen";
import type { EditorDoc, EditorProfile } from "@/app/signal/brand/brand-editor";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "Brand profile fixture", robots: { index: false, follow: false } };

const FIELDS = {
  description: "Solace makes gentle skincare for sensitive skin, sold online and in selected pharmacies.",
  productsServices: ["Spring serum", "Barrier cream", "Cleansing balm"],
  categories: ["Skincare"],
  audiences: ["Adults with sensitive skin", "Pharmacy shoppers"],
  positioning: "Calm, clinical and kind.",
  toneOfVoice: "Warm and plain-spoken.",
  valuePropositions: ["Fragrance-free", "Dermatologist tested"],
  differentiators: [],
  websiteClaims: [],
  requirements: ["Always show the pack shot in the last two seconds"],
  prohibited: ["No before and after imagery"],
  colours: ["#7c68d8", "#f2dd55"],
} as unknown as EditorProfile["fields"];

const base = { website: "solace.example", sources: [{ kind: "website", url: "https://solace.example" }], created_at: "2026-12-04T00:00:00Z" };
// The draft carries a logo found on the website (a local stand-in image), so its Remove control can be seen.
const draft: EditorProfile = { ...base, id: "p2", version: 2, status: "draft", fields: { ...FIELDS, logoUrl: "/brand/signal/dot-grid.png" }, inferred: ["description", "productsServices", "audiences", "colours", "logoUrl"], approved_at: null };
const approved: EditorProfile = { ...base, id: "p1", version: 1, status: "approved", fields: FIELDS, inferred: [], approved_at: "2026-11-20T00:00:00Z", created_at: "2026-11-19T00:00:00Z" };
const docs: EditorDoc[] = [{ id: "d1", filename: "Solace brand guidelines.pdf", chars: 18420, created_at: "2026-11-19T00:00:00Z" }];
// After Clear brand profile: both versions kept as empty rows marked cleared, no documents.
const EMPTY = { description: "", productsServices: [], positioning: "", colours: [], toneOfVoice: "", valuePropositions: [], differentiators: [], audiences: [], categories: [], websiteClaims: [], requirements: [], prohibited: [], logoUrl: "" };
const clearedMark = { kind: "cleared", retrieved_at: "2026-12-16T00:00:00Z" };
const cleared: EditorProfile[] = [
  { ...draft, status: "superseded", website: null, fields: EMPTY, inferred: [], sources: [{ kind: "website" }, clearedMark] },
  { ...approved, status: "superseded", website: null, fields: EMPTY, inferred: [], sources: [{ kind: "website" }, clearedMark] },
];

// The brand profile on made-up data inside the real shell: /qa/brand?state=draft|approved|empty|cleared|none|migrate. No session or database; the
// buttons call the real API and will fail. Development only: 404 in production.
export default async function BrandFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state = "draft" } = await searchParams;
  return (
    <SignalFrame>
      {state === "none" ? (
        <BrandScreen state="no-client" />
      ) : (
        <BrandScreen
          state="ready"
          clientId="c1"
          clientName="Solace Skincare"
          schemaReady={state !== "migrate"}
          migrationMessage="The brand profile tables are not set up on this database yet. Run the latest migration."
          profiles={state === "empty" || state === "migrate" ? [] : state === "cleared" ? cleared : state === "approved" ? [approved] : [draft, approved]}
          documents={state === "empty" || state === "cleared" ? [] : docs}
          canEdit
        />
      )}
    </SignalFrame>
  );
}
