import { LoadingPage, Skeleton } from "@/components/app/skeletons";

export default function BillingLoading() {
  return (
    <LoadingPage>
      <Skeleton style={{ height: 180, borderRadius: 22 }} />
      <Skeleton style={{ height: 240, borderRadius: 22 }} />
    </LoadingPage>
  );
}
