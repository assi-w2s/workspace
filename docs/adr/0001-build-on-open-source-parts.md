# Build our own app on open-source libraries, not a fork

No open-source tool covers both halves of the MVP: one store where every row is a page whose type decides its table, plus sprints, epics over stories, id prefixes and a branch link. So we build a local web app on libraries (BlockNote, TanStack Table, dnd-kit) instead of forking AppFlowy or running Plane next to it. Decided by the user on 2026-12-04, from the evaluation in `docs/evaluation.html`.

## Considered Options

- **Fork AppFlowy**: the closest on docs and databases, but it's Flutter + Rust, and sprints, epics and ids would have to go into its core. Every upstream release would need merging. About twice the effort.
- **Plane Pro + AppFlowy as two apps**: about $72 a year and a day of setup, but docs and tasks can't link, and epics and the GitHub link sit on Plane's paid tier (open-core "small letters").
