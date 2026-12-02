# Saituri 9000

Expense splitting for small groups. React SPA (`src/frontend`) and a Hono API (`src/backend`) sharing types and Zod
schemas from `src/common`. Prisma 7 with PostgreSQL. Commands are in `package.json`; setup is in `readme.md`.

## Production safety

A long-running production install runs `saituri-compose.yaml` and keeps its data in the named volume `db`. Every change
must keep that install upgradable in place with its existing data:

- Keep the compose file name, service names, volume name and the `postgres:15-alpine` major version as they are. A
  rename starts an empty database, and a new Postgres major won't start on the old data directory.
- The container runs `prisma migrate deploy` on start. Schema changes go in a new migration in `db/migrations`;
  applied migration files stay byte-for-byte unchanged.

## Backend runs TypeScript without a compiler

Node runs `src/backend` with its built-in type stripping; `tsc` only type-checks and builds the production bundle.
Code in `src/backend` and `src/common` must therefore be erasable TypeScript:

- Relative imports end in `.ts` (`import { x } from "./context.ts"`). Frontend-only code uses extensionless imports.
- Types are imported with `import type`, and only erasable syntax is used: union types instead of enums, explicit
  fields assigned in the constructor instead of parameter properties.
- `pnpm tsc:check` also checks the backend with NodeNext resolution, which catches imports Node can't resolve.

## Database

- The Prisma client is generated into `src/backend/generated` (gitignored): run `pnpm db:generate-client` after
  installing or changing `db/schema.prisma`.
- `createPrismaClient` in `src/backend/context.ts` forces the session time zone to UTC. The pg adapter drops the
  offset of `timestamptz` values, so without it every timestamp shifts by the database server's time zone.
- Prisma doesn't load `.env` itself; `prisma.config.ts` and the dev script load it.
- Money amounts are integer cents.

## API conventions

- Request bodies are validated with `jsonBody(schema)` from `src/backend/hono.ts`, using Zod schemas from `src/common`.
- JSON responses use `satisfies DbType<...>` against the response types in `src/common/api.ts`, which keeps backend
  and frontend in sync at compile time.
- UI text is in Finnish.

## Verifying changes

Run `pnpm lint:check`, `pnpm tsc:check` and `pnpm test:unit` (Node's test runner, for `*.test.ts` files);
`pnpm test:e2e:ci` runs the Playwright suite against a Dockerized test
database. It covers members, the main expense flow (splitting, editing, settling debts) and, in `api.test.ts`, API
rules the UI can't reach; check other changes to expense groups, expenses and payments in the running app as well.
