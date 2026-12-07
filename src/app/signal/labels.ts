// Criterion names as a strategist would say them. The database keeps the
// internal names; this maps them for display, in the app and in the PDF.

const CRITERION_LABEL: Record<string, string> = {
  "Hook window audio onset": "Opening audio",
  "Hook window motion detected": "Opening motion",
  "Hook window face detected": "Opening human presence",
  "Hook window text on screen": "Opening text",
  "Sound-off redundancy": "Sound-off experience",
  "Product first appearance": "Product introduction",
  "Product visible duration": "Product visibility",
  "Safe-zone overlap across full runtime": "Placement safe zones",
  "Safe-zone overlap": "Placement safe zones",
  "Cut frequency vs platform pacing": "Editing pace",
  "Native feel vs polished ad": "Platform-native style",
  "Message clarity in hook window": "Opening message clarity",
  "On-screen text coverage": "Caption and text coverage",
  "Text legibility & hold time": "Text legibility",
  "Aspect ratio fit": "Aspect ratio suitability",
  "Resolution quality": "Resolution quality",
  "Minimum resolution": "Minimum resolution",
  "Video length limits": "Platform length limits",
  "Duration": "Duration",
};

export function displayName(name: string): string {
  return CRITERION_LABEL[name] ?? name;
}
