// Brand-name spelling in what speech recognition heard. Pure, no model call.
//
// A transcriber writes a brand it does not know as the words it sounds like ("High Smiles" for HiSmile). A mention is normalised only
// when it is the same name by sound, letter for letter after a few spelling folds, to a brand the creative itself shows on screen (or
// the workspace's brand profile names). Nothing fuzzy: a near miss is left as heard. A word that differs only in capitals is left as
// heard. The stored transcript is never changed; this applies when it is read.

// Spellings that sound the same, folded to one form.
const FOLDS: [RegExp, string][] = [
  [/high/g, "hi"],
  [/ph/g, "f"],
  [/ck/g, "k"],
  [/z/g, "s"],
  [/(.)\1+/g, "$1"],
];
export function soundKey(text: string): string {
  let k = text.toLowerCase().replace(/['’]s\b/g, "").replace(/[^a-z0-9]/g, "");
  for (const [re, to] of FOLDS) k = k.replace(re, to);
  return k.replace(/s$/, "");
}

// The names a mention may be normalised to: those the creative shows on screen (or a brand profile names), at least five letters.
export function brandEntities(candidates: (string | null | undefined)[], onScreen: string): string[] {
  const flat = onScreen.replace(/[^a-z0-9]/gi, "").toLowerCase();
  const shown = (c: string) => flat.includes(c.replace(/[^a-z0-9]/gi, "").toLowerCase()) || normaliseBrandMentions(onScreen, [c]).changed.length > 0;
  return [...new Set(candidates.map((c) => (c ?? "").trim()).filter((c) => c.replace(/[^a-z0-9]/gi, "").length >= 5 && shown(c)))];
}

// The text with each recognised mention spelled as the brand spells it, and what was changed. Scans word by word, trying the longest
// run (three words) first, so "High Smiles" is one mention wherever it falls.
export function normaliseBrandMentions(text: string, entities: string[]): { text: string; changed: { heard: string; brand: string }[] } {
  const changed: { heard: string; brand: string }[] = [];
  if (!text || entities.length === 0) return { text, changed };
  // A word keeps an apostrophe only as "'s" ("Smile's"). A closing quotation mark after a name ("'hismile'") is not part of it, and a
  // plural possessive's apostrophe ("Smiles'") is read after the word, below.
  const tokens = [...text.matchAll(/[A-Za-z][\w-]*(?:['’]s\b)?/g)].map((m) => ({ word: m[0], start: m.index!, end: m.index! + m[0].length }));
  const edits: { start: number; end: number; to: string }[] = [];
  for (let i = 0; i < tokens.length; ) {
    let hit = 0;
    for (let n = Math.min(3, tokens.length - i); n >= 1 && !hit; n--) {
      const span = tokens.slice(i, i + n);
      // Only words separated by spaces form one mention.
      if (span.some((t, k) => k > 0 && !/^\s+$/.test(text.slice(span[k - 1].end, t.start)))) continue;
      const heard = text.slice(span[0].start, span[n - 1].end);
      for (const brand of entities) {
        if (soundKey(heard) !== soundKey(brand)) continue;
        // "High Smile's" and "High Smiles'" are both the brand's possessive.
        const end = span[n - 1].end;
        const plural = /s$/i.test(heard) && !/s$/i.test(brand) && /^['’](?![A-Za-z])/.test(text.slice(end));
        const possessive = /['’]s$/i.test(heard) && !/['’]s$/i.test(brand) ? heard.slice(-2) : plural ? `${text[end]}s` : "";
        const bare = /['’]s$/i.test(heard) ? heard.slice(0, -2) : heard;
        // Already the brand's spelling, or only its capitals differ: left as heard.
        if (bare.replace(/\s+/g, "").toLowerCase() === brand.replace(/\s+/g, "").toLowerCase()) { hit = n; break; }
        edits.push({ start: span[0].start, end: plural ? end + 1 : end, to: `${brand}${possessive}` });
        changed.push({ heard, brand });
        hit = n;
        break;
      }
    }
    i += hit || 1;
  }
  let out = text;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.to + out.slice(e.end);
  return { text: out, changed };
}
