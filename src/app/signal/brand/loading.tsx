import { LoadingPage, Skeleton } from "@/components/app/skeletons";

export default function BrandLoading() {
  return (
    <LoadingPage>
      <Skeleton style={{ height: 76, borderRadius: "var(--ws-radius)" }} />
      <Skeleton style={{ height: 64, borderRadius: "var(--ws-radius)" }} />
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} style={{ height: 56, borderRadius: "var(--ws-radius)" }} />
      ))}
    </LoadingPage>
  );
}
