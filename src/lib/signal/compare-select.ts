// Which creatives the Compare page shows and offers. Client workspaces are silos: the person is working inside one (the sidebar's
// choice), and Compare only ever starts from, offers and shows that client's creative. A creative from another client in the address is
// ignored, so a link, a bookmark or an old tab can never put one client's work beside another's.

export type PickAsset = { id: string; format: import("@/app/signal/data").AssetFormat; clientId: string | null; archivedAt?: string | null };

export type CompareChoice<T extends PickAsset> = {
  // The two creatives to compare (fewer than two means there is nothing to compare yet).
  ids: string[];
  format: PickAsset["format"] | undefined;
  // What the pickers may offer: the same format, inside the client workspace.
  options: T[];
};

// `scopeClientId` undefined means no workspace scope (an account with no workspaces yet): everything is in scope.
export function pickCompare<T extends PickAsset>(library: T[], requested: string[], scopeClientId: string | null | undefined): CompareChoice<T> {
  const inScope = (a: T) => scopeClientId === undefined || a.clientId === scopeClientId;
  const live = library.filter((a) => !a.archivedAt && inScope(a));
  const byId = new Map(live.map((a) => [a.id, a]));

  // With nothing chosen, start from the newest creative that has a same-format partner in this client.
  const hasPartner = (a: T) => live.some((b) => b.id !== a.id && b.format === a.format);
  const asked = requested.map((id) => byId.get(id)).find(Boolean);
  const lead = asked ?? live.find(hasPartner) ?? live[0];
  const format = lead?.format;

  let ids = [...new Set(requested)].filter((id) => byId.get(id)?.format === format).slice(0, 2);
  if (ids.length < 2) {
    const fill = live.filter((a) => a.format === format && !ids.includes(a.id)).slice(0, 2 - ids.length).map((a) => a.id);
    ids = [...fill, ...ids].slice(0, 2);
  }
  return { ids, format, options: live.filter((a) => a.format === format) };
}
