import { SignalLoading } from "@/components/signal/states";

// Skeletons at the final layout's block sizes (Signal Design File v2 loading pattern), shown while the page's data loads.
export default function Loading() {
  return <SignalLoading shape="overview" />;
}
