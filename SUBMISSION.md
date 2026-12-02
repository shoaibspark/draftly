# Draftly — Submission

## Completed features

**Core workflow**
- Demo login with three seeded accounts, a polished account picker, and account switching
  from the profile menu.
- Secure server-managed sessions: random 32-byte token, SHA-256 hash stored in `Session`,
  httpOnly / SameSite=Lax / Secure-in-production cookie, 7-day expiry.
- Dashboard with welcome heading, search, New Document, file import, owned and shared
  document sections, owner, last editor, last modified, sharing indicator, role badge, and
  row actions.
- Document creation with automatic ownership and a sensible default title.
- Document editing with Tiptap: H1–H3, paragraphs, bold, italic, underline, bullet and
  numbered lists, blockquotes, links (with URL validation), text alignment, undo/redo.
- Structured Tiptap JSON persisted to PostgreSQL (not rendered HTML).
- Debounced autosave (900 ms) with explicit saving/saved/error states, a single in-flight
  request, queued latest content, `⌘S` flush, unload warning, and optimistic version
  checks with `409` stale-write rejection.
- Rename, delete with confirmation, title search, recently-updated ordering.

**Sharing and security**
- Owner / Editor / Viewer permissions stored as `DocumentShare` rows.
- Sharing dialog: owner, collaborator search over seeded accounts, add as Viewer or
  Editor, change permission, revoke, role explanations.
- Server-side authorization on every document and sharing endpoint via one reusable
  access helper; viewer writes return 403, unrelated users receive 404, unauthenticated
  requests return 401, and owner-only actions are enforced.
- Unique `(documentId, userId)` constraint, cascade deletes, indexed queries, and
  transactional sharing mutations.

**Import**
- `.txt`, `.md` / `.markdown`, and `.docx` import with server-side type and size validation
  (5 MB), DOCX magic-byte checking, Markdown structure conversion, DOCX HTML conversion,
  and redirect to the created document.

**UX and quality**
- Responsive layout: collapsible sidebar on desktop, Sheet drawer on mobile.
- Light and dark themes, tooltips, empty states, loading skeletons, disabled submit
  states, Sonner notifications, friendly 404 and error pages.
- Zod validation and React Hook Form (rename, share flows), typed API client, and no raw
  database errors surfaced to users.

**Testing and tooling**
- Vitest integration suite (11 tests) against an isolated database, plus an HTTP journey
  script for the running app.
- Strict TypeScript, ESLint, production build all passing.
- README, ARCHITECTURE, AI_WORKFLOW, and this submission document.

## Partially completed features

- **DOCX import** preserves headings, basic emphasis, and lists through `mammoth` +
  Tiptap. Tables, images, and complex Word styles are simplified or dropped.
- **Search** covers document titles only; body full-text search is not implemented.
- **Trash** is not implemented; deletion is permanent and confirmed by an Alert Dialog.
- **Playwright** end-to-end tests were not written. Critical flows were verified with HTTP
  requests instead (see below).

## Demo accounts

| Name | Email | Role / access |
| --- | --- | --- |
| Alex Morgan | `alex@draftly.demo` | Owner of *Product Strategy 2026* and *Engineering Roadmap*; Product Lead |
| Sarah Chen | `sarah@draftly.demo` | Editor on *Product Strategy 2026*; owns *Marketing Campaign Notes* |
| James Wilson | `james@draftly.demo` | Viewer on *Engineering Roadmap*; owns *Q4 Planning* |

No password is required. Switch accounts from the bottom of the sidebar.

## Local setup

```bash
# 1. Install dependencies (also generates the Prisma client)
npm install

# 2. Configure .env
#    DATABASE_URL=postgresql://...
#    TEST_DATABASE_URL=postgresql://...   (database name must contain "-test")

# 3. Create the schema and demo data
npx prisma migrate deploy
npm run db:seed

# 4. Run
npm run dev            # http://localhost:3000

# Checks
npm test               # Vitest integration tests (isolated DB)
npm run lint
npx tsc --noEmit
npm run build
```

## Verification results

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Pass |
| `npm run lint` | Pass (0 errors, 0 warnings) |
| `npm run build` | Pass (Next.js 16, 15 routes; authenticated routes dynamic) |
| `npm test` | Pass — 11/11 tests in 1 file |
| HTTP journey script | Pass — 34/34 assertions, including 401/403/404/409 responses, imports, page rendering, and delete rules |
| DOCX import | Verified with a valid `.docx` fixture; H1 heading, bold run, and paragraphs imported as structured JSON |
| Markdown import | Verified; heading, bold mark, and bullet list preserved |

Browser-level visual review was not performed; the responsive and dark-mode UI was
implemented but not inspected in a browser by the agent.

## Deployment

- **Live deployment URL:** _not deployed in this environment — placeholder:_
  `https://draftly.example.com`
- **Walkthrough video URL:** _placeholder:_ `https://example.com/draftly-walkthrough`

Remaining manual steps:

1. Provision a hosted PostgreSQL database and set `DATABASE_URL` (plus TLS parameters if
   required by the provider).
2. Import the repository into Vercel. The `vercel-build` script runs
   `prisma migrate deploy && next build`; `postinstall` runs `prisma generate`.
3. Run `DATABASE_URL="…" npm run db:seed` once to create the demo accounts and documents.
4. Open the deployment over HTTPS (session cookies are `Secure` in production) and sign in
   with a demo account.

## Known limitations

- Demo authentication is passwordless by design; there is no registration, password reset,
  OAuth, session rotation, or rate limiting.
- No real-time collaboration, comments, suggestions, version history, folders, or trash.
- No public link sharing; access requires an explicit collaborator row.
- Title-only search; no full-text search across document bodies.
- Optimistic concurrency prevents silent overwrites but does not merge concurrent edits;
  a second writer's retry wins.
- Imported DOCX formatting is intentionally simplified; images and tables are dropped.
- Session cookies depend on HTTPS in production for the `Secure` flag.
- No Playwright suite and no visual/browser review were completed within the time box.

## What would be implemented next

1. **Playwright smoke tests** for login → create → format → autosave → share → viewer
   denial, run in CI against an ephemeral database.
2. **Real-time co-editing** using Tiptap's collaboration extension with Yjs and a
   WebSocket provider, replacing the version-check retry with CRDT merging.
3. **Document body search** with PostgreSQL full-text search (`tsvector` + GIN index).
4. **Trash and restore** with soft deletes and retention, plus restore UI.
5. **Richer import/export** — DOCX/PDF export, image handling, and closer Word fidelity.
6. **Production hardening** — rate limiting, CSRF tokens, session rotation, audit logs for
   sharing changes, and optional password/OAuth authentication.
