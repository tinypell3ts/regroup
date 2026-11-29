# 0001. Use Bun for packages, scripts and tests

- **Status:** Accepted
- **Date:** 2026-11-29

## Context

The repo will hold three TypeScript packages: the Tauri app's front end, the Cloudflare Worker, and a shared core with the sync and scheduling rules. They need one package manager with workspaces, a script runner, and a test runner fast enough to run on every commit. The human already uses Bun in other projects.

## Decision

- Bun is the package manager, with Bun workspaces for `apps/*` and `packages/*`, and one `bun.lock` at the root.
- Scripts run with `bun run`. Tools that ship as packages run through it too: the Tauri CLI, Wrangler, Vite and the shadcn CLI.
- Tests run with `bun test`, files next to the code as `*.test.ts`.
- One root script, `bun run check`, typechecks every package and then runs every test. It must pass before every commit.

## Alternatives considered

- **pnpm** — mature workspaces and the default in most Tauri and Cloudflare guides, but a second toolchain to learn here, with Vitest added for tests.
- **npm** — slower installs and weaker workspace support.

## Consequences

- `bun test` doesn't run code inside Cloudflare's Workers runtime (Cloudflare's own test pool is built on Vitest). So the Worker stays thin: its logic lives in `packages/core` and is tested with `bun test`, and the Worker itself is checked by running it with `wrangler dev`.
- Some Tauri and Cloudflare docs give npm or pnpm commands; translate them to Bun.
- The Rust side of the Tauri app is built and tested with Cargo, as any Tauri app is. Bun only drives it.
