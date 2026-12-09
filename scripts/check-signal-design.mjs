#!/usr/bin/env node
// Signal design check: new or changed CSS must not add colour literals.
//
// Looks only at lines ADDED relative to HEAD (plus whole untracked files) in Signal's CSS and TSX style props, so the approved,
// Figma-exact stylesheets already in the repo are not flagged until someone edits those lines. Token definitions
// (src/app/globals.css) are exempt. A deliberate one-off (illustration art, a value copied from the file with no token) can carry
// `sg-literal: <reason>` on the same line.
//
// Usage: npm run check:design            (exit 1 if a literal was added)
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const SCOPE = [/^src\/app\/signal\//, /^src\/components\/signal\//, /^src\/app\/qa\/signal-/, /^src\/components\/app\/app\.module\.css$/];
const EXEMPT = [/^src\/app\/globals\.css$/, /\/report-html/, /\.test\./];
const LITERAL = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;

const sh = (c) => execSync(c, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const inScope = (f) => SCOPE.some((r) => r.test(f)) && !EXEMPT.some((r) => r.test(f)) && /\.(css|tsx|ts)$/.test(f);

const problems = [];
const flag = (file, line, text) => {
  if (/sg-literal:/.test(text)) return;
  if (/^\s*(\/\*|\*|\/\/)/.test(text) && !/:\s*[^;]*#[0-9a-f]{3,8}\b[^;]*;/.test(text)) return; // comment lines
  if (LITERAL.test(text)) problems.push(`${file}:${line}: ${text.trim()}`);
};

// Added lines in tracked files.
const diff = sh("git diff -U0 HEAD -- src");
let file = null;
let n = 0;
for (const l of diff.split("\n")) {
  if (l.startsWith("+++ b/")) file = l.slice(6);
  else if (l.startsWith("@@")) n = parseInt(/\+(\d+)/.exec(l)?.[1] ?? "0", 10) - 1;
  else if (l.startsWith("+") && !l.startsWith("+++")) {
    n++;
    if (file && inScope(file)) flag(file, n, l.slice(1));
  } else if (!l.startsWith("-")) n++;
}
// Whole untracked files.
for (const f of sh("git ls-files -o --exclude-standard -- src").split("\n").filter(Boolean)) {
  if (!inScope(f)) continue;
  readFileSync(f, "utf8").split("\n").forEach((t, i) => flag(f, i + 1, t));
}

if (problems.length) {
  console.error("Signal design check failed: colour literals were added. Use a token (see .claude/skills/signal-design/references/tokens.md),");
  console.error("add one to the .ws.ws-signal block in src/app/globals.css, or mark a deliberate one-off with `sg-literal: <reason>`.\n");
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log("Signal design check passed: no colour literals added.");
