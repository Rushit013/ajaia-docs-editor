# Submission

## Project

**Name:** Ajaia Docs

**Overview:** A collaborative document editor. Next.js serves the dashboard and editor. Supabase stores accounts, documents, and permissions. A separate Hocuspocus process syncs live edits with Yjs.

**Source:** https://github.com/Rushit013/ajaia-docs-editor

**Live site:** https://ajaia-docs-editor-git-main-rushit013.vercel.app/

**Walkthrough video:** [ADD WALKTHROUGH VIDEO URL]

**Screenshots:** https://drive.google.com/drive/folders/1LfOUnPsSKfIULAilNTJivRCH9BIMpE64?usp=sharing

**Demo files:** https://drive.google.com/drive/folders/1d8omzE9dCReAyKjXSiCXYqlZUin1WRQo?usp=sharing

**Demo login:** testdev34@yopmail.com / Test@123

## Repository contents

| Path | What it is |
| --- | --- |
| `app/` | Routes and Server Actions |
| `components/` | Dashboard, editor, share dialog, shell |
| `lib/` | Auth, permissions, queries, editor, import |
| `server/collaboration/` | Hocuspocus process |
| `supabase/migrations/` | SQL to run in order, `0001` through `0004` |
| `README.md` | Setup and limits |
| `ARCHITECTURE.md` | Design and data flow |
| `AI_WORKFLOW.md` | How AI assistance was used |
| `WALKTHROUGH_VIDEO.md` | Recording script |
| `docs/ajaia-techdoc.md` | Original technical specification |

There is no `vercel.json`, `render.yaml`, or screenshot directory.

## Implemented

- Email sign-up, sign-in, and sign-out, with a profile row created by a database trigger.
- Dashboard with owned documents, documents shared with the current user, search, and list or grid layout.
- Create, rename, and open a document.
- Soft delete, restore, and permanent delete after `0004_trash.sql` is applied.
- Toolbar formatting listed in `README.md`, docked in the sticky header.
- Import of `.txt`, `.md`, `.markdown`, and `.docx` up to 2 MB.
- Email share and anyone-with-the-link at `/s/[token]`. Tokens are stored as SHA-256 hashes.
- Owner, editor, and viewer behavior on the document page. Editors share only when allowed.
- Live text and cursors while the collaboration server is reachable.
- Row Level Security on documents and shares.
- Vitest unit tests. Run `npm test`.

## Partial

- Commenter can be granted, and the collaboration server connects that role as read-only. The signed-in page does not open, because `getAccess` drops the commenter role.
- `document_versions` and `document_comments` are written. The history and comment panels are not rendered.
- Access requests can be stored. The form appears only for a link that resolves a document without a role.
- `saveDocument` writes the page when the collaboration server has not confirmed a store. `lib/editor/save-queue.ts` is still unused.

## Known limitations

- The website and the collaboration server must both be running.
- Trash stays empty, and delete fails, until `supabase/migrations/0004_trash.sql` has been run.
- Word import drops images and tables. `.doc` is rejected.
- No password reset and no display-name editor.
- No end-to-end test and no CI workflow.
- A small Render instance can sleep and drop open sockets.

## Setup

Follow `README.md` for local install, environment variables, migrations, `npm run dev`, `npm run collab`, `npm run build`, `npm start`, and `npm test`.

Host the Next.js app on Vercel and the collaboration process on a Render Web Service, as that file describes. Put `SUPABASE_SERVICE_ROLE_KEY` on Render only.

## Another 2–4 hours

In this order:

1. Return `commenter` from `getAccess` and open the document read-only.
2. Show the existing version history and comments, or delete the unused panels and actions.
3. Remove `lib/editor/save-queue.ts`, or use it for the offline page save.
4. Add password reset.
5. Add one browser test that signs in, types a word, reloads, and sees the word.
