import { SignalNotFound } from "@/components/signal/states";

// A creative that was deleted, or an old link, inside Signal's own layout.
export default function NotFound() {
  return <SignalNotFound homeHref="/signal" homeLabel="Back to the library" />;
}
