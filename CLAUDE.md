# KR Villa Backend — Coding Rules

This file holds only the rules we follow while writing code.
What we are building, the data model and the phases live in `plan.md`. Read it before starting any task.

## Working agreement
- Do not change code or files unless the owner (Mahdi) asks for it.
- Everything in this repo is written in English: code, table names, field names, comments, commit messages, docs.
- The owner must be able to read and understand every file later. If a piece of code is hard to follow, rewrite it simpler.
- `plan.md` exists in both repos (`krvilla_backend` and `krvilla_frontend`) and must stay identical. Whenever the plan changes, update `plan.md` in both repos in the same piece of work, and tell the owner that both were updated.

## Stack
- Node.js + Express + TypeScript (strict mode)
- Prisma ORM + PostgreSQL (Neon)
- Auth: JWT stored in an httpOnly cookie (never localStorage)
- Validation: Zod on every request body, query and param
- API docs: Swagger (OpenAPI 3.1), generated from the Zod schemas with `@asteasolutions/zod-to-openapi`, shown with `swagger-ui-express` at `/docs`. Served in every environment, but only to a logged-in admin; anyone else is sent to `/docs/login`.
- Package manager: pnpm only. Never use npm or yarn, and never commit `package-lock.json`. Commit `pnpm-lock.yaml`.

## Folder structure
```
src/
  app.ts                 Express app setup (middleware, routes)
  server.ts              Starts the server
  config/                env loading and validation, app settings
  lib/                   prisma client, jwt helpers, telegram client, pdf helpers
  middleware/            auth, role check, error handler, request validation
  routes/index.ts        main router: lists every module's router, mounted at /api/v1
  modules/<name>/        one folder per feature (see plan.md for the list)
  modules/docs/          builds and serves the Swagger page
  types/                 shared TypeScript types
prisma/
  schema.prisma          generator and datasource only
  enum.prisma            all enums
  <feature>.prisma       one file per model or small group of related models (user.prisma, tenancy.prisma)
  migrations/
```
Each module folder holds: `*.route.ts` (URLs only, exports the module's router), `*.controller.ts` (reads request, sends response), `*.service.ts` (business logic), `*.repository.ts` (all Prisma queries, all `select` lives here), `*.validation.ts` (Zod), `*.docs.ts` (Swagger entries for the module's endpoints). Routes never contain logic. Controllers only call services. Services never touch `req`, `res` or Prisma directly; they call repositories. Repositories contain no business logic.

## API URLs
- Every endpoint lives under `/api/v1`, including `/api/v1/health`. `app.ts` mounts the main router once.
- Each module has its own `*.route.ts`. The main router `src/routes/index.ts` lists them all; a new module adds one line there.
- `/docs` is not versioned. Swagger paths are written in full, e.g. `/api/v1/health`.
- The API version is not the project version. Move to `/api/v2` only when a change breaks existing clients.

## API docs (Swagger)
- Every endpoint is documented in its module's `*.docs.ts`. Request and response shapes reuse the Zod schemas from `*.validation.ts`. Never copy a shape by hand and never write OpenAPI JSON by hand.
- After every backend change that adds or changes a route, request, response, status code or error, update the Swagger docs in the same piece of work. Docs that do not match the code count as a bug.
- A new module registers its docs with one line in `modules/docs/docs.service.ts`.

## Code rules
- Small functions that do one thing, with clear names. No clever tricks.
- No spaghetti: no deep nesting, no huge files. If a file passes ~200 lines, split it.
- No `any`. Type everything.
- No dead code, no commented-out code, no unused packages.
- Handle errors in one place (the error middleware). Throw typed errors from services.
- No secrets in code. Every secret comes from `.env`, validated at startup.
- Add a short comment only where the reason is not obvious.

## Database rules
- **Always use `select`. Never use `include`.** Reason: `include` pulls every column and can leak `passwordHash` or document keys. Select only the fields the response needs.
- Every table has `id`, `createdAt`, `updatedAt`.
- Relations use foreign keys with an explicit `onDelete`. Normalize: one fact lives in one place.
- Money is stored as an integer number of taka (`Int`). Never `Float`.
- Uniqueness is enforced by the database, not only by code.
- Index every foreign key and every column we filter by.
- Status and role fields are enums, not free text.
- Money records are never deleted. Fix mistakes with a correcting entry and write an AuditLog row.
- Anything that writes more than one money-related row runs inside a single `prisma.$transaction`.
- Derived values (remaining amount, Paid / Partial / Overdue, completion %) are calculated when read. Never stored.
- Dates are stored in UTC. Business logic about months and due dates uses Asia/Dhaka.
- Schema changes go through migrations: run the "Create migration" workflow, review and merge the SQL, then run the "Apply migrations" workflow. Never change tables by hand and never edit a migration that was already applied.

## Security rules
- Passwords hashed with bcrypt or argon2.
- JWT in httpOnly, Secure, SameSite cookie. Short expiry.
- Every route checks the role. Default is deny.
- Sensitive files (NID and similar) go to private storage. The database stores only the file key. Viewing uses short-lived links.
- Public links use a long random token.
- Never log passwords, tokens, NID data or full phone numbers.

## Checks
- Before saying a task is done: type-check passes, lint passes, and the changed endpoint was actually called once.
- Before saying a task is done: the Swagger page was opened and the changed endpoint shows the right request and response.
- Money logic must have unit tests.
