# What happens when someone uploads a creative

The whole video never stays on the server. For a video, only its sampled frames (480 px wide JPEGs, about 10 per video) and the
analysis are kept. For a still image, the image is kept, because it is the report's picture.

## Sequence

| # | Where | What happens |
|---|---|---|
| 1 | Browser, upload screen | Checks the type (MP4, MOV, WebM, JPG, PNG, GIF, WebP), size (500 MB), not empty. Reads dimensions and length locally. Nothing is sent yet. |
| 2 | `POST /api/signal/upload-url` | Member or above. Checks the type and declared size. Builds the key `<user id>/<uuid>/<base file name>` and returns a one-use signed upload URL. No file bytes pass through this route. |
| 3 | Browser to Supabase Storage | The file goes straight from the browser to the private `signal-assets` bucket using that URL. The bucket enforces 500 MB and the allowed media types. |
| 4 | `POST /api/signal/analyze` | Member or above. Checks the key shape, that the type matches the format asked for, that a revision's original is in the same workspace, that the client belongs to the organisation. Refuses a repeat of the same upload (409). Checks the allowance: monthly limit, concurrent runs, start rate, and closes runs that crashed. Inserts a `signal_assets` row with status `processing`. |
| 5 | `runAnalysis` (inside the same request) | Downloads the file from storage. Checks its header is a real supported file (else deletes it and fails, uncharged). Writes it to a temporary file. |
| 6 | Pipeline | Video: extracts frames with ffmpeg and measures duration and size. Static: reads the image. The AI judges the criteria (cached per organisation by file hash, so the same file costs nothing twice). Scores are computed from the judgement. |
| 7 | Save the results | Updates the asset row (`done`, score, top fix, size, length) and writes `signal_criteria`, `signal_platform_scores`, `signal_findings` or `signal_beats`. |
| 8 | Video only: frames | Uploads each sampled frame to `<user id>/<asset id>/frames/<t>.jpg`, writes `signal_frames` rows, **then deletes the original video from storage**. |
| 9 | Finish | Notification, integrations (Slack, email, Sheets, Notion) queued, analytics events, temporary file removed. The response carries the score and counts. |
| 10 | Browser | Opens `/signal/report/[id]`. The page loads the asset, criteria and frames; signed URLs are made for the frames (or the image). |

## When something goes wrong

- **Unsupported or damaged file** (step 5): object deleted, run marked failed, no retry, not counted towards the monthly analyses.
- **Temporary failure** (busy AI service, timeout, download or save error): re-run automatically up to three times (5, 15, 60 minutes) by
  `/api/cron/analysis-retry`. The original stays in storage only while a retry is queued. One report, one credit.
- **Final failure** (no retry left, or a permanent error): the original is deleted at once. The person retries by uploading again.
- **Crash** (the function was stopped mid-run): the run is closed as failed the next time that organisation starts an analysis, and
  the credit is returned. Its original is swept by the daily cleanup.
- **Never analysed** (tab closed after step 3): swept by the daily cleanup after 24 hours.

## Daily cleanup (`/api/cron/upload-cleanup`, migrations 0039 and 0040)

Deletes, when older than 24 hours and shaped `<user id>/<upload id>/<file>`: files no analysis names; originals of finished videos
(their frames are the record); originals of runs that failed with no retry queued. It never touches a still image from a finished
analysis, anything still processing, anything with a retry queued, frames, or logos. At most 500 per run.

## What is kept, per creative

| Kind | Kept in storage | Kept in the database |
|---|---|---|
| Video | About 10 frame JPEGs (480 px wide) | Asset row, criteria, platform scores, findings, beats, frame records |
| Still image | The image itself | Asset row, criteria, platform scores, findings |
| Failed or unsupported | Nothing (once no retry is queued) | The failed row and its reason |

## Risks to know about

- **Memory.** The download holds the whole file in memory before writing it to disk. A 500 MB video can approach the function's memory
  limit and be killed mid-run (it is then closed as crashed and credited back). Streaming the download straight to disk would fix it.
- **Image size.** The 500 MB cap is shared with video. A still image has no tighter limit, so one very large image is stored whole.
