import { LoadingPage, Skeleton } from "@/components/app/skeletons";

export default function AnalyzeLoading() {
  return (
    <LoadingPage>
      <Skeleton style={{ width: 360, maxWidth: "100%", height: 38, borderRadius: 999 }} />
      <Skeleton style={{ height: 360, borderRadius: "var(--ws-radius)" }} />
    </LoadingPage>
  );
}
