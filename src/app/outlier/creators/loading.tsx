import { LoadingPage, ToolbarSkeleton, RowListSkeleton } from "@/components/app/skeletons";

export default function CreatorsLoading() {
  return (
    <LoadingPage>
      <ToolbarSkeleton />
      <RowListSkeleton rows={8} height={72} />
    </LoadingPage>
  );
}
