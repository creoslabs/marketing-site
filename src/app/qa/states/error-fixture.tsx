"use client";

import { SignalRouteError } from "@/components/signal/states";

// The route error with a made-up failure; a client wrapper because the retry handler is a function.
export function ErrorFixture() {
  return <SignalRouteError error={Object.assign(new Error("Fixture failure"), { digest: "3141592653" })} retry={() => {}} homeHref="/qa/library" homeLabel="Back to the library" />;
}
