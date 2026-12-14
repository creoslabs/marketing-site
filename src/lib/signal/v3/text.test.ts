import { describe, expect, it } from "vitest";
import { firstSentence } from "./text";

describe("firstSentence", () => {
  it("does not end a sentence inside e.g. or i.e.", () => {
    expect(firstSentence("At 0:00, replace the opening line with a sharper, specific claim (e.g. 'Score any ad in 60 seconds'). Then cut the pause.")).toBe("At 0:00, replace the opening line with a sharper, specific claim (e.g. 'Score any ad in 60 seconds').");
    expect(firstSentence("Show the product sooner, i.e. in the first second. Keep the rest.")).toBe("Show the product sooner, i.e. in the first second.");
  });
  it("drops a bracket the sentence leaves open", () => {
    expect(firstSentence("Use a sharper claim (for example a number. And more) later.")).toBe("Use a sharper claim");
  });
  it("splits ordinary sentences as before, and keeps text with no full stop whole", () => {
    expect(firstSentence("Cut the intro. Add captions.")).toBe("Cut the intro.");
    expect(firstSentence("Add captions throughout")).toBe("Add captions throughout");
    expect(firstSentence("Trim the end; add a call to action.", /(?<=[.;])\s+/)).toBe("Trim the end;");
  });
});
