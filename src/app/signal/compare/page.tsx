import { redirect } from "next/navigation";

// Hidden for now: the page is kept in compare-view.tsx and nothing links here.
// Anyone who opens the address (an old bookmark, say) goes to the library.
export default function ComparePage() {
  redirect("/signal");
}
