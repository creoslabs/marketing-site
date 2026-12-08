// Criterion names as a strategist would say them. The database keeps the
// internal identifiers; the central registry maps them for display, in the app,
// the shared report and the PDF, so one check never carries two names.
import { criterionLabel } from "@/lib/signal/criterion-registry";

export function displayName(name: string): string {
  return criterionLabel(name);
}
