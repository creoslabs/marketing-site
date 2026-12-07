import { LoadingPage, Skeleton } from "@/components/app/skeletons";

export default function BillingLoading() {
  return (
    <LoadingPage>
      <Skeleton style={{ height: 180, borderRadius: "var(--ws-radius)" }} />
      <Skeleton style={{ height: 240, borderRadius: "var(--ws-radius)" }} />
    </LoadingPage>
  );
}
