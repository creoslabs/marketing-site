import { LoadingPage, SettingsSkeleton } from "@/components/app/skeletons";

export default function AccountLoading() {
  return (
    <LoadingPage subWidth={420}>
      <SettingsSkeleton sections={4} rows={3} />
    </LoadingPage>
  );
}
