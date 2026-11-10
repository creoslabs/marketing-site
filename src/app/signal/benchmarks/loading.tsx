import { LoadingPage, StatsRowSkeleton, Skeleton } from "@/components/app/skeletons";

export default function BenchmarksLoading() {
  return (
    <LoadingPage>
      <StatsRowSkeleton count={3} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-start" }}>
        <Skeleton style={{ flex: "1 1 460px", height: 420, borderRadius: 22 }} />
        <Skeleton style={{ flex: "1 1 460px", height: 420, borderRadius: 22 }} />
      </div>
    </LoadingPage>
  );
}
