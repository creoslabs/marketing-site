import { SignalNotFound } from "@/components/signal/states";

// A creator, post or script that was removed, or an old link, inside Outlier's own layout.
export default function NotFound() {
  return <SignalNotFound homeHref="/outlier" homeLabel="Back to Outlier" />;
}
