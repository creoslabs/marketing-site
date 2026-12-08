import { AppMain } from "@/components/app/ui";
import s from "./overview.module.css";

// Shaped like the finished page (header, summary strip, attention, table, two columns) so nothing jumps when it arrives, and showing
// no numbers: a placeholder is never a zero.
const bar = (h: number, w?: string) => <div className={s.skel} style={{ height: h, width: w ?? "100%" }} />;

export default function Loading() {
  return (
    <AppMain>
      <div className={s.page} aria-busy="true" aria-label="Loading the portfolio overview">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: "1 1 320px" }}>
            {bar(12, "120px")}
            {bar(34, "260px")}
            {bar(14, "min(480px, 100%)")}
          </div>
          {bar(36, "300px")}
        </div>
        <div className={s.kpis}>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={s.kpi}>
              {bar(12, "70%")}
              {bar(30, "40%")}
              {bar(11, "85%")}
            </div>
          ))}
        </div>
        <div className={s.panel} style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: "flex", gap: 12, alignItems: "center" }}>
              {bar(28, "28px")}
              {bar(14, "55%")}
            </div>
          ))}
        </div>
        <div className={s.panel} style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
          {bar(36, "min(360px, 100%)")}
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i}>{bar(30)}</div>
          ))}
        </div>
        <div className={s.twoCol}>
          <div className={s.panel} style={{ padding: 16 }}>{bar(220)}</div>
          <div className={s.panel} style={{ padding: 16 }}>{bar(220)}</div>
        </div>
      </div>
    </AppMain>
  );
}
