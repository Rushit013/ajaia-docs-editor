# Architecture

Ajaia Docs is one Next.js application and one long-lived collaboration process, both talking to the same Supabase project. That split is deliberate. Vercel can host the website. It cannot hold an open WebSocket for every editor. Hocuspocus can.

The shape fits a short assignment because the hard parts stay in well-known pieces: Supabase Auth and Row Level Security for identity, TipTap for editing, and Yjs for merge. The application code is mostly authorization, import, and wiring.

## Overall architecture

```mermaid
flowchart LR
  browser[Browser]
  nextApp[Next.js server]
  collab[Hocuspocus]
  supabase[Supabase Auth and Postgres]

  browser -->|Server Actions| nextApp
  browser -->|WebSocket Yjs| collab
  nextApp -->|user JWT and RLS| supabase
  collab -->|service role for storage| supabase
  collab -->|user JWT for authorization| supabase
```

The browser never receives `SUPABASE_SERVICE_ROLE_KEY`. Next.js uses the publishable key and the user's session cookie. The collaboration process uses the service-role key only when it loads or stores document bytes. Authorization of a socket still goes through the user's access token or the hashed share link.

There is no separate REST API. Mutations are Server Actions in `app/auth/actions.ts`, `app/documents/actions.ts`, and `app/documents/collab-actions.ts`.

## Frontend architecture

The App Router pages are thin. `app/dashboard/page.tsx` loads lists on the server and renders `components/dashboard/document-browser.tsx`. `app/documents/[id]/page.tsx` loads one document and renders `components/editor/editor-shell.tsx`. `app/s/[token]/page.tsx` opens a link without requiring a session.

`proxy.ts` refreshes the Supabase session and treats `/login` and `/s` as public. Other paths redirect to `/login` when no session is present.

The editor is a client component. `components/editor/use-collaboration.ts` owns the Y.Doc and the Hocuspocus provider. The TipTap Collaboration extension is attached only after the provider has synced. If the Yjs fragment named `default` is still empty, the hook seeds it from `document.content`. That ordering is what keeps an imported file from being replaced by a blank document.

The formatting toolbar is passed into `components/editor/editor-top-bar.tsx` so it stays visible while the page scrolls. Toolbar buttons call `preventDefault` on mouse down so a click does not drop the text selection.

## Backend architecture

Next.js Server Actions check the session with `getClaims()`, validate input with Zod, then call Supabase with the user-scoped client. A failed check returns an `ActionResult` error code such as `VALIDATION`, `FORBIDDEN`, `NOT_FOUND`, or `CONFLICT`. It does not throw a stack into the browser.

The collaboration process in `server/collaboration/index.ts`:

- On connect, accepts a JSON token. `kind: "user"` carries the Supabase access token. `kind: "link"` carries the raw share token.
- Resolves the role with `document_access` or `open_shared_document`. Viewers and commenters connect read-only.
- On load, applies `documents.yjs_state` when present. Otherwise it seeds the Y.Doc from `documents.content`.
- On store, writes `yjs_state`, `content`, and `content_hash`, then broadcasts a stateless `stored` message so the editor can show Saved.
- Writes a version snapshot at most every three minutes, and again when the last client disconnects.

`npm run collab` is the local entry. It reads `.env.local`. A hosted process should run `COLLAB_PORT=$PORT npx tsx server/collaboration/index.ts` so it listens on the platform port.

## Database design

SQL is applied by hand from `supabase/migrations`, in filename order.

| Table | Role |
| --- | --- |
| `profiles` | One row per auth user. `id` matches `auth.users.id`. Email is unique case-insensitively. |
| `documents` | Owner, title, TipTap JSON `content`, `content_version`, `yjs_state`, `content_hash`, link columns, and `deleted_at`. |
| `document_shares` | One recipient, one permission: viewer, commenter, or editor. |
| `document_versions` | JSON snapshots and optional Yjs bytes. |
| `document_comments` | Body, quote, and a Yjs relative anchor. |
| `access_requests` | A signed-in user asking the owner for access. |

`0002_fix_document_select_policy.sql` lets a user select a document they own or a document `document_access` allows. `document_access` is a security-definer function so the policy can see shares without recursive RLS.

