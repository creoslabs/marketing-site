"use client";

import NextImage from "next/image";
import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ws-toast";
import { SignalLogo } from "@/components/app/signal-logo";
import { AccentTitle } from "@/components/signal/accent-title";
import w from "./welcome.module.css";

// First-time setup, as drawn in the Signal Design File: four steps (Workspace, Platforms, Integrations, First analysis), the form on the
// left and a preview on the right. The workspace name is saved to the organisation; the primary platform is remembered as the default on
// the New analysis page; the setup is marked complete when the person leaves it.

type Step = 0 | 1 | 2 | 3;
type GroupId = "meta" | "tiktok" | "youtube";

const B = "/brand/signal/onboarding";
const STEPS = ["Workspace", "Platforms", "Integrations", "First analysis"];

const PLATFORMS: { id: GroupId; name: string; note: string; mark: string; w: number; h: number }[] = [
  { id: "meta", name: "Meta", note: "Feed, Stories, Reels", mark: `${B}/meta-mark.svg`, w: 21, h: 14.027 },
  { id: "tiktok", name: "TikTok", note: "In-feed, Spark Ads", mark: `${B}/tiktok-mark.svg`, w: 18.538, h: 21 },
  { id: "youtube", name: "YouTube", note: "Feed, Video ads", mark: `${B}/youtube-mark.svg`, w: 21, h: 14.875 },
];

const TOOLS = [
  { id: "slack", name: "Slack", note: "Send reports and findings to a channel.", logo: `${B}/slack.svg`, w: 21, h: 21, provider: "slack" as const },
  { id: "google-drive", name: "Google Drive", note: "Import creatives and save report exports.", logo: `${B}/google-drive.svg`, w: 21, h: 18.763, provider: null },
  { id: "notion", name: "Notion", note: "Send analysis summaries to a campaign page.", logo: `${B}/notion.svg`, w: 20.06, h: 21, provider: "notion" as const },
];

async function send(url: string, method: string, body: unknown): Promise<{ ok: boolean; data: Record<string, unknown> | null }> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { ok: res.ok, data: await res.json().catch(() => null) };
}
const errorOf = (data: Record<string, unknown> | null, fallback: string) => (typeof data?.error === "string" ? data.error : fallback);

function Icon({ src, w: width, h }: { src: string; w: number; h: number }) {
  return <NextImage src={src} alt="" width={width} height={h} unoptimized />;
}

// A single-colour mark drawn in the surrounding tile's text colour, so it takes the theme (dark gold on the cream card) instead of a baked fill.
function Glyph({ src, w: width, h }: { src: string; w: number; h: number }) {
  const m = `url(${src}) center / contain no-repeat`;
  return <span aria-hidden="true" style={{ display: "block", width, height: h, background: "currentColor", mask: m, WebkitMask: m }} />;
}

function Row({ icon, title, body, num }: { icon: React.ReactNode; title: string; body: string; num?: string }) {
  return (
    <div className={w.row}>
      <span className={w.rowTile}>{icon}</span>
      <span className={w.rowText}>
        <span className={w.rowTitle}>{title}</span>
        <span className={w.rowBody}>{body}</span>
      </span>
      {num && <span className={w.rowNum}>{num}</span>}
    </div>
  );
}

function Takeaway({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <div className={w.takeaway}>
      <span className={w.homeTile}>
        <Glyph src={icon} w={18} h={18} />
      </span>
      <span className={w.takeText}>
        <span className={w.rowTitle}>{title}</span>
        <span className={w.rowBody}>{body}</span>
      </span>
    </div>
  );
}

