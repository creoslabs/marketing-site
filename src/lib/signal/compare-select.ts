// Which creatives the Compare page shows and offers. The person is working inside one client workspace (the sidebar's choice), so with
// nothing chosen the page starts from, and only offers, that client's creative. Comparing across clients is something a person does on
// purpose by putting both in the address; the page then shows exactly those two (see the organisation-level note on the page).

export type PickAsset = { id: string; format: "video" | "static"; clientId: string | null; archivedAt?: string | null };

export type CompareChoice<T extends PickAsset> = {
  // The two creatives to compare (fewer than two means there is nothing to compare yet).
  ids: string[];
  format: PickAsset["format"] | undefined;
  // What the pickers may offer: the same format, inside the client workspace, plus anything already on screen.
  options: T[];
};

// `scopeClientId` undefined means no workspace scope (an account with no workspaces yet): everything is in scope.
export function pickCompare<T extends PickAsset>(library: T[], requested: string[], scopeClientId: string | null | undefined): CompareChoice<T> {
  const byId = new Map(library.map((a) => [a.id, a]));
  const live = library.filter((a) => !a.archivedAt);
  const inScope = (a: T) => scopeClientId === undefined || a.clientId === scopeClientId;
  const scoped = live.filter(inScope);

  // With nothing chosen, start from the newest creative in this client that has a same-format partner in it.
  const hasPartner = (a: T) => scoped.some((b) => b.id !== a.id && b.format === a.format);
  const asked = requested.map((id) => byId.get(id)).find(Boolean);
  const lead = asked ?? scoped.find(hasPartner) ?? scoped[0];
  const format = lead?.format;

  let ids = [...new Set(requested)].filter((id) => byId.get(id)?.format === format).slice(0, 2);
  // A default pair is filled only from the lead's own client. Across clients is a choice someone makes in the address.
  const leadClient = lead?.clientId ?? null;
  if (ids.length < 2) {
    const fill = live.filter((a) => a.format === format && !ids.includes(a.id) && a.clientId === leadClient).slice(0, 2 - ids.length).map((a) => a.id);
    ids = [...fill, ...ids].slice(0, 2);
  }
  const options = live.filter((a) => a.format === format && (inScope(a) || ids.includes(a.id)));
  return { ids, format, options };
}
