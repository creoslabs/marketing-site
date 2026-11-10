import { checkKeys, SPEND_GUARD_PCT } from "@/lib/outlier/key-health";
import { Alert } from "@/components/app/ui";
import { SettingsRow, SettingsSection } from "@/components/app/settings";
import { EditableApiKeyRow } from "./editable-fields";

type Health = Awaited<ReturnType<typeof checkKeys>>;
export type KeyFlags = { anthropic: boolean; apify: boolean; groq: boolean };
// What the recent pull history says about Apify, independent of the live check.
type PausedKind = "limit" | "token" | null;

// The API keys section, drawn from whatever is known. With `health` null it is
// the instant version — the real rows, with no problems flagged yet — and with
// the live results it adds the rejected-key banner, the "Key rejected" tags and
// the Apify usage line. Same markup either way, so streaming the results in
// changes only the details and nothing jumps.
function ApiKeysSectionView({ flags, health, paused }: { flags: KeyFlags; health: Health | null; paused: PausedKind }) {
  const rejected = health
    ? [health.apify.status === "rejected" && "Apify", health.groq.status === "rejected" && "Groq", health.anthropic.status === "rejected" && "Anthropic"].filter(
        (x): x is string => Boolean(x)
      )
    : [];
  const usage = health?.apify.usage ?? null;

  return (
    <>
      {rejected.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <Alert title={`${rejected.join(" and ")} ${rejected.length === 1 ? "key was" : "keys were"} rejected`}>
            {rejected.length === 1 ? "It has expired or is invalid" : "They have expired or are invalid"}, so anything that needs {rejected.length === 1 ? "it" : "them"} — pulls, transcripts, Signal
            analyses — will fail. Replace {rejected.length === 1 ? "it" : "them"} below.
          </Alert>
        </div>
      )}
      <SettingsSection title="API keys" description="Only used by your own account. Lets you run Outlier and Signal before the server has its own keys.">
        <EditableApiKeyRow
          label="Anthropic API key"
          metaKey="signal_anthropic_api_key"
          initialIsSet={flags.anthropic}
          placeholder="sk-ant-…"
          problem={health?.anthropic.status === "rejected" ? "Key rejected" : undefined}
        />
        <EditableApiKeyRow
          label="Apify API token"
          metaKey="outlier_apify_api_key"
          initialIsSet={flags.apify}
          placeholder="apify_api_…"
          problem={
            health?.apify.status === "rejected"
              ? "Token rejected"
              : usage && usage.pct >= 100
                ? "Limit reached"
                : paused === "limit"
                  ? "Limit reached"
                  : paused === "token"
                    ? "Token rejected"
                    : undefined
          }
        />
        {usage && (
          <SettingsRow label="Apify usage this month" muted={usage.pct < SPEND_GUARD_PCT}>
            ${usage.usedUsd.toFixed(2)} of ${usage.limitUsd.toFixed(2)} ({usage.pct}%)
            {usage.pct >= SPEND_GUARD_PCT ? ` — scheduled pulls are paused above ${SPEND_GUARD_PCT}% until it resets` : ` — scheduled pulls pause at ${SPEND_GUARD_PCT}%`}
          </SettingsRow>
        )}
        <EditableApiKeyRow
          label="Groq API key"
          metaKey="outlier_groq_api_key"
          initialIsSet={flags.groq}
          placeholder="gsk_…"
          problem={health?.groq.status === "rejected" ? "Key rejected" : undefined}
        />
      </SettingsSection>
    </>
  );
}

// Shown straight away while the live key checks run.
export function ApiKeysSectionFallback({ flags, paused }: { flags: KeyFlags; paused: PausedKind }) {
  return <ApiKeysSectionView flags={flags} health={null} paused={paused} />;
}

// Asks each saved key's own service whether it still works. Those are free
// calls but can take a few seconds when a service is slow, which is why this
// streams in behind the fallback above instead of holding the page back. Keys
// that aren't saved aren't checked. The keys stay on the server: they're props
// to a server component and never reach the browser.
export async function ApiKeysSection({
  keys,
  flags,
  paused,
}: {
  keys: { apify: string | null; groq: string | null; anthropic: string | null };
  flags: KeyFlags;
  paused: PausedKind;
}) {
  const health = await checkKeys(keys);
  return <ApiKeysSectionView flags={flags} health={health} paused={paused} />;
}
