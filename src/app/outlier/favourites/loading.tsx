import { LoadingPage, ToolbarSkeleton, CardGridSkeleton } from "@/components/app/skeletons";

export default function FavouritesLoading() {
  return (
    <LoadingPage>
      <ToolbarSkeleton />
      <CardGridSkeleton count={6} height={320} />
    </LoadingPage>
  );
}
