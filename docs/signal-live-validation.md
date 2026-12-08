# Live validation of the v2.2.0 engine: how to run it, and what is still blocked

Status: **blocked by external prerequisites.** The harness is built and its guard rails are tested. It has never been run against the
live model, so there are no live results, and none are claimed.

## What the harness does
`scripts/validate-live.ts` runs the same pipeline the app runs (`runVideoPipeline` / `runStaticPipeline`) on each asset in a manifest, with no
judgement cache so every run calls the model, `--repeats N` times. For every run it records the creative context and audio facts,
which checks applied or were set aside (with reasons), technical results per placement, strategic results, recommendations (type, timestamps,
criteria, actions), test ideas, per-placement readiness, methodology and AI version, duration, tokens and, if prices are supplied, cost.
It then reports score median, spread and range per asset, recommendation-title similarity between repeats, and any expectation a person set that was not met.
Output: `validation-out/report.json` and `report.md`. Exit code 0 = ran and all stated expectations met, 1 = ran and some were not met, 2 = blocked.

```bash
SIGNAL_PRICE_INPUT_PER_MTOK=<usd> SIGNAL_PRICE_OUTPUT_PER_MTOK=<usd> ANTHROPIC_API_KEY=<key> \
  npx tsx scripts/validate-live.ts path/to/manifest.json --repeats 3 --out validation-out
npx tsx scripts/validate-live.ts path/to/manifest.json --dry-run   # checks the manifest and files, makes no model calls
```

## Prerequisites still outstanding
1. `ANTHROPIC_API_KEY`, the same server key the app uses. Not available where this was built.
2. The provider's current prices for the model in use (`SIGNAL_PRICE_INPUT_PER_MTOK`, `SIGNAL_PRICE_OUTPUT_PER_MTOK`). They are deliberately never assumed or hard-coded; without them cost reads "not computed" and token counts are still recorded.
3. Authorised creative files for each category: animated product demonstration, silent, UGC, testimonial, recruitment, service, awareness, static, and a multi-placement set. The original EXTNDR file was not available.
4. A person's expected outcome for each asset (`expect` in the manifest: acceptable archetype and production style, checks that must be set aside, checks that must still be scored, phrases the brief must or must not contain, a score range). `scripts/validate-live.example.json` shows the shape. An asset with no `expect` is recorded but not judged.
5. For stability: at least three repeats of a selected subset.

## What a pass would and would not show
It shows the engine behaves as designed on those assets (right context, right exemptions, no contradictory recommendations, stable scores). It does not
show predictive validity against ROAS, CPA or CTR, and agreement between repeated runs of the same model is not evidence of accuracy: the human-reviewed
expectations are what test that.

## Tested without the model (in `scratchpad`, not part of the repository's suite)
Manifest validation, the blocked paths (no key, no manifest, missing file, unknown platform, example manifest with absent files) and `--dry-run` were run;
each blocked case exits 2 with its reasons. The engine's rules are covered by `ctx-check`, `correct-check`, `place-check` and `outputs-check` using synthetic assessments.
