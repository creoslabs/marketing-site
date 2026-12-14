import { describe, expect, it } from "vitest";
import { choicesFor, currentChoice, labelEdits, USE_INFERENCE, type CreativeLabels } from "./label-edits";

const labels: CreativeLabels = {
  resolved: {},
  inferred: { visualFormat: "testimonial", messagingAngle: "product_benefits" },
  overrides: { messagingAngle: "social_proof", toneOfVoice: null },
};

describe("label edits", () => {
  it("starts each list on the team's choice, else Signal's, else Not known", () => {
    expect(currentChoice(labels, "visualFormat")).toBe("testimonial");
    expect(currentChoice(labels, "messagingAngle")).toBe("social_proof");
    expect(currentChoice(labels, "toneOfVoice")).toBe("");
    expect(currentChoice(labels, "ctaType")).toBe("");
  });

  it("offers only the fixed list, with a way back to Signal's inference where the team overrode it", () => {
    const angle = choicesFor(labels, "messagingAngle");
    expect(angle[0]).toEqual({ value: USE_INFERENCE, label: "Signal’s inference (Product benefits)" });
    expect(angle[1]).toEqual({ value: "", label: "Not known" });
    expect(choicesFor(labels, "visualFormat")[0]).toEqual({ value: "", label: "Not known" });
    expect(choicesFor(labels, "toneOfVoice")[0].label).toBe("Signal’s inference (not known)");
    expect(choicesFor(labels, "madeUp")).toEqual([]);
  });

  it("sends one request per changed label and nothing for unchanged ones", () => {
    expect(labelEdits(labels, { visualFormat: "testimonial", messagingAngle: "social_proof" })).toEqual([]);
    expect(labelEdits(labels, { visualFormat: "ugc", ctaType: "shop", messagingAngle: USE_INFERENCE, toneOfVoice: "friendly" })).toEqual([
      { type: "classification", dimension: "visualFormat", value: "ugc", reset: false },
      { type: "classification", dimension: "messagingAngle", value: null, reset: true },
      { type: "classification", dimension: "toneOfVoice", value: "friendly", reset: false },
      { type: "classification", dimension: "ctaType", value: "shop", reset: false },
    ]);
    // Clearing an inferred label records "not known" over it.
    expect(labelEdits(labels, { visualFormat: "" })).toEqual([{ type: "classification", dimension: "visualFormat", value: null, reset: false }]);
  });
});
