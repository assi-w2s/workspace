# SQLite on the Mac, continuously backed up to a bucket we own

All content lives in one local SQLite database (`~/WorkspaceData/workspace.db`), pasted images included as blobs so one backup covers everything. Litestream streams every change to a bucket in the user's own Cloudflare R2 account (S3-compatible, so Backblaze B2 or S3 can replace it), and a nightly Markdown export goes to a private Git repo so the content stays readable without the app. The requirement is a cloud backup, not Git-diffable storage (the user corrected HANDOFF.md on 2026-12-04). The app runs only on the Mac for now.

## Considered Options

- **One Markdown/JSON file per item, auto-committed to Git** (HANDOFF.md's proposal): dropped once Git diffs stopped being a requirement. It needed a file watcher, an index rebuilt from the files, and a lossy editor-to-Markdown round-trip.
