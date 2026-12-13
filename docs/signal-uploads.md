# Uploads: what is accepted, and what happens to the rest

One definition, `src/lib/signal/upload-types.ts`, used by the upload screen, both API routes, the analysis and the storage bucket.

**Accepted:** MP4, MOV, WebM (video) and JPG, PNG, GIF, WebP (image), up to 500 MB. The bucket also takes SVG, for workspace logos only
(the upload screen and the analyse route refuse it as a creative).

**Where each limit is enforced**

| Where | What it checks |
|---|---|
| Upload screen | File type by extension, size, empty file. Says why in words, before anything is sent. |
| `/api/signal/upload-url` | Member or above; extension in the list; declared size under 500 MB; the storage key keeps only the base file name. |
| `/api/signal/analyze` | The key has the form `<user id>/<uuid>/<file>` with no `..`; the type is supported and matches the format asked for. |
| The analysis itself | After download, the file's own header must be a supported format and match. A renamed document, a script or a damaged file stops here, the object is deleted, it is not retried, and it does not count towards the monthly analyses (failed runs never do). |
| Storage bucket (`0037`, `0039`) | 500 MB per object; the media types above; uploads only into the person's own folder, by someone above viewer. |

**Abandoned uploads.** A file goes to storage before its analysis starts, so a closed tab leaves a file nothing uses.
`/api/cron/analysis-retry`'s sibling `/api/cron/upload-cleanup` (daily, `CRON_SECRET`) calls `public.abandoned_uploads` (migration `0039`),
which lists objects shaped `<user id>/<upload id>/<file>` that are over 24 hours old and that no `signal_assets` row names, and deletes up to
500 per run. Frames, logos and files belonging to any analysis (finished, failed or running) are never listed.

**Notes**
- The upload screen still says "MP4, MOV, JPG, PNG or GIF" as drawn; WebM and WebP are accepted but not advertised.
- If a legitimate upload is refused after `0039`, add its media type to the bucket's list in that migration (`allowed_mime_types`).
- Not verified against a live bucket: apply `0039`, upload one of each type, upload a renamed `.pdf` as `.mp4`, and run the cleanup route once.
