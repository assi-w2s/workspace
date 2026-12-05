# Goals

What we are building and how we know it works. Agents read this first and pick the next step that moves an unchecked goal. Terms are defined in [`GLOSSARY.md`](../GLOSSARY.md); decisions and their reasons are in [`docs/adr/`](adr/). Source: the user's MVP note and HANDOFF (both in `docs/`), and the grill session of 2026-12-04/05. Note that this doc is far more updated then the HANDOFF doc, and thus - while HANDOFF could be written for additional _past_ context, this doc (GOALS.md) overrides ANY of the requiremnets set in the HANDOFF. 

**Why:** one place for the user's documentation and planning, replacing `TODO.md` files and Obsidian: tables with properties that are convenient to use, stories under epics prioritised by dragging, and work linked to Git branches.

## The MVP is done when

**The headline check:** the user runs one real week of work from the app instead of `TODO.md` and Obsidian, and doesn't go back.

Each check below is something the user can try in the running app. A check counts only when it still holds after restarting the app.

### Pages and the Database
- [x] Every Page is a row of the one Database: id, Title, properties, body.
- [x] Opening a Page shows all Database properties at its top; empty ones fold under "+ N empty properties".
- [ ] The body edits like Notion, with Markdown shortcuts (`#`, `-`, `[]`, `>`, ```` ``` ````): headings, lists, toggles, checklists, quotes, code, tables, and pasted images.
- [x] Typing `@` links to any Page by Title or id; the link opens it.
- [x] Each Page lists, at its bottom, the Pages whose bodies link to it ("Linked from").
- [ ] A Sub-page inserted in a body shows as a clickable link. It is a Page in the Database with no Type until given one.
- [x] Deleting a Page moves it to Trash; it can be restored, and Trash empties after 30 days.

### Properties
- [x] Add a column from a View and choose its kind: text, number, date, Select (one or several), Status, person, relation, checkbox, URL.
- [x] Select and Status options can be added on the spot from a cell. Each Status option belongs to one of three groups: not started, in progress, done.
- [x] People are one list; a new person can be added from a cell, and a cell can hold several people.
- [x] `id`, `created` and `last edited` are automatic and can't be edited.

### Types, Views and Sections
- [x] Types can be created, renamed and deleted. A Page can have several Types, but never both Epic and Story.
- [x] A View filters the Database (several conditions, AND), sorts, groups by a Select or Status, and shows, hides, reorders and resizes columns. Table layout only.
- [x] A Page added inside a View takes that View's filter values (added under Meetings → Type is Meeting).
- [ ] A Section is a Page in the sidebar whose body holds Views as blocks, stacked in one column, with text around them.
- [ ] First run creates the default Sections, Types and Views below, and all of them can be edited or deleted.

| Section | Type | Columns |
|---|---|---|
| Documentation | Document | Type, Tags, Status (draft, published), Created |
| Meetings | Meeting | Date, Attendees, Note type |
| Manuals | Manual | Tags, Status, Last edited |
| Action items | Action item | Eisenhower priority, Status, Due date, From |
| Backlog / Sprints | Epic, Story | Id, Status, Points, Sprint, Epic, Assigned to, Created, Branches |

### Action items (Eisenhower)
- [x] The Action items Section shows five headed Views in one column: Important & urgent, Important & not urgent, Urgent & not important, Not important & not urgent, then No priority.
- [x] Each View shows Action items with that priority only. Done items are hidden behind a "show done" toggle.

### Tasks
- [x] Epics and Stories get visible ids WS-1, WS-2… from one shared counter.
- [x] A Story relates to at most one Epic. An Epic shows the sum of its Stories' points.
- [x] Dragging a Story above another changes its Rank, and the order holds.
- [x] Sprints are off until the user creates the first one: the Sprints Section is always in the sidebar and shows "Create your first sprint"; the Sprint column appears once a Sprint exists.
- [x] A Sprint has a name and start and end dates, prefilled at 2 weeks. Sprints can't overlap. A Story's Sprint column shows current, past, future or Backlog.
- [x] When a Sprint that has ended still has unfinished Stories, the app offers to move them to the next Sprint, or to the Backlog if there is none. Nothing else happens automatically.

### Git
- [x] Settings list local repos, starting with dinner-table and workspace.
- [ ] A Story shows every local branch whose name contains its id (case-insensitive), refreshed when the Story opens. A branch links to GitHub when its repo has a GitHub remote; the link is built from the remote's address, with no API.
- [x] A "copy branch name" button on a Story copies `ws-12-short-title`.

### Moving around
- [x] Cmd+O finds any Page by Title or id.
- [x] Several Pages are open as tabs across the top, and you can switch between them.
- [x] A left sidebar shows the Sections. The look follows `docs/design/DESIGN.md`: dark olive by default, a light theme in settings.

### Running and backup
- [ ] The app starts at login as a background service and opens at a `localhost` address, also installable as a Chrome web app.
- [ ] All data, images included, is in `~/WorkspaceData/workspace.db`.
- [ ] Litestream replicates every change to the user's Cloudflare R2 bucket. Deleting the local file and restoring from R2 brings everything back.
- [ ] A nightly Markdown export, one file per Page with properties at the top, is pushed to a private GitHub repo.

## Before building the UI

Done 2026-12-05: mockups approved; the look is in [`docs/design/DESIGN.md`](design/DESIGN.md), the screens in `docs/design/mockups/`. The Backlog also has a "New epic" button.

## Not in the MVP

Board, calendar and other layouts · a second Database · full-text search in bodies · multi-select as its own kind (Select covers it) · file attachments and embeds · multi-column layouts · import from Markdown or Obsidian · a Daily Type · GitHub API, pull requests, remote branches · iPhone · other users or logins · a "created by" property · a required-property flag.

## First full version (after the MVP)

Board layout (Status columns, for a sprint board); calendar layout; full-text search; GitHub pull requests and remote branches with a token; an iPhone quick-add; templates; AI drafts of documents.
