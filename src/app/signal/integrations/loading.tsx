import { LoadingPage, CardGridSkeleton } from "@/components/app/skeletons";

export default function IntegrationsLoading() {
  return (
    <LoadingPage>
      <CardGridSkeleton count={4} height={190} minWidth={320} />
    </LoadingPage>
  );
}
