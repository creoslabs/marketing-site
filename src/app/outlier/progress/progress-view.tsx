import type { Creator, Job } from "../data";
import { groupPullFailures, pullsPaused, type PullFailureGroup } from "../pull-errors";
import { PullHandlesButton } from "../creator-actions";
import { DismissableGroup, DismissButton } from "./dismissable";
import { AppMain, Button, PageHeader } from "@/components/app/ui";
import { Disclosure } from "@/components/app/controls";
import { Icon } from "@/components/app/icons";
import { Callout, Panel, PanelHead } from "@/components/signal/signal-ui";
import { EmptyPanel, Indeterminate, Item, Person, Quiet, Rail, RowItem, Rows, Stack, TopRow } from "@/components/outlier/outlier-ui";
import x from "./progress.module.css";

// Outlier Progress, in the Signal language ("Summary and list", laid out for Outlier's own content). One purpose: see whether pulls are
// working and fix the ones that are not. Failure groups lead the main column when there are any; the pipeline sits above as a stepper;
// the queue follows; the rail holds what is running and what finished in the last day.

export type FinishedPull = { creatorId: string; handle: string; newPostsCount: number; label: string; relativeTime: string; finishedAtIso: string };

const STAGES = ["Pull metadata", "Download", "Transcribe", "Score", "Trend match"];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// `since` is the cutoff (ms) for "Finished recently"; the loader passes 24 hours ago so render stays pure.
export function ProgressView({ jobs, finished, creators, since }: { jobs: Job[]; finished: FinishedPull[]; creators: Creator[]; since: number }) {
  const creatorById = new Map(creators.map((c) => [c.id, c]));
  const running = jobs.filter((job) => job.state === "running");
  const queued = jobs.filter((job) => job.state === "queued");
  const failed = jobs.filter((job) => job.state === "failed");
  const groups = groupPullFailures(jobs);
  const paused = pullsPaused(jobs, finished[0]?.finishedAtIso ?? null);
  const allHandles = creators.flatMap((c) => c.handles);
  const recent = finished.filter((f) => new Date(f.finishedAtIso).getTime() > since);
  const runningStages = new Set(running.map((j) => j.stage.trim().toLowerCase()));

  const action = allHandles.length > 0 ? <PullHandlesButton handles={allHandles} variant="ghost" icon="refresh" /> : undefined;

  if (jobs.length === 0 && finished.length === 0) {
    return (
      <AppMain>
        <PageHeader line1="Progress" sub="Nothing pulled yet." actions={action} />
        <EmptyPanel
          title="Nothing to show yet"
          action={
            <Button variant="ghost" href="/outlier/creators">
              Go to Creators
            </Button>
          }
        >
          Once you pull a creator&rsquo;s posts, pulls and analysis jobs will show up here.
        </EmptyPanel>
      </AppMain>
    );
  }

  return (
    <AppMain>
      <PageHeader line1={paused ? "Pulls" : "Progress"} line2={paused ? "paused" : undefined} sub={`${running.length} running · ${queued.length} queued · ${failed.length} failed`} actions={action} />

      <Panel aria-labelledby="progress-pipeline">
        <PanelHead title={<span id="progress-pipeline">Pipeline</span>} sub="The steps every pull runs through." />
        <ol className={x.steps} aria-label="Pipeline steps">
          {STAGES.map((stage, i) => {
            const isFailed = Boolean(paused) && i === 0;
            const isRunning = !isFailed && runningStages.has(stage.toLowerCase());
            return (
              <li key={stage} className={x.stepItem}>
                {i > 0 && <span className={x.stepLine} aria-hidden="true" />}
                <span className={[x.step, isFailed && x.stepFailed, isRunning && x.stepOn].filter(Boolean).join(" ")}>
                  <span className={x.stepNum} aria-hidden="true">
                    {isFailed ? <Icon name="cross" size={10} /> : i + 1}
                  </span>
                  <span className={x.stepLabel}>{stage}</span>
                  {isFailed && <span className={x.stepState}>Failed</span>}
                  {isRunning && <span className={x.srOnly}> (running now)</span>}
                </span>
              </li>
            );
          })}
        </ol>
      </Panel>

      <TopRow label="Pulls">
        <Stack>
          {groups.map((group) => (
            <FailureGroup key={group.key} group={group} creatorById={creatorById} />
          ))}

          {groups.length === 0 && running.length === 0 && queued.length === 0 && (
            <Panel aria-label="Status">
              <PanelHead title="Status" />
              <Quiet>No failed pulls. Everything that ran finished.</Quiet>
            </Panel>
          )}

          {queued.length > 0 && (
            <Panel aria-labelledby="progress-queue">
              <PanelHead title={<span id="progress-queue">Queue</span>} />
              <Rows label="Queued pulls">
                {queued.map((job, i) => {
                  const creator = creatorById.get(job.creatorId);
                  return (
                    <RowItem key={job.id} side={job.waitReason || "Queued"}>
                      <span className={x.queued}>
                        <span className={x.position}>
                          <span className={x.srOnly}>Position </span>
                          {i + 1}
                        </span>
                        <Person initials={creator?.initials ?? "?"} avatarUrl={creator?.avatarUrl} name={`@${job.handle}`} meta={job.scope} size={26} />
                      </span>
                    </RowItem>
                  );
                })}
              </Rows>
            </Panel>
          )}
        </Stack>

        <Rail>
          <Panel aria-labelledby="progress-running">
            <PanelHead title={<span id="progress-running">Running</span>} />
            {running.length === 0 ? (
              <Quiet>{paused ? "Nothing running while pulls are paused." : "Nothing running right now."}</Quiet>
            ) : (
              <Rows label="Running pulls">
                {running.map((job) => {
                  const creator = creatorById.get(job.creatorId);
                  return (
                    <RowItem key={job.id}>
                      <span className={x.job}>
                        <Person initials={creator?.initials ?? "?"} avatarUrl={creator?.avatarUrl} name={`@${job.handle}`} meta={job.scope} size={26} />
                        <Indeterminate label={`Pulling @${job.handle}`} />
                        <span className={x.caption}>{job.stage}</span>
                      </span>
                    </RowItem>
                  );
                })}
              </Rows>
            )}
          </Panel>

          <Panel aria-labelledby="progress-finished">
            <PanelHead title={<span id="progress-finished">Finished recently</span>} sub="The last 24 hours." />
            {recent.length === 0 ? (
              <Quiet>Nothing finished in the last 24 hours.</Quiet>
            ) : (
              <Rows label="Finished pulls">
                {recent.map((item, i) => {
                  const creator = creatorById.get(item.creatorId);
                  return (
                    <RowItem key={`${item.creatorId}-${i}`} side={item.relativeTime}>
                      <span className={x.done}>
                        <span className={x.doneMark} aria-hidden="true">
                          <Icon name="check" size={12} />
                        </span>
                        <Item name={creator?.displayName ?? `@${item.handle}`} meta={item.label} />
                      </span>
                    </RowItem>
                  );
                })}
              </Rows>
            )}
          </Panel>
        </Rail>
      </TopRow>
    </AppMain>
  );
}

