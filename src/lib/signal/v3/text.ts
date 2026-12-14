// The first sentence of a piece of model-written text, for titles and one-line details. A full stop inside a common abbreviation
// ("e.g.", "i.e.", "etc.", "vs.") does not end the sentence: splitting there cut "replace the line with a sharper claim (e.g. …)" down to
// "…a sharper claim (e.g". If the sentence still ends inside an open bracket, the unfinished bracket is dropped.
const ABBREVIATION = /\b(?:e\.g|i\.e|etc|vs|approx|incl|esp|cf|min|sec|no)\./gi;
const HIDDEN_STOP = "\u0000";

export function firstSentence(text: string, ends: RegExp = /(?<=[.!?;])\s+/): string {
  const masked = text.trim().replace(ABBREVIATION, (m) => m.replace(/\./g, HIDDEN_STOP));
  let first = masked.split(ends)[0].replace(new RegExp(HIDDEN_STOP, "g"), ".");
  const open = first.lastIndexOf("(");
  if (open > 0 && first.indexOf(")", open) === -1) first = first.slice(0, open);
  return first.trim();
}