Editors cannot change owner id, link columns, `editors_can_share`, or `yjs_state`. The trigger `protect_document_control_columns` copies those fields back when the updater is not the owner.

## Document data model

The canonical rich text is a TipTap document:

```json
{ "type": "doc", "content": [{ "type": "paragraph" }] }
```

`lib/editor/validate-content.ts` checks that shape before an import or a JSON save is written. While the socket is connected, the editor sends Yjs updates rather than that JSON on each keystroke. The collaboration server converts the Y.Doc back to the same JSON when it stores the row, using the field name `default`.

`content_version` stays on the row from the original save design. The collaboration store does not increment it. `saveDocument` in `app/documents/actions.ts` updates the JSON and increments `content_version` when the socket has not confirmed a store, including when the user leaves for the dashboard. `lib/editor/save-queue.ts` is still unused.

Titles are 1–200 characters. Content JSON is capped at 1,500,000 bytes of text. `yjs_state` is `bytea`.

## Sharing and permission model

```mermaid
flowchart TD
  user[Signed-in user]
  user --> owner{Owner?}
  owner -->|yes| full[Edit, share, delete, restore]
  owner -->|no| shareRow{Share row or link?}
  shareRow -->|editor| edit[Edit, and share only if editors_can_share]
  shareRow -->|commenter| comment[Read-only socket. Signed-in page does not open]
  shareRow -->|viewer| read[Read only]
  shareRow -->|none| deny[Document unavailable]
```

Direct shares are `document_shares` rows. The recipient must already have an account. Lookup is `lookup_profile_by_email`, an exact email match. The dashboard query `listSharedDocuments` filters `shared_with_user_id` to the current user, so an owner does not see their own outgoing shares under "Shared with me".

Link sharing sets `link_access` to `anyone_with_link` and stores only `link_token_hash`. The page `/s/[token]` calls `open_shared_document`. A restricted or revoked link does not return a role. Creating a link does not create a dashboard row for anonymous visitors.

`getAccess` returns null for the commenter role. A commenter therefore fails the document page check even though the share dialog can grant that role and the socket would be read-only. That is a gap, not a hidden viewer mode.

## Authentication flow

```mermaid
sequenceDiagram
  participant Browser
  participant Next as Next.js
  participant Auth as Supabase Auth
  participant Db as Postgres

  Browser->>Next: signUp email, password, display name
  Next->>Auth: signUp
  Auth->>Db: handle_new_user inserts profiles
  Next->>Browser: redirect /dashboard
  Browser->>Next: later request with session cookie
  Next->>Auth: getClaims
  Next->>Db: queries as that user, under RLS
```

`lib/auth/session.ts` uses `getClaims()`, not `getSession()`, for the user id. The id is `claims.sub`. Passwords are at least 8 and at most 72 characters. Display names are 1–80 characters. Sign-in failures use one message, "Those credentials are incorrect.", for both unknown email and bad password.

There is no password-reset action and no profile edit action.

## File upload workflow

`components/dashboard/import-dialog.tsx` posts a `FormData` file to `importDocument`.

1. `validateUpload` checks the name, a 2 MB cap, the extension, and the MIME type.
2. `.txt` becomes paragraphs in `lib/import/text-to-doc.ts`.
3. `.md` and `.markdown` go through TipTap's Markdown manager.
4. `.docx` must start with ZIP magic bytes. Mammoth converts it to HTML, images are removed, and `generateJSON` produces a TipTap document.
5. `validateContent` rejects a document the editor schema would not accept.
6. The action inserts a new id, owner, title from the filename, and `content`. It does not return the row through `.select()`, which avoids an RLS insert/select interaction.
7. The browser opens `/documents/[id]`. The editor waits for collaboration sync, then shows that JSON if the Yjs fragment is empty.

## Document save and retrieval workflow

Open:

1. The document page loads the row the user is allowed to see, including `content`.
2. The editor connects to `NEXT_PUBLIC_COLLAB_URL` with the document id and a short-lived token.
3. The collaboration server loads `yjs_state` or seeds from `content`.
4. After sync, the client seeds from `content` only when the fragment is still empty, then binds TipTap.

Save:

