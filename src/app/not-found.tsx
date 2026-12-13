import type { Metadata } from "next";
import { NotFoundPage } from "@/components/site/NotFoundPage";

// Shown for any address on the public site that doesn't exist (Next sends the 404 status and keeps it out of search results).
export const metadata: Metadata = {
  title: "Page not found — Creos Labs",
  description: "The page you’re looking for doesn’t exist or has moved.",
};

export default function NotFound() {
  return <NotFoundPage />;
}
