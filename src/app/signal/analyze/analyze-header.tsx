import { AccentTitle } from "@/components/signal/accent-title";
import a from "./analyze.module.css";

// The heading block from the file's New analysis frame.
export function AnalyzeHeader() {
  return (
    <header className={a.head}>
      <p className={a.kicker}>NEW ANALYSIS</p>
      <h1 className={a.title}>
        <AccentTitle>Score your next creative</AccentTitle>
      </h1>
      <p className={a.sub}>Upload an ad and get platform-specific technical, creative, and best-practice feedback.</p>
    </header>
  );
}
