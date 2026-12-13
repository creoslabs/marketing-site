import { getPostsByHookTag } from "./live-data";
import { BatchRepurposeButton } from "./creator-actions";

// The posts behind a hook pattern need their own lookup (everything tagged
// with it, across creators), which the surrounding card doesn't — so the
// button streams in on its own instead of holding the whole page back.
export async function PatternRepurposeButton({ tag }: { tag: string }) {
  const posts = await getPostsByHookTag(tag);
  return <BatchRepurposeButton posts={posts} variant="ghost" />;
}
