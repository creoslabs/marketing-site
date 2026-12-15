// Which methodology a NEW analysis is scored under. Existing analyses always keep the methodology they were made under.
//
// 3.0.0 is switched on deliberately, not by deploying it: it has passed its deterministic tests but not yet the live validation its
// brief requires (independent human ratings, fresh repeat runs, intentional revisions; docs/signal-methodology-3.0.md). Until the owner
// turns it on, new analyses stay on 2.5.0.
//
//   SIGNAL_METHODOLOGY=3.0.0 (or 2.5.0) in the server environment decides outright.
//   Otherwise the platform setting `signal_methodology` (migration 0043's platform_settings) decides: { "version": "3.0.0" } for every
//   workspace, or { "version": "2.5.0", "pilotOrgs": ["<org id>", ...] } to run 3.0.0 only for named workspaces while it is validated.
//   With neither, or if the setting cannot be read, 2.5.0.
import type { SupabaseClient } from "@supabase/supabase-js";
import { V3_SWITCH_VALUES, V3_VERSION } from "./config";

export const METHODOLOGY_SETTING_KEY = "signal_methodology";
export type NewAnalysisMethodology = { version: "2.5.0" | typeof V3_VERSION; source: "environment" | "setting" | "pilot" | "default" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = Pick<SupabaseClient<any>, "from">;

export function methodologyFrom(env: string | undefined, setting: unknown, orgId: string | null): NewAnalysisMethodology {
  const e = env?.trim();
  if (e && V3_SWITCH_VALUES.includes(e)) return { version: V3_VERSION, source: "environment" };
  if (e === "2" || e === "2.5.0") return { version: "2.5.0", source: "environment" };
  const v = (setting ?? {}) as { version?: unknown; pilotOrgs?: unknown };
  if (typeof v.version === "string" && V3_SWITCH_VALUES.includes(v.version)) return { version: V3_VERSION, source: "setting" };
  if (orgId && Array.isArray(v.pilotOrgs) && v.pilotOrgs.includes(orgId)) return { version: V3_VERSION, source: "pilot" };
  return { version: "2.5.0", source: "default" };
}

export async function newAnalysisMethodology(admin: Admin, orgId: string | null): Promise<NewAnalysisMethodology> {
  const env = process.env.SIGNAL_METHODOLOGY;
  if (env?.trim()) return methodologyFrom(env, null, orgId);
  try {
    const { data, error } = await admin.from("platform_settings").select("value").eq("key", METHODOLOGY_SETTING_KEY).maybeSingle();
    if (error) return { version: "2.5.0", source: "default" };
    return methodologyFrom(undefined, data?.value, orgId);
  } catch {
    return { version: "2.5.0", source: "default" };
  }
}
