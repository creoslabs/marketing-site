import type { SupabaseClient } from "@supabase/supabase-js";

// The operator's "pause Outlier pulls" switch (Admin > Outlier). While it is on, nothing fetches posts from Apify, the paid scrape: not
// the daily cron, not "Pull now", not the on-demand fetch of a TikTok video for a transcript. Existing posts, scores and analyses
// that need no new fetch carry on as normal.
//
// The switch is a row in platform_settings (migration 0043). OUTLIER_PULLS_PAUSED=1 in the server environment also pauses, as an
// emergency stop that needs no database. A missing table means the switch was never set, so pulls run; any other failure to read it
// pauses, because the point of the switch is that no money is spent while it is on.
export const OUTLIER_PAUSE_KEY = "outlier_pulls_paused";

export type OutlierPause = { paused: boolean; note: string | null; since: string | null; source: "setting" | "environment" | "unreadable" | null };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = Pick<SupabaseClient<any>, "from">;

const MISSING_TABLE = /42P01|PGRST205|does not exist|schema cache/i;

export async function getOutlierPause(admin: Admin): Promise<OutlierPause> {
  if (/^(1|true|yes|on)$/i.test(process.env.OUTLIER_PULLS_PAUSED?.trim() ?? "")) return { paused: true, note: null, since: null, source: "environment" };
  const { data, error } = await admin.from("platform_settings").select("value, updated_at").eq("key", OUTLIER_PAUSE_KEY).maybeSingle();
  if (error) {
    if (MISSING_TABLE.test(`${error.code ?? ""} ${error.message ?? ""}`)) return { paused: false, note: null, since: null, source: null };
    console.error("[outlier] could not read the pause setting; pulls are held until it can be read:", error.message);
    return { paused: true, note: null, since: null, source: "unreadable" };
  }
  const value = (data?.value ?? {}) as { paused?: unknown; note?: unknown };
  if (value.paused !== true) return { paused: false, note: null, since: null, source: null };
  const note = typeof value.note === "string" && value.note.trim() ? value.note.trim().slice(0, 300) : null;
  return { paused: true, note, since: typeof data?.updated_at === "string" ? data.updated_at : null, source: "setting" };
}

// What a person is told when they try to pull while it is on. Plain, and says what still works.
export function pausedMessage(pause: Pick<OutlierPause, "note">, what: "pull" | "video" = "pull"): string {
  const base =
    what === "video"
      ? "Fetching from TikTok is paused for now, so this post can't be transcribed yet. Everything already in Outlier is unchanged."
      : "Fetching new posts is paused for now, so Pull now won't bring in anything new. Everything already in Outlier is unchanged.";
  return pause.note ? `${base} ${pause.note}` : base;
}
