import { AppMain } from "@/components/app/ui";
import { Skeleton, StatsRowSkeleton } from "@/components/app/skeletons";

export default function VideoLoading() {
  return (
    <AppMain>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <Skeleton style={{ width: 60, height: 14 }} />
        <Skeleton style={{ width: 40, height: 40, borderRadius: "50%" }} />
        <Skeleton style={{ width: 200, height: 22 }} />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
        <div style={{ flex: "0 1 432px", width: 432, maxWidth: "100%" }}>
          <Skeleton style={{ height: 740, borderRadius: "var(--ws-radius)" }} />
        </div>
        <div style={{ flex: "2 1 520px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
          <Skeleton style={{ height: 250, borderRadius: "var(--ws-radius)" }} />
          <StatsRowSkeleton count={3} />
          <Skeleton style={{ height: 280, borderRadius: "var(--ws-radius)" }} />
        </div>
        <div style={{ flex: "1 1 340px", minWidth: 0 }}>
          <Skeleton style={{ height: 130, borderRadius: "var(--ws-radius)" }} />
        </div>
      </div>
    </AppMain>
  );
}