1. Local edits update the Y.Doc.
2. Hocuspocus debounces `onStoreDocument` (2 seconds, at most 10 seconds).
3. The server writes `yjs_state`, `content`, and `content_hash`.
4. Clients that receive `stored` show Saved. A local edit after sync shows Saving. A disconnected socket shows offline.

Rename is a separate action, `renameDocument`, and does not go through Yjs.

Delete sets `deleted_at`. Restore clears it. Permanent delete removes the row. Owned and shared lists hide rows with `deleted_at` set. Trash lists the owner's deleted rows. If the column is missing, list queries fall back and delete returns an error telling the operator to run `0004_trash.sql`.

## API structure

These are Server Actions, not HTTP route handlers. The App Router has no `app/api` directory.

| Action module | Operations |
| --- | --- |
| `app/auth/actions.ts` | `signUp`, `signIn`, `signOut` |
| `app/documents/actions.ts` | `createDocument`, `renameDocument`, `importDocument`, `deleteDocument`, `restoreDocument`, `permanentlyDeleteDocument`, `shareDocument`, `updateSharePermission`, `revokeShare`, `listShares` |
| `app/documents/actions.ts` | `saveDocument` writes the page when the collaboration store has not confirmed. `fetchDocumentState` is not called by the editor |
| `app/documents/collab-actions.ts` | `setLinkAccess`, `regenerateLink`, `setEditorsCanShare`, `openByToken`, `requestAccess`, `listAccessRequests`, `approveAccessRequest`, `listComments`, `addComment`, `setCommentResolved`, `listVersions`, `restoreVersion` |

`restoreVersion` POSTs to the collaboration server at `/restore` with the user's bearer token. The server applies the snapshot into the live Y.Doc. The history UI that would call it is not mounted.

## Security considerations

- RLS is the authorization boundary for the Next.js client. The service-role key bypasses it and stays on the collaboration process.
- Share tokens are random, shown once in the dialog, and stored as SHA-256 hashes. `open_shared_document` is the anonymous lookup.
- Link settings and `yjs_state` are owner-controlled columns. An editor update cannot change them.
- Upload checks reject null bytes in the name, unknown extensions, mismatched MIME types, and non-ZIP `.docx` files. Mammoth is called with `externalFileAccess: false`.
- Document ids in share lists are ignored unless they are UUID strings, so one bad row does not fail the dashboard query.
- The account menu button is `type="button"`, so activating it does not submit a surrounding form.
- Anonymous users can open `/s/[token]`. They cannot open `/dashboard` or `/documents/[id]`.

## Error handling

Server Actions return `{ ok: false, error: { code, message } }`. The UI shows the message and leaves the previous page in place. Dashboard and document routes have `error.tsx` boundaries for a thrown server render. Import and delete failures stay inside the dialog.

The collaboration hook sets status to `connecting`, `saving`, `saved`, or `offline`. A missing `NEXT_PUBLIC_COLLAB_URL` or token leaves the editor offline and still shows the saved JSON.

## Tradeoffs

This is a reasonable shape for a 4–6 hour assignment that also needs live editing:

- One database and two processes, instead of a custom CRDT service.
- Server Actions instead of a hand-written API.
- RLS instead of checking every query only in TypeScript. The TypeScript checks still exist so the UI can fail with a clear message.
- Import runs inside the request, with a 2 MB cap, instead of a job queue.
- Word import keeps headings, paragraphs, and lists and drops images and tables.
- Version history and comments were built on the server and then left out of the visible editor to keep the page calm. The tables and actions remain.

The earlier single-process design, a debounced TipTap JSON save with `content_version`, remains as `saveDocument`. The editor calls it when the collaboration server has not confirmed a store. Connected typing is still merged by Yjs, because broadcasting raw TipTap JSON from two browsers loses keystrokes. `lib/editor/save-queue.ts` is unused.

## Possible improvements

- Let `getAccess` return `commenter`, and show the document as read-only.
- Mount the existing history and comment panels, or remove the unused code.
- Delete or clearly retire `lib/editor/save-queue.ts`.
- Add a health check and a process manager config so the collaboration host does not depend on a hand-copied start command.
- Add password reset and a way to change the display name.
- Add an end-to-end test that signs in, types, and reloads.
