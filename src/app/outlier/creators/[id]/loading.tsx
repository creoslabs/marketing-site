import { AppMain } from "@/components/app/ui";
import { Skeleton, StatsRowSkeleton, CardGridSkeleton } from "@/components/app/skeletons";

export default function CreatorLoading() {
  return (
    <AppMain>
      <Skeleton style={{ width: 90, height: 14 }} />
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 20 }}>
        <Skeleton style={{ width: 72, height: 72, borderRadius: "50%" }} />
        <div style={{ flex: 1, minWidth: 240, display: "flex", flexDirection: "column", gap: 10 }}>
          <Skeleton style={{ width: 320, maxWidth: "100%", height: 48 }} />
          <Skeleton style={{ width: 260, maxWidth: "100%", height: 24, borderRadius: 999 }} />
        </div>
      </div>
      <StatsRowSkeleton count={4} />
      <Skeleton style={{ height: 240, borderRadius: "var(--ws-radius)" }} />
      <CardGridSkeleton count={6} height={300} />
    </AppMain>
  );
}
