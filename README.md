# Draftly

A focused, collaborative document workspace inspired by Google Docs. Draftly lets a
small team write, format, import, and share documents with clear, server-enforced
permissions. It is an independent implementation built for a technical assessment —
not a copy of another product.

![Stack](https://img.shields.io/badge/stack-Next.js%2016%20%7C%20TypeScript%20%7C%20PostgreSQL-1f2937)

## Product screenshots

![Alex and Sarah editing the same document with live collaborator cursors](docs/screenshots/live-collaboration.png)

| Workspace dashboard | Version history |
| --- | --- |
| ![Draftly workspace with owned and shared documents](docs/screenshots/dashboard.png) | ![Document version history with preview and restore](docs/screenshots/version-history.png) |

| Comments | Import a document |
| --- | --- |
| ![Document comments from multiple collaborators](docs/screenshots/comments.png) | ![Import dialog for supported document formats](docs/screenshots/import.png) |

| Share a document | Choose collaborator permissions |
| --- | --- |
| ![Share dialog with the available demo accounts](docs/screenshots/sharing.png) | ![Permission menu with Viewer, Commenter, and Editor roles](docs/screenshots/sharing-permissions.png) |

## Product overview

Draftly is a modern SaaS-style writing surface: a calm dashboard for your documents,
a comfortable rich-text editor that saves automatically, file import for existing
work, and sharing with viewer, commenter, and editor roles. Every document request is
authorized on the server — a viewer cannot change content or post comments, a commenter
cannot edit the document body, and an unrelated account cannot read a private document
even by guessing its URL.

Advanced capabilities are deliberately scoped: document-level comments, automatic
version snapshots with restore, Markdown export, polling-based presence, and live
co-editing with collaborator cursors over authenticated SSE. The SSE collaboration
transport currently requires one running application instance.

## What works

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
- **Three server-enforced access levels** — Viewer (read the document and its
  comments), Commenter (read and add comments, cannot edit content), Editor (edit
  content and comment). The owner always retains full control.
- **Document comments** in a side panel: author, text, timestamp, resolved status,
  resolve/reopen, edit/delete for the author, moderation for the owner. Viewers can read
  the thread but not post. Comments are document-level, not attached to text ranges.
- **Version history** with automatic snapshots after meaningful changes, a preview of
  each snapshot, and restore. Restoring writes a new version and preserves the state it
  replaced.
- **Markdown export** generated from persisted Tiptap content, preserving headings,
  paragraphs, lists, links, bold, italic, underline, and blockquotes. PDF export is not
  implemented.
- **Presence awareness** using a documented polling fallback: 10-second heartbeats,
  30-second inactivity timeout, collaborator avatars, and “Sarah is editing” style
  indicators.
- **Live co-editing and cursors** using Yjs, Tiptap's collaboration extensions, and
  authenticated Server-Sent Events. Edits continue to persist through the regular
  debounced document save path.
- **File import** for `.txt`, `.md` / `.markdown`, and `.docx`, with server-side
  extension checks, magic-byte checks for Word documents, a 5 MB limit, and conversion
  into editable Tiptap content.
- **Polished UX**: shadcn/ui components, responsive layout, collapsible sidebar, mobile
  drawer, light/dark themes, empty states, loading skeletons, confirmation dialogs,
  inline validation, and Sonner notifications.
- **Automated tests** (20 Vitest integration tests) covering core and advanced
  permissions, stale-write protection, formatting round-trips, comment access, version
  restoration, Markdown export, and presence expiry.

## Demo accounts

Choose an account from the sign-in screen; no password is required. These accounts are
created by `npm run db:seed`:

| Name | Email | Seeded access |
| --- | --- | --- |
| Alex Morgan | `alex@draftly.demo` | Owns *Product Strategy 2026* and *Engineering Roadmap*; owner of any document Alex creates |
| Sarah Chen | `sarah@draftly.demo` | Editor on *Product Strategy 2026*; owns *Marketing Campaign Notes* |
| James Wilson | `james@draftly.demo` | Viewer on *Engineering Roadmap*; owns *Q4 Planning* |

Use the profile menu at the bottom of the sidebar to switch accounts. The owner can
change collaborators between Viewer, Commenter, and Editor in the sharing dialog.

## Try sharing in 30 seconds

1. In a normal browser window, sign in as **Alex Morgan**, create a document, and click
   **Share**. Add **Sarah Chen** as an *Editor* or *Viewer*.
2. In a private window or another browser, sign in as **Sarah Chen**. The document
   appears under **Shared with me** with Alex shown as its owner.
3. Open it as Sarah: an *Editor* can change the content and see autosave; a *Viewer*
   sees a read-only editor. The *Commenter* role can comment without editing the body.
4. Sign in as **James Wilson** and open the same URL. Draftly shows **Document not
   found** because James has no access to this new document; its contents are not
   disclosed.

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
| Export | `@tiptap/html` + `turndown` (Markdown) |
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

# Create the demo users, documents, baseline versions, and sharing relationships
npm run db:seed

# Optional: apply migrations in development and create new ones
npx prisma migrate dev
```

The seed is idempotent and creates the three demo accounts plus four documents. Each
seeded document gets a baseline version snapshot (version 1) for the history panel.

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

### Trying the advanced features

- **Comments** — open *Product Strategy 2026* as Alex or Sarah, click the comment icon
  in the document header, and post a comment. Resolve it, reopen it, edit it, or delete
  it from the comment’s action menu. As James (viewer on *Engineering Roadmap*) the panel
  is read-only.
- **Commenter role** — as Alex, open Share on *Engineering Roadmap* and change James from
  Viewer to Commenter. He can now post comments but still cannot edit content.
- **Version history** — edit a document, wait for the save, then open the history icon.
  Snapshots are created at most once every five minutes (plus the initial version), so
  make a change and use the panel to preview the baseline. Restore is available to the
  owner and editors; it creates a new version.
- **Export** — click **Export** in the document header to download a `.md` file generated
  from the persisted document.
- **Presence** — open the same document in two browser profiles/incognito windows. The
  header shows the other account as viewing or editing within about ten seconds. Presence
  expires after thirty seconds of inactivity.
- **Live co-editing** — open the same document as Alex and Sarah in separate browser
  profiles. Sarah must have Editor access. After the initial sync, type or move the
  selection in either window to see content and cursor updates in the other.

### Troubleshooting stale styles

If the interface looks unstyled or theme changes have no visible effect after editing
`globals.css`, the dev server may be serving cached CSS. Stop the dev server, delete the
`.next` directory, and start it again:

```bash
rm -rf .next && npm run dev
```

Avoid running `next build` in the same directory while `next dev` is running — both use
`.next`, and a concurrent build can leave the dev server serving old or missing CSS.

## Test commands

Create an isolated test database first (the suite never touches `DATABASE_URL`):

```bash
createdb draftly_test          # or: CREATE DATABASE "draftly-test";
# set TEST_DATABASE_URL to that database, ending in "-test"
npm test                       # Vitest: migrations + permission/advanced suites
npm run test:watch             # watch mode
```

The Vitest setup applies migrations to `TEST_DATABASE_URL` before running, cleans
tables between tests, and aborts if the URL does not look like a test database. There are
20 integration tests across `tests/permissions.test.ts` and `tests/advanced.test.ts`.

Other checks:

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Deployment (Render)

The current deployment is served at <https://draftly.shoaibnazir.dev>. Render runs this
Next.js app as a **Node web service**, not as serverless functions. This matters because
the current SSE client registry and live Yjs document state are in process memory.

For a Render Web Service:

- **Build command:** `npm ci && npx prisma migrate deploy && npm run build`
- **Start command:** `npm start`
- **Environment:** set `DATABASE_URL` to the hosted PostgreSQL connection string and
  `NODE_ENV=production`. Set `TEST_DATABASE_URL` only when running tests.
- Run `npm run db:seed` once against the production database to create the demo users
  and documents.
- Attach the custom domain `draftly.shoaibnazir.dev` and enforce HTTPS; production
  session cookies are marked `Secure`.
- Keep a single service instance for the current in-memory SSE collaboration layer.
  Multiple instances or serverless fan-out need shared Yjs persistence and a pub/sub
  transport (for example Redis) before horizontal scaling.

## Project structure

```
prisma/                 schema, migrations, seed
src/app/                App Router pages and route handlers
  (app)/documents       dashboard and editor routes
  (app)/shared|recent   shared and recent libraries
  api/                  auth, documents, shares, comments, versions, presence, export,
                        users, import
src/components/         UI primitives + product components
  editor/               editor, toolbar, comments panel, version history, presence
src/lib/                db, auth, permissions, roles, services, validation, export
src/generated/prisma/   generated Prisma client (gitignored)
tests/                  Vitest integration tests (core + advanced)
```

## What’s incomplete or intentionally cut

| Not built or limited | Current scope and trade-off |
| --- | --- |
| Multi-instance / serverless collaboration | Live Yjs updates and cursor awareness use in-memory SSE state and require one Node service instance. Horizontal scaling needs shared collaboration state and pub/sub. |
| Production identity and invitations | Sign-in uses seeded demo accounts without passwords or OAuth. Sharing is limited to accounts already in the app; there are no email invitations or public links. |
| Anchored comments and suggestions | Comments are document-level threads; comments tied to text ranges and suggestion mode are out of scope. |
| Rich media and advanced export | Imports support `.txt`, `.md` / `.markdown`, and `.docx`; standalone attachments and PDF export are not implemented. |
| Larger workspace features | Folders, trash, and full-text search across document bodies are not implemented. |

These are deliberate scope cuts for the assessment; the next improvements would be
shared collaboration infrastructure for multi-instance deployment, followed by
text-anchored comments and production authentication. See [SUBMISSION.md](./SUBMISSION.md)
for the broader trade-offs and next steps.

## Further documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — design, authorization model, autosave, versions,
  comments, presence, export.
- [AI_WORKFLOW.md](./AI_WORKFLOW.md) — how AI tools were used and how work was verified.
- [SUBMISSION.md](./SUBMISSION.md) — scope, demo details, limitations, next steps.
