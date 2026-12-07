import { LoadingPage, Skeleton } from "@/components/app/skeletons";

export default function TrendsLoading() {
  return (
    <LoadingPage subWidth={520}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
        <div style={{ flex: "2 1 700px", minWidth: 0 }}>
          <Skeleton style={{ height: 420, borderRadius: "var(--ws-radius)" }} />
        </div>
        <div style={{ flex: "1 1 340px", minWidth: 0 }}>
          <Skeleton style={{ height: 300, borderRadius: "var(--ws-radius)" }} />
        </div>
      </div>
    </LoadingPage>
  );
}
