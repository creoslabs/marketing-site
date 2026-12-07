// A creative can be analysed more than once: against another placement, another
// campaign objective, or after a re-run. Each analysis is its own report and keeps
// its own score, but they describe the same file, so the library shows them together.
//
// Grouping uses the file's content hash and nothing else. Two different creatives
// that merely share a file name are never merged, and an analysis made before the
// hash was recorded stands alone rather than being guessed into a group.

export type Groupable = { asset: { id: string; contentHash?: string | null } };

// Keeps the order given: each group sits where its first (best-placed) analysis was,
// and the rest follow it in the order they came.
export function groupByCreative<T extends Groupable>(rows: T[]): { row: T; others: T[] }[] {
  const out: { row: T; others: T[] }[] = [];
  const byHash = new Map<string, { row: T; others: T[] }>();
  for (const row of rows) {
    const hash = row.asset.contentHash;
    if (!hash) {
      out.push({ row, others: [] });
      continue;
    }
    const group = byHash.get(hash);
    if (group) group.others.push(row);
    else {
      const created = { row, others: [] as T[] };
      byHash.set(hash, created);
      out.push(created);
    }
  }
  return out;
}