// One cause of failed pulls: a panel led by a "bad" callout (count, title, what is safe), the retry and dismiss actions, the affected
// creators, and the raw error behind a disclosure.
function FailureGroup({ group, creatorById }: { group: PullFailureGroup; creatorById: Map<string, Creator> }) {
  const signature = `${group.key}:${group.jobs.length}`;
  const perCreator = new Map<string, { creatorId: string; handle: string; count: number }>();
  for (const job of group.jobs) {
    const key = job.creatorId || job.handle;
    const entry = perCreator.get(key) ?? { creatorId: job.creatorId, handle: job.handle, count: 0 };
    entry.count += 1;
    perCreator.set(key, entry);
  }
  const isLimit = group.kind === "limit";
  const isToken = group.kind === "token";
  const retry = [...new Map(group.jobs.filter((j) => j.handleId).map((j) => [j.handleId, { id: j.handleId, handle: j.handle }])).values()];
  const title = isLimit ? "The monthly limit for fetching posts was reached." : group.title;
  const safe = isLimit
    ? "Every pull since then has failed at the first step. Your existing posts and scores are safe. Pulls will work again when the limit resets."
    : isToken
      ? "The connection used to fetch posts was rejected. That's on our side, not yours. Your existing posts and scores are safe, and retrying will work once it's fixed."
      : "These pulls failed with the same error. Your existing posts and scores are safe.";

  return (
    <DismissableGroup signature={signature}>
      <Panel aria-label={`${plural(group.jobs.length, "failed pull")}: ${title}`}>
        <div className={x.group}>
          <Callout
            tone="bad"
            title={
              <span className={x.calloutHead}>
                <span className={x.count}>
                  <Icon name="alert" size={12} />
                  {plural(group.jobs.length, "failed pull")}
                </span>
                <span className={x.calloutTitle} role="heading" aria-level={2}>
                  {title}
                </span>
              </span>
            }
          >
            {safe}
          </Callout>

          <div className={x.actions}>
            <PullHandlesButton handles={retry} variant="ghost" icon="refresh">
              {`Retry all ${group.jobs.length}`}
            </PullHandlesButton>
            <DismissButton signature={signature} />
          </div>

          <Rows label="Affected creators">
            {[...perCreator.entries()].map(([key, entry]) => {
              const creator = creatorById.get(entry.creatorId);
              return (
                <RowItem key={key} side={plural(entry.count, "failed pull")}>
                  <Person initials={creator?.initials ?? entry.handle.slice(0, 2).toUpperCase()} avatarUrl={creator?.avatarUrl} name={`@${entry.handle}`} meta={creator?.displayName} href={creator ? `/outlier/creators/${creator.id}` : undefined} />
                </RowItem>
              );
            })}
          </Rows>

          <Disclosure inline className={x.raw} summary={<span className={x.rawLabel}>Show raw error</span>}>
            <pre className={x.pre}>{group.raw}</pre>
          </Disclosure>
        </div>
      </Panel>
    </DismissableGroup>
  );
}
