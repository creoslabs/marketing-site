import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allowedByRobots, fetchPublicPage, FetchRefused, normaliseWebsite } from "./brand-fetch";
import { extractProfileDraft, filled, readPage, type BrandFields, type PageRead } from "./brand";
import { documentTexts, extractionsToday, MAX_EXTRACTIONS_PER_DAY, saveDraft, type ProfileRow } from "./brand-server";
import { optionalServerKey } from "@/lib/server-keys";
import { trackedAnthropic, type AiTracking } from "@/lib/posthog-server";

// The whole of "draft a brand profile from a website", with every way it can fail named. A failure is reported as the thing that went
// wrong, never as a general "couldn't read that site", and a draft is saved only when something real was extracted.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

export type BrandFailure = "migration" | "key" | "address" | "robots" | "refused" | "thin" | "provider_auth" | "provider_busy" | "provider" | "empty" | "rate_limit" | "save";

export class BrandError extends Error {
  constructor(public code: BrandFailure, message: string, public status: number) {
    super(message);
  }
}

// Is this a missing table or column (a migration that has not been run) rather than a real failure?
export function isMissingSchema(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return ["42P01", "42703", "PGRST205", "PGRST204", "PGRST200"].includes(String(error.code)) || /does not exist|schema cache|could not find the table/i.test(error.message ?? "");
}

export const MIGRATION_MESSAGE = "Brand profiles need a database update (migration 0033) that hasn't been run here yet. Nothing was read or saved.";

// The brand tables exist and can be read.
export async function brandSchemaReady(admin: Db): Promise<boolean> {
  const { error } = await admin.from("signal_brand_profiles").select("id").limit(1);
  return !isMissingSchema(error) && !error;
}

// What the AI service said, in words a person can act on. The detail goes to the server log, not to the screen.
export function explainProviderError(e: unknown): BrandError {
  const status = typeof e === "object" && e && "status" in e ? Number((e as { status?: unknown }).status) : NaN;
  if (status === 429) return new BrandError("provider_busy", "The AI service is busy right now. The site was read, but no draft was made. Try again in a minute.", 503);
  if (status === 401 || status === 403 || status === 404 || status === 400) return new BrandError("provider_auth", "The AI service rejected the request, which points to a configuration problem on our side. The site was read, but no draft was made. You can fill the profile in by hand meanwhile.", 502);
  return new BrandError("provider", "The AI service didn't answer. The site was read, but no draft was made. Try again shortly, or fill the profile in by hand.", 502);
}

export type RunDeps = {
  fetchPage?: (u: URL) => Promise<{ url: string; body: string }>;
  robots?: (u: URL) => Promise<boolean>;
  extract?: (page: PageRead, documents: string[], tracking?: AiTracking) => Promise<{ fields: BrandFields }>;
  keyPresent?: () => boolean;
};

// A draft needs a real description or at least a couple of facts, or it is not a draft: it is an empty result and is reported as one.
export const MIN_FILLED = 2;

export async function runExtraction(admin: Db, ctx: { orgId: string; userId: string; clientId: string }, websiteInput: string, deps: RunDeps = {}): Promise<{ profile: ProfileRow; filled: number }> {
  const site = normaliseWebsite(websiteInput);
  if (!site) throw new BrandError("address", "Enter the website address, such as example.com. Addresses with a login, a port or an IP number can't be used.", 400);
  if (!(await brandSchemaReady(admin))) throw new BrandError("migration", MIGRATION_MESSAGE, 503);
  if ((await extractionsToday(admin, ctx.clientId)) >= MAX_EXTRACTIONS_PER_DAY) throw new BrandError("rate_limit", `You've drafted ${MAX_EXTRACTIONS_PER_DAY} profiles from websites today for this workspace. Edit the draft by hand, or try again tomorrow.`, 429);
  if (!(deps.keyPresent ?? (() => Boolean(optionalServerKey("ANTHROPIC_API_KEY"))))()) {
    console.error("[brand] ANTHROPIC_API_KEY is not set in the server environment.");
    throw new BrandError("key", "Drafting a profile from a website isn't switched on for this installation (the AI service isn't connected). Nothing was read. Your team can still fill the profile in by hand.", 503);
  }
  let page: PageRead;
  let finalUrl: string;
  try {
    if (!(await (deps.robots ?? allowedByRobots)(site))) throw new BrandError("robots", "That site asks not to be read automatically. Add the profile by hand, or paste or upload the brand guidelines instead.", 422);
    const fetched = await (deps.fetchPage ?? fetchPublicPage)(site);
    finalUrl = fetched.url;
    page = readPage(fetched.body, fetched.url);
  } catch (e) {
    if (e instanceof BrandError) throw e;
    if (e instanceof FetchRefused) throw new BrandError("refused", e.message, 422);
    console.warn("[brand] fetch failed:", e instanceof Error ? e.message : e);
    throw new BrandError("refused", "That site couldn't be reached. Check the address, or add the profile by hand.", 422);
  }
  if (page.text.length < 200) throw new BrandError("thin", "There wasn't enough readable text on that page (it may load its content with scripts). Try the About page, paste the brand guidelines, or add the profile by hand.", 422);

  let fields: BrandFields;
  try {
    ({ fields } = await (deps.extract ?? extractProfileDraft)(page, await documentTexts(admin, ctx.clientId), trackedAnthropic({ distinctId: ctx.userId, orgId: ctx.orgId, sessionId: ctx.clientId }, "signal_brand_profile_draft")));
  } catch (e) {
    console.warn("[brand] extraction failed:", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e instanceof Error ? e.message : e);
    throw e instanceof BrandError ? e : explainProviderError(e);
  }
  // What the page itself declared (colours, logo) does not count as the model understanding the business.
  const understood = filled(fields).filter((k) => k !== "colours" && k !== "logoUrl");
  if (understood.length < MIN_FILLED) throw new BrandError("empty", "Signal read the page but couldn't find enough about the business to draft a profile. Try the About page, or add the profile by hand. Nothing was saved.", 422);

  const draft = await saveDraft(admin, { ...ctx, website: site.origin, fields, inferred: filled(fields), sources: [{ kind: "website", url: finalUrl, retrieved_at: new Date().toISOString() }], appendSources: true });
  if (!draft) throw new BrandError("save", "The draft couldn't be saved. Nothing was kept; try again.", 500);
  return { profile: draft, filled: understood.length };
}
