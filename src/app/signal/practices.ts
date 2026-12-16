// Best practices for each placement, shown on the report next to the results.
//
// Two kinds, always labelled as such:
//   official  Stated on a platform's own page (the source is linked, with the
//             date it was read). Paraphrased, never copied.
//   signal    Further guidance, generated from the thresholds in data.ts.
//             Advice, not a platform rule; platforms rarely publish numbers.
// Where a platform publishes nothing on a topic, nothing is claimed for it.

import {
  CUT_PACE_THRESHOLDS,
  DURATION_THRESHOLDS,
  HOOK_WINDOW_SECONDS,
  PLATFORM_LABEL,
  SAFE_ZONE_THRESHOLDS,
  type Format,
  type Platform,
} from "./data";
import { guideForPlatform, SAFE_ZONE_GUIDES } from "./safe-zone-guides";

export const PRACTICES_READ_ON = "2026-12-13";

export type PracticeTopic = "Length" | "Hook" | "Sound and captions" | "Safe zone" | "Pacing and style" | "Format" | "Text" | "Branding" | "Call to action";

export type Practice = {
  topic: PracticeTopic;
  advice: string;
  basis: "official" | "signal";
  source?: { label: string; url: string };
};

const off = (topic: PracticeTopic, advice: string, label: string, url: string): Practice => ({ topic, advice, basis: "official", source: { label, url } });

const G_SPECS = { label: "Google Ads video specs", url: "https://support.google.com/google-ads/answer/17091270" };
const G_DG_SPECS = { label: "Google Ads Demand Gen specs", url: "https://support.google.com/google-ads/answer/17091672" };
const G_CREATIVE = { label: "Creative Excellence Guide for Demand Gen", url: "https://support.google.com/google-ads/answer/14733311" };
const G_PERF4 = { label: "YouTube Performance Four", url: "https://support.google.com/google-ads/answer/14693848" };
const G_ABCD = { label: "YouTube ABCDs of effective video ads (Think with Google)", url: "https://business.google.com/us/think/future-of-marketing/youtube-video-ad-creative/" };
const G_VERTICAL = { label: "Google Ads square and vertical video", url: "https://support.google.com/google-ads/answer/9128498" };
const G_FORMATS = { label: "Google Ads video ad formats", url: "https://support.google.com/google-ads/answer/2375464" };
const G_VIDEO_BP = { label: "Best practices for YouTube reach, views and engagements", url: "https://support.google.com/google-ads/answer/15542751" };
const TT = { label: "TikTok creative best practices", url: "https://ads.tiktok.com/help/article/creative-best-practices" };
const META_REELS = { label: "Meta: Instagram Reels ads", url: "https://www.facebook.com/business/instagram/instagram-reels" };
const META_STORIES = { label: "Meta: Stories ads", url: "https://www.facebook.com/business/ads/stories-ad-format" };
const META_VIDEO = { label: "Meta Ads Guide: video", url: "https://www.facebook.com/business/ads-guide/update/video" };
const SNAP = { label: "Snapchat ad formats", url: "https://forbusiness.snapchat.com/advertising/ad-formats" };
// Read 2026-12-13 for methodology 2.3.0 (docs/signal-placements.md).
const M_RATIOS = { label: "Meta Business Help: aspect ratios by placement", url: "https://www.facebook.com/business/help/682655495435254" };
const M_FB_FEED = { label: "Meta Ads Guide: Facebook Feed video", url: "https://www.facebook.com/business/ads-guide/update/video/facebook-feed" };
const M_IG_FEED = { label: "Meta Ads Guide: Instagram Feed video", url: "https://www.facebook.com/business/ads-guide/update/video/instagram-feed" };
const M_FB_STORY = { label: "Meta Ads Guide: Facebook Stories video", url: "https://www.facebook.com/business/ads-guide/update/video/facebook-story" };
const M_IG_STORY = { label: "Meta Ads Guide: Instagram Stories video", url: "https://www.facebook.com/business/ads-guide/update/video/instagram-story" };
const M_FB_REELS = { label: "Meta Ads Guide: Facebook Reels video", url: "https://www.facebook.com/business/ads-guide/update/video/facebook-facebook-reels" };
const M_IG_REELS = { label: "Meta Ads Guide: Instagram Reels video", url: "https://www.facebook.com/business/ads-guide/update/video/instagram-reels" };
const G_IN_FEED = { label: "Google Ads: in-feed video ad specs", url: "https://support.google.com/google-ads/answer/6227733" };
const G_SHORTS = { label: "Google Ads: Shorts ads", url: "https://support.google.com/google-ads/answer/16041697" };

