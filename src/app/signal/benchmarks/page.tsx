import { redirect } from "next/navigation";

// Hidden for now: the page is kept in benchmarks-view.tsx and nothing links here.
// Anyone who opens the address (an old bookmark, say) goes to the library.
export default function BenchmarksPage() {
  redirect("/signal");
}
