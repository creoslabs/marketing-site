"use client";

import { useEffect, useState } from "react";

// A readiness score is a saved assessment, so it is shown as that, immediately. It used to count up from zero, which meant the
// page briefly displayed numbers that were not the result (a 66 passing through 45). The signature is kept so every score
// component that called it now shows the real value on first paint; no intermediate number is ever rendered.
export function useCountUp(target: number): number {
  return target;
}

// True one frame after mount — used to animate a bar's width in from 0
// without a flash of the unanimated final state on first paint.
export function useRevealed() {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setRevealed(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  return revealed;
}
