import { LoadingPage, Skeleton } from "@/components/app/skeletons";

export default function OpportunitiesLoading() {
  return (
    <LoadingPage>
      <Skeleton style={{ height: 44, width: 420, maxWidth: "100%", borderRadius: "var(--ws-radius)" }} />
      <Skeleton style={{ height: 360, borderRadius: "var(--ws-radius)" }} />
    </LoadingPage>
  );
}
