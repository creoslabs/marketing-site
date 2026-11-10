import { LoadingPage, StatsRowSkeleton, CardGridSkeleton } from "@/components/app/skeletons";

export default function TagLoading() {
  return (
    <LoadingPage>
      <StatsRowSkeleton count={3} />
      <CardGridSkeleton count={6} height={320} />
    </LoadingPage>
  );
}
