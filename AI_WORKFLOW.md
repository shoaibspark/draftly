# AI Workflow

This document records how AI tooling was actually used while building Draftly. It is
written to be honest about what was generated, what was changed, and what was verified.

## AI tools used

- **Codebuff / Buffy** (an AI coding agent running Claude-family models) was used as the
  primary implementation assistant for scaffolding, code generation, refactors,
  debugging, and documentation. It ran commands locally (npm, Prisma, Docker/PostgreSQL,
  curl, Vitest, Next.js build) and inspected the resulting output.
- No other AI services were used. No design-generation or screenshot-analysis tools were
  used, and no UI screenshot review was performed.

## Where AI accelerated development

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
- **Documentation drafts** — README/ARCHITECTURE/SUBMISSION structure.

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
  `useSyncExternalStore`, event-handler resets, and derived initial state instead of
  suppressing the rule.
- **Draft UI copy and decorative elements** suggested during generation were trimmed to
  keep the interface calm and to avoid gradient-heavy "AI dashboard" styling.
- **A redundant helper (`renameDocument`) and unused exports** were removed after
  reviewing the generated service layer.

## How the work was verified

All of the following were run locally, and their actual results are reported in
`SUBMISSION.md`:

1. **Type checking** — `npx tsc --noEmit` passes with strict mode.
2. **Linting** — `npm run lint` passes with zero errors and zero warnings.
3. **Production build** — `npm run build` completes; authenticated routes are dynamic.
4. **Automated tests** — `npm test` (Vitest) runs 11 integration tests against a dedicated
   test database (`ajaia-test-test`). The suite applies migrations first, aborts if
   `TEST_DATABASE_URL` does not look like a test database, and covers:
   owner create/edit, editor update, viewer denied update, unrelated user denied access,
   owner-only sharing, duplicate share prevention, revocation, stale-version rejection,
   version requirement for content saves, cascade delete, and formatting round-trip.
5. **End-to-end HTTP verification** — a curl script exercised the running app on
   `localhost:3000` with real session cookies for all three demo accounts:
   unauthenticated 401, demo logins, owned/shared listing, document creation, autosave
   update with version increment, private-document 404, viewer 403 on update and sharing,
   editor update, stale-write 409, Markdown import (structure preserved), invalid upload
   rejection, viewer read-only page rendering, hidden private documents, owner delete,
   editor delete denial, and `/shared` + `/recent` page rendering. The first run passed
   32 of 33 assertions; the failure was an incorrect test expectation (400 from a GET on a
   POST-only import endpoint, where 405 is correct). After correcting the assertion and
   adding the POST-without-file case (400), the final run passed 34 of 34 assertions.
6. **DOCX import** — a valid `.docx` fixture (constructed with Python's standard-library
   ZIP/XML writer) was uploaded through the import endpoint and converted into structured
   Tiptap content: an H1 heading, a paragraph with a bold run, and a plain paragraph. The
   test document was then deleted. Tables, images, and complex styles were not tested.
7. **Database inspection** — row counts and contents were checked directly with `psql`
   against the seeded database.
8. **Theme switching** — after a stale dev-server cache was identified (the server was
   still serving the original scaffold CSS), the dev server was restarted with a clean
   `.next` directory and the toggle was driven in headless Chrome with a temporary
   `puppeteer-core` script kept outside the repository: the `dark` class, `localStorage`
   value, body color, and sidebar color all changed for Dark, Light, and System.
   No screenshot-based visual review was performed.

## What was not done

- No Playwright/end-to-end browser suite was written (time-box decision). Journeys were
  verified over HTTP with curl instead.
- No visual screenshot review or manual browser session was performed by the agent.
  Responsive/dark-mode polish is implemented in code but was not visually inspected.
- No deployment was performed; the deployment path is documented but untested against
  Vercel in this environment.
