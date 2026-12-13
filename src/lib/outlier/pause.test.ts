import { afterEach, describe, expect, it, vi } from "vitest";
import { getOutlierPause, pausedMessage } from "./pause";

// A stand-in for the one query the helper makes: from("platform_settings").select(...).eq(...).maybeSingle().
const admin = (result: { data?: unknown; error?: { code?: string; message?: string } | null }) =>
  ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: result.data ?? null, error: result.error ?? null }) }) }) }) }) as unknown as Parameters<typeof getOutlierPause>[0];

afterEach(() => vi.unstubAllEnvs());

describe("the pause Outlier pulls switch", () => {
  it("is off when it was never set", async () => {
    expect((await getOutlierPause(admin({ data: null }))).paused).toBe(false);
  });

  it("is off when the table does not exist yet (the migration is pending)", async () => {
    expect((await getOutlierPause(admin({ error: { code: "42P01", message: 'relation "platform_settings" does not exist' } }))).paused).toBe(false);
    expect((await getOutlierPause(admin({ error: { code: "PGRST205", message: "Could not find the table in the schema cache" } }))).paused).toBe(false);
  });

  it("is on when the setting says so, with its note and when it was set", async () => {
    const p = await getOutlierPause(admin({ data: { value: { paused: true, note: "  Back Monday.  " }, updated_at: "2026-12-14T01:00:00Z" } }));
    expect(p).toMatchObject({ paused: true, note: "Back Monday.", since: "2026-12-14T01:00:00Z", source: "setting" });
  });

  it("is off when the setting says paused: false, whatever else it holds", async () => {
    expect((await getOutlierPause(admin({ data: { value: { paused: false, note: "x" }, updated_at: "2026-12-14T01:00:00Z" } }))).paused).toBe(false);
  });

  it("holds pulls when the setting cannot be read, since the point is that nothing is spent while it is on", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const p = await getOutlierPause(admin({ error: { code: "08006", message: "connection failure" } }));
    expect(p).toMatchObject({ paused: true, source: "unreadable" });
  });

  it("is forced on by OUTLIER_PULLS_PAUSED, without touching the database", async () => {
    vi.stubEnv("OUTLIER_PULLS_PAUSED", "1");
    const from = vi.fn();
    const p = await getOutlierPause({ from } as unknown as Parameters<typeof getOutlierPause>[0]);
    expect(p).toMatchObject({ paused: true, source: "environment" });
    expect(from).not.toHaveBeenCalled();
  });

  it("tells a person what is paused, what is not, and adds the operator's note", () => {
    expect(pausedMessage({ note: null })).toMatch(/paused.*Everything already in Outlier is unchanged/);
    expect(pausedMessage({ note: "Back Monday." })).toMatch(/Back Monday\.$/);
    expect(pausedMessage({ note: null }, "video")).toMatch(/TikTok.*can't be transcribed yet/);
  });
});
