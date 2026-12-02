# Draftly — Submission

## Fully implemented features

### Core workflow

- Demo login with three seeded accounts, a polished account picker, and account switching
  from the profile menu.
- Secure server-managed sessions: random 32-byte token, SHA-256 hash stored in `Session`,
  httpOnly / SameSite=Lax / Secure-in-production cookie, 7-day expiry.
- Dashboard with welcome heading, title search, New Document, file import, owned and
  shared document sections, owner, last editor, last modified, sharing indicator, role
  badge, and row actions.
- Document creation with automatic ownership and a sensible default title.
- Document editing with Tiptap: H1–H3, paragraphs, bold, italic, underline, bullet and
  numbered lists, blockquotes, links (with URL validation), text alignment, undo/redo.
- Structured Tiptap JSON persisted to PostgreSQL (not rendered HTML).
- Debounced autosave (900 ms) with explicit saving/saved/error states, a single in-flight
  request, queued latest content, `⌘S` flush, unload warning, and optimistic version
  checks with bounded backoff retries when collaborators save concurrently.
- Rename, delete with confirmation, title search, recently-updated ordering.

### Sharing and permissions

- **Three server-enforced access levels**: Viewer, Commenter, Editor, plus the owner.
  - Viewer: read the document and its comments; cannot edit content or comment.
  - Commenter: read and add/resolve comments; cannot edit content.
  - Editor: read, comment, and edit content.
  - Owner: full control, including sharing, deletion, and comment moderation.
- Sharing dialog lists each collaborator's permission, lets the owner change between all
  three levels, revoke access, and search seeded accounts. The owner always retains full
  control and cannot be removed.
- The editing toolbar is rendered inside a natively disabled `<fieldset>` for viewers and
  commenters; the title becomes static, and the editor is non-editable.
- Server authorization on every document, share, comment, version, presence, export,
  and collaboration endpoint through one reusable access helper. Viewer/commenter writes
  return 403, unrelated users receive 404, unauthenticated requests return 401, and
  owner-only actions are enforced.
- Unique `(documentId, userId)` constraint, cascade deletes, indexed queries, and
  transactional sharing mutations.
- Database enum, Zod schemas, role helpers, UI labels, and tests updated for the third
  tier.

### Document comments

- Dedicated comments side panel with author, text, created timestamp, and resolved status.
- Post comments, resolve/reopen, edit and delete your own comments; the document owner
  can moderate (edit or delete) any comment.
- Viewers can read the thread but cannot post.
- Server enforcement on list/create/update/delete; unauthorized users receive 404.
- Panel polls every 20 seconds while open so new comments appear without a page refresh.
- Comments are **document-level**, not anchored to selected text. The brief allowed this
  as the baseline when range anchoring would add too much complexity.

### Version history

- `DocumentVersion` stores document id, version number, title, structured Tiptap JSON,
  author, and timestamp, with a unique `(documentId, versionNumber)` constraint.
- Automatic snapshot on document creation (version 1) and after saves at most once every
  five minutes, avoiding one snapshot per keystroke/autosave.
- History dialog reachable from the document header for anyone with access: version list
  with author/time, read-only Tiptap preview, and Restore for owner/editors.
- Restore is transactional: the current state is snapshotted first if needed, the document
  is updated with the old title/content and a new version number, and the restore itself
  is stored as a new snapshot. Existing history is preserved.
- Commenters and viewers cannot restore (403).

### Markdown export

- Export action in the document header downloads a `.md` file generated from the persisted
  document, not the browser DOM.
- `@tiptap/html` renders the stored JSON with the editor's extension set; `turndown`
  converts it to Markdown, preserving headings, paragraphs, lists, links, bold, italic,
  underline (as inline `<u>`), strikethrough, blockquotes, and code blocks.
- Document access is checked server-side; unsupported formats return 400; errors surface
  as toasts.
- Only `format=md` is supported; any other format returns 400.

### Presence awareness

- Document header shows collaborator avatars with tooltips, the current user separately,
  and an indicator such as “Sarah is editing” or “Only you here”.
- Polling fallback: heartbeat every 10 seconds, active-list read on the same interval,
  30-second inactivity timeout, expired rows cleaned on read, and a `keepalive` DELETE
  on unmount.
- The server downgrades commenters/viewers to `VIEWING`; only owners/editors can appear
  as editing. Cursor state is handled separately by Yjs awareness.

