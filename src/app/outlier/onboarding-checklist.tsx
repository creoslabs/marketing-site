import type { Creator, Post } from "./data";
import { AddCreatorButton, PullHandlesButton } from "./creator-actions";
import { Checklist, ChecklistRow, FeatureCard, FeatureText, InversePill } from "@/components/outlier/outlier-ui";

// Shown until all three steps are done, then never again: a first-run aid, not a permanent fixture. Drawn as the cream setup card
// (Signal Design File v2, first-time setup preview 5:585): a capitals title, an inset card of rows, the black pill on the current step.
export function OnboardingChecklist({ creators, hasPost, hasAnalyzed, bestPost }: { creators: Creator[]; hasPost: boolean; hasAnalyzed: boolean; bestPost: Post | null }) {
  const hasCreator = creators.length > 0;
  if (hasCreator && hasPost && hasAnalyzed) return null;

  const allHandles = creators.flatMap((c) => c.handles);
  const steps = [
    { title: "Track a creator", note: "Add someone by handle to start scoring their posts.", done: hasCreator },
    { title: "Pull their posts", note: "Fetch their recent history to compute a real median.", done: hasPost },
    { title: "Analyse your first outlier", note: "Transcribe and break down the structure of your best pull.", done: hasAnalyzed },
  ];
  const current = steps.findIndex((s) => !s.done);

  return (
    <FeatureCard kicker="Get started" title="Three steps to your first outlier" aria-label="Get started">
      <FeatureText>Each post is scored against its creator&rsquo;s own median, so a score means the same for a small account and a large one.</FeatureText>
      <Checklist label="Setup steps">
        {steps.map((step, i) => (
          <ChecklistRow
            key={step.title}
            index={i}
            title={step.title}
            note={step.note}
            done={step.done}
            current={i === current}
            action={
              i === 0 ? (
                <AddCreatorButton variant="ink" size="sm">
                  Add creator
                </AddCreatorButton>
              ) : i === 1 ? (
                <PullHandlesButton handles={allHandles} variant="ink" size="sm">
                  Pull now
                </PullHandlesButton>
              ) : bestPost ? (
                <InversePill href={`/outlier/video/${bestPost.id}`}>Open top post</InversePill>
              ) : undefined
            }
          />
        ))}
      </Checklist>
    </FeatureCard>
  );
}