const OFFICIAL: Record<Platform, Practice[]> = {
  TikTok: [
    off("Hook", "Get the hook in within the first 6 seconds, and state the proposition within the first 3.", TT.label, TT.url),
    off("Sound and captions", "Use sound or music, and captions or text overlays for context.", TT.label, TT.url),
    off("Safe zone", "Keep content inside TikTok's UI safe zone from the ad specs (the page gives downloadable guides, not numbers).", TT.label, TT.url),
    off("Pacing and style", "Hold attention with transitions, stickers and graphics. A DIY look beats an overly polished one.", TT.label, TT.url),
    off("Format", "Vertical 9:16, at least 720p.", TT.label, TT.url),
    off("Text", "When using text, about 5 to 10 words per second.", TT.label, TT.url),
    off("Call to action", "End with a strong, clear call to action.", TT.label, TT.url),
  ],
  Meta: [
    off("Safe zone", "Keep the bottom 35% free of key creative, text and logos so the Reels interface doesn't cover them.", META_REELS.label, META_REELS.url),
    off("Sound and captions", "Use audio (music, voiceover, sound effects) to make Reels ads engaging.", META_REELS.label, META_REELS.url),
    off("Format", "Lead with video and size it to 9:16.", META_REELS.label, META_REELS.url),
  ],
  "Meta Stories": [
    off("Format", "Stories are a vertical, full-screen view.", META_STORIES.label, META_STORIES.url),
    off("Pacing and style", "Keep it quick and easy to understand.", META_STORIES.label, META_STORIES.url),
  ],
  "Meta Feed": [
    off("Format", "4:5 (1440×1800) is Meta's recommended size for Feed.", META_VIDEO.label, META_VIDEO.url),
    off("Sound and captions", "Captions and sound are both optional but recommended.", META_VIDEO.label, META_VIDEO.url),
    off("Pacing and style", "Use movement and sound to show product features quickly.", META_VIDEO.label, META_VIDEO.url),
    off("Call to action", "For awareness and reach objectives the headline, description and button are hidden on mobile Feed, so the video has to carry the message.", META_VIDEO.label, META_VIDEO.url),
  ],
  "YouTube Shorts": [
    off("Format", "Vertical 9:16 at 1080×1920.", G_SPECS.label, G_SPECS.url),
    off("Length", "Up to 3 minutes, but only the first 60 seconds play in the Shorts feed. For action, 10 to 30 second vertical videos are suggested.", G_SHORTS.label, G_SHORTS.url),
    off("Format", "Horizontal videos are served with blurred bars above and below in the vertical Shorts feed.", G_SHORTS.label, G_SHORTS.url),
    off("Length", "Under 60 seconds is recommended; viewers can swipe away immediately.", G_FORMATS.label, G_FORMATS.url),
    off("Safe zone", "Keep the logo, product and on-screen text inside the safe area shown in Google's 1080×1920 reference image (the numbers are only in the image). Overlays and buttons vary by surface.", G_VERTICAL.label, G_VERTICAL.url),
    off("Sound and captions", "YouTube is almost entirely a sound-on experience, so design the audio, not just the picture.", G_ABCD.label, G_ABCD.url),
    off("Branding", "Brand early, often and richly.", G_ABCD.label, G_ABCD.url),
    off("Pacing and style", "Make vertical video feel native, relatable and authentic.", G_CREATIVE.label, G_CREATIVE.url),
  ],
  "YouTube Demand Gen": [
    off("Length", "10 to 60 seconds is recommended.", G_DG_SPECS.label, G_DG_SPECS.url),
    off("Format", "Build at least one horizontal, one square and one vertical video per campaign.", G_PERF4.label, G_PERF4.url),
    off("Branding", "Show the brand early, often and richly.", G_PERF4.label, G_PERF4.url),
    off("Hook", "Open big: start mid-action or on a close-up with bold imagery. No number of seconds is given.", G_ABCD.label, G_ABCD.url),
    off("Sound and captions", "Sound-on viewing: audio cues help attention. Captions aren't addressed.", G_ABCD.label, G_ABCD.url),
    off("Format", "Rule of three: at least three assets in each ratio (vertical, square, landscape) per ad group.", G_CREATIVE.label, G_CREATIVE.url),
    off("Call to action", "Repeat the call to action in the voiceover and in overlaid graphics.", G_CREATIVE.label, G_CREATIVE.url),
  ],
  "YouTube In-Stream": [
    off("Length", "15 seconds is recommended for skippable in-stream; 6 for bumpers. For reach campaigns Google suggests mixing medium (10 to 20s) and longer cuts.", G_SPECS.label, G_SPECS.url),
    off("Hook", "Viewers can skip after 5 seconds, so the message has to land before then. (The page states the skip point, not a hook rule.)", G_FORMATS.label, G_FORMATS.url),
    off("Length", "Skippable has no maximum but under 3 minutes is recommended; non-skippable runs 15 to 60 seconds; a bumper is 5 to 6 seconds.", G_FORMATS.label, G_FORMATS.url),
    off("Sound and captions", "Sound-on viewing: design the audio.", G_ABCD.label, G_ABCD.url),
    off("Call to action", "Make the ask clear in writing, graphics, audio or a scene.", G_ABCD.label, G_ABCD.url),
    off("Branding", "Feature the brand early and often.", G_VIDEO_BP.label, G_VIDEO_BP.url),
    off("Format", "Include portrait and square versions alongside landscape.", G_VIDEO_BP.label, G_VIDEO_BP.url),
    off("Pacing and style", "Include a short asset (under 10 seconds) in the mix.", G_VIDEO_BP.label, G_VIDEO_BP.url),
  ],
  Snapchat: [
    off("Format", "Vertical 9:16, 720×1280.", SNAP.label, SNAP.url),
    off("Length", "Single image or video ads run 3 to 180 seconds.", SNAP.label, SNAP.url),
  ],
  Pinterest: [],
  "Facebook Feed": [
    off("Format", "4:5 (1440×1800) is Meta's recommended size for Facebook Feed; Facebook Feed accepts 1.91:1, 16:9, 1:1 and 4:5.", M_FB_FEED.label, M_FB_FEED.url),
    off("Format", "On the desktop Facebook Feed a video is shown at 1:1, which can leave bars either side.", M_RATIOS.label, M_RATIOS.url),
    off("Sound and captions", "Sound and captions are optional but recommended.", M_FB_FEED.label, M_FB_FEED.url),
    off("Call to action", "For awareness and reach goals the headline, description and button are hidden on mobile Feed, so the video has to carry the message.", M_FB_FEED.label, M_FB_FEED.url),
  ],
  "Instagram Feed": [
    off("Format", "9:16 (1080×1920) is Meta's recommended size for Instagram Feed video; 4:5 for images. Instagram Feed accepts 9:16 to 1.91:1.", M_IG_FEED.label, M_IG_FEED.url),
    off("Sound and captions", "Sound and captions are optional but recommended.", M_IG_FEED.label, M_IG_FEED.url),
  ],
  "Facebook Stories": [
    off("Format", "9:16 at 1440×2560 is recommended.", M_FB_STORY.label, M_FB_STORY.url),
    off("Safe zone", "Keep roughly the top 14%, the bottom 35% and 6% at each side free of text and logos.", M_FB_STORY.label, M_FB_STORY.url),
    off("Length", "Videos of 15 seconds or less play in full; longer ones are split into Stories cards.", M_FB_STORY.label, M_FB_STORY.url),
    off("Sound and captions", "Use movement and sound to capture attention quickly; captions are recommended.", M_FB_STORY.label, M_FB_STORY.url),
  ],
  "Instagram Stories": [
    off("Format", "9:16 at 1440×2560 is recommended.", M_IG_STORY.label, M_IG_STORY.url),
    off("Safe zone", "Keep roughly the top 14%, the bottom 35% and 6% at each side free of text and logos.", M_IG_STORY.label, M_IG_STORY.url),
    off("Length", "Videos under 16 seconds play in full; longer ones may be split into up to three Stories cards.", M_IG_STORY.label, M_IG_STORY.url),
    off("Sound and captions", "Include movement and sound to capture attention quickly; captions are recommended.", M_IG_STORY.label, M_IG_STORY.url),
  ],
  "Facebook Reels": [
    off("Format", "9:16 at 1440×2560 is the recommended ratio.", M_FB_REELS.label, M_FB_REELS.url),
    off("Safe zone", "Keep roughly the top 14%, the bottom 35% and 6% at each side free of text and logos.", M_FB_REELS.label, M_FB_REELS.url),
    off("Sound and captions", "Sound is optional but strongly recommended; captions are recommended.", M_FB_REELS.label, M_FB_REELS.url),
  ],
  "Instagram Reels": [
    off("Format", "9:16 at 1440×2560 is recommended.", M_IG_REELS.label, M_IG_REELS.url),
    off("Safe zone", "Keep the top 14%, the bottom 35% and 6% at each side free of text and logos.", M_IG_REELS.label, M_IG_REELS.url),
    off("Sound and captions", "Sound is optional but strongly recommended; captions are recommended.", M_IG_REELS.label, M_IG_REELS.url),
  ],
  // 2.5.0: Meta's placements covering both apps. Only what both apps' pages say, or each app's own wording, named as such.
  "Facebook & Instagram Feed": [
    off("Format", "4:5 (1440×1800) is Meta's recommended size for Facebook Feed. Facebook Feed accepts 1.91:1, 16:9, 1:1 and 4:5; Instagram Feed accepts 9:16 to 1.91:1.", M_FB_FEED.label, M_FB_FEED.url),
    off("Format", "On the desktop Facebook Feed a video is shown at 1:1, which can leave bars either side.", M_RATIOS.label, M_RATIOS.url),
    off("Sound and captions", "Sound and captions are optional but recommended.", M_IG_FEED.label, M_IG_FEED.url),
    off("Call to action", "For awareness and reach goals the headline, description and button are hidden on mobile Facebook Feed, so the video has to carry the message.", M_FB_FEED.label, M_FB_FEED.url),
  ],
  "Facebook & Instagram Stories": [
    off("Format", "9:16 at 1440×2560 is recommended.", M_IG_STORY.label, M_IG_STORY.url),
    off("Safe zone", "Keep roughly the top 14%, the bottom 35% and 6% at each side free of text and logos.", M_FB_STORY.label, M_FB_STORY.url),
    off("Length", "On Facebook, videos of 15 seconds or less play in full; on Instagram, under 16 seconds. Longer ones are split into Stories cards.", M_FB_STORY.label, M_FB_STORY.url),
    off("Sound and captions", "Use movement and sound to capture attention quickly; captions are recommended.", M_IG_STORY.label, M_IG_STORY.url),
  ],
  "Facebook & Instagram Reels": [
    off("Format", "9:16 at 1440×2560 is recommended.", M_IG_REELS.label, M_IG_REELS.url),
    off("Safe zone", "Keep the top 14%, the bottom 35% and 6% at each side free of text and logos.", M_IG_REELS.label, M_IG_REELS.url),
    off("Sound and captions", "Sound is optional but strongly recommended; captions are recommended.", M_FB_REELS.label, M_FB_REELS.url),
  ],
  "YouTube In-Feed": [
    off("Format", "16:9 and 1:1 are recommended for in-feed video, at 1080p. Vertical is accepted, but Google says some campaign types do not show vertical ads in-feed.", G_IN_FEED.label, G_IN_FEED.url),
    off("Length", "Any length; about 15 to 20 seconds is suggested for awareness, 2 to 3 minutes for consideration.", G_IN_FEED.label, G_IN_FEED.url),
    off("Text", "The headline can be up to 100 characters (over 25 may be shortened on some devices), with a two-line description.", G_IN_FEED.label, G_IN_FEED.url),
    off("Branding", "Feature the brand early and often.", G_VIDEO_BP.label, G_VIDEO_BP.url),
  ],
};

