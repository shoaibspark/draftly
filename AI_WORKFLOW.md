# AI Workflow

This document records how AI tooling was actually used while building Draftly. It is
written to be honest about what was generated, what was changed, and what was verified.

## AI tools used

- **Codebuff / Buffy** (an AI coding agent) was used as the primary implementation
  assistant for scaffolding, code generation, refactors, debugging, and documentation. It
  ran commands locally (npm, Prisma, Docker/PostgreSQL, curl, Vitest, Next.js build) and
  inspected the resulting output.
- **Copilot SDK in VS Code** was used for follow-up debugging and verification of the
  collaboration transport, cursor lifecycle, and autosave behavior.
- No image-generation tools were used. A browser automation session checked the editor in
  two separate demo accounts and visually reviewed the remote cursor, toolbar, and
  live-update behavior.

## Where AI accelerated development

### Core application

- **Project scaffolding and dependency setup** — Next.js 16 app creation, Tailwind v4,
  Tiptap 3, Prisma 7, Vitest, and shadcn/ui dependencies, including resolving peer
  dependency conflicts and Prisma 7's driver-adapter setup.
- **Boilerplate that is easy to get subtly wrong** — server-managed session cookies with
  hashed tokens, Prisma schema relations/indexes, Zod schemas, route-handler structure,
  and the Tiptap toolbar wiring.
- **Permission plumbing** — drafting the reusable `getDocumentAccess` helper and applying
  it consistently across document, sharing, and import endpoints.
- **Autosave design** — producing a first implementation of debounce + queued snapshot +
  optimistic version check + 409 retry, which was then reviewed and adjusted.
- **UI composition** — dashboard tables, editor page, sharing and import dialogs, empty
  states, and responsive shell, using existing shadcn/ui primitives.

### Advanced features

Implemented in the priority order given by the brief: three-tier sharing, Markdown
export, version history, comments, then polling presence. PDF export and range-anchored
comments were deliberately left out rather than stubbed.

- **Commenter role** — added `COMMENTER` to the PostgreSQL enum, derived roles through a
  new client-safe `src/lib/roles.ts`, and threaded the role through the share dialog,
  document list, editor badges, disabled toolbar, and authorization helpers.
- **Markdown export** — installed `turndown` (with types), generated HTML from persisted
  Tiptap JSON with `@tiptap/html`, and added server-side download headers. Underline is
  emitted as inline `<u>` HTML because Markdown has no underline syntax.
- **Version history** — added the `DocumentVersion` model, a five-minute snapshot throttle
  plus an initial version-1 snapshot, preview endpoints, and a transactional restore that
  preserves the replaced state as a new version.
- **Comments** — added the `DocumentComment` model, list/create/edit/resolve/delete
  services, permission enforcement (viewers read only; authors and the owner moderate),
  and a Sheet-based side panel with a 20-second refresh while open.
- **Presence** — added the `DocumentPresence` model and a heartbeat/poll loop (10-second
  heartbeat, 30-second expiry), with a header indicator that distinguishes the current
  user from collaborators.
- **Collaboration debugging** — Copilot SDK in VS Code helped trace the broken save and
  real-time paths across the editor, Yjs provider, API handlers, and SSE manager. The
  first implementation sent an `updates` array to an API that only accepted `update`,
  broadcast binary arrays that the browser parsed as base64, and initialized separate
  Yjs baselines per browser. Those paths were replaced with a validated update contract,
  one server-seeded Yjs document per running instance, collaboration-aware Tiptap editing,
  and awareness updates for remote cursors. Follow-up testing exposed duplicate awareness
  states after reconnects and autosave conflicts between collaborators; cursor lifecycle
  cleanup and bounded save retries were added. The rich-text toolbar was present but not
  mounted in the editor; it is now restored and waits for initial sync.

## AI suggestions that were modified or rejected

- **shadcn/ui CLI installation** was attempted but the registry host was unreachable from
  this environment. The fallback — hand-adding the same shadcn component sources on top of
  Radix primitives — was chosen instead of inventing custom components.
- **Prisma 7 setup**: an initial attempt assumed `prisma migrate dev` would generate the
  client; it did not, and the seed failed with a missing module. The workflow was corrected
  to run `prisma generate` explicitly and add a `postinstall` hook.
- **Next.js 16 route segment config**: the first fix for prerender errors used
  `export const dynamic = "force-dynamic"`, which Next 16 rejects when Cache Components is
  enabled. It was replaced with `instant = false` plus `connection()` in the session
  helper.
- **React lint rules**: the initial implementation set component state directly inside
  effects (sidebar preference, dialog resets, word count). ESLint's
  `react-hooks/set-state-in-effect` rule flagged these; the code was restructured around
  `useSyncExternalStore`, event-handler resets, and deferred async effects instead of
  suppressing the rule. The same rule caught synchronous state in the version-history
  fetch effect; that fetch is now deferred and the preview is derived from the selected id.
- **Viewer vs. Commenter comment policy** — the brief mentioned viewers adding comments in
  one place and defined a dedicated Commenter tier in another. Draftly follows the
  three-tier model: viewers read the thread, commenters write to it. This is documented in
  README and ARCHITECTURE.
- **Snapshot frequency** — a per-save snapshot would have produced near-duplicate history
  entries every autosave. A five-minute throttle was chosen, with an initial snapshot so
  early edits remain recoverable.
