# Ajaia Docs

Ajaia Docs is a lightweight collaborative document editor. People sign in, write in a rich-text page, import a text or Word file, and share the document with another account or with anyone who has the link.

Accounts, documents, and permissions live in Supabase. Simultaneous editing uses a separate Hocuspocus process and Yjs. The Next.js app does not merge keystrokes by itself.

## Overview

A signed-in user gets a dashboard of documents they own and documents shared with them. Creating a document opens the editor. Formatting stays in a sticky toolbar while the page scrolls. The collaboration server stores the live document back to Postgres. Deleting a document moves it to Trash when the `deleted_at` column exists. Trash can restore it or delete it permanently.

## Key features

Implemented:

- Email sign-up, sign-in, and sign-out. A database trigger creates the profile row.
- Create, rename, open, soft-delete, restore, and permanently delete documents.
- Dashboard filters for all documents, owned documents, documents shared with the current user, and Trash. List and grid layouts, plus title search.
- Rich text: bold, italic, underline, strikethrough, headings 1–3, paragraph, font size, bulleted and numbered lists, quote, link, undo, and redo.
- Import of `.txt`, `.md`, `.markdown`, and `.docx` up to 2 MB.
- Direct share by email, and an anyone-with-the-link URL at `/s/[token]`.
- Roles: owner, editor, commenter, and viewer. Editors can share only when the owner turns that on.
- Live cursors and text sync while the collaboration server is running.
- Row Level Security on documents and shares. Share links store a SHA-256 hash of the token, not the raw token.

Partial:

- Commenter can be chosen in the share dialog, and the collaboration server opens that role as read-only. The signed-in document page does not open for a commenter, because `getAccess` in `lib/documents/queries.ts` accepts only owner, editor, and viewer.
- Version snapshots and comments are stored. The history and comment panels exist in `components/editor/editor-shell.tsx` and are not rendered.
- Access requests are stored. The request form is shown only when a link resolves a document id but no role.

Not in the product:

- Password reset, display-name editing, and email confirmation flow in the app. Email confirmation is a Supabase dashboard setting.
- Image upload, `.doc` import, and a Playwright or CI suite.
- A configured demo account. Sign up with any email the Supabase project accepts.

## Technology stack

- Next.js 16.5 App Router, React 19, TypeScript
- Tailwind CSS 4 and Base UI controls
- TipTap 3 for the editor
- Yjs and Hocuspocus 4 for live editing
- Supabase Auth and Postgres, accessed with `@supabase/ssr`
- Zod for input checks, Mammoth for Word conversion
- Vitest for unit tests

## Screenshots

Screenshots are in this Drive folder: https://drive.google.com/drive/folders/1LfOUnPsSKfIULAilNTJivRCH9BIMpE64?usp=sharing

Other demo files are in https://drive.google.com/drive/folders/1d8omzE9dCReAyKjXSiCXYqlZUin1WRQo?usp=sharing

## Architecture

Two processes share one Supabase project.

```text
Browser (Next.js)
  |-- Server Actions for accounts, documents, shares, and import
  |-- WebSocket to the collaboration server
Collaboration server (Hocuspocus)
  |-- Reads and writes documents with the service-role key
Supabase
  |-- Auth, Postgres, and Row Level Security
```

`ARCHITECTURE.md` describes the data model, permission rules, and save path.

## Project folder structure

```text
app/                      Routes, auth actions, document actions
  auth/actions.ts
  dashboard/
  documents/[id]/
  documents/actions.ts
  documents/collab-actions.ts
  login/
  s/[token]/              Anyone-with-the-link page
components/
  auth/                   Sign-in and sign-up form
  dashboard/              Lists, import dialog
  editor/                 Editor, toolbar, share dialog
  shell/                  Sidebar and account menu
  ui/                     Shared controls
lib/
  auth/                   Session from Supabase claims
  authz/                  Role checks
  documents/              List and load queries
  editor/                 Extensions and content checks
  import/                 txt, markdown, and docx conversion
  sharing/                Link token hashing
  supabase/               Browser, server, and proxy clients
server/collaboration/     Hocuspocus process
supabase/migrations/      SQL applied by hand in the Supabase SQL editor
proxy.ts                  Session refresh and public routes
```

## Prerequisites

- Node.js and npm. This repository does not pin a Node version in `package.json`.
- A Supabase project with email sign-in enabled.
- Two terminals for local development: one for Next.js and one for the collaboration server.

## Local installation

```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local`. Do not commit it. `.gitignore` ignores `.env*` except `.env.example`.

## Environment variables

| Name | Where it is read | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Next.js and the collaboration server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Next.js and the collaboration server | Public client key |
| `NEXT_PUBLIC_COLLAB_URL` | Browser, via `components/editor/use-collaboration.ts` | WebSocket URL of the collaboration server |
| `SUPABASE_SERVICE_ROLE_KEY` | Collaboration server only | Writes Yjs state and document JSON |

`SUPABASE_SERVICE_ROLE_KEY` must not be set on the Next.js host. The browser bundle only needs the three `NEXT_PUBLIC_` variables.

