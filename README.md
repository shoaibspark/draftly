# Draftly

A focused, collaborative document workspace inspired by Google Docs. Draftly lets a
small team write, format, import, and share documents with clear, server-enforced
permissions. It is an independent implementation built for a technical assessment —
not a copy of another product.

![Stack](https://img.shields.io/badge/stack-Next.js%2016%20%7C%20TypeScript%20%7C%20PostgreSQL-1f2937)

## Product overview

Draftly is a modern SaaS-style writing surface: a calm dashboard for your documents,
a comfortable rich-text editor that saves automatically, file import for existing
work, and sharing with viewer/editor roles. Every document request is authorized on
the server — a viewer cannot change content, and an unrelated account cannot read a
private document even by guessing its URL.

## Features

- **Demo authentication** with three seeded accounts, no passwords, and secure
  server-managed session cookies (token stored as a SHA-256 hash, httpOnly, SameSite).
- **Dashboard** with a welcome heading, title search, owned and shared document
  sections, owner / last editor / last modified / sharing indicators, and row actions.
- **Rich-text editor** built on Tiptap: headings H1–H3, paragraphs, bold, italic,
  underline, bullet and numbered lists, blockquotes, links, text alignment, undo/redo,
  word count, and a comfortable page canvas.
- **Structured JSON persistence** — Tiptap JSON is stored in PostgreSQL; rendered HTML
  is never the source of truth.
- **Debounced autosave** with explicit `Saving…`, `Saved`, and failure states, a single
  in-flight request, queued latest edits, and optimistic version checks that reject
  stale writes with `409` instead of clobbering newer content.
- **File import** for `.txt`, `.md` / `.markdown`, and `.docx`, with server-side
  extension checks, magic-byte checks for Word documents, a 5 MB limit, and conversion
  into editable Tiptap content.
- **Document sharing** with owner, viewer, and editor roles; owner-only permission
  management; collaborator search over seeded accounts; revoke access; visible sharing
  indicators.
- **Polished UX**: shadcn/ui components, responsive layout, collapsible sidebar, mobile
  drawer, light/dark themes, empty states, loading skeletons, confirmation dialogs,
  inline validation, and Sonner notifications.
- **Automated tests** covering permissions, sharing rules, stale-write protection, and
  formatting round-trips.

## Technology stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Cache Components, Turbopack) |
| Language | TypeScript (strict) |
| UI | shadcn/ui primitives (Radix), Tailwind CSS v4, Lucide React |
| Editor | Tiptap 3 (`StarterKit`, `Underline`, `Link`, `Placeholder`, `TextAlign`) |
| Database | PostgreSQL |
| ORM | Prisma 7 with the PostgreSQL driver adapter |
| Auth | Seeded demo accounts + server-managed session cookies |
| Validation | Zod 4 |
| Forms | React Hook Form + `@hookform/resolvers` |
| Notifications | Sonner |
| Imports | `mammoth` for DOCX, a small local Markdown reader |
| Tests | Vitest 5 (integration tests against an isolated database) |

## Prerequisites

- Node.js 20.9+ (developed on Node 22)
- npm 10+
- A PostgreSQL 14+ database (local, Docker, Neon, Supabase, Vercel Postgres, …)

## Environment variables

Copy `.env.example` to `.env` and adjust the values:

```bash
DATABASE_URL="postgresql://user:password@host:5432/draftly?sslmode=require"
TEST_DATABASE_URL="postgresql://user:password@host:5432/draftly-test?sslmode=require"
```

- `DATABASE_URL` — the application database (required).
- `TEST_DATABASE_URL` — a **separate** database used only by `npm test`. The test
  suite refuses to run unless this URL contains `-test`.

`prisma.config.ts` loads `.env` via `dotenv`, and Next.js loads `.env` automatically for
the app. No secrets are exposed to the browser.

## Installation

```bash
npm install
```

`npm install` runs `prisma generate` (via `postinstall`) so the typed Prisma client
exists before the first build.

## Database migration and seed

```bash
# Apply migrations
npx prisma migrate deploy

# Create the demo users, documents, and sharing relationships
npm run db:seed

# Optional: apply migrations in development and create new ones
npx prisma migrate dev
```

The seed is idempotent and creates the three demo accounts plus four documents:

| Document | Owner | Shared with |
| --- | --- | --- |
| Product Strategy 2026 | Alex Morgan | Sarah Chen — Editor |
| Engineering Roadmap | Alex Morgan | James Wilson — Viewer |
| Marketing Campaign Notes | Sarah Chen | — |
| Q4 Planning | James Wilson | — |

## Local development

```bash
npm run dev
```

Open <http://localhost:3000>. You will land on the demo account picker.

### Troubleshooting stale styles

If the interface looks unstyled or theme changes have no visible effect after editing
`globals.css`, the dev server may be serving cached CSS. Stop the dev server, delete the
`.next` directory, and start it again:

```bash
rm -rf .next && npm run dev
```

Avoid running `next build` in the same directory while `next dev` is running — both use
`.next`, and a concurrent build can leave the dev server serving old or missing CSS.

### Demo accounts

| Name | Email | Purpose |
| --- | --- | --- |
| Alex Morgan | `alex@draftly.demo` | Owner account |
| Sarah Chen | `sarah@draftly.demo` | Collaborator — Editor on *Product Strategy 2026* |
| James Wilson | `james@draftly.demo` | Collaborator — Viewer on *Engineering Roadmap* |

No password is required. Use the profile menu at the bottom of the sidebar to switch
accounts at any time.

## Test commands

Create an isolated test database first (the suite never touches `DATABASE_URL`):

```bash
createdb draftly_test          # or: CREATE DATABASE "draftly-test";
# set TEST_DATABASE_URL to that database, ending in "-test"
npm test                       # Vitest: migrations + permission/persistence suites
npm run test:watch             # watch mode
```

The Vitest setup applies migrations to `TEST_DATABASE_URL` before running, cleans
tables between tests, and aborts if the URL does not look like a test database.

Other checks:

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Deployment (Vercel + hosted PostgreSQL)

The app is Vercel-compatible and needs no server state beyond PostgreSQL.

1. Provision a hosted PostgreSQL database (Neon, Supabase, Vercel Postgres, RDS) and
   copy its pooled connection string.
2. Import the repository into Vercel.
3. Set `DATABASE_URL` (and `TEST_DATABASE_URL` if you want to run tests there) in the
   project's environment variables.
4. Deploy. Vercel runs the `vercel-build` script, which applies pending migrations
   and then builds:

   ```json
   "vercel-build": "prisma migrate deploy && next build"
   ```

   `postinstall` generates the Prisma client automatically.
5. Seed the demo accounts once against the production database:

   ```bash
   DATABASE_URL="postgres://…" npm run db:seed
   ```

6. Session cookies are marked `secure` in production, so the deployment must be served
   over HTTPS (Vercel provides this).

Alternatively, run the build manually with any Node host:

```bash
npm ci
npx prisma migrate deploy
npm run build
npm start
```

## Project structure

```
prisma/                 schema, migrations, seed
src/app/                App Router pages and route handlers
  (app)/documents       dashboard and editor routes
  (app)/shared|recent   shared and recent libraries
  api/                  auth, documents, shares, users, import
src/components/         UI primitives + product components
src/lib/                db, auth, permissions, services, validation, content import
src/generated/prisma/   generated Prisma client (gitignored)
tests/                  Vitest integration tests
```

## Further documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — design, authorization model, autosave strategy.
- [AI_WORKFLOW.md](./AI_WORKFLOW.md) — how AI tools were used and how work was verified.
- [SUBMISSION.md](./SUBMISSION.md) — scope, demo details, limitations, next steps.
