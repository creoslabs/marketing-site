// Which creatives the Compare page shows and offers. Client workspaces are silos: the person is working inside one (the sidebar's
// choice), and Compare only ever starts from, offers and shows that client's creative. A creative from another client in the address is
// ignored, so a link, a bookmark or an old tab can never put one client's work beside another's.

export type PickAsset = {
  id: string;
  format: import("@/app/signal/data").AssetFormat;
  clientId: string | null;
  archivedAt?: string | null;
  // Null when the analysis carries no readiness score (lib/signal/completeness.ts). Absent on rows read without it: treated as scored.
  score?: number | null;
  methodologyVersion?: string | null;
  platforms?: string[];
  objective?: string | null;
};

export type CompareChoice<T extends PickAsset> = {
  // The two creatives to compare (fewer than two means there is nothing to compare yet).
  ids: string[];
  format: PickAsset["format"] | undefined;
  // What the pickers may offer: the same format, inside the client workspace.
  options: T[];
};

const scored = (a: PickAsset) => a.score !== null;
// How alike two analyses are for comparison: the same scoring method first, then the same placements, then the same objective.
function likeness(a: PickAsset, b: PickAsset): number {
  const same = (x?: string[], y?: string[]) => !!x && !!y && x.length === y.length && [...x].sort().join("|") === [...y].sort().join("|");
  return (a.methodologyVersion && a.methodologyVersion === b.methodologyVersion ? 4 : 0) + (same(a.platforms, b.platforms) ? 2 : 0) + (a.objective && a.objective === b.objective ? 1 : 0);
}
// The most alike scored partner for `a`, newest first among equals (the library is newest first), so the choice is always the same.
function partnerOf<T extends PickAsset>(a: T, pool: T[], taken: string[]): T | undefined {
  return pool.filter((b) => b.id !== a.id && !taken.includes(b.id) && b.format === a.format && scored(b)).reduce<T | undefined>((best, b) => (!best || likeness(a, b) > likeness(a, best) ? b : best), undefined);
}

// `scopeClientId` undefined means no workspace scope (an account with no workspaces yet): everything is in scope.
// With nothing chosen, Compare opens on two scored analyses of the same format, as alike as the workspace has (method, placements,
// objective): never on an incomplete analysis when a valid pair exists. A creative named in the address is always honoured.
export function pickCompare<T extends PickAsset>(library: T[], requested: string[], scopeClientId: string | null | undefined): CompareChoice<T> {
  const inScope = (a: T) => scopeClientId === undefined || a.clientId === scopeClientId;
  const live = library.filter((a) => !a.archivedAt && inScope(a));
  const byId = new Map(live.map((a) => [a.id, a]));

  const asked = [...new Set(requested)].map((id) => byId.get(id)).filter((a): a is T => !!a);
  if (asked.length > 0) {
    const format = asked[0].format;
    const ids = asked.filter((a) => a.format === format).slice(0, 2).map((a) => a.id);
    if (ids.length < 2) {
      const partner = partnerOf(asked[0], live, ids);
      if (partner) ids.push(partner.id);
    }
    return { ids, format, options: live.filter((a) => a.format === format) };
  }

  // Nothing asked for: the newest scored analysis that has a scored partner of its format, and its most alike partner.
  let best: { lead: T; partner: T; score: number } | null = null;
  for (const lead of live.filter(scored)) {
    const partner = partnerOf(lead, live, []);
    if (!partner) continue;
    const score = likeness(lead, partner);
    if (!best || score > best.score) best = { lead, partner, score };
    if (score === 7) break;
  }
  if (best) return { ids: [best.lead.id, best.partner.id], format: best.lead.format, options: live.filter((a) => a.format === best!.lead.format) };
  // No valid pair: nothing is compared by default (the page says what to do next).
  const format = live.find(scored)?.format ?? live[0]?.format;
  return { ids: [], format, options: live.filter((a) => a.format === format) };
}