Optional on the collaboration server:

| Name | Default | Purpose |
| --- | --- | --- |
| `COLLAB_PORT` | `1234` | Port the Hocuspocus process listens on |

`app/documents/collab-actions.ts` derives the restore HTTP URL from `COLLAB_HTTP_URL` when set, otherwise from `NEXT_PUBLIC_COLLAB_URL` with the `ws` scheme replaced by `http`.

Local collaboration URL:

```bash
NEXT_PUBLIC_COLLAB_URL=ws://127.0.0.1:1234
```

## Database setup and migrations

In the Supabase SQL editor, run these files in order:

1. `supabase/migrations/0001_init.sql`
2. `supabase/migrations/0002_fix_document_select_policy.sql`
3. `supabase/migrations/0003_collaboration.sql`
4. `supabase/migrations/0004_trash.sql`
5. `supabase/migrations/0005_service_role_grants.sql`

`0001` creates `profiles`, `documents`, and `document_shares`, plus RLS. `0003` adds link sharing, the commenter role, `yjs_state`, `document_versions`, `document_comments`, and `access_requests`. `0004` adds `documents.deleted_at`. Until `0004` has been applied, delete cannot move a document to Trash. `0005` lets the collaboration server read and update documents. Until it has been applied, live saves fail with "permission denied for table documents".

For local sign-up without a confirmation email, turn off **Confirm email** under Authentication, Sign In / Providers, Email. Set the Site URL to `http://127.0.0.1:3000` for local work and to the deployed site URL for production. Add both to the redirect allow list.

## Development server

Start both processes:

```bash
npm run dev
npm run collab
```

`npm run collab` loads `.env.local` and starts Hocuspocus. Open http://127.0.0.1:3000.

`/login` and `/s` are public. `/dashboard` and `/documents` redirect to `/login` when there is no session.

## Production build

```bash
npm run build
npm start
```

`npm start` serves the Next.js app only. Live editing still needs the collaboration process. There is no `vercel.json` or `render.yaml` in this repository.

## Tests

```bash
npm test
```

Vitest runs `lib/**/*.test.ts` and `server/**/*.test.ts`. The suite covers permission checks, upload validation, text and markdown conversion, TipTap content validation, share-link decisions, and an in-process Yjs sync test. It does not sign in to Supabase.

## Deployment

Use the existing Supabase project. Deploy the website and the collaboration process separately.

**Collaboration server (Render Web Service).** Connect this repository, branch `main`.

- Build command: `npm install --include=dev`
- Start command: `COLLAB_PORT=$PORT npx tsx server/collaboration/index.ts`

`npm run collab` is the local command. It expects `.env.local`, which is not present on the host. `tsx` is a dev dependency, so the install includes dev packages.

Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` on that service. Do not set `PORT` yourself. Render assigns it, and the start command copies it into `COLLAB_PORT`.

**Website (Vercel).** Import this repository as a Next.js app. Root directory `./`. Leave the build command as `npm run build`.

Set only:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_COLLAB_URL` as the Render URL with `wss://` instead of `https://`, and no trailing slash

Redeploy the website after changing `NEXT_PUBLIC_COLLAB_URL`. That value is included in the browser bundle at build time.

In Supabase, set the Site URL to the Vercel address and add it to the redirect allow list.

Live site: https://ajaia-docs-editor-git-main-rushit013.vercel.app/

## Demo account

| Field | Value |
| --- | --- |
| Email | testdev34@yopmail.com |
| Password | Test@123 |

## Supported file formats and upload limits

| Format | Accepted |
| --- | --- |
| `.txt` | Plain text, one paragraph per non-empty line |
| `.md`, `.markdown` | Markdown through TipTap's Markdown manager |
| `.docx` | WordprocessingML zip, converted with Mammoth |

Limits from `lib/import/validate-file.ts` and `next.config.ts`:

- Maximum upload size is 2,097,152 bytes (2 MB).
- The Server Action body limit is 3 MB, so the 2 MB check is the one users hit.
- The MIME type must match the extension. An empty browser MIME type is allowed.
- A `.docx` file must start with the ZIP bytes `PK`.
- Word images are stripped. Tables and other layout that Mammoth does not represent as headings, paragraphs, or lists are left out.
- `.doc`, images, and other formats are rejected.
- Stored TipTap JSON is limited by the database check `octet_length(content::text) <= 1500000`.

## Known limitations

- Live editing requires both the website and the collaboration server. If the WebSocket URL is wrong, the editor stays offline.
- A commenter share does not open the signed-in document page.
- Version history and comments are saved and are not shown in the editor.
- Body text is saved by the collaboration server while the socket is connected. If that store does not confirm, the editor writes the page with `saveDocument` before leaving.
- Two people editing the same document through a connected socket are merged by Yjs.
- Trash does nothing useful until `0004_trash.sql` has been applied.
- There is no password reset and no in-app profile editor.
- Render's free or starter web services can sleep. The first connection after sleep is slow, and open sockets drop when the process stops.
- The service-role key can bypass RLS. It belongs only on the collaboration server.
