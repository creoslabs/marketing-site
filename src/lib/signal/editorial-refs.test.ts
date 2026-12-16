import { describe, expect, it } from "vitest";
import { tidyRefs } from "./editorial";
import { humaniseRefs, resolveSegmentRefs } from "./rec-refine";
import { criterionLabel } from "./criterion-registry";

// Stored evidence text from the live HiSmile reports (2026-12-15).
describe("moment references left in stored text", () => {
  it("reads as plain moments", () => {
    expect(tidyRefs("No call to action appears anywhere in the creative, including the final seconds ( (at 0:57), (at 1:00)).")).toBe("No call to action was found in the sampled frames or transcript, including the final seconds (at 0:57 and 1:00).");
    expect(tidyRefs("The reaction sequence at 0:16-0:24 (- (at 0:23)) closely repeats the opening beats ( (at 0:00)- (at 0:03)), stalling progress.")).toBe("The reaction sequence at 0:16-0:24 (at 0:23) closely repeats the opening beats (0:00 to 0:03), stalling progress.");
    expect(tidyRefs("Key claims are spoken at 0:29-0:40 (, (at 0:35)) but not captioned.")).toBe("Key claims are spoken at 0:29-0:40 (at 0:35) but not captioned.");
    expect(tidyRefs("The disclaimer text at the bottom (e.g. (at 0:00), (at 0:00)) is small.")).toBe("The disclaimer text at the bottom (e.g. at 0:00) is small.");
  });
  it("drops internal segment ids that cannot be resolved, and fixes impossible clock times", () => {
    // With no transcript to resolve them, the final pass (an empty transcript) removes them.
    expect(humaniseRefs("The slow build (fruit comparison, 30-minute wait at S5) before any reveal.", [])).toBe("The slow build (fruit comparison, 30-minute wait) before any reveal.");
    expect(humaniseRefs("Full speech (e.g. 'Skye must be trying a fake' S2/S3, and the reaction S8/S9) is reduced.", [])).toBe("Full speech (e.g. 'Skye must be trying a fake', and the reaction) is reduced.");
    expect(tidyRefs("so the final reveal and closing comment at arrives sooner.")).toBe("so the final reveal and closing comment arrives sooner.");
    expect(tidyRefs("At 0:60, add a brief source reference.")).toBe("At 1:00, add a brief source reference.");
  });
});

describe("check names", () => {
  it("keep their acronyms", () => {
    expect(criterionLabel("cta_and_objective_alignment")).toMatch(/^CTA and objective alignment$/);
  });
});

describe("absence is said as what the evidence covers (audit P0)", () => {
  it("never claims something is nowhere in the creative", () => {
    expect(tidyRefs("No call to action, offer, or purchase link appears anywhere in the creative, including the final seconds.")).toBe("No call to action, offer, or purchase link was found in the sampled frames or transcript, including the final seconds.");
    expect(tidyRefs("The logo never appears.")).toBe("The logo was not found in the sampled frames or transcript.");
  });
});

describe("generation artefacts", () => {
  it("are removed without touching valid text", () => {
    expect(tidyRefs("Keep the **offer** on screen,. Then cut to the `end card`..")).toBe("Keep the offer on screen. Then cut to the end card.");
    expect(tidyRefs("## Move the logo up")).toBe("Move the logo up");
    expect(tidyRefs("Hold the shot at 0:21; then cut.")).toBe("Hold the shot at 0:21; then cut.");
  });
});

describe("sentences around abbreviations (live 6a3961ae: '(e.g.' was all that was left)", () => {
  it("never ends a sentence at e.g. or Dr.", async () => {
    const { repairedText, sentencesOf } = await import("./editorial");
    expect(sentencesOf("Increase the disclaimer (e.g. 'Temporary results, results may vary') so it reads. Then hold it.")).toEqual(["Increase the disclaimer (e.g. 'Temporary results, results may vary') so it reads.", "Then hold it."]);
    expect(sentencesOf("Ask Dr. Smith. Then cut.")).toEqual(["Ask Dr. Smith.", "Then cut."]);
    expect(repairedText("From 0:00 through 1:00, increase the size and contrast of the legal/disclaimer line (e.g. 'Temporary results, results may vary') so it is legible")).toBe("From 0:00 through 1:00, increase the size and contrast of the legal/disclaimer line (e.g. 'Temporary results, results may vary') so it is legible.");
  });
  it("still repairs text cut at an old storage length", async () => {
    const { repairedText } = await import("./editorial");
    const cut = `${"The creator's reactions are genuine and the product is shown early. ".repeat(5)}It leaves little to prompt or support a purchase decision when the offer arrives late in the cut.`.slice(0, 400);
    expect(repairedText(cut)).not.toMatch(/purchase d\.?$/);
    expect(repairedText(cut)).toMatch(/\.$/);
  });
});

