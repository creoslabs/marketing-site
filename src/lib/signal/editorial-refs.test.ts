import { describe, expect, it } from "vitest";
import { tidyRefs } from "./editorial";
import { criterionLabel } from "./criterion-registry";

// Stored evidence text from the live HiSmile reports (2026-12-15).
describe("moment references left in stored text", () => {
  it("reads as plain moments", () => {
    expect(tidyRefs("No call to action appears anywhere in the creative, including the final seconds ( (at 0:57), (at 1:00)).")).toBe("No call to action was found in the sampled frames or transcript, including the final seconds (at 0:57 and 1:00).");
    expect(tidyRefs("The reaction sequence at 0:16-0:24 (- (at 0:23)) closely repeats the opening beats ( (at 0:00)- (at 0:03)), stalling progress.")).toBe("The reaction sequence at 0:16-0:24 (at 0:23) closely repeats the opening beats (0:00 to 0:03), stalling progress.");
    expect(tidyRefs("Key claims are spoken at 0:29-0:40 (, (at 0:35)) but not captioned.")).toBe("Key claims are spoken at 0:29-0:40 (at 0:35) but not captioned.");
    expect(tidyRefs("The disclaimer text at the bottom (e.g. (at 0:00), (at 0:00)) is small.")).toBe("The disclaimer text at the bottom (e.g. at 0:00) is small.");
  });
  it("drops internal segment ids and fixes impossible clock times", () => {
    expect(tidyRefs("The slow build (fruit comparison, 30-minute wait at S5) before any reveal.")).toBe("The slow build (fruit comparison, 30-minute wait) before any reveal.");
    expect(tidyRefs("Full speech (e.g. 'Skye must be trying a fake' S2/S3, and the reaction S8/S9) is reduced.")).toBe("Full speech (e.g. 'Skye must be trying a fake', and the reaction) is reduced.");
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
