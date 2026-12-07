import { LoadingPage, Skeleton } from "@/components/app/skeletons";

export default function CompareLoading() {
  return (
    <LoadingPage>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-start" }}>
        <Skeleton style={{ flex: "1 1 360px", height: 520, borderRadius: "var(--ws-radius)" }} />
        <Skeleton style={{ flex: "1 1 360px", height: 520, borderRadius: "var(--ws-radius)" }} />
      </div>
    </LoadingPage>
  );
}
