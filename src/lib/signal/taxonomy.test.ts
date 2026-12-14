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
