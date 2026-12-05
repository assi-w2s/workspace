# HANDOFF — Notion-like personal workspace with Git backup

> **Correction by the user (2026-12-04), overrides this file where they disagree:** Git-diffable storage is NOT a requirement. The app may run and store everything locally; the requirement is only that the content (tables, docs, etc.) has a backup in the cloud (Git, S3 or similar). The code itself lives in Git as usual. See `docs/evaluation.html` (published as "Workspace build verdict").

> Written for a fresh Claude Code session on Assaf's Mac. Read this whole file before doing anything.
> Source: a chat + voice conversation on claude.ai, 2 Dec 2026. No code has been written yet.

## 1. Goal (in the user's words, condensed)
Build a **personal, Notion-like app**:
- **Pages with nested sub-pages** (tree of pages, links between them).
- **Databases inside pages**: tables with user-defined columns/fields with types (text, select, date, checkbox, relation…), editable in the UI, like Notion.
- A **nice UI**, close to Notion's look and feel, that also lets the user design simple pages.
- **Primary use case: tasks.** The user keeps a daily diary but has no convenient place to open and track tasks.
- **Everything is persisted so it can be committed to Git.** Git is the *backup/sync mechanism*, not the core idea.
- Nice-to-have later: **link tasks to Git branches** (like Notion ↔ GitHub automations, e.g. create a branch from a task, auto-move a task to Done on merge).

The user wants **the tool itself** (to use daily), not just a fun build.

## 2. Decisions & constraints already settled
- **Plain Obsidian (+ Kanban/Dataview) was proposed and REJECTED by the user.** Reason: no real databases with typed columns, no table UI, weaker page/sub-page structure than Notion. Do not re-propose it as the answer.
- Scope is a real project, not a weekend. Build in stages (see §5).
- Storage must be **Git-friendly**: human-readable text files that diff well (e.g. JSON/Markdown per page) are preferred over a binary SQLite file, *or* SQLite plus a text export that is committed. Pick one in step 1 and write the rationale in `docs/DECISIONS.md`.
- Runs **locally on the Mac** (local web app is fine). Auto-commit to a Git repo for backup.

## 3. Suggested stack (proposals, not yet confirmed by the user)
- **Editor:** BlockNote (Notion-style block editor, React).
- **Database views:** TanStack Table (sorting, filtering, column editing).
- **App shell:** React + Vite (or Next.js) with a small local Node backend that reads/writes the files and runs `git add/commit` (debounced, e.g. every N minutes or on save).
- **Data model sketch:**
  - `pages/<id>.json` → `{ id, title, parentId, icon, blocks: [...] }`
  - `databases/<id>.json` → `{ id, title, schema: [{ field, type, options }], rows: [...] }`, or one file per row for cleaner diffs.
- **Hardest parts (flagged):** relations between databases, and multiple views (table / board / calendar) over the same data.

## 4. Alternatives the user should look at first (were suggested, user hasn't decided)
- **AppFlowy** and **AFFiNE**: open-source, local-first Notion alternatives with nested pages and databases. Option: fork one and add Git backup instead of building from scratch. Do a quick (30-minute) evaluation and present the trade-offs *before* scaffolding anything.

## 5. Proposed next steps
1. Ask the user to confirm the stack and the storage format (files vs SQLite + export). Check AppFlowy/AFFiNE fork feasibility.
2. MVP: page tree sidebar + BlockNote editor + save to files + auto-commit.
3. Databases: create a table, add typed columns, add/edit rows, sort and filter.
4. Task template: a default "Tasks" database (status, due, priority, linked branch).
5. Later: board/calendar views, relations, Git branch ↔ task automation, a way to add tasks from the phone (mobile was flagged as the weak spot).

## 6. Open questions for the user
- Storage: per-page JSON files, or SQLite + committed export?
- Build from scratch or fork AppFlowy/AFFiNE?
- Does it need to work on the iPhone (read-only? quick-add only?), or Mac-only for now?
- Which repo should it live in, and should backups go to a private GitHub remote?

## 7. Related context (background only, not part of this task)
- The user is an AI-native app developer and is also building a **recipe → visual cards app** (a chain of LLMs that turns recipe steps into visual cards using an image database). It's a separate project; don't mix the two.
- Earlier in the same conversation the user set up a paper-look **diary in Obsidian on iPhone** (handwriting font via CSS snippet). That is their diary, separate from this task tool.
