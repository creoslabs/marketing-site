import { displayName } from "@/app/signal/labels";

// The organisation-wide view for accounts with several client workspaces: what each
// client has done, where attention is needed, and what recurs across the portfolio.
// Pure, so it can be tested against fixtures, and deliberately limited to counts and
// dates. It never averages readiness across clients: their creative, placements and
// objectives differ, so a portfolio average would say nothing true.

export type PortfolioClient = { id: string; name: string };
export type PortfolioAsset = {
  id: string;
  clientId: string | null;
  createdAt: string;
  // Confirmed technical or strategic failures on the primary placement, as stored with the analysis.
  failedChecks: number;
  isRevision: boolean;
};
export type PortfolioFail = { assetId: string; name: string };

export type ClientSummary = {
  id: string;
  name: string;
  analysed: number;
  last30Days: number;
  lastAnalysedAt: string | null;
  // Analysed creative with at least one failed check.
  needingAttention: number;
  revisionsLast30Days: number;
};

export type PortfolioSummary = {
  clients: ClientSummary[];
  totals: { analysed: number; last7Days: number; last30Days: number; needingAttention: number; revisionsLast30Days: number };
  // Weaknesses that recur across more than one creative, most common first.
  recurring: { name: string; label: string; creatives: number; clients: number }[];
  // Workspaces with no analysis in a while, or none yet.
  quiet: ClientSummary[];
};

const DAY = 24 * 60 * 60 * 1000;
// Nothing analysed for this long, in a workspace that has been used before.
export const QUIET_AFTER_DAYS = 30;
// A weakness only counts as recurring when it shows up on at least this many creatives.
const MIN_RECURRING = 2;

export function summarisePortfolio(args: { clients: PortfolioClient[]; assets: PortfolioAsset[]; fails: PortfolioFail[]; now?: Date }): PortfolioSummary {
  const now = (args.now ?? new Date()).getTime();
  const within = (iso: string, days: number) => now - new Date(iso).getTime() <= days * DAY;

  const clients: ClientSummary[] = args.clients.map((c) => {
    const mine = args.assets.filter((a) => a.clientId === c.id);
    const last = mine.reduce<string | null>((l, a) => (l === null || a.createdAt > l ? a.createdAt : l), null);
    return {
      id: c.id,
      name: c.name,
      analysed: mine.length,
      last30Days: mine.filter((a) => within(a.createdAt, 30)).length,
      lastAnalysedAt: last,
      needingAttention: mine.filter((a) => a.failedChecks > 0).length,
      revisionsLast30Days: mine.filter((a) => a.isRevision && within(a.createdAt, 30)).length,
    };
  });

  // Only creative that belongs to a listed workspace counts, so an archived or
  // unassigned asset never inflates the portfolio's numbers.
  const known = new Set(args.clients.map((c) => c.id));
  const counted = args.assets.filter((a) => a.clientId && known.has(a.clientId));
  const clientOf = new Map(counted.map((a) => [a.id, a.clientId as string]));

  const byName = new Map<string, { creatives: Set<string>; clients: Set<string> }>();
  for (const f of args.fails) {
    const client = clientOf.get(f.assetId);
    if (!client) continue;
    const entry = byName.get(f.name) ?? { creatives: new Set<string>(), clients: new Set<string>() };
    entry.creatives.add(f.assetId);
    entry.clients.add(client);
    byName.set(f.name, entry);
  }
  const recurring = [...byName.entries()]
    .filter(([, v]) => v.creatives.size >= MIN_RECURRING)
    .map(([name, v]) => ({ name, label: displayName(name), creatives: v.creatives.size, clients: v.clients.size }))
    .sort((a, b) => b.creatives - a.creatives || b.clients - a.clients || a.label.localeCompare(b.label))
    .slice(0, 5);

  return {
    clients: clients.sort((a, b) => (b.lastAnalysedAt ?? "").localeCompare(a.lastAnalysedAt ?? "") || a.name.localeCompare(b.name)),
    totals: {
      analysed: counted.length,
      last7Days: counted.filter((a) => within(a.createdAt, 7)).length,
      last30Days: counted.filter((a) => within(a.createdAt, 30)).length,
      needingAttention: counted.filter((a) => a.failedChecks > 0).length,
      revisionsLast30Days: counted.filter((a) => a.isRevision && within(a.createdAt, 30)).length,
    },
    recurring,
    quiet: clients.filter((c) => c.analysed === 0 || (c.lastAnalysedAt !== null && now - new Date(c.lastAnalysedAt).getTime() > QUIET_AFTER_DAYS * DAY)),
  };
}
