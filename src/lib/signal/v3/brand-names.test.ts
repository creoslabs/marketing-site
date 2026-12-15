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

describe("brand names inside quotations", () => {
  // Live 809976442137003: "'@hismile' brand tag" lost its closing quote and read "'@Hismile brand tag".
  it("keeps the closing quotation mark after a name", () => {
    expect(normaliseBrandMentions("the '@hismile' brand tag", ["Hismile"]).text).toBe("the '@hismile' brand tag");
    expect(normaliseBrandMentions("a wordmark (e.g. 'High Smile') outside the phone", ["HiSmile"]).text).toBe("a wordmark (e.g. 'HiSmile') outside the phone");
  });
});