function Preview({ step, workspace }: { step: Step; workspace: string }) {
  if (step === 0) {
    return (
      <>
        <div className={w.previewContent}>
          <div className={w.previewIntro}>
            <p className={w.previewKicker}>YOUR WORKSPACE</p>
            <h2 className={w.previewTitle}>A home for your creative work</h2>
            <p className={w.previewLede}>Keep your assets, feedback, and revisions together from the first upload.</p>
          </div>
          <div className={w.card}>
            <div className={w.homeHead}>
              <span className={w.homeTile}>
                <Glyph src={`${B}/workspace.svg`} w={18} h={18} />
              </span>
              <span className={w.takeText}>
                <span className={w.homeName}>{workspace.trim() || "Your workspace"}</span>
                <span className={w.rowBody}>Workspace preview</span>
              </span>
            </div>
            <Row icon={<Glyph src={`${B}/workspace.svg`} w={18} h={18} />} title="Creative library" body="Find the assets your team has uploaded." />
            <Row icon={<Glyph src={`${B}/reports.svg`} w={18} h={18} />} title="Analysis reports" body="Review creative, technical, and platform findings." />
            <Row icon={<Glyph src={`${B}/revisions.svg`} w={18} h={18} />} title="Revisions" body="Keep updated creative with the original analysis." />
          </div>
        </div>
        <Takeaway icon={`${B}/one-creative.svg`} title="Start with one creative" body="You don’t need to invite your team or connect an app to run an analysis." />
      </>
    );
  }
  if (step === 1) {
    return (
      <>
        <div className={w.previewContent}>
          <div className={w.previewIntro}>
            <p className={w.previewKicker}>PLACEMENT CHECKS</p>
            <h2 className={w.previewTitle}>See what changes by platform</h2>
            <p className={w.previewLede}>The same creative can read differently depending on the crop and on-screen controls.</p>
          </div>
          <div className={w.card} style={{ gap: 12 }}>
            <div className={w.exampleHead}>
              <span className={w.exampleName}>
                <Icon src={`${B}/meta-logo.svg`} w={18} h={12.023} />
                Meta Reels
              </span>
              <span className={w.exampleChip}>Example</span>
            </div>
            <div className={w.exampleBody}>
              <div className={w.phone}>
                <NextImage src={`${B}/placement-preview.png`} alt="" width={122} height={216} unoptimized />
                <span className={w.safe} />
                <span className={w.controls} />
              </div>
              <div className={w.checks}>
                <div>
                  <div className={w.checkTitle}>Safe areas</div>
                  <div className={w.checkBody}>Keep important text clear of controls.</div>
                </div>
                <div>
                  <div className={w.checkTitle}>Cropping</div>
                  <div className={w.checkBody}>Check that the product stays in frame.</div>
                </div>
                <div>
                  <div className={w.checkTitle}>Format</div>
                  <div className={w.checkBody}>Review aspect ratio and export settings.</div>
                </div>
              </div>
            </div>
            <p className={w.caption}>Illustrative preview, not a placement template.</p>
          </div>
        </div>
        <Takeaway icon={`${B}/one-default.svg`} title="One default, not a restriction" body="Choose a different platform whenever you start a new analysis." />
      </>
    );
  }
  if (step === 2) {
    return (
      <>
        <div className={w.previewContent}>
          <div className={w.previewIntro}>
            <p className={w.previewKicker}>OPTIONAL CONNECTIONS</p>
            <h2 className={w.previewTitle}>From creative to action</h2>
            <p className={w.previewLede}>Connect the tools that help you move from an uploaded asset to feedback your team can use.</p>
          </div>
          <div className={w.card}>
            <Row icon={<Icon src={`${B}/google-drive-2.svg`} w={21} h={18.763} />} title="Bring in a creative" body="Import an asset from Google Drive." num="01" />
            <Row icon={<Glyph src={`${B}/review.svg`} w={18} h={18} />} title="Review it in Signal" body="Check creative, technical, and platform findings." num="02" />
            <Row icon={<Icon src={`${B}/slack.svg`} w={21} h={21} />} title="Share the next steps" body="Post findings to Slack or save them in Notion." num="03" />
          </div>
        </div>
        <Takeaway icon={`${B}/control.svg`} title="You’re in control" body="Review each app’s permissions before approving the connection." />
      </>
    );
  }
  return (
    <>
      <div className={w.previewContent}>
        <div className={w.previewIntro}>
          <p className={w.previewKicker}>EXAMPLE ANALYSIS</p>
          <h2 className={w.previewTitle}>Know what to fix first</h2>
          <p className={w.previewLede}>Your report organizes feedback by creative quality, technical checks, and placement fit.</p>
        </div>
        <div className={w.card} style={{ gap: 12 }}>
          <div className={w.scoreRow}>
            <div className={w.thumb}>
              <NextImage src={`${B}/placement-preview.png`} alt="" width={78} height={112} unoptimized />
            </div>
            <div className={w.score}>
              <span className={w.scoreLabel}>OVERALL SCORE</span>
              <span className={w.scoreNum}>84 / 100</span>
              <span className={w.scoreName}>Solace · Spring Serum</span>
            </div>
          </div>
          <div className={w.cats}>
            <div className={w.cat}>
              <b>Creative</b>
              <span>Opening hook and attention</span>
            </div>
            <div className={w.cat}>
              <b>Technical</b>
              <span>Safe areas and crop checks</span>
            </div>
            <div className={w.cat}>
              <b>Platform</b>
              <span>Placement readiness</span>
            </div>
          </div>
        </div>
      </div>
      <Takeaway icon={`${B}/revisions.svg`} title="Keep the original and revision together" body="Once you’ve made edits, upload a revision from the report." />
    </>
  );
}

