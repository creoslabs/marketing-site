import { describe, expect, it } from "vitest";
import { readStoredClassification, resolveClassification, sanitiseClassification, TAXONOMY_VERSION } from "./taxonomy";

const answer = {
  visualFormat: { value: "talking_head", confidence: "high", evidence: "One person speaks to camera" },
  messagingAngle: { value: "social_proof", confidence: "medium", evidence: "Customer quote on screen" },
};

describe("readStoredClassification", () => {
  it("reads a classification in the shape it is saved in", () => {
    const saved = sanitiseClassification(answer);
    // What the pipelines and the classify run save, after a round trip through JSON.
    const read = readStoredClassification(JSON.parse(JSON.stringify(saved)));
    expect(read).toEqual(saved);
    const resolved = resolveClassification(read, null);
    expect(resolved.visualFormat?.value).toBe("talking_head");
    expect(resolved.messagingAngle?.value).toBe("social_proof");
  });

  it("still reads the model's raw answer", () => {
    expect(readStoredClassification(answer)?.inferred.messagingAngle?.value).toBe("social_proof");
  });

  it("reads a record with no labels, or a label taken out of the taxonomy, as none", () => {
    expect(readStoredClassification({ taxonomyVersion: TAXONOMY_VERSION, inferred: {} })).toBeNull();
    expect(readStoredClassification({ taxonomyVersion: TAXONOMY_VERSION, inferred: { visualFormat: { value: "retired_value", confidence: "high" } } })).toBeNull();
    expect(readStoredClassification(null)).toBeNull();
    expect(readStoredClassification("talking_head")).toBeNull();
  });
});

describe("classification evidence (founder-led)", () => {
  it("does not call a dentist-led ad founder-led", () => {
    const c = sanitiseClassification({ visualFormat: { value: "founder_led", confidence: "high", evidence: "A dentist explains the whitening kit; partner endorsement" } });
    expect(c?.inferred.visualFormat).toMatchObject({ value: "expert_explainer", confidence: "medium" });
  });
  it("keeps founder-led when the evidence says so", () => {
    const c = sanitiseClassification({ visualFormat: { value: "founder_led", confidence: "high", evidence: "Title card: our founder Sam" } });
    expect(c?.inferred.visualFormat?.value).toBe("founder_led");
  });
  it("falls back to the broader talking head with low confidence when there is no evidence", () => {
    const c = sanitiseClassification({ visualFormat: { value: "founder_led", confidence: "high", evidence: "Person in branded hoodie talks to camera" } });
    expect(c?.inferred.visualFormat).toMatchObject({ value: "talking_head", confidence: "low" });
  });
  it("a person's correction still wins", () => {
    const c = sanitiseClassification({ visualFormat: { value: "founder_led", confidence: "high", evidence: "Person talks to camera" } });
    expect(resolveClassification(c, { visualFormat: "founder_led" }).visualFormat).toMatchObject({ value: "founder_led", source: "user" });
  });
});
