import { LoadingPage, Skeleton } from "@/components/app/skeletons";
import styles from "@/components/app/app.module.css";

// The overview's real shape: six tiles in three columns, then two cards, so the page doesn't jump when it arrives.
export default function DashboardLoading() {
  return (
    <LoadingPage>
      <div className={styles.dashTiles}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} style={{ height: 112, borderRadius: "var(--ws-radius)" }} />
        ))}
      </div>
      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))" }}>
        <Skeleton style={{ height: 180, borderRadius: "var(--ws-radius)" }} />
        <Skeleton style={{ height: 180, borderRadius: "var(--ws-radius)" }} />
      </div>
    </LoadingPage>
  );
}