### Real-time co-editing (SSE + Yjs)

- Live collaboration is implemented using Yjs with Server-Sent Events (SSE) as the
  transport instead of WebSockets. The app binds Yjs to Tiptap's collaboration
  extensions, so simultaneous text edits, selections, and cursors synchronize live.
- Remote cursors render as a blinking, avatar-colored caret with the collaborator's
  initials badge. Reconnects replace stale awareness sessions so one user does not leave
  duplicate cursors behind.
- `GET /api/documents/[id]/collab` (SSE) sends the canonical current document state and
  streams subsequent document and awareness updates. `POST /api/documents/[id]/collab`
  validates access, applies Yjs document updates to the in-memory state, and broadcasts
  them to other connected users.
- Initial document JSON is converted to Yjs state once per document per running app
  instance. New clients receive that shared state before editing is enabled, avoiding
  duplicate independently-seeded content.
- Debounced PATCH autosave continues to persist Tiptap JSON to PostgreSQL; Yjs memory
  state is not the durable store.
- Viewers and Commenters can receive document updates and publish transient cursor
  awareness but cannot send document edits. Only Owners and Editors can edit.
- The formatting toolbar is mounted for all roles; it is disabled for read-only users
  and until initial collaboration state has loaded.

### Import, UX, and quality

- `.txt`, `.md` / `.markdown`, and `.docx` import with server-side type and size validation
  (5 MB), DOCX magic-byte checking, Markdown structure conversion, DOCX HTML conversion,
  and redirect to the created document.
- Responsive layout: collapsible sidebar on desktop, Sheet drawer on mobile.
- Light and dark themes, tooltips, empty states, loading skeletons, disabled submit states,
  Sonner notifications, friendly 404 and error pages.
- Zod validation and React Hook Form (rename, share flows), typed API client, and no raw
  database errors surfaced to users.
- 20 Vitest integration tests against an isolated database, plus HTTP and headless-browser
  verification.
- Strict TypeScript, ESLint, and production build all passing.
- README, ARCHITECTURE, AI_WORKFLOW, and this submission document.

## Partially implemented features

- **Comments are document-level only.** Selecting text and attaching a comment to a range
  was not implemented; anchoring, stale-range handling, and highlight rendering were judged
  too costly for this iteration.
- **Presence is polling, not push.** It is a complete implementation of the documented
  fallback, but updates can lag by up to ten seconds and there is no WebSocket transport.
- **Version snapshots are time-throttled** to at most one every five minutes (plus the
  initial snapshot). Rapid but meaningful edits within that window may share one snapshot.
  There is no manual "save version" button.
- **DOCX import** preserves headings, basic emphasis, and lists through `mammoth` +
  Tiptap. Tables, images, and complex Word styles are simplified or dropped.
- **Search** covers document titles only; body full-text search is not implemented.
- **Multi-instance real-time collaboration.** The single-instance Yjs/SSE flow works, but
  in-memory state and connections are not shared across replicas. Horizontal scaling
  requires shared Yjs persistence and pub/sub.
- **Trash** is not implemented; deletion is permanent and confirmed by an Alert Dialog.

## Features intentionally excluded

- **PDF export.** Markdown was the stated priority; PDF generation would need a rendering
  pipeline (headless browser or a layout library) and a fidelity story for the Tiptap
  content. No placeholder PDF button was shipped.
- **PDF export.** Markdown was the stated priority; PDF generation would need a rendering
  pipeline (headless browser or a layout library) and a fidelity story for the Tiptap
  content. No placeholder PDF button was shipped.
- **WebSocket transport.** SSE is used instead; connection resilience depends on
  EventSource reconnection.
- **Public link sharing**, folders, trash/retention, OAuth/password reset, enterprise RBAC,
  audit logs, and body full-text search.
- **Range-anchored comments and suggestion mode.**

## Demo accounts

| Name | Email | Role / access |
| --- | --- | --- |
| Alex Morgan | `alex@draftly.demo` | Owner of *Product Strategy 2026* and *Engineering Roadmap*; Product Lead |
| Sarah Chen | `sarah@draftly.demo` | Editor on *Product Strategy 2026*; owns *Marketing Campaign Notes* |
| James Wilson | `james@draftly.demo` | Viewer on *Engineering Roadmap*; owns *Q4 Planning* |

No password is required. Switch accounts from the bottom of the sidebar.

