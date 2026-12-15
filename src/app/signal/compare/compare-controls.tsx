"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/app/ui";
import { SelectInput } from "@/components/signal/signal-ui";

type Option = { id: string; filename: string; score: number | null };

// Pick a different creative for one side (same format only: the options passed in are already filtered). A native select, so it is
// keyboard and screen-reader friendly; a creative already on the other side is disabled.
export function AssetPicker({ current, position, ids, options, className }: { current: string; position: number; ids: string[]; options: Option[]; className?: string }) {
  const router = useRouter();
  const taken = new Set(ids);
  function choose(id: string) {
    const next = [...ids];
    next[position] = id;
    router.push(`/signal/compare?ids=${next.join(",")}`);
  }
  return (
    <SelectInput className={className} value={current} aria-label={`Creative ${position + 1}`} onChange={(e) => choose(e.target.value)}>
      {options.map((o) => (
        <option key={o.id} value={o.id} disabled={taken.has(o.id) && o.id !== current}>
          {o.filename} · {o.score === null ? "incomplete" : Math.round(o.score)}
        </option>
      ))}
    </SelectInput>
  );
}

export function SwapButton({ ids }: { ids: string[] }) {
  const router = useRouter();
  return (
    <Button variant="ghost" onClick={() => router.push(`/signal/compare?ids=${[...ids].reverse().join(",")}`)}>
      Swap
    </Button>
  );
}

// Disabled, with the reason as its accessible description, when there is nothing that can fairly be exported (rows null).
export function ExportCompareButton({ rows, filename, unavailable }: { rows: string[][] | null; filename: string; unavailable: string }) {
  function download() {
    if (!rows) return;
    const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <Button variant="ghost" icon="download" onClick={download} disabled={!rows} title={rows ? undefined : unavailable} aria-label={rows ? undefined : `Export. ${unavailable}`}>
      Export
    </Button>
  );
}