describe("more left-over references (live 6a3961ae)", () => {
  it("reads as plain moments", () => {
    expect(tidyRefs("consider opening on the comparison seen later at (at 0:23) to make it distinctive.")).toBe("consider opening on the comparison seen later at 0:23 to make it distinctive.");
    expect(tidyRefs("the explanation carried in (at 0:17)- (at 0:40).")).toBe("the explanation carried in 0:17 to 0:40.");
    expect(tidyRefs("The colour wheel at at 0:17 needs sustained viewing.")).toBe("The colour wheel at 0:17 needs sustained viewing.");
  });
});

describe("left-over references and absence (live 821b9e34, b63e246b)", () => {
  it("are tidied", () => {
    expect(tidyRefs("sparse visual variation, per frames at (at 0:13) (at 0:17) (at 0:20).")).toBe("sparse visual variation, per frames at 0:13, 0:17, 0:20.");
    expect(humaniseRefs("Trim the repeated process narration (e.g., S2 'You gotta dry your teeth' duplicating).", [])).toBe("Trim the repeated process narration (e.g., 'You gotta dry your teeth' duplicating).");
    expect(tidyRefs("No dialogue captions are present anywhere in the video.")).toBe("No dialogue captions were found in the sampled frames or transcript.");
  });
});

describe("text stored cut inside a bracketed example (live 6a3961ae, recommendation 10)", () => {
  it("closes the instruction before the bracket", async () => {
    const { repairedText, isFinished } = await import("./editorial");
    expect(isFinished("increase the size of the disclaimer line (e.g.")).toBe(false);
    expect(repairedText("From 0:00 through 1:00, increase the size and contrast of the legal/disclaimer line (e.g.")).toBe("From 0:00 through 1:00, increase the size and contrast of the legal/disclaimer line.");
    expect(repairedText("Disclaimer text (e.g.")).toBe("Disclaimer text.");
    expect(repairedText("Hold the offer (at 0:41) on screen.")).toBe("Hold the offer (at 0:41) on screen.");
  });
});

describe("transcript segment ids resolve to the moments they point to (audit: S13-S17, S3, S20/S12, S1-S2, S11)", () => {
  // Segment n starts at n*4 - 4 seconds and lasts 3.5 seconds.
  const tx = Array.from({ length: 24 }, (_, i) => ({ start: i * 4, end: i * 4 + 3.5, text: `line ${i + 1}` }));
  it("resolves single ids, ranges and lists with the transcript", () => {
    expect(humaniseRefs("The ingredients segment (S11, 29.4-34.1s) runs long.", tx)).toBe("The ingredients segment (0:40, 29.4-34.1s) runs long.");
    expect(humaniseRefs("Trim the reaction run S13-S17 down to one line.", tx)).toBe("Trim the reaction run 0:48–1:08 down to one line.");
    expect(humaniseRefs("Narration lines repeat (e.g. S20 repeats S12's phrasing).", tx)).toBe("Narration lines repeat (e.g. 1:16 repeats 0:44's phrasing).");
    expect(humaniseRefs("Both lines (S20/S12) say the same thing.", tx)).toBe("Both lines (at 0:44, 1:16) say the same thing.");
    expect(humaniseRefs("The opening exchange S1-S2 sets up the test.", tx)).toBe("The opening exchange 0:00–0:08 sets up the test.");
    expect(humaniseRefs("since the teeth result at S3 already proves it", tx)).toBe("since the teeth result at 0:08 already proves it");
  });
  it("never guesses: an id past the transcript is removed", () => {
    expect(humaniseRefs("The closing line at S40 repeats the hook.", tx)).toBe("The closing line repeats the hook.");
  });
  it("leaves product and model names that look like ids", () => {
    for (const t of ["Shot on a Samsung S24 Ultra in daylight.", "The Galaxy S23 sits on the bench.", "Compared with the S24 Ultra, the case is thinner."]) {
      expect(resolveSegmentRefs(t, tx)).toBe(t);
      expect(humaniseRefs(t, tx)).toBe(t);
    }
  });
  it("waits for the transcript rather than deleting ids early", () => {
    expect(humaniseRefs("The line at S3 is repeated.")).toBe("The line at S3 is repeated.");
  });
  it("is idempotent", () => {
    const once = humaniseRefs("Trim S13-S17 and the line at S3 (S20/S12).", tx);
    let many = once;
    for (let i = 0; i < 5; i++) many = humaniseRefs(many, tx);
    expect(many).toBe(once);
  });
});