To demo the Commenter tier: as Alex, open **Share** on *Engineering Roadmap* and change
James from Viewer to Commenter. James can then post comments but cannot edit content or
the title. Changing him to Editor enables editing.

## Local setup

```bash
# 1. Install dependencies (also generates the Prisma client)
npm install

# 2. Configure .env
#    DATABASE_URL=postgresql://...
#    TEST_DATABASE_URL=postgresql://...   (database name must contain "-test")

# 3. Create the schema, demo data, and baseline version snapshots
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
| `npx tsc --noEmit` | Pass after the collaboration and cursor changes |
| Targeted ESLint | Pass for the editor, provider, SSE manager, and collaboration route |
| `npm test` | Pass: 20 tests across permissions and advanced feature coverage |
| `npm run build` | Pass; Next.js still logs existing `connection()` prerender warnings for `/api/users` and `/api/auth/session` |
| Local two-account smoke check | Alex and Sarah opened the shared document in separate browser sessions; edits propagated both ways, the remote caret/avatar rendered, and autosave recovered from version conflicts |
| Live URL response | `https://draftly.shoaibnazir.dev` returned HTTP 200 from Render on 2026-12-02; this source change still needs to be deployed |

The deployment URL has not yet been updated with this revision. Run a production build
and redeploy before recording the walkthrough or submitting the live product link.

## Deployment

- **Live deployment URL:** <https://draftly.shoaibnazir.dev> (provided by the owner; the
  current URL responds, but this revision has not yet been deployed).
- **Walkthrough video URL:** To be added by the owner after recording.

Remaining manual steps:

1. Provision a hosted PostgreSQL database and set `DATABASE_URL` (plus TLS parameters if
   required by the provider).
2. Deploy as a Render Node Web Service using build command
   `npm ci && npx prisma migrate deploy && npm run build` and start command `npm start`.
3. Run `DATABASE_URL="…" npm run db:seed` once to create the demo accounts, documents,
   sharing records, and baseline versions.
4. Configure the custom domain `draftly.shoaibnazir.dev` and HTTPS, then sign in with a
   demo account.
5. Keep one Render service instance for SSE/Yjs collaboration. Multiple instances need
   shared state and pub/sub, which are outside this submission's current scope.

## Known limitations

- Demo authentication is passwordless by design; there is no registration, password reset,
  OAuth, session rotation, or rate limiting.
- Concurrent writers do not merge edits. The optimistic version check rejects stale writes
  and the second writer retries with its own content; the last successful retry wins.
- Comments are document-level; they cannot highlight or follow a text range.
- Presence labels are eventually consistent (10-second heartbeat, 30-second expiry);
  Yjs cursor state is transient and runs through the SSE connection.
- Version history is snapshot-based, not an audit log of every change. Snapshot creation
  is throttled to five-minute intervals after the initial version.
- Markdown export is one-way. Underline becomes inline HTML because Markdown has no native
  underline. PDF export is absent.
- Imported DOCX formatting is intentionally simplified; images and tables are dropped.
- Title-only search; no full-text search across document bodies.
- Session cookies depend on HTTPS in production for the `Secure` flag.
- No Playwright suite is committed, and no screenshot-based visual review was completed.
- **Yjs SSE integration is single-instance only.** For multi-instance deployments, the
  in-memory Yjs state and broadcast store need to be replaced with shared persistence and
  pub/sub (Redis or an equivalent service).

## Recommended next improvements

1. **Playwright smoke tests** for login → create → format → autosave → comment → history
   restore → share → viewer/commenter denial, run in CI against an ephemeral database.
2. **PDF export** with a headless-Chrome or server-side layout pipeline, generated from the
   same persisted Tiptap JSON as the Markdown export.
3. **Shared Yjs persistence and pub/sub** so real-time collaboration can support multiple
   Render instances without losing cross-instance broadcasts.
4. **Range-anchored comments** using ProseMirror marks/decorations, with graceful handling
   when content shifts.
5. **Document body search** with PostgreSQL full-text search (`tsvector` + GIN index).
6. **Trash and restore**, plus an audit trail for sharing, comments, and version restores.
7. **Production hardening** — rate limiting, CSRF tokens, session rotation, optional
   password/OAuth authentication, and observability for polling/heartbeat load.
8. **Deployment smoke tests** against the live service, including concurrent edits and
   cursor visibility with two demo accounts.

No screenshot-based visual review was performed, and no deployment was executed in this environment.