// Signal's own guidance, built from the same thresholds the results use, so
// the advice and the checks can never disagree.
function signalGuidance(platform: Platform, format: Format): Practice[] {
  const label = PLATFORM_LABEL[platform];
  const sz = SAFE_ZONE_THRESHOLDS[platform];
  // Meta's Reels and Stories and TikTok: their safe-zone layouts (safe-zone-guides.ts), which the check measures from 3.0.2.
  const layout = guideForPlatform(platform);
  const out: Practice[] = [
    { topic: "Safe zone", basis: "signal", advice: layout ? `Keep text, logo and product inside the ${label} safe zone: ${SAFE_ZONE_GUIDES[layout].short}.` : `Keep text, logo and product at least ${sz.topPct}% from the top and ${sz.bottomPct}% from the bottom of the frame on ${label}.` },
  ];
  if (format === "video") {
    const hook = HOOK_WINDOW_SECONDS[platform];
    const dur = DURATION_THRESHOLDS[platform];
    const cut = CUT_PACE_THRESHOLDS[platform];
    out.push(
      { topic: "Hook", basis: "signal", advice: `Land motion, a face, text and a clear message inside the first ${hook} seconds on ${label}.` },
      { topic: "Length", basis: "signal", advice: `Aim for ${dur.passSeconds} seconds or less; up to ${dur.partialSeconds} seconds can work if the pacing holds.` },
      { topic: "Pacing and style", basis: "signal", advice: `Cut roughly every ${cut.fastSeconds} seconds or faster on ${label}; ${cut.moderateSeconds} seconds is the slowest that still keeps pace.` },
      { topic: "Sound and captions", basis: "signal", advice: "Make the message work with the sound off: key claims on screen as text, not only in the voiceover." }
    );
  }
  return out;
}

export function practicesFor(platform: Platform, format: Format): { official: Practice[]; signal: Practice[] } {
  return { official: OFFICIAL[platform], signal: signalGuidance(platform, format) };
}
