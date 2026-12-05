# One database of Pages; Views filter it by Type

Every Page (doc, meeting, manual, action item, epic, story, untyped sub-page) is a row in a single database, and its Properties belong to that database. Sections show Views of it, each filtered at least by Type. This mirrors the user's existing Notion setup, keeps one set of values per Page even when it has several Types, and makes linking docs and tasks trivial. Decided 2026-12-05 in the grill session.

## Considered Options

- **A table per Type with its own columns** (proposed in round 2): rejected. A Page with two Types would hold two sets of values, and the four Eisenhower quadrants would have needed to share one table anyway.
