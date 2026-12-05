# Node's built-in SQLite and TypeScript, no ORM, no server build

The server uses Node 26's `node:sqlite` with plain SQL behind a small repository module, runs its TypeScript directly (Node strips types), and tests with `node --test`. This removes a native driver (better-sqlite3), an ORM (Drizzle), a build step and a test framework from the stack; the data model is one Pages table with JSON properties, which an ORM helps little with. Litestream works with any SQLite file in WAL mode. Decided 2026-12-05 while scaffolding.

## Considered Options

- **better-sqlite3 + Drizzle + Vitest** (the evaluation's proposal): more dependencies and a native build for no gain at this size.
- **pnpm**: not installed, and Node 26 no longer ships corepack; npm workspaces do the same job.
