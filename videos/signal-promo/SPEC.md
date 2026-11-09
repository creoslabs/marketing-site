GOAL:    A media buyer or founder watches 30 s and remembers: Signal shows which beat of an ad to change before you spend.
OUTPUT:  HyperFrames, 1080 x 1920, 30 fps
TIME:    30 s x 30 = 900 frames. Scenes: hook 0-210, app 210-630, payoff 630-816, end 816-900.

LOOK:    The Creos brand's own: ink #0b0b0a, paper #f2f0ea, one accent #ffd60a (rationed: the payoff ground and end card; the product's own score ring and top-fix card keep their own yellow), app surface #151513, hairline #2a2925, warn #ff7a59.
         Display: Inter 700 uppercase, tracking -0.04em, line-height 0.92 (stands in for the site's Helvetica Neue Bold, which isn't bundled). Body: Inter 400/700.
         Medium: three worlds, never one dark canvas: PAPER (hook, flat #f2f0ea, ink type), INK (the product, #0b0b0a with #151513 cards at 1.6-2x real size), YELLOW (payoff and end card, flat #ffd60a, ink type).
         Product UI is rebuilt from the app's own tokens, labels and sample copy (SignalPage.tsx); no invented numbers beyond the page's own: 82 /100, 6 pass 2 partial 1 fail, top 10% of your 24 other 9:16 assets, beat 12-15 s.
         Light/depth: card shadow 0 24px 60px rgba(11,11,10,.14) on paper; no glow, no grain, no vignette.
OBJECTS: the file card (white, r44, tile 170 with the product's own emoji thumbnail, filename 58px bold); the cursor (white arrow, ink outline, 80 px); the score ring (stroke 26, yellow arc on #2a2925); criteria rows (emoji verdicts as the app draws them).
MOTION:  titles: per-word blur(8px)->0, 0.15 s, 0.07 s apart, no translate; exits: blur-out 0.18 s. Moves: power3.out arrivals 0.5 s, power2.inOut floods 0.35 s. No springs on opacity. A landed title is dead still.
SHOTS:
  S1  0-2.2 s     hook, paper: file card + "BEFORE YOU / SPEND A / DOLLAR." + "Go live" pill; cursor closes in. Sound: none (near-silent).
  S2  2.2-7.0 s   kinetic questions on ground floods (ink, paper, ink): "HOOK IN 1.5 S?" / "PAIN ON SCREEN?" / "WHO CHECKED?"; file card shrinks to a chip top-left. Sound: whoosh on each flood.
  S3  7.0-9.0 s   reveal: cursor drags the chip into a dashed dropzone; "SIGNAL" lands; click+pop on the drop.
  S4  9.0-17.0 s  proof in the real states: upload bar -> 82 counts up -> three criteria rows -> the failed CTA row.
  S5  17.0-21.0 s fix: Top-fix card (Two offers in the last 3 s -> One clear CTA) over the 15 s beat strip, marker on 12-15 s. Riser from 19.4.
  S6  21.0-25.0 s payoff: the 82 stays, the ground floods yellow (impact), dots land on the scatter, ours lands top 10%.
  S7  25.0-27.2 s claim: "KNOW WHICH BEAT / TO CHANGE." held 2 s.
  S8  27.2-30.0 s end card: mark carried in, wordmark wipes beside it, SIGNAL + url + "Request early access" held 1.6 s.
SAFE:    Everything read or the product itself sits inside y 168-1330 (platform UI above and below). No text under the right rail (x > 960) except the cursor.
BANNED:  glow/bloom/orbs; particles; purple/blue gradients; glass cards; three cards in a row; a title over a dimmed screenshot; the logo docked in a corner; everything fading + sliding up; breathing/floating loops; click rings; serif display; "01 /" labels.
QA:      frame 0 (hook and thumbnail); 2.6 s (Q1 on ink); 8.4 s (drop); 12.0 s (score 82); 15.5 s (fail row); 19.5 s (top fix + beat strip); 21.8 s (payoff flood, 82 on yellow); 24.0 s (benchmark); 26.5 s (claim); 29.0 s (end card).
