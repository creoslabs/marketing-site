import { LoadingPage, Skeleton } from "@/components/app/skeletons";

export default function RepurposeLoading() {
  return (
    <LoadingPage>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
        <div style={{ flex: "2 1 560px", minWidth: 0 }}>
          <Skeleton style={{ height: 520, borderRadius: "var(--ws-radius)" }} />
        </div>
        <div style={{ flex: "1 1 320px", minWidth: 0 }}>
          <Skeleton style={{ height: 240, borderRadius: "var(--ws-radius)" }} />
        </div>
      </div>
    </LoadingPage>
  );
}
