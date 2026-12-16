// Dataset B (SIG-030): independent editorial challenge cases for recommendation headings. Written for this check, in wording, products
// and industries unrelated to the production reports the heading code was developed against, exercising the same linguistic problems:
// before/after comparisons, product names that contain verbs, ingredient pairs, compound nouns, several actions in one instruction,
// keep-versus-change, negatives, brackets, quotations with apostrophes, slashes, time ranges, percentages, several visual elements,
// long technical wording, "and"/"or"/"through"/"with"/"to", and verbs that need a complement.
//
// Each case names the words the heading must contain (its object, in the instruction's own words) and, where it matters, the verb it
// must start with. The expected heading itself is not fixed: any complete heading that does the instruction's action on that object
// passes. `keep` cases are good headings that must survive unchanged when offered as the existing heading.

export type ChallengeCase = { instruction: string; must: string[]; verb?: string; not?: string[]; keep?: string };

export const CHALLENGE_CASES: ChallengeCase[] = [
  // Before/after and comparisons
  { instruction: "Show the customer's before/after skin texture side by side at 0:12-0:15 so the improvement is visible without sound.", must: ["before/after"], verb: "Show" },
  { instruction: "Hold the before-and-after split screen for at least two seconds so viewers can compare the two cars.", must: ["split screen"], verb: "Hold" },
  { instruction: "Put the 'before' and 'after' bank balances on screen together instead of in separate shots.", must: ["balances"], verb: "Put" },
  { instruction: "Compare the old and new trainer soles in one close-up rather than two cuts.", must: ["soles"], verb: "Compare" },
  { instruction: "Show both the left and right shoe in the final frame.", must: ["both", "and"], verb: "Show" },
  { instruction: "Frame the shot so both the dog bowl and the food bag are visible together.", must: ["both", "and"], verb: "Frame" },
  { instruction: "Reveal the after shot before the reaction, not after it.", must: ["after shot"], verb: "Reveal" },
  // Product names that contain verbs or odd forms
  { instruction: "Name the 'Fix-It Stick' on screen when it first appears, around 0:03.", must: ["Fix-It Stick"], verb: "Name" },
  { instruction: "Add the product name 'Glow Up Serum' to the opening caption.", must: ["Glow Up Serum"], verb: "Add" },
  { instruction: "Show the 'Save & Spend' app icon in the first two seconds.", must: ["Save & Spend"], verb: "Show" },
  { instruction: "Say 'Run Free Max' clearly once instead of mumbling it twice.", must: ["Run Free Max"], verb: "Say" },
  { instruction: "Display the 'Wake & Shake' tin next to the mug at the end.", must: ["Wake & Shake"], verb: "Display" },
  { instruction: "Spell out 'Go-Get Plan' in the caption so it can be searched.", must: ["Go-Get Plan"] },
  // Ingredient and feature combinations
  { instruction: "List vitamin C and niacinamide together in one caption instead of two separate cards.", must: ["vitamin C", "niacinamide"], verb: "List" },
  { instruction: "Explain how the cashback and round-up features work together in one sentence.", must: ["how"], verb: "Explain" },
  { instruction: "Mention both caffeine and L-theanine when the can is shown.", must: ["caffeine", "L-theanine"] },
  { instruction: "State that the formula combines hyaluronic acid with ceramides.", must: ["hyaluronic acid"], verb: "State" },
  { instruction: "Clarify that the 20% discount applies only to the first box.", must: ["20%"], verb: "Clarify" },
  // Compound nouns
  { instruction: "Move the limited-time-offer badge higher in the frame.", must: ["limited-time-offer badge"], verb: "Move" },
  { instruction: "Enlarge the app-store download button so it is readable on a phone.", must: ["app-store download button"], verb: "Enlarge" },
  { instruction: "Replace the stock-footage city skyline with a shot of the actual office.", must: ["skyline"], verb: "Replace" },
  { instruction: "Shorten the customer-testimonial voiceover by about five seconds.", must: ["voiceover"], verb: "Shorten" },
  { instruction: "Brighten the low-light kitchen scene at 0:20.", must: ["kitchen scene"], verb: "Brighten" },
  // Several actions in one instruction
  { instruction: "Trim the unboxing to four seconds and add a caption naming the colourway.", must: ["unboxing"], verb: "Trim" },
  { instruction: "Cut the second product spin, then move the price card earlier.", must: ["product spin"], verb: "Cut" },
  { instruction: "Add a voiceover line about delivery times and show the courier briefly.", must: ["voiceover line"], verb: "Add" },
  { instruction: "Swap the opening joke for the savings figure; keep the music as it is.", must: ["opening joke"], verb: "Swap" },
  { instruction: "Re-record the CTA more slowly and repeat it on screen.", must: ["CTA"] },
  // Keep versus change
  { instruction: "Keep the legal line exactly as written, but raise it above the bottom interface.", must: ["raise"], not: ["Keep"] },
  { instruction: "Leave the jingle untouched and shorten the logo animation to one second.", must: ["logo animation"], verb: "Shorten" },
  { instruction: "Retain the founder's quote verbatim; add a lower-third with her name and title.", must: ["lower-third"], verb: "Add" },
  { instruction: "Keep the disclaimer in full and move it inside the safe zone.", must: ["safe zone"], not: ["Keep"] },
  { instruction: "Preserve the approved claim wording, and increase its contrast against the sky.", must: ["contrast"], not: ["Preserve"] },
  { instruction: "Keep a steady shot of the barista pouring rather than cutting away.", must: ["barista"], verb: "Keep" },
  { instruction: "Keep the price visible for the whole closing scene.", must: ["price"], verb: "Keep" },
  // Negative instructions
  { instruction: "Don't change the voiceover; instead, add captions that match it word for word.", must: ["captions"], verb: "Add" },
  { instruction: "Avoid cutting away from the product during the demo; hold on it for the full pour.", must: ["Hold"], not: ["Avoid"] },
  { instruction: "Do not shorten the safety warning. Move it above the comment bar.", must: ["safety warning"], verb: "Move" },
  // Brackets and examples
  { instruction: "Add a short caption (for example, 'Ships free') near the box at 0:09.", must: ["caption"], verb: "Add", not: ["Ships free"] },
  { instruction: "Introduce the brand earlier (ideally in the first second) with a small logo bug.", must: ["brand"], verb: "Introduce" },
  { instruction: "Show the receipt (e.g. a quick zoom on the total) to support the saving claim.", must: ["receipt"], verb: "Show" },
  { instruction: "Tighten the middle section (0:14–0:29) by removing one of the two identical pours.", must: ["middle section"], verb: "Tighten" },
  // Quotations with apostrophes and long quotations
  { instruction: "Caption the line 'You won't believe how quick this is' so muted viewers get the hook.", must: ["line"], verb: "Caption" },
  { instruction: "Replace 'it's the best we've ever made' with a specific benefit.", must: ["specific benefit"], verb: "Replace" },
  { instruction: "Add the on-screen text 'Don't pay full price' at 0:02.", must: ["Don't pay full price"], verb: "Add" },
  { instruction: "Move the caption 'Terms apply. See site for details.' higher in the frame.", must: ["Terms apply. See site for details."], verb: "Move" },
  { instruction: "Shorten the spoken line 'We've tested this on thousands of people from all over the country and every single one of them loved it' to one clear benefit.", must: ["spoken line"], verb: "Shorten" },
  // Slashes
  { instruction: "Show the app's send/receive screen for longer.", must: ["send/receive screen"], verb: "Show" },
  { instruction: "Add the sizes S/M/L to the product card.", must: ["S/M/L"] },
  { instruction: "Swap the day/night comparison order so night comes first.", must: ["day/night comparison"] },
  // Time ranges and percentages
  { instruction: "From 0:05 to 0:11, add captions for the instructions being spoken.", must: ["captions"], verb: "Add" },
  { instruction: "Between 0:30 and 0:40, trim the repeated testimonial clips.", must: ["testimonial clips"], verb: "Trim" },
  { instruction: "At 1:02, show the 30% off code on screen for at least two seconds.", must: ["30% off code"], verb: "Show" },
  { instruction: "Around 0:15-0:18, remove the pause before the price reveal.", must: ["pause"], verb: "Remove" },
  { instruction: "State the 4.8-star rating in the first three seconds.", must: ["4.8-star rating"], verb: "State" },
  // Mixed punctuation
  { instruction: "Add a caption — 'Free returns, always' — beside the box.", must: ["caption"], verb: "Add" },
  { instruction: "Show the logo; then, at the end, repeat the offer.", must: ["logo"], verb: "Show" },
  { instruction: "Move the QR code up: it sits under the like button at 0:40.", must: ["QR code"], verb: "Move" },
  // Several visual elements
  { instruction: "Move the guarantee disclosure and the closing CTA above the bottom interface.", must: ["guarantee disclosure", "CTA"], verb: "Move" },
  { instruction: "Show the bottle, the dropper and the box together in the final shot.", must: ["bottle"], verb: "Show" },
  { instruction: "Separate the price and the discount badge so they don't overlap.", must: ["price"], verb: "Separate" },
  // Long technical wording
  { instruction: "Increase the contrast of the white subtitle text over the pale sand background by adding a semi-opaque dark band behind it, so it stays legible on small screens.", must: ["contrast"], verb: "Increase" },
  { instruction: "Re-export the master at 1080 × 1920 with the safe-zone guides on, so the text stays clear of the interface on every placement.", must: ["master"] },
  { instruction: "Rebalance the audio so the voiceover sits about 6 dB above the music bed throughout the demo.", must: ["audio"] },
  // "and", "or", "through", "with", "to"
  { instruction: "Walk through the checkout in three quick taps rather than one long scroll.", must: ["checkout"], not: ["through"] },
  { instruction: "Pair the spoken offer with an on-screen code.", must: ["spoken offer"], verb: "Pair" },
  { instruction: "Link the hook to the payoff with a matching caption.", must: ["hook"], verb: "Link" },
  { instruction: "Align the caption with the reveal so they land together.", must: ["caption", "reveal"], verb: "Align" },
  { instruction: "Tie the CTA to the free-trial offer shown at 0:50.", must: ["CTA", "free-trial offer"], verb: "Tie" },
  { instruction: "Show the oat milk or the almond milk, not both.", must: ["oat milk"], verb: "Show" },
  { instruction: "Bring the guarantee forward to the first five seconds.", must: ["guarantee", "forward"], verb: "Bring" },
  // Verbs that need a complement
  { instruction: "Move the logo.", must: [], not: ["Move the logo"] },
  { instruction: "Move the logo to the top-left corner.", must: ["logo", "top-left corner"], verb: "Move" },
  { instruction: "Make the price larger.", must: ["price", "larger"], verb: "Make" },
  { instruction: "Turn the box right-side up for the packshot.", must: ["box", "right-side up"], verb: "Turn" },
  { instruction: "Frame the presenter tighter so the jacket logo is readable.", must: ["presenter"], verb: "Frame" },
  { instruction: "Angle the phone toward the camera so the screen is visible.", must: ["phone"], verb: "Angle" },
  // Gerunds, hedges and leads
  { instruction: "Consider adding a one-line summary of the three benefits before the CTA.", must: ["summary"], verb: "Add" },
  { instruction: "You could try showing the app on a real phone instead of a mock-up.", must: ["app"], verb: "Show" },
  { instruction: "If a delivery photo is available, show it next to the promise.", must: ["delivery photo"], verb: "Show" },
  { instruction: "Where the narrator says 'today only', add the end date on screen.", must: ["end date"], verb: "Add" },
  { instruction: "Shortly after the unboxing, cut to the product in use.", must: ["product"], verb: "Cut" },
  { instruction: "It may help to slow the final zoom so the logo lands clearly.", must: ["final zoom"], verb: "Slow" },
  { instruction: "The editor could re-record the line with less background noise.", must: ["line"] },
  // Content phrases and relative clauses
  { instruction: "Add a caption stating the delivery window.", must: ["caption", "delivery window"], verb: "Add" },
  { instruction: "Add a short line that explains how the subscription can be paused.", must: ["how the subscription"], verb: "Add" },
  { instruction: "Add a lower-third naming the trainer and her qualification.", must: ["trainer"], verb: "Add" },
  { instruction: "Insert a title card that summarises the three steps.", must: ["three steps"] },
  { instruction: "Add a caption so viewers know where to buy.", must: ["caption"], verb: "Add" },
  // Plain good headings that must stay as they are
  { instruction: "Show the product in the first two seconds so the brand is clear from the start.", must: ["product"], keep: "Show the product in the first two seconds" },
  { instruction: "Add burned-in captions for the spoken lines.", must: ["captions"], keep: "Add burned-in captions for the spoken lines" },
  { instruction: "Move the price card above the comment bar at 0:20.", must: ["price card"], keep: "Move the price card above the comment bar" },
  { instruction: "Replace the closing line with a direct offer.", must: ["closing line"], keep: "Replace the closing line with a direct offer" },
  { instruction: "Trim the opening logo sting to one second.", must: ["logo sting"], keep: "Trim the opening logo sting to one second" },
  { instruction: "Increase the size of the disclaimer text.", must: ["disclaimer"], keep: "Increase the size of the disclaimer text" },
  { instruction: "Cut a 15-second version for Stories.", must: ["15-second version"], keep: "Cut a 15-second version for Stories" },
  { instruction: "Lead with the strongest result instead of the logo.", must: ["strongest result"], keep: "Lead with the strongest result" },
  // Miscellaneous structures
  { instruction: "Hold the jar label toward the camera for a full second.", must: ["jar label"], verb: "Hold" },
  { instruction: "Speed up the slow pan across the shelf.", must: ["pan"] },
  { instruction: "Split the long testimonial into two shorter clips.", must: ["long testimonial"], verb: "Split" },
  { instruction: "Group the three price tiers into one comparison card.", must: ["price tiers"], verb: "Group" },
  { instruction: "Overlay the app rating on the opening shot.", must: ["app rating"], verb: "Overlay" },
  { instruction: "Label the 'before' clip so it isn't mistaken for the result.", must: ["clip"], verb: "Label" },
  { instruction: "Reduce the number of on-screen words in the hook to under eight.", must: ["number"], verb: "Reduce" },
  { instruction: "Swap the generic stock music for a track with a stronger beat at the reveal.", must: ["stock music"], verb: "Swap" },
  { instruction: "Show a real customer's hands using the clipper rather than an actor's.", must: ["hands"], verb: "Show" },
  { instruction: "Lower the background music under the testimonial.", must: ["background music"], verb: "Lower" },
];
