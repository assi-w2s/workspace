# Workspace

A personal, local web app that combines Notion-like docs with Jira-like tasks, built on one Database of Pages. Single user (the owner), Mac only.

## Read first, every session
1. [`docs/GOALS.md`](docs/GOALS.md): what "done" means. Unchecked boxes are the work.
2. [`GLOSSARY.md`](GLOSSARY.md): use its terms exactly, in code and in text (Page, Database, View, Section, Type, Property, Rank…). Avoid the words it lists under _Avoid_.
3. [`docs/adr/`](docs/adr/): settled decisions. Don't reopen them without new facts; if a decision changes, write a new ADR.

## How to work
- Take the initiative. Choose the next step that moves an unchecked goal the most, do it, verify it, and tick the box only when the check holds in the running app after a restart.
- Ask the owner only when a choice is theirs: product shape or behaviour not covered by GOALS or the glossary, money, accounts and keys, anything outward-facing. Everything else, decide and note it.
- When a new term or a hard-to-reverse decision comes up, update `GLOSSARY.md` or add an ADR in the same change (format: the `domain-modeling` skill).
- UI follows `docs/design/DESIGN.md` and the approved screens in `docs/design/mockups/`. Use the `ui-ux-pro-max` and `frontend-design` skills for UI.
- Test first where behaviour is logic (ranks, sprint status, point sums, branch matching, filters). Playwright covers the checks in GOALS.
- Licences: MIT, Apache-2.0, BSD, MPL-2.0 or public domain. Ask before adding anything else, and never add a service that sends the owner's content to a third party.

## Git
- Work on a branch per piece of work and commit freely, with clear messages.
- **Never push.** The owner always pushes to the remote. When work is ready, say which branch to push.

## Stack (ADR 0001, 0002, 0004)
React + Vite + TypeScript (npm workspaces) · Hono server on localhost · `node:sqlite` with plain SQL, TypeScript run directly by Node 26 (ADR 0004) · BlockNote core editor · TanStack Table · dnd-kit + fractional indexing · Litestream → Cloudflare R2 · `node --test` + Playwright.

Commands: `npm test` (logic tests), `npm run e2e` (Playwright, on a temporary database), `npm run dev` (server + web on :5317), `npm run service:install` / `service:uninstall` / `service:status` (the built app at login on :4317, as a LaunchAgent, plus the nightly export at 02:30), `npm run export` (Markdown export to the owner's private repo, remembered in `~/WorkspaceData/export`).

MCP: `scripts/mcp.ts` gives Claude Code in any project tools to read and change the Workspace (registered for the user as `my-workspace`). The tools call the running app's HTTP API, never the database file; the logic is in `src/mcp/workspace.ts`.

## Data
`~/WorkspaceData/workspace.db` is the owner's real data. Never delete, reset or migrate it destructively. Tests use a temporary database.
