import { describe, expect, it } from "vitest";
import { brandEntities, normaliseBrandMentions, soundKey } from "./brand-names";

describe("brand-name spelling in transcripts", () => {
  it("folds sound-alike spellings to one key", () => {
    expect(soundKey("High Smiles")).toBe(soundKey("HiSmile"));
    expect(soundKey("Hi Smile's")).toBe(soundKey("HiSmile"));
    expect(soundKey("High Smiling")).not.toBe(soundKey("HiSmile"));
  });
  it("normalises a recognised brand only when the creative shows it on screen", () => {
    expect(brandEntities(["HiSmile"], "Shop HISMILE today")).toEqual(["HiSmile"]);
    expect(brandEntities(["HiSmile"], "Shop now")).toEqual([]);
    const { text, changed } = normaliseBrandMentions("I tried the High Smiles kit and High Smiles' shade guide.", ["HiSmile"]);
    expect(text).toBe("I tried the HiSmile kit and HiSmile's shade guide.");
    expect(changed).toHaveLength(2);
  });
  it("keeps possessives, leaves case-only differences and near misses as heard", () => {
    expect(normaliseBrandMentions("High Smile's new strips", ["HiSmile"]).text).toBe("HiSmile's new strips");
    expect(normaliseBrandMentions("hismile is great", ["HiSmile"]).changed).toHaveLength(0);
    expect(normaliseBrandMentions("A high smiling face", ["HiSmile"]).text).toBe("A high smiling face");
    expect(normaliseBrandMentions("anything", []).text).toBe("anything");
  });
});
