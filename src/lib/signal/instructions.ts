// Editing instructions are production directions, so each one must stand alone
// as a complete sentence that starts with an action. Nothing in the pipeline
// may cut an instruction at a comma, a conjunction or a full stop to make more
// of them: that is how "Make the closing offer and CTA frame more dynamic and
// prominent" once became three fragments. An instruction is either accepted
// whole or rejected, never repaired by guessing.

// Verbs a production instruction can begin with. A text that begins with
// anything else (a noun, an adjective, a conjunction) is a fragment.
const VERBS = [
  "add", "adjust", "align", "animate", "apply", "bring", "build", "change", "choose", "clarify", "combine", "consider", "crop", "cut",
  "delay", "display", "ensure", "end", "enlarge", "extend", "feature", "fix", "frame", "give", "highlight", "hold", "include", "increase",
  "insert", "introduce", "keep", "layer", "lead", "lengthen", "limit", "make", "match", "mention", "move", "open", "overlay", "place",
  "play", "position", "preserve", "prioritise", "prioritize", "put", "raise", "re-export", "reduce", "remove", "reorder", "replace",
  "reposition", "resize", "restructure", "retain", "reveal", "rewrite", "run", "separate", "set", "shorten", "show", "simplify", "slow",
  "speed", "split", "start", "state", "strengthen", "swap", "switch", "test", "tighten", "trim", "use", "write",
  "capture", "film", "shoot", "record", "foreground", "emphasise", "emphasize", "enhance", "improve", "boost", "reframe", "refine", "rework",
  "refresh", "relocate", "brighten", "darken", "fade", "zoom", "pan", "crossfade", "dissolve", "label", "name", "call", "ask", "tell", "explain",
  "demonstrate", "lock", "fit", "stage", "pair", "anchor", "front-load", "pull", "push", "land", "sync", "cap", "centre", "center", "lift", "shift",
  "upgrade", "vary", "space", "stack", "stretch", "expand", "clean", "clear", "blur", "mute", "lower", "dial", "loop", "repeat", "convey",
  "communicate", "spell", "list", "quantify", "cite", "substitute", "pace", "order", "sequence", "ensure", "verify", "confirm", "check",
  "maintain", "sustain", "support", "protect", "avoid", "prevent", "allow", "let", "offer", "provide", "reserve", "reinforce", "reflect",
  "give", "get", "tie", "link", "connect", "close", "finish", "lead", "land", "emphasise", "showcase", "demonstrate", "pace",
  "if", "where", "when",
];
const VERB_SET = new Set(VERBS);
// Re-verbs (rebuild, redesign, recut, rearrange, refocus) are actions too, without listing each.
const isVerb = (w: string) => VERB_SET.has(w) || /^re-?[a-z]{3,}$/.test(w);
// Words that cannot begin an instruction: they continue a sentence that was cut.
const CONTINUATIONS = new Set(["and", "or", "but", "so", "then", "instead", "than", "which", "that", "because", "while", "with", "of", "as", "prominent", "more", "less"]);

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean);

export type InstructionCheck = { ok: true } | { ok: false; reason: string };

// Whether the text is a whole, self-contained instruction.
export function checkInstruction(text: string): InstructionCheck {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  const w = words(t);
  if (w.length < 3) return { ok: false, reason: "too short to be an instruction" };
  const first = w[0].toLowerCase().replace(/[^a-z-]/g, "");
  if (CONTINUATIONS.has(first)) return { ok: false, reason: "starts mid-sentence" };
  if (!isVerb(first)) return { ok: false, reason: "does not start with an action" };
  // "Make the closing offer." names an object but not the change to it.
  if (/^(make|keep|set|put|give|get)\b/i.test(t) && w.length < 6) return { ok: false, reason: "names something but not what to do with it" };
  if (/^[a-z]/.test(t) && !/^(re-export)/i.test(t)) return { ok: false, reason: "starts in lower case, as though cut from a longer sentence" };
  if (/[,;:&–—-]$/.test(t) || /\b(and|or|but|the|a|an|to|of|with|for|than|into|in)$/i.test(t)) return { ok: false, reason: "ends mid-sentence" };
  if ((t.match(/\(/g) ?? []).length !== (t.match(/\)/g) ?? []).length) return { ok: false, reason: "has an unclosed bracket" };
  return { ok: true };
}

export const isCompleteInstruction = (text: string): boolean => checkInstruction(text).ok;

// Splits one instruction into several only when each part is itself complete:
// it begins with its own action verb and has a real object. "Add captions and
// move the logo into the first 3 seconds" is two instructions; "Make the
// closing offer and CTA frame more dynamic" is one, because "CTA frame more
// dynamic" has no verb of its own. When in doubt the text is returned whole.
export function splitInstruction(text: string): string[] {
  const whole = text.replace(/\s+/g, " ").trim().replace(/[.]+$/, "");
  const cuts = whole.split(/\s*(?:;|,\s+and\s+|,\s+then\s+|\s+and then\s+|\s+and\s+(?=[a-z-]+\s))\s*/i);
  if (cuts.length < 2) return [whole];
  const parts = cuts.map((p) => p.trim()).filter(Boolean);
  // Each part must start with a verb of its own; the first part already does.
  const standalone = parts.every((p, i) => {
    const w = words(p);
    const first = w[0]?.toLowerCase().replace(/[^a-z-]/g, "") ?? "";
    return w.length >= 3 && isVerb(first) && !CONTINUATIONS.has(first) && (i === 0 || !/^(to|for|if|where|when)$/.test(first));
  });
  if (!standalone) return [whole];
  return parts.map((p) => `${p.charAt(0).toUpperCase()}${p.slice(1)}`);
}
