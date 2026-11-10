import { LoadingPage, ToolbarSkeleton, CardGridSkeleton } from "@/components/app/skeletons";

export default function FeedLoading() {
  return (
    <LoadingPage>
      <ToolbarSkeleton />
      <CardGridSkeleton count={8} height={340} />
    </LoadingPage>
  );
}