- **Read-only toolbar presentation** — instead of hiding the toolbar for viewers,
  it is rendered inside a native disabled `<fieldset>`, satisfying the “read-only or
  disabled” requirement and keeping the layout stable.
- **A duplicate `canEdit` predicate** was consolidated into `roles.ts` so the server and
  client cannot drift.
- **A Turndown formatting expectation** in the test was corrected (`-   item` uses three
  spaces) rather than changing the generated Markdown, which is valid.
- **Render deployment model** — the provided URL is hosted on Render. The README now
  describes the supported single-instance Node web service setup rather than suggesting
  that in-memory SSE state works across serverless instances.

## How the work was verified

All of the following were run locally, and their actual results are reported in
`SUBMISSION.md`:

1. **Type checking** — `npx tsc --noEmit` passes with strict mode.
2. **Linting** — `npm run lint` passes with zero errors and zero warnings.
3. **Production build** — `npm run build` completes with 23 route entries (pages + API
   handlers). The document page is partially prerendered; authenticated routes are
   dynamic.
4. **Automated tests** — `npm test` runs 20 integration tests against a dedicated test
   database (`ajaia-test-test`), in two files:
   - `tests/permissions.test.ts` (11): owner create/edit, editor update, viewer denied
     update, unrelated user denied access, owner-only sharing, duplicate prevention,
     revocation, stale-version rejection, version requirement for content saves, cascade
     delete, formatting round-trip.
   - `tests/advanced.test.ts` (9): commenter can comment but not edit, viewer read-only
     including comments, editor editing + owner moderation, unauthorized comment/version
     access, restore preserves the replaced version, commenter cannot restore, Markdown
     heading/mark/link/list output, exported filename and access check, presence expiration
     and commenter mode downgrade.
5. **Advanced HTTP verification** — a curl script exercised the running app with session
   cookies for all three accounts on a temporary document: create, save, version list,
   preview, restore (`[3, 2, 1]` history), Markdown download headers and filename, 400 for
   an unsupported export format, presence POST/GET/DELETE, share as Commenter, Sarah 403 on
   content, Sarah comment creation and resolve, owner moderation delete, James (Viewer) 403
   on comment/post and content edit while able to read comments and versions, promotion to
   Editor, successful edit afterward, and cleanup deletion. The temporary document was
   removed.
6. **Core HTTP journey** — the earlier curl script (34 assertions) covered unauthenticated
   401, demo logins, listing, creation, autosave/version increment, private-document 404,
   viewer 403, editor update, stale-write 409, imports, invalid uploads, read-only page
   rendering, hidden documents, and delete rules.
7. **Headless Chrome DOM checks** — a temporary `puppeteer-core` script verified:
   - the share dialog exposes Viewer, Commenter, and Editor options;
   - a comment can be posted, resolved, and deleted from the panel;
   - version history lists snapshots and renders a read-only preview;
   - a Viewer sees a disabled formatting toolbar, no title input, the “View only” badge,
     a read-only comment panel, and no Restore action;
   - two accounts see “Alex is editing” with collaborator avatars.
   No screenshots were taken; these were scripted DOM assertions and interactions.
8. **DOCX import** — a valid `.docx` fixture (constructed with Python's standard-library
   ZIP/XML writer) was uploaded through the import endpoint and converted into structured
   Tiptap content: an H1 heading, a paragraph with a bold run, and a plain paragraph. The
   test document was then deleted.
9. **Markdown import** — verified separately; heading, bold mark, and bullet list were
   preserved.
10. **Database inspection** — row counts and seeded data were checked directly against the
    database; the seed was rerun and leaves exactly three users, four documents, two shares,
    and baseline versions.
11. **Theme switching and sidebar layout** — driven in headless Chrome: theme class,
    `localStorage`, and computed colors changed; the sidebar collapse control was moved out
    of the account menu after a layout screenshot reported overlap, and bounding boxes then
    confirmed no overlap in expanded or collapsed states.
12. **Collaboration fix in this pass** — `npx tsc --noEmit`, targeted ESLint on the
    editor, toolbar, provider, SSE manager, collaboration routes, presence indicator,
    and document page passed. `npm run build` completed before the final
    `undoRedo: false` history configuration adjustment; the final adjustment was
    type-checked and linted. The build logged existing `connection()` prerender errors
    for `/api/users` and `/api/auth/session` but completed successfully. The full
    integration suite was not run because `TEST_DATABASE_URL` is not configured.

## What was not done

- No Playwright/end-to-end browser suite was added to the repository. Journeys were
  verified with curl and temporary headless-Chrome scripts kept outside the repo.
- No visual screenshot review was performed by the agent; the one user-provided screenshot
  of the sidebar was used to diagnose an overlap bug, and layout was subsequently checked
  via DOM geometry. Responsive and dark-mode styling were not visually inspected.
- PDF export, range-anchored comments, and WebSocket presence were not implemented.
- Real-time co-editing and cursors use Yjs + SSE over HTTP. The in-memory document state
  and connection manager are single-instance only; a multi-instance deployment needs
  shared state and pub/sub.
- No deployment of this revision was performed. The supplied Render URL responded with
  HTTP 200, but the latest source changes still need to be deployed.
