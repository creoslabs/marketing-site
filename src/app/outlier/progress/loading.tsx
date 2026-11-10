import { LoadingPage, RowListSkeleton, Skeleton } from "@/components/app/skeletons";

export default function ProgressLoading() {
  return (
    <LoadingPage>
      <Skeleton style={{ height: 110, borderRadius: 22 }} />
      <RowListSkeleton rows={6} height={64} />
    </LoadingPage>
  );
}