export function Welcome({ agencyName, email, workspaceId, initialStep = 0 }: { agencyName: string; email: string; workspaceId: string | null; initialStep?: Step }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState<Step>(initialStep);
  const [workspace, setWorkspace] = useState(agencyName);
  const [group, setGroup] = useState<GroupId>("meta");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = PLATFORMS.find((p) => p.id === group) ?? PLATFORMS[0];

  async function saveWorkspace() {
    setError(null);
    if (!workspace.trim()) return setError("Give your workspace a name.");
    setBusy(true);
    const r = await send("/api/signal/team/org", "PATCH", { name: workspace });
    setBusy(false);
    if (!r.ok) return setError(errorOf(r.data, "Couldn’t save the name."));
    setStep(1);
  }

  // The primary platform is the default on the New analysis page (it reads this key).
  function rememberPlatform() {
    try {
      const key = `signal:defaults:${workspaceId ?? "none"}`;
      const saved = JSON.parse(window.localStorage.getItem(key) ?? "null") as Record<string, unknown> | null;
      window.localStorage.setItem(key, JSON.stringify({ ...(saved ?? {}), group }));
    } catch {
      // Remembering the choice is a convenience, never required.
    }
    setStep(2);
  }

  async function finish(destination: string) {
    setError(null);
    setBusy(true);
    const done = await send("/api/signal/onboarding", "POST", { action: "complete" });
    if (!done.ok) {
      setBusy(false);
      return setError(errorOf(done.data, "Couldn’t finish setup."));
    }
    router.push(destination);
    router.refresh();
  }

  return (
    <div className={w.page}>
      <header className={w.header}>
        <SignalLogo />
        <p className={w.setupLabel}>FIRST-TIME SETUP</p>
      </header>

      <div className={w.layout}>
        <div className={w.form}>
          <div className={w.content}>
            <ol className={w.progress} aria-label="Setup progress">
              {STEPS.map((name, i) => (
                <li key={name} className={i < step ? w.done : i === step ? w.now : undefined} aria-current={i === step ? "step" : undefined}>
                  {name}
                </li>
              ))}
            </ol>

            <div className={w.intro}>
              <p className={w.kicker}>STEP 0{step + 1} / 04</p>
              <h1 className={w.title}>
                <AccentTitle>{["Set up your workspace", "Choose your primary platform", "Connect the tools you use", "Run your first analysis"][step]}</AccentTitle>
              </h1>
              <p className={w.lede}>
                {
                  [
                    "Give your Signal workspace a name. It’s where your team will find creatives, reports, and revisions.",
                    "Signal will use this platform by default for placement and safe-area checks. You can change it on any analysis.",
                    "Bring in creatives or send reports to the apps your team already uses. Connecting an app is optional.",
                    "Your workspace is ready. Upload a creative to see what’s working, what needs a fix, and what to check before publishing.",
                  ][step]
                }
              </p>
            </div>

            {step === 0 && (
              <div className={w.fields}>
                <div className={w.field}>
                  <label className={w.fieldLabel} htmlFor="workspace-name">
                    Workspace name
                  </label>
                  <input id="workspace-name" className={w.input} value={workspace} maxLength={60} autoFocus onChange={(e) => setWorkspace(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void saveWorkspace()} />
                  <p className={w.hint}>You can change this in workspace settings.</p>
                </div>
                <div className={w.account}>
                  <Icon src={`${B}/account.svg`} w={16} h={16} />
                  Signed in as {email}
                </div>
              </div>
            )}

            {step === 1 && (
              <div className={w.fields} role="radiogroup" aria-label="Primary platform">
                {PLATFORMS.map((p) => {
                  const on = p.id === group;
                  return (
                    <button key={p.id} type="button" role="radio" aria-checked={on} className={`${w.option} ${on ? w.optionOn : ""}`} onClick={() => setGroup(p.id)}>
                      <span className={w.optionBody}>
                        <span className={w.tile}>
                          <Icon src={p.mark} w={p.w} h={p.h} />
                        </span>
                        <span style={{ minWidth: 0 }}>
                          <span className={w.optionName}>{p.name}</span>
                          <span className={w.optionNote}>{p.note}</span>
                        </span>
                      </span>
                      <span className={on ? w.radioOn : w.radioOff} aria-hidden="true">
                        {on && (
                          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                            <path d="M4.5 8L6.7 10.3L11.5 5.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {step === 2 && (
              <div className={w.fields}>
                {TOOLS.map((t) => (
                  <div key={t.id} className={w.option} style={{ cursor: "default" }}>
                    <span className={w.optionBody}>
                      <span className={w.tile}>
                        <Icon src={t.logo} w={t.w} h={t.h} />
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <span className={w.optionName}>{t.name}</span>
                        <span className={w.optionNote}>{t.note}</span>
                      </span>
                    </span>
                    {t.provider ? (
                      <a className={w.connect} href={`/api/integrations/${t.provider}/connect?product=signal`} aria-label={`Connect ${t.name}`}>
                        Connect
                      </a>
                    ) : (
                      <button type="button" className={w.connect} aria-label={`Connect ${t.name}`} onClick={() => toast(`${t.name} isn’t available yet.`, "info")}>
                        Connect
                      </button>
                    )}
                  </div>
                ))}
                <p className={w.hint}>You can connect these apps later from Integrations.</p>
              </div>
            )}

            {step === 3 && (
              <div className={w.summary}>
                <p className={w.summaryTitle}>YOUR DEFAULTS</p>
                <div className={w.summaryRow}>
                  <span>Workspace</span>
                  <b>{workspace.trim() || "Your workspace"}</b>
                </div>
                <div className={w.summaryRow}>
                  <span>Primary platform</span>
                  <b>{chosen.name}</b>
                </div>
              </div>
            )}
          </div>

          <div className={w.actions}>
            <div className={w.rule} />
            <div className={w.nav}>
              {step === 0 && (
                <Fragment>
                  <span />
                  <button type="button" className={w.next} disabled={busy} onClick={() => void saveWorkspace()}>
                    {busy ? "Saving…" : "Continue"}
                    <Icon src={`${B}/continue-arrow.svg`} w={15} h={15} />
                  </button>
                </Fragment>
              )}
              {step === 1 && (
                <>
                  <button type="button" className={w.back} onClick={() => setStep(0)}>
                    Back
                  </button>
                  <button type="button" className={w.next} onClick={rememberPlatform}>
                    Continue
                    <Icon src={`${B}/continue-arrow.svg`} w={15} h={15} />
                  </button>
                </>
              )}
              {step === 2 && (
                <>
                  <button type="button" className={w.back} onClick={() => setStep(1)}>
                    Back
                  </button>
                  <button type="button" className={w.next} onClick={() => setStep(3)}>
                    Skip for now
                    <Icon src={`${B}/continue-arrow.svg`} w={15} h={15} />
                  </button>
                </>
              )}
              {step === 3 && (
                <>
                  <button type="button" className={w.back} disabled={busy} onClick={() => void finish("/signal/dashboard")}>
                    Go to overview
                  </button>
                  <button type="button" className={w.next} disabled={busy} onClick={() => void finish("/signal/analyze")}>
                    {busy ? "Finishing…" : "Upload first creative"}
                    <Icon src={`${B}/continue-arrow.svg`} w={15} h={15} />
                  </button>
                </>
              )}
            </div>
            {error && (
              <p className={w.error} role="alert">
                {error}
              </p>
            )}
          </div>
        </div>

        <aside className={w.panel} aria-label="Preview">
          <Preview step={step} workspace={workspace} />
        </aside>
      </div>
    </div>
  );
}
