import { isPlatformAdminEmail } from "@/lib/platform-admin";

// Outlier isn't offered to customers yet. It stays available to the platform
// operator, and setting OUTLIER_ENABLED=true switches it back on for everyone.
export function outlierVisible(email: string | null | undefined): boolean {
  return process.env.OUTLIER_ENABLED === "true" || isPlatformAdminEmail(email);
}
