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

export const PRACTICES_READ_ON = "2026-12-07";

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
    off("Length", "6 to 60 seconds.", G_SPECS.label, G_SPECS.url),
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
};

// Signal's own guidance, built from the same thresholds the results use, so
// the advice and the checks can never disagree.
function signalGuidance(platform: Platform, format: Format): Practice[] {
  const label = PLATFORM_LABEL[platform];
  const sz = SAFE_ZONE_THRESHOLDS[platform];
  const out: Practice[] = [
    { topic: "Safe zone", basis: "signal", advice: `Keep text, logo and product at least ${sz.topPct}% from the top and ${sz.bottomPct}% from the bottom of the frame on ${label}.` },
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
