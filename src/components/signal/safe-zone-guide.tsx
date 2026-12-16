import { guidePolygon, SAFE_ZONE_GUIDES, type GuideId } from "@/app/signal/safe-zone-guides";
import s from "./safe-zone-guide.module.css";

// A safe-zone guide over a 9:16 screen (app/signal/safe-zone-guides.ts): the area the platform's interface covers is shaded and the
// safe area, with its step beside the button column, is dashed. Fills its positioned parent; colours come from tokens in both themes.
export function SafeZoneGuide({ id }: { id: GuideId }) {
  const pts = guidePolygon(SAFE_ZONE_GUIDES[id]).map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`);
  const hole = `M${pts.join(" L")} Z`;
  return (
    <svg className={s.guide} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path className={s.shade} d={`M0,0 L100,0 L100,100 L0,100 Z ${hole}`} fillRule="evenodd" />
      <path className={s.line} d={hole} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
