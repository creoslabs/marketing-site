// The three service keys the app runs on. They live only in the server's
// environment (Vercel project settings, or .env.local while developing) and are
// the same for every user: nobody supplies their own, and nothing in the app
// stores or reads a key belonging to a person.

export type ServerKeyName = "ANTHROPIC_API_KEY" | "GROQ_API_KEY" | "APIFY_API_TOKEN";

// What a person is told when one is missing. It names the feature, never the
// variable or where to set it: that's the operator's business, and goes to the
// server log instead.
const FEATURE: Record<ServerKeyName, string> = {
  ANTHROPIC_API_KEY: "Analysis",
  GROQ_API_KEY: "Transcription",
  APIFY_API_TOKEN: "Fetching posts",
};

export function requireServerKey(name: ServerKeyName): string {
  const value = process.env[name]?.trim();
  if (value) return value;
  console.error(`[keys] ${name} is not set in the server environment. Add it in Vercel → Settings → Environment Variables, then redeploy.`);
  throw new Error(`${FEATURE[name]} isn't available right now. That's on our side, so please try again later.`);
}

// The same lookup for code that treats a missing key as "feature off" rather
// than an error (usage lookups, health checks).
export function optionalServerKey(name: ServerKeyName): string | null {
  return process.env[name]?.trim() || null;
}
