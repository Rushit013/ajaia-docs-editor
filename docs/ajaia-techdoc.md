# Ajaia Docs Technical Design Document

Working name: **Ajaia Docs**. This document is the implementation specification for the first release. It locks the architecture, data model, access rules, and workflows. Application code is intentionally absent; build from this document.

Sources checked on 4 Dec 2026: [TipTap Next.js install](https://tiptap.dev/docs/editor/getting-started/install/nextjs), [TipTap JSON output](https://tiptap.dev/docs/guides/output-json-html), [StarterKit](https://tiptap.dev/docs/editor/extensions/functionality/starterkit), [FontSize](https://tiptap.dev/docs/editor/extensions/functionality/fontsize), [MarkdownManager](https://tiptap.dev/docs/editor/markdown/api/markdown-manager), [HTML utility](https://tiptap.dev/docs/editor/api/utilities/html), [Supabase Next.js SSR client](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs) (updated 3 Dec 2026), [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Supabase user data triggers](https://supabase.com/docs/guides/auth/managing-user-data), [Mammoth](https://github.com/mwilliamson/mammoth.js/), [Next.js proxy convention](https://nextjs.org/docs/app/api-reference/file-conventions/proxy).

## 4.1 Executive Summary

Ajaia Docs is a single-user-at-a-time document editor. A signed-in person creates documents, writes with a small formatting toolbar, and comes back later to the same content. They can import a `.txt`, `.md`, or `.docx` file into a new document, and they can share a document with another registered user as a viewer or an editor.

The product solves a scoped assignment problem: persistent rich text, accounts, ownership, sharing, and file import, inside a 4–6 hour build. It is a personal writing surface with explicit sharing. It is not a multiplayer Google Docs clone.

Main capabilities in the first release:

- Email and password accounts.
- Dashboard of owned documents and documents shared with the current user.
- Create, rename, edit, autosave, reopen, and delete.
- Bold, italic, underline, headings, a fixed set of font sizes, bullet lists, and numbered lists.
- Share, change permission, and revoke.
- Import TXT, Markdown, and DOCX into TipTap JSON.

Architectural approach: one Next.js 16 App Router application on Vercel. Server Components read data. Server Actions mutate data. Supabase Auth issues the session cookie. Supabase Postgres stores users, documents, and shares. Row Level Security is the last line of defense. The browser never receives the service-role key, and the app does not call Postgres with that key.

Final stack:

- Frontend: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4 as emitted by `create-next-app@latest`, shadcn/ui.
- Editor: TipTap v3 (`@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-text-style`, `@tiptap/extension-placeholder`).
- Import: `@tiptap/markdown` for Markdown, `mammoth` plus `@tiptap/html` and `happy-dom` for DOCX, hand-built JSON for TXT.
- Backend: Server Actions and Server Components. Zod at the server boundary.
- Data and auth: Supabase Postgres and Supabase Auth through `@supabase/supabase-js` and `@supabase/ssr`.
- Tests: Vitest for parsers, content validation, and pure access rules.
- Host: Vercel, with the database hosted by Supabase.

Stack decision that differs from the preferred table: **Supabase Storage is out of the first release.** Import reads the upload in the Server Action, converts it to TipTap JSON, and inserts a `documents` row. The original file is discarded after the request. That matches the requirement to import content directly, removes a bucket policy from the critical path, and avoids storing untrusted DOCX bytes. Storage returns only if a later release must keep the original file.

Also fixed:

- Next.js 16 uses root `proxy.ts` and `export async function proxy`. On Next.js 15 and earlier that file is never called. This project targets Next.js 16 and follows the current Supabase SSR guide.
- The public Supabase key is `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the current name in the Supabase SSR guide).
- Underline ships inside TipTap v3 StarterKit. A second Underline extension is not installed.
- Link is turned off in StarterKit. Links are outside the required toolbar and are a common place for unsafe URLs.
- Real-time collaboration, presence, comments, and CRDTs are outside this release.

Assumptions:

- Reviewers can create two Supabase Auth users.
- Email confirmation is turned off in the Supabase project so sign-up returns a session immediately.
- Documents are private unless a `document_shares` row exists.
- One active editor session is the normal case. A `content_version` column still rejects a stale write from another tab.
- English UI. Light theme only.

## 4.2 Product Requirements

### P0 — first release

- Register, log in, and log out with email and password.
- Session survives refresh. Unauthenticated visitors who open `/dashboard` or `/documents/[id]` are sent to `/login`.
- Create a blank document and land in the editor.
- Rename from the editor title field. The dashboard shows the new title after returning.
- Edit with the required formatting commands.
- Autosave content and title. Reopening and refreshing shows the last successful save.
- Dashboard lists owned documents and documents shared with the user, with title, owner display name, and last modified time.
- Delete a document you own, after confirmation.
- Share with a registered user by email as viewer or editor.
- Change that permission. Revoke it.
- A viewer can read and cannot edit, rename, share, or delete.
- An editor can edit title and content and cannot share, revoke, or delete.
- A user with no share and no ownership gets the same unavailable state as a missing id.
- Import `.txt`, `.md`, and `.docx` under 2 MB into a new owned document.
- Reject the wrong extension, a mismatched type, an oversize file, and a parse failure with a visible message.
- Access checks run in Server Actions and in Postgres RLS.

### P1 — include only if the P0 path is already working

- Edit display name from the account menu.
- Playwright smoke: sign in, create, type, reload.
- Manual RLS script run in the Supabase SQL editor.

### P2 — after the assignment

- Original-file retention in Supabase Storage.
- Realtime multiplayer editing.
- Tables, images, links, comments, version history, public links, offline mode.

### Non-functional requirements

- A developer can finish P0 in 4–6 hours.
- Editor keystrokes stay local. The network write is debounced.
- Document JSON stored for one document stays at or below 1.5 MB.
- Server Actions and RLS both reject cross-user reads and writes.
- The service-role key is never an application environment variable.
- The UI is a light writing application: white canvas, neutral borders, one sidebar, one toolbar.

### Explicitly out of the first release

- Simultaneous cursors, operational transform, and Yjs.
- Sharing with people who do not have an account, and link sharing.
- Comments, suggestions, and version history.
- Image, table, header/footer, and tracked-change import.
- Mobile-native apps.

## 4.3 System Architecture

```mermaid
flowchart LR
  browser[Browser]
  vercel[NextjsOnVercel]
  proxy[proxy.ts session refresh]
  serverComp[ServerComponents]
  actions[ServerActions]
  auth[SupabaseAuth]
  db[SupabasePostgres_RLS]
  browser --> proxy --> serverComp
  browser --> actions
  proxy --> auth
  serverComp --> db
  actions --> db
  db --> auth
```

- **Browser:** TipTap runs only on the client. It holds unsaved edits and the save-status label.
- **proxy.ts:** On each matched request, creates a server Supabase client and calls `supabase.auth.getClaims()` so the auth cookie can refresh. Supabase documents this as required because Server Components cannot reliably write cookies. The proxy refreshes the session. Page-level checks still decide whether a route renders.
- **Server Components:** Load the dashboard and the document page with the user JWT. They render title, owner, access role, and initial JSON.
- **Server Actions:** The only mutation path. Each action calls `getClaims()`, validates input with Zod, checks the access role, then writes through the user-scoped Supabase client so RLS still applies.
- **Supabase Auth:** Email and password. The JWT `sub` is `auth.uid()` and matches `profiles.id`.
- **Postgres:** `profiles`, `documents`, `document_shares`. RLS uses `security definer` helpers so policies do not recurse.
- **No Storage service and no second backend process.**

Responsibility split: the client decides when the user is typing. The server decides whether the write is allowed and whether the JSON shape is acceptable. Postgres repeats the permission decision even if an action forgets a check.

## 4.4 Application Pages and User Experience

Visual system: light theme only. Page background `zinc-50`. Surfaces `white` with `border-zinc-200`. Text `zinc-900`, secondary text `zinc-500`. Primary actions `zinc-900` with white text. Canvas width `816px`, horizontal padding `64px` on desktop and `24px` below `768px`. Font: the default sans from the Next.js plus shadcn setup for UI, and the same face at `16px` / `1.7` line height inside the editor. No gradient backgrounds, no dark theme, no page-transition animation. Buttons change color on hover only.

```mermaid
flowchart TD
  login[Login]
  dashboard[Dashboard]
  editor[DocumentEditor]
  shareDlg[ShareDialog]
  importDlg[ImportDialog]
  login --> dashboard
  dashboard --> editor
  dashboard --> importDlg
  importDlg --> editor
  editor --> shareDlg
  editor --> dashboard
```

### Login and registration — `/login`

- Purpose: create a session.
- Layout: centered card, max width `400px`, wordmark "Ajaia", one-line description, tabs or a toggle for Sign in and Create account.
- Components: `AuthCard`, email input, password input, display-name input on registration, submit button, form-level error.
- Sign in fields: email, password. Create account fields: display name, email, password.
- Data: none until submit. Server Actions `signIn` and `signUp`.
- Loading: button label "Signing in…" or "Creating account…" and the button is disabled.
- Empty: the form itself is the empty state.
- Errors: invalid credentials, email already registered, password shorter than 8 characters, display name blank. The message sits above the button.
- Responsive: card keeps `16px` outer margin on a phone.

Successful sign-in redirects to `/dashboard`. Successful sign-up does the same when email confirmation is disabled. If confirmation is accidentally left on, the page shows "Confirm your email, then sign in." The project setup turns confirmation off.

### Dashboard — `/dashboard`

- Purpose: start a document or return to an existing one.
- Layout: full-height app shell. Left sidebar `240px` from `768px` up. Main column has a page title and two sections, "My documents" and "Shared with me".
- Sidebar: wordmark, New document button, Import button, the signed-in display name, account menu.
- Below `768px` the sidebar becomes a top bar: wordmark, New, Import, account menu. The two lists stack under it.
- Document row: title, owner display name, relative-or-absolute modified time (`3 Dec 2026, 14:02` in the user locale via `Intl.DateTimeFormat`), and a role label only on shared rows (`Can edit` or `Can view`). The whole row links to `/documents/[id]`.
- Owned rows include a delete action. Shared rows do not.
- Data: two queries, owned and shared, ordered by `updated_at` descending. Rows do not include `content`.
- Loading: `app/dashboard/loading.tsx` shows six skeleton rows.
- Empty owned: "No documents yet" plus the New and Import buttons. Empty shared: "Nothing has been shared with you."
- Error: `app/dashboard/error.tsx` says the documents could not be loaded and offers Retry.
- Create calls `createDocument` and redirects to the new editor. Import opens the import dialog.

### Document editor — `/documents/[id]`

- Purpose: read or write one document the current user can access.
- Layout: top bar, then a centered white canvas. Top bar contains back link "Documents", save status, and Share for the owner. The canvas starts with the title field, then the toolbar, then the writing area.
- Title is a plain input, visually a large title (`text-3xl`), not a TipTap node.
- Toolbar: Bold, Italic, Underline, Heading 1, Heading 2, Heading 3, Paragraph, font size `12 / 14 / 16 / 18 / 24`, bulleted list, numbered list. The active mark or block is shown with a filled neutral button.
- Save status text: "Unsaved changes", "Saving…", "Saved", or "Could not save".
- Data: `DocumentDetail` from the server render, including `content`, `contentVersion`, `access`, and owner.
- Loading: `loading.tsx` shows the top bar and a gray canvas block.
- Empty document: one empty paragraph and the placeholder "Start writing…".
- Unavailable: missing id, revoked share, and no access all render "This document is unavailable" and a link back to the dashboard. The page does not say whether the id exists.
- Viewer: TipTap `editable` is false, title is text, toolbar is hidden, Share is hidden.
- Editor: title and body save. Share is hidden.
- Owner: title, body, Share, and delete from the dashboard.
- Responsive: toolbar wraps. Canvas padding shrinks. Top bar stays one row; the save status can move under the title on the narrowest screens if the bar overflows.

### Share dialog

- Opened from Share on an owned document.
- Fields: recipient email, permission select with Viewer and Editor, Share button.
- Existing shares list: display name, email, permission select, Remove.
- Loading: the list shows a one-line "Loading people…" only when the dialog opens and shares are fetched.
- Errors: no account for that email, sharing with yourself, empty email. A duplicate email updates that person's permission and the list shows the new value.
- Success: the new row appears in the list. Close returns to the editor without navigation.

### Import dialog

- Opened from the dashboard.
- A file input accepts `.txt`, `.md`, `.markdown`, and `.docx`.
- Helper text: "Text, Markdown, and Word documents up to 2 MB. Images and tables in Word files are left out."
- Submit label: "Import".
- Loading: "Importing…" and inputs disabled.
- Errors stay in the dialog: unsupported file, file too large, could not read the file.
- Success closes the dialog and opens `/documents/[newId]`.

### Account menu

- Dropdown on the display name. Shows display name and email.
- Actions: Edit name (P1; if dropped, the menu still shows the name), Sign out.
- Sign out returns to `/login`.
- There is no separate profile route in v1. The menu is the profile surface required by the assignment.

## 4.5 Frontend Architecture

Routes:

- `/` redirects to `/dashboard` when a session exists, otherwise `/login`.
- `/login` is public.
- `/dashboard` and `/documents/[id]` call `getClaims()` in their server layout and redirect to `/login` when there is no verified user.

Component tree:

```text
app/layout.tsx
  AuthProvider is not used
  app/login/page.tsx
    AuthForm
  app/dashboard/page.tsx
    AppShell
      Sidebar
      AccountMenu
      DocumentSection
        DocumentRow
      ImportDialog
  app/documents/[id]/page.tsx
    EditorShell
      EditorTopBar
      DocumentTitle
      EditorToolbar
      DocumentEditor
      ShareDialog
```

Server and client boundary:

- Pages, dashboard lists, and the initial document fetch are Server Components.
- `AuthForm`, `DocumentEditor`, `EditorToolbar`, `DocumentTitle`, `ShareDialog`, `ImportDialog`, `AccountMenu`, and `DocumentRow` delete button are Client Components.
- The editor page passes serializable props into the client editor: `documentId`, `title`, `content`, `contentVersion`, `access`, `owner`.

State:

- No Redux, Zustand, or React Query.
- Dashboard data lives in the server render. `revalidatePath` runs after mutations that the user will see on return. The editor navigates with `redirect` from the create and import actions.
- Editor-local React state: `title`, `saveStatus`, `contentVersion`, and a ref for the save queue.
- TipTap owns the document body state.

Data fetching:

- Dashboard: two Supabase selects in the page.
- Editor: one select by id. RLS returns zero rows for both missing and forbidden documents. The page treats zero rows as unavailable.
- Shares: loaded inside the dialog through the `listShares` Server Action when the owner opens it.

Validation:

- Client checks keep the form honest: required fields, password length, file size, extension.
- Zod in every Server Action is authoritative. Client checks are not a security control.

Errors:

- `app/dashboard/error.tsx` and `app/documents/[id]/error.tsx` provide a retry button.
- Expected action failures return `{ ok: false, error }` and the dialog or form renders `error.message`. Unexpected exceptions hit the error boundary.

Reusable pieces: `AppShell`, `DocumentRow`, `SaveStatus`, and the shadcn `Button`, `Input`, `Dialog`, `DropdownMenu`, `Select`, `AlertDialog`, `Sonner`.

## 4.6 Rich Text Editor Architecture

Packages and extensions, all registered in `lib/editor/extensions.ts` and reused by the editor, Markdown parser, DOCX converter, and validator:

- `StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false })`. This provides document, paragraph, text, bold, italic, underline, strike, code, heading, bullet list, ordered list, list item, hard break, blockquote, code block, horizontal rule, and history. Underline is already in StarterKit on TipTap v3. Do not add `@tiptap/extension-underline`.
- `TextStyle` and `FontSize` from `@tiptap/extension-text-style`.
- `Placeholder.configure({ placeholder: 'Start writing…' })` in the browser editor only. Parsers omit Placeholder because it does not change stored JSON.

Toolbar commands, each run with `editor.chain().focus()`:

- Bold: `toggleBold`
- Italic: `toggleItalic`
- Underline: `toggleUnderline`
- Heading: `toggleHeading({ level: 1 | 2 | 3 })`
- Paragraph: `setParagraph`
- Font size: `setFontSize('16px')` for 12, 14, 16, 18, 24. Choosing 16 calls `unsetFontSize` so the default is stored as no mark.
- Lists: `toggleBulletList`, `toggleOrderedList`

Initialization:

```typescript
const editor = useEditor({
  immediatelyRender: false,
  extensions: editorExtensions,
  content: initialContent,
  editable: access !== 'viewer',
  editorProps: {
    attributes: {
      class: 'min-h-[60vh] outline-none',
      spellcheck: 'true',
    },
  },
})
```

The official Next.js guide requires `immediatelyRender: false` because Client Components still pre-render on the server. The editor page wraps this client subtree in `Suspense`, which that guide also requires when cache components would otherwise try to prerender the editor.

The page passes `initialContent` once. Later saves do not call `setContent`, which would move the caret. `setContent` is reserved for the first client mount if the server content arrives after mount. Restoring a saved document is `content: savedJson` or `editor.commands.setContent(savedJson, { emitUpdate: false })`.

Stored shape and empty document:

```typescript
export type TipTapMark = {
  type: 'bold' | 'italic' | 'underline' | 'strike' | 'code' | 'textStyle'
  attrs?: { fontSize?: string }
}

export type TipTapNode = {
  type: string
  attrs?: { level?: number }
  text?: string
  marks?: TipTapMark[]
  content?: TipTapNode[]
}

export type TipTapDoc = {
  type: 'doc'
  content: TipTapNode[]
}

export const emptyDocument: TipTapDoc = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
}
```

Example persisted JSON:

```json
{
  "type": "doc",
  "content": [
    {
      "type": "heading",
      "attrs": { "level": 1 },
      "content": [{ "type": "text", "text": "Weekly notes" }]
    },
    {
      "type": "paragraph",
      "content": [
        { "type": "text", "text": "Ship the " },
        { "type": "text", "text": "editor", "marks": [{ "type": "bold" }] },
        {
          "type": "text",
          "text": " today",
          "marks": [{ "type": "textStyle", "attrs": { "fontSize": "18px" } }]
        }
      ]
    },
    {
      "type": "bulletList",
      "content": [
        {
          "type": "listItem",
          "content": [
            { "type": "paragraph", "content": [{ "type": "text", "text": "Import" }] }
          ]
        }
      ]
    }
  ]
}
```

`documents.content` is this object in a `jsonb` column. HTML is not stored.

`validateContent` walks the tree before every content write and after every import:

- Root `type` is `doc` and `content` is an array.
- Allowed nodes: `doc`, `paragraph`, `text`, `heading`, `bulletList`, `orderedList`, `listItem`, `hardBreak`, `blockquote`, `codeBlock`, `horizontalRule`.
- Allowed marks: `bold`, `italic`, `underline`, `strike`, `code`, and `textStyle`.
- `heading.attrs.level` is 1, 2, or 3.
- `textStyle.attrs` contains only `fontSize`, matching `^(12|14|16|18|24)px$`.
- Text nodes contain a string. Other nodes do not contain `text`.
- Node count is at most 5,000. `JSON.stringify(content).length` is at most 1,500,000.
- Any other node, mark, or attribute fails validation with `VALIDATION`.

Strike, code, blockquote, code block, and horizontal rule stay in the schema because StarterKit and Markdown can produce them from paste or import. The toolbar does not advertise them. Leaving them in the schema avoids silently dropping pasted code on save.

Autosave hooks `editor.on('update')` and calls the queue in section 4.13. Placeholder text is not part of `getJSON()`.

## 4.7 Backend Architecture

All mutations are Server Actions in [app/documents/actions.ts](app/documents/actions.ts) and [app/auth/actions.ts](app/auth/actions.ts). There are no custom REST route handlers in v1. File import uses a Server Action that accepts `FormData`, with `serverActions.bodySizeLimit` set to `3mb` in `next.config.ts`. On Next.js 16 that key is the documented server-actions config; if the installed version still nests it under `experimental.serverActions`, use the installed docs. The 3 MB request ceiling sits above the 2 MB product limit so multipart overhead fits.

Every action does this, in order:

1. `const { data } = await supabase.auth.getClaims()`. Missing `data.claims.sub` returns `UNAUTHENTICATED`. Supabase documents `getClaims()` as the check that verifies the token signature. The user id is `data.claims.sub`. It is never taken from form input.
2. Parse input with Zod.
3. For document writes, read access with the user-scoped client. Zero rows becomes `NOT_FOUND`. The action also checks the role in application code: owner, editor, or viewer.
4. Write only the columns that action owns.
5. Return `ActionResult<T>`. Database unique-violation `23505` on a share becomes an update of `permission` for that pair. Other Postgres errors return a generic message and a server log. RLS failures surface as `NOT_FOUND` or `FORBIDDEN` after the action inspects the error code, and the UI copy stays "This document is unavailable" for read failures.

Business rules live in `lib/authz/permissions.ts` as pure functions (`canEdit`, `canManageShares`, `canDelete`) so tests do not need a database. Actions call those functions and still rely on RLS.

Auth actions:

- `signUp({ email, password, displayName })` calls `supabase.auth.signUp` with `options.data.display_name`. The profile trigger copies that metadata.
- `signIn({ email, password })` calls `signInWithPassword`.
- `signOut()` calls `signOut` and redirects to `/login`.

Cookie wiring is copied from the official Supabase Next.js SSR guide, not redesigned: `lib/supabase/client.ts` uses `createBrowserClient`, `lib/supabase/server.ts` uses `createServerClient` with `cookies()` from `next/headers`, and `lib/supabase/proxy.ts` exports `updateSession`. `proxy.ts` calls `updateSession` and returns its response. The guide's warning stands: do not run other code between creating that client and `getClaims()`.

## 4.8 Database Architecture

Three tables. No `document_attachments` table. Original bytes are not retained.

```mermaid
erDiagram
  authUsers ||--|| profiles : is
  profiles ||--o{ documents : owns
  profiles ||--o{ document_shares : receives
  documents ||--o{ document_shares : shared_as

  profiles {
    uuid id PK
    text email
    text display_name
    timestamptz created_at
  }
  documents {
    uuid id PK
    text title
    jsonb content
    int content_version
    uuid owner_id FK
    timestamptz created_at
    timestamptz updated_at
  }
  document_shares {
    uuid id PK
    uuid document_id FK
    uuid shared_with_user_id FK
    text permission
    timestamptz created_at
  }
```

`profiles.id` references `auth.users(id)` and is the same value as `auth.uid()`. `documents.owner_id` and `document_shares.shared_with_user_id` reference `profiles(id)`.

Migration `supabase/migrations/0001_init.sql`:

```sql
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null,
  created_at timestamptz not null default now(),
  constraint profiles_display_name_len check (char_length(display_name) between 1 and 80),
  constraint profiles_email_len check (char_length(email) between 3 and 320)
);

create unique index profiles_email_lower_uidx on public.profiles (lower(email));

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Untitled document',
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  content_version integer not null default 1,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documents_title_len check (char_length(title) between 1 and 200),
  constraint documents_version_positive check (content_version >= 1),
  constraint documents_content_size check (octet_length(content::text) <= 1500000)
);

create index documents_owner_updated_idx
  on public.documents (owner_id, updated_at desc);

create table public.document_shares (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  shared_with_user_id uuid not null references public.profiles (id) on delete cascade,
  permission text not null,
  created_at timestamptz not null default now(),
  constraint document_shares_permission_chk check (permission in ('viewer', 'editor')),
  constraint document_shares_unique_recipient unique (document_id, shared_with_user_id)
);

create index document_shares_recipient_idx
  on public.document_shares (shared_with_user_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
```

The trigger is `security definer` and owned by the migration role, which is the pattern in the Supabase user-management guide. It can insert the profile even though clients have no insert policy. `search_path` is empty, and the insert uses `public.profiles`, because an empty search path would otherwise make the trigger fail and block every sign-up.

Grants, applied in the same migration:

- `revoke all` on all three tables from `anon` and `authenticated`.
- `grant select, update` on `profiles` to `authenticated`.
- `grant select, insert, update, delete` on `documents` and `document_shares` to `authenticated`.
- No grant to `anon`.
- `service_role` keeps Supabase's bypass for the dashboard and migrations. The Next.js app never uses it.

`document_access` and `lookup_profile_by_email` are created in this same migration; their SQL is in section 4.9.

Relationships:

- Deleting an auth user deletes the profile, then that user's documents, then those documents' shares.
- Deleting a document deletes its shares.
- A profile cannot be removed while the auth user exists except through that cascade.

Nullable columns: none. Every column in the three tables is `not null`.

## 4.9 Authentication and Authorization

Registration stores the password in Supabase Auth. The app stores display name in `options.data.display_name`. The trigger creates exactly one profile. The client does not insert into `profiles`.

Login uses `signInWithPassword`. Logout uses `signOut` and clears the auth cookies through the server client. The session is the Supabase cookie `sb-<project-ref>-auth-token`, managed by `@supabase/ssr`.

Protected routes: the server layout for dashboard and documents calls `getClaims()` and redirects when `sub` is absent. The proxy only refreshes cookies.

Roles for one document:

- **Owner:** the `documents.owner_id` row. Can read, rename, edit, delete, share, change permission, and revoke.
- **Editor:** a share row with `permission = 'editor'`. Can read, rename, and edit content. Cannot delete, share, or change shares.
- **Viewer:** a share row with `permission = 'viewer'`. Can read. The editor is read-only.
- **Everyone else:** no row is visible. Knowing the UUID grants nothing.

Application helpers:

```typescript
export type AccessRole = 'owner' | 'editor' | 'viewer'

export function canEdit(role: AccessRole) {
  return role === 'owner' || role === 'editor'
}
export function canManageShares(role: AccessRole) {
  return role === 'owner'
}
export function canDelete(role: AccessRole) {
  return role === 'owner'
}
```

Database helpers, `security definer`, `search_path = ''`, execute granted only to `authenticated`:

```sql
create or replace function public.document_access(doc_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when d.owner_id = (select auth.uid()) then 'owner'
    when s.permission is not null then s.permission
    else null
  end
  from public.documents d
  left join public.document_shares s
    on s.document_id = d.id
   and s.shared_with_user_id = (select auth.uid())
  where d.id = doc_id
  limit 1;
$$;

create or replace function public.lookup_profile_by_email(lookup_email text)
returns table (id uuid, email text, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.email, p.display_name
  from public.profiles p
  where lower(p.email) = lower(lookup_email)
    and (select auth.uid()) is not null
  limit 1;
$$;

revoke all on function public.document_access(uuid) from public, anon;
revoke all on function public.lookup_profile_by_email(text) from public, anon;
grant execute on function public.document_access(uuid) to authenticated;
grant execute on function public.lookup_profile_by_email(text) to authenticated;
```

`document_access` bypasses RLS so policies on `documents` and `document_shares` can call it without querying each other and recursing. `lookup_profile_by_email` is an exact-match lookup so sharing does not require `select *` on every profile.

RLS:

```sql
alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_shares enable row level security;

create policy profiles_select_visible on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.documents d
      where d.owner_id = profiles.id
        and public.document_access(d.id) is not null
    )
    or exists (
      select 1
      from public.document_shares s
      join public.documents d on d.id = s.document_id
      where d.owner_id = (select auth.uid())
        and s.shared_with_user_id = profiles.id
    )
  );

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy documents_select_access on public.documents
  for select to authenticated
  using (public.document_access(id) is not null);

create policy documents_insert_own on public.documents
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy documents_update_editors on public.documents
  for update to authenticated
  using (public.document_access(id) in ('owner', 'editor'))
  with check (
    public.document_access(id) in ('owner', 'editor')
    and owner_id = (select d.owner_id from public.documents d where d.id = documents.id)
  );

create policy documents_delete_owner on public.documents
  for delete to authenticated
  using (public.document_access(id) = 'owner');

create policy shares_select_parties on public.document_shares
  for select to authenticated
  using (
    shared_with_user_id = (select auth.uid())
    or public.document_access(document_id) = 'owner'
  );

create policy shares_insert_owner on public.document_shares
  for insert to authenticated
  with check (
    public.document_access(document_id) = 'owner'
    and shared_with_user_id <> (select auth.uid())
  );

create policy shares_update_owner on public.document_shares
  for update to authenticated
  using (public.document_access(document_id) = 'owner')
  with check (
    public.document_access(document_id) = 'owner'
    and shared_with_user_id = shared_with_user_id
  );

create policy shares_delete_owner on public.document_shares
  for delete to authenticated
  using (public.document_access(document_id) = 'owner');
```

The update `with check` on documents keeps `owner_id` equal to the existing owner, so an editor cannot adopt the row. There is no insert policy on `profiles`. There is no policy for `anon`.

Revocation deletes the share row. The next select by that user returns zero rows because `document_access` no longer finds owner or share.

Implementation note: the documents update `with check` subquery reads `documents` from inside a `documents` policy. Because that subquery is subject to RLS, implement it as a one-line `security definer` function `document_owner_id(doc_id uuid)` if Postgres reports infinite recursion while applying the policy. The intended rule does not change: the stored owner stays the same.

## 4.10 API Design

Shared result type:

```typescript
export type ActionErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION'
  | 'CONFLICT'
  | 'IMPORT_UNSUPPORTED'
  | 'IMPORT_FAILED'

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ActionErrorCode; message: string } }

export type DocumentListItem = {
  id: string
  title: string
  updatedAt: string
  owner: { id: string; displayName: string }
  access: 'owner' | 'editor' | 'viewer'
}

export type DocumentDetail = {
  id: string
  title: string
  content: TipTapDoc
  contentVersion: number
  createdAt: string
  updatedAt: string
  owner: { id: string; displayName: string; email: string }
  access: 'owner' | 'editor' | 'viewer'
}

export type ShareRecord = {
  id: string
  permission: 'viewer' | 'editor'
  createdAt: string
  user: { id: string; email: string; displayName: string }
}
```

Operations:

**Create document.** Server Action `createDocument()`. Input: none. Output: `{ id: string }` then `redirect` to `/documents/[id]`. Auth: session. Authz: insert with `owner_id = auth.uid()`. Validation: none. Errors: `UNAUTHENTICATED`.

**List owned documents.** Server Component query, not an action. Select `id, title, updated_at, owner_id` from `documents` where `owner_id = uid`, order by `updated_at` desc. Join owner display name from `profiles`. Output: `DocumentListItem[]` with `access: 'owner'`. Errors render the dashboard error boundary.

**List shared documents.** Server Component query. Select shares for `shared_with_user_id = uid` with document title, `updated_at`, owner profile, and `permission`. Output: `DocumentListItem[]` with `access` set from `permission`. A document the user owns does not appear here.

**Fetch document.** Server Component. Select the document and owner profile by id. Output: `DocumentDetail` or the unavailable page when the select returns zero rows. `access` comes from `document_access` via a follow-up RPC, or from comparing `owner_id` and a share row the caller can select. Prefer calling `document_access` through `.rpc('document_access', { doc_id })` so the page does not infer a role from a filtered share list.

**Rename document.** Server Action `renameDocument({ documentId, title })`. Output: `{ title, updatedAt }`. Authz: `canEdit`. Validation: title trimmed, 1–200 characters. Errors: `UNAUTHENTICATED`, `VALIDATION`, `NOT_FOUND`. Updates the `title` column only.

**Update document content.** Server Action `updateDocumentContent({ documentId, content, baseVersion })`. Output: `{ contentVersion, updatedAt }`. Authz: `canEdit`. Validation: Zod plus `validateContent`. Update statement:

```sql
update documents
set content = $content,
    content_version = content_version + 1
where id = $id
  and content_version = $baseVersion
```

Implemented with the Supabase client `.update().eq('id', id).eq('content_version', baseVersion).select('content_version, updated_at')`. Zero returned rows after a document the caller can edit is `CONFLICT`. Zero rows because RLS hid the document is `NOT_FOUND`.

**Delete document.** Server Action `deleteDocument({ documentId })`. Output: `{ id: string }`. Authz: `canDelete`. The dashboard confirms first with `AlertDialog`. Errors: `NOT_FOUND`, `FORBIDDEN` when the caller is only an editor or viewer.

**Share document.** Server Action `shareDocument({ documentId, email, permission })`. Output: `ShareRecord`. Authz: `canManageShares`. Validation: email format, permission enum. Lookup uses `lookup_profile_by_email`. Unknown email is `NOT_FOUND` with message "No registered user uses that email." The caller's own email is `VALIDATION` with message "You already own this document." If the pair exists, update `permission` and return the row. Insert sets `shared_with_user_id` to the looked-up id.

**Update sharing permission.** Server Action `updateSharePermission({ documentId, sharedWithUserId, permission })`. Output: `ShareRecord`. Authz: owner. Validation: permission enum and uuid. Errors: `NOT_FOUND` when that share row is absent.

**Revoke document sharing.** Server Action `revokeShare({ documentId, sharedWithUserId })`. Output: `{ id: string }`. Authz: owner. Deletes one share row.

**List shares.** Server Action `listShares({ documentId })`. Output: `ShareRecord[]`. Authz: owner. Used by the dialog.

**Import uploaded file.** Server Action `importDocument(formData)`. Field name `file`. Output: `{ id: string }` then redirect to the editor. Authz: caller becomes `owner_id`. Validation and errors are in section 4.11. Codes: `IMPORT_UNSUPPORTED`, `IMPORT_FAILED`, `VALIDATION`.

## 4.11 File Upload Architecture

```mermaid
flowchart TD
  pick[Choose file]
  clientCheck[Extension and 2MB check]
  action[importDocument Server Action]
  sniff[Extension and MIME and size]
  convert[Convert to TipTap JSON]
  validate[validateContent]
  insert[Insert documents row]
  open[Open editor]
  pick --> clientCheck --> action --> sniff --> convert --> validate --> insert --> open
```

The browser sends the file once. The server reads `arrayBuffer`, enforces every limit again, converts, validates, inserts, and drops the bytes. Nothing is written to Storage.

Limits:

- Maximum file size: 2,097,152 bytes.
- Extensions: `.txt`, `.md`, `.markdown`, `.docx`. Compare the lowercased extension after the last dot. Reject names with a null byte.
- MIME, when the browser sends one, must match the extension:
  - `.txt`: empty or `text/plain`
  - `.md` and `.markdown`: empty, `text/plain`, `text/markdown`, or `text/x-markdown`
  - `.docx`: empty or `application/vnd.openxmlformats-officedocument.wordprocessingml.document`
- A non-empty MIME outside that set is `IMPORT_UNSUPPORTED`.
- The server also checks the DOCX zip magic bytes `PK` at the start of the buffer. A `.docx` that is not a zip is `IMPORT_FAILED`.

TXT conversion, in `lib/import/text-to-doc.ts`, builds JSON directly. It strips a leading BOM, splits on `\n`, and makes each line a paragraph. It does not parse HTML. Characters such as `<` stay text.

Markdown conversion uses `new MarkdownManager({ extensions: contentExtensions }).parse(source)`. `contentExtensions` is StarterKit with the same heading and link settings, plus TextStyle and FontSize. The TipTap docs state that in Node, without `window.DOMParser`, embedded HTML in Markdown stays literal text. That behavior is acceptable and is the one this import uses. `parse()` throws on a tokenizer failure; the action catches it and returns `IMPORT_FAILED`.

DOCX conversion:

1. `mammoth.convertToHtml({ buffer }, { externalFileAccess: false, convertImage: mammoth.images.imgElement(() => ({ src: '' })) })`.
2. Delete the resulting `<img>` tags before the next step so empty image tags are not meaningful.
3. `generateJSON(html, contentExtensions)` from `@tiptap/html`.
4. Install `happy-dom` because the server path of `@tiptap/html` requires it. Do not import `generateJSON` from `@tiptap/core` on the server; that entry is browser-only and throws when `window` is missing.

Mammoth's own README says it does not sanitize untrusted documents. The safety boundary here is: never send Mammoth HTML to the browser, never assign it to `dangerouslySetInnerHTML`, and persist only JSON that `validateContent` has accepted. The editor schema has no image node, so image markup does not survive `generateJSON`. `externalFileAccess` stays false so conversion cannot read local paths referenced by a document.

After conversion, `validateContent` runs. Failure is `IMPORT_FAILED` with "This file could not be converted into a document." Success inserts title and content. The title is the filename without its extension, trimmed, collapsed whitespace, truncated to 200 characters, or "Imported document" when the stem is empty. `owner_id` is the caller. `content_version` starts at 1.

Format support:

- **TXT:** full support for plain text. No formatting is invented. Each line becomes a paragraph.
- **Markdown:** headings, paragraphs, bold, italic, bullet lists, and numbered lists. Inline code and code fences survive as code marks or code blocks because those nodes are allowed. Tables and images are not a target. Raw HTML inside the Markdown file is stored as visible text on the server parser.
- **DOCX:** Mammoth maps semantic Word styles to simple HTML. Headings, paragraphs, bold, italic, underline, and lists are the supported subset. Images, tables, text boxes, headers, footers, comments, and tracked changes are omitted or flattened. Font sizes and colors from Word are not preserved. The imported document is then edited with Ajaia's own toolbar.

## 4.12 Document Sharing Architecture

```mermaid
sequenceDiagram
  participant Owner
  participant Dialog
  participant Action
  participant Db
  participant Recipient
  Owner->>Dialog: Share
  Dialog->>Action: email and permission
  Action->>Db: lookup_profile_by_email
  Action->>Db: insert or update document_shares
  Recipient->>Db: list shares for auth.uid
  Db-->>Recipient: document in Shared with me
  Recipient->>Db: open document
  Db-->>Recipient: content filtered by RLS
```

Steps:

1. The owner opens the document. The page already knows `access === 'owner'`, so it shows Share.
2. The owner enters an email and chooses Viewer or Editor.
3. `shareDocument` checks the session, Zod, and `canManageShares`.
4. `lookup_profile_by_email` returns the recipient or no row.
5. The action refuses the owner's own email.
6. Insert, or update `permission` when `(document_id, shared_with_user_id)` already exists.
7. The dialog shows the person and permission.
8. The recipient's next dashboard load queries `document_shares` for their user id and shows the document under Shared with me, with the owner's display name.
9. Opening the document uses the same fetch as any other document. Viewer mode hides editing. Editor mode allows title and content saves. Share stays hidden for both.

Duplicate sharing updates the permission. It does not create a second row; the unique constraint forbids that.

Unknown email returns a clear not-found message. This reveals whether an email is registered to someone who is already allowed to try sharing. That is acceptable for this assignment. The lookup is exact match, and `profiles` is not world-readable.

Self-sharing is rejected in the action and by the insert policy `shared_with_user_id <> auth.uid()`.

Revoke deletes the share. An open recipient tab fails its next save or reload and shows the unavailable state. This release has no live push of the revoke.

An editor who posts a share action receives `FORBIDDEN` from the action and from the share insert policy.

## 4.13 Autosave and Persistence

Debounce: **1000 ms** after the last body edit or title edit. Also flush when the title input blurs, when the editor loses focus, and when the user clicks Documents to go back. `beforeunload` calls `navigator.sendBeacon` only if a normal flush cannot be awaited; the primary path is the click handler awaiting the queue before `router.push('/dashboard')`.

Status values: `saved`, `dirty`, `saving`, `error`. The first paint of a freshly loaded document is `saved`.

Queue, kept in a ref so closures do not reorder saves:

- `contentVersion` starts as the loaded version.
- `dirty` becomes true on editor `onUpdate` or title change.
- A timer of 1000 ms starts on each change and resets while typing continues.
- When the timer fires, if a save is already in flight, set `queued = true` and return.
- The in-flight save sends the latest title and the latest `editor.getJSON()` plus the `contentVersion` from the last successful response.
- On success, store the returned `contentVersion` and mark `saved`. If `queued` is true, start another save immediately with the newest snapshot.
- On `CONFLICT`, fetch the document once. If `queued` is still true, the local snapshot is newer typing that has not been stored: retry that snapshot with the fetched version a single time. If `queued` is false, replace the editor with the server document using `setContent(..., { emitUpdate: false })` and show "Opened the latest saved version."
- On a network or 5xx failure, status becomes `error` and a Save button in the top bar retries the same snapshot. The retry uses the same `baseVersion`.

This queue is what stops an older request from landing last. Only one content request is in flight, and it always carries the newest snapshot taken at send time. The server predicate `content_version = baseVersion` still rejects a write from a second tab that loaded an older version.

Title and content can share one action, `saveDocument({ documentId, title, content, baseVersion })`, so one response advances one version. Rename-only from a future caller still exists as `renameDocument`, and it does not change `content_version`. The editor uses `saveDocument` for autosave so title and body cannot return out of order.

Reload reads `content` and `content_version` from Postgres and mounts TipTap with that JSON. Formatting is the JSON marks, so bold, lists, headings, and font size return with the document.

## 4.14 Security Architecture

Server and database controls:

- `getClaims()` on proxy refresh and on every protected layout and action. The claims come from a verified token. Supabase documents that a forged cookie must not be trusted on its own.
- Actions authorize with `canEdit`, `canManageShares`, and `canDelete` before writing.
- RLS policies in section 4.9 apply to the user-scoped client. A bug in an action does not open a row the policy hides.
- `owner_id` on insert must equal `auth.uid()`. Updates cannot change `owner_id`.
- Share insert requires owner, and the recipient must be a different user.
- Zod and `validateContent` reject unexpected JSON, including a `fontSize` that is not one of the five sizes. That blocks style-attribute injection through a hand-built request.
- Queries go through the Supabase client, which sends bound parameters. The app does not concatenate SQL.
- Import size, extension, MIME, and DOCX magic bytes are enforced on the server.
- DOCX HTML is converted to schema-limited JSON and discarded. It is never rendered as HTML.
- TXT is encoded as text nodes, so file contents are not parsed as HTML.
- Markdown HTML embedded in the file stays literal text on the Node parser.
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are the only Supabase variables. The publishable key is the public client key. The service-role key is not in `.env`, Vercel, or the repository. Database helpers that must bypass RLS are `security definer` functions inside Postgres, which is the documented trigger pattern, and they are not a license to put the service-role key in the app.
- Grants exclude `anon` from every application table.
- `lookup_profile_by_email` returns one exact match to an authenticated caller. It is not a list endpoint.
- Storage policies are unnecessary in v1 because no bucket is used.

Frontend restrictions, which are not security:

- Hiding Share, disabling the toolbar, and blocking the file input improve the interface.
- A viewer can still call an action. The action and RLS reject it.

XSS: React text and TipTap's renderer are the only ways content reaches the DOM. Stored content is JSON. An unknown node never gets an HTML sink.

Document ids are UUIDs. Authorization does not depend on unguessable ids. RLS is the control.

## 4.15 Testing Strategy

Vitest, colocated with the units it covers. These tests are the release bar. They run with `npm test` and do not need a live Supabase project.

- [lib/import/text-to-doc.test.ts](lib/import/text-to-doc.test.ts): a two-line string becomes two paragraphs; a `<script>` string stays a text node; a BOM is removed.
- [lib/import/validate-file.test.ts](lib/import/validate-file.test.ts): `.txt` under 2 MB passes; `.exe` fails; 2 MB plus one byte fails; `.docx` with MIME `text/plain` fails; `.md` with `text/markdown` passes.
- [lib/editor/validate-content.test.ts](lib/editor/validate-content.test.ts): the sample JSON in section 4.6 passes; a `fontSize` of `12px;color:red` fails; a node named `image` fails; an empty doc of one paragraph passes.
- [lib/authz/permissions.test.ts](lib/authz/permissions.test.ts): owner can delete and share; editor can edit and cannot share or delete; viewer can do neither.
- [lib/import/markdown-to-doc.test.ts](lib/import/markdown-to-doc.test.ts): `# Title` becomes a heading of level 1; `**bold**` becomes a bold mark. This test may use `MarkdownManager` if the package loads under Vitest. If the package requires a browser DOM, keep the test on `validateContent` of a fixture JSON and cover Markdown with one manual import. Do not mock a parser into a false pass.

Expected outcomes are assertions on returned objects and error codes, not snapshots of entire components.

Manual checks before calling the work done:

- User A cannot open User B's document URL.
- User B, after a viewer share, can open it and cannot type.
- After revoke, User B sees the unavailable state on reload.
- An imported `.docx` heading is visible after refresh.

P1, only after P0: one Playwright test that signs in against a test project, creates a document, types a word, reloads, and expects the word. RLS exercise in the SQL editor, inside a transaction that rolls back:

```sql
select set_config('request.jwt.claims', '{"sub":"<user-uuid>","role":"authenticated"}', true);
set local role authenticated;
select id from public.documents;
```

Run once as the owner and once as a stranger. The stranger's select returns no row for the owner's document.

## 4.16 Deployment Architecture

Project setup:

- Create a Supabase project.
- Authentication, Providers, Email: enable email, and turn **Confirm email** off for this assignment.
- Authentication, URL configuration: Site URL `http://localhost:3000` for local work and the Vercel URL for production. Add both to the redirect allow list.
- Run `supabase/migrations/0001_init.sql` in the SQL editor, or `supabase db push` if the CLI is linked. Apply grants and policies in that same file.
- Create the Next.js app with `npx create-next-app@latest` using TypeScript, Tailwind, App Router, and the `src/` directory disabled so files match section 4.17.
- Add shadcn/ui with the CLI that matches the Tailwind version the scaffold created.
- Deploy the Git repository to Vercel. Set the environment variables there. Production and local use separate Supabase projects if a reviewer wants isolation; one project is enough for the assignment.

No storage bucket is created.

Environment template `.env.example`:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

No secret belongs in this file. The publishable key is public by design and is still not committed with a real value; `.env.local` is gitignored.

Deployment verification:

- Sign up two users on the production URL.
- Create a document, type formatted text, refresh, and see it.
- Share viewer access, open it in a private window as the second user, and confirm the toolbar is absent.
- Import a small `.txt` and a small `.docx`.
- Sign out and confirm `/dashboard` returns to `/login`.

## 4.17 Project Folder Structure

```text
app/
  layout.tsx                 Root layout, fonts, Toaster
  page.tsx                   Redirect to dashboard or login
  login/page.tsx
  dashboard/page.tsx
  dashboard/loading.tsx
  dashboard/error.tsx
  documents/[id]/page.tsx
  documents/[id]/loading.tsx
  documents/[id]/error.tsx
  auth/actions.ts
  documents/actions.ts
components/
  auth/auth-form.tsx
  shell/app-shell.tsx
  shell/sidebar.tsx
  shell/account-menu.tsx
  dashboard/document-section.tsx
  dashboard/document-row.tsx
  dashboard/import-dialog.tsx
  editor/editor-shell.tsx
  editor/editor-top-bar.tsx
  editor/document-title.tsx
  editor/editor-toolbar.tsx
  editor/document-editor.tsx
  editor/share-dialog.tsx
  ui/                        shadcn primitives
lib/
  supabase/client.ts
  supabase/server.ts
  supabase/proxy.ts
  editor/extensions.ts
  editor/empty-document.ts
  editor/validate-content.ts
  editor/save-queue.ts
  import/validate-file.ts
  import/text-to-doc.ts
  import/markdown-to-doc.ts
  import/docx-to-doc.ts
  authz/permissions.ts
  validation/schemas.ts
  types.ts
proxy.ts
next.config.ts
supabase/migrations/0001_init.sql
.env.example
```

`components/ui` is generated by shadcn and stays presentational. `lib/editor/extensions.ts` is the single extension list so the editor and the importers cannot drift. `lib/editor/save-queue.ts` is framework-free aside from the action callback injected into it, which keeps the race rules testable if time remains. A test for the queue is P1; the queue still ships in P0.

## 4.18 Implementation Roadmap

Durations assume one developer who already has Supabase and Vercel accounts. Total about 6 hours. If time slips, drop P1 first, then font-size buttons while keeping heading levels. Do not drop RLS, autosave, or TXT and Markdown import. DOCX stays in the plan because the assignment names it; if Mammoth fails in the environment, ship a visible "Word import failed" and keep TXT and Markdown working.

**Phase 0 — scaffold, 30 minutes.** Create the Next.js app, install the packages in section 4.1, init shadcn, add the three Supabase client files and `proxy.ts` from the official guide, add `.env.example` and `.env.local`. Done when `npm run dev` renders the default page and a server component can call `getClaims()` without throwing.

**Phase 1 — database and auth, 60 minutes.** Apply `0001_init.sql`. Build `/login`, sign-up, sign-in, sign-out, and the protected dashboard shell with an empty list. Done when a new user has a `profiles` row and `/dashboard` redirects signed-out visitors.

**Phase 2 — documents, 60 minutes.** Create, list owned, open, rename, delete. Editor can be a plain textarea for this phase only as a stepping stone, replaced in phase 3 before the work is called done. Done when a created title survives refresh. Files: dashboard page, document page, `documents/actions.ts`, `permissions.ts`.

**Phase 3 — TipTap and autosave, 90 minutes.** Replace the textarea with TipTap, toolbar, validator, and the save queue. Done when bold text and a heading survive refresh and a second tab with an old `contentVersion` receives `CONFLICT`.

**Phase 4 — sharing, 50 minutes.** Share dialog, policies already in the migration, viewer mode. Done when user B sees a shared document and cannot save as a viewer.

**Phase 5 — import, 40 minutes.** File dialog, validators, TXT, Markdown, DOCX. Done when each sample file opens as an editable document owned by the importer.

**Phase 6 — tests and deploy, 40 minutes.** Vitest files from section 4.15, Vercel env, production smoke from section 4.16. Done when `npm test` passes and the production checklist has been clicked through once.

## 4.19 Tradeoffs and Future Improvements

Intentional simplifications that keep the build inside the timebox:

- One Next.js app and one Postgres database. No microservices, no job queue, and no separate import worker. DOCX conversion finishes inside the Server Action. A 2 MB cap keeps that request short.
- Sharing is between registered users only. The owner types an email. There is no invite message and no share link.
- Autosave is last-write-wins across tabs, with the version check refusing a stale tab. People do not see each other's carets.
- The profile directory is an exact-match function, not a search box.
- Word import keeps semantic text and lists and drops everything Mammoth cannot represent cleanly.
- Display-name editing and Playwright are P1.

Real-time collaboration is excluded because a correct version needs a CRDT or a server transform log, presence, conflict UX, and a much larger test matrix. TipTap's collaboration stack (Yjs) is a different product. Supabase Realtime can broadcast JSON, and broadcasting raw TipTap JSON from two editors will lose keystrokes. Shipping that would look collaborative and corrupt documents. The 4–6 hour budget is spent on persistence and access control instead.

With another 2–4 hours, the useful additions in order are: display-name editing, a Playwright smoke test, the manual RLS script turned into a checked-in SQL file, then image-free DOCX polish (style map for Heading 1–3). Storage of original files, public links, and realtime editing stay behind those.

Known limitations:

- Two people with edit access can overwrite each other if they type at the same time. The version check saves one of them from a silent stale write; it does not merge.
- Revocation is visible on the next request.
- DOCX fidelity is limited to Mammoth's semantic HTML.
- Authenticated users can probe whether an email has an account, one address at a time.
- Email confirmation is off, so a sign-up is immediately a session. That is an assignment choice. A production project turns confirmation on and adds the mail provider.

## 4.20 Acceptance Criteria

- A new user can register and land on the dashboard, then sign out and sign in again.
- The dashboard shows Ajaia branding, New, Import, owned documents, shared documents, titles, owners, modified times, and the account menu.
- Create opens a blank editor. The title can be changed. Bold, italic, underline, H1–H3, font size, bullets, and numbered lists work.
- After 1 second of inactivity the status becomes Saved. Refresh shows the same title, words, and marks.
- Owned and shared documents are visually separated.
- The owner can share with a second user as viewer and as editor, change the permission, and revoke it.
- The viewer cannot edit. The editor can edit and cannot open a working share control.
- A signed-in user who guesses another document's URL sees "This document is unavailable."
- A signed-out user who opens a document URL is sent to login.
- `.txt`, `.md`, and `.docx` imports create owned documents. An oversize or unknown file shows an error and creates nothing.
- Deleting an owned document removes it from the dashboard and removes its shares.
- `npm test` passes the Vitest files in section 4.15.
- The production deployment uses the env template variables only, and the service-role key is absent from Vercel.

## 4.21 AI-Assisted Engineering

AI coding tools can speed up the mechanical parts of this build: scaffolding the Next.js app, generating the shadcn layout, drafting `0001_init.sql` from this document, filling the TypeScript types in `lib/types.ts`, repeating the Server Action skeleton, and writing the first Vitest cases for pure functions.

Generated output still needs a human pass on the parts that fail quietly:

- Authorization in each action, especially share, update, and delete.
- RLS policies, grants, and `security definer` functions, including a real cross-user attempt.
- The profile trigger's `search_path` and schema-qualified names. A broken trigger blocks sign-up.
- `validateContent` and the import path, so DOCX HTML never reaches the browser.
- The save queue and `content_version` predicate, by reproducing a stale `baseVersion`.
- The editor's actual typing feel, focus, toolbar state, and mobile wrap.
- Production env, email-confirmation setting, and a second-user share test on the deployed URL.

AI-generated code is a draft. The acceptance checklist in section 4.20 is the proof that it works.

## 5. Collaboration upgrade

Simultaneous editing no longer uses the debounced TipTap JSON save as the merge path. The editor binds a Y.Doc through TipTap Collaboration and CollaborationCaret. A Hocuspocus process (`npm run collab`) forwards updates and is the only process that reads `SUPABASE_SERVICE_ROLE_KEY`.

Public links use `/s/[token]`. The database stores the SHA-256 of the token in `documents.link_token_hash`. `open_shared_document` is the only anonymous lookup. Restricted or revoked tokens do not return an editable document.

Roles are owner, editor, commenter, and viewer. Editors share only when `editors_can_share` is on. Commenters can write comments and cannot change the document. Viewers can read.

`document_versions` stores snapshots at least three minutes apart, and again when the last client disconnects. Restore applies the snapshot JSON into the live Y.Doc so connected clients receive it. Comments store a quote and a Yjs relative position in `document_comments.anchor`.

Run `supabase/migrations/0003_collaboration.sql` before using links, history, or comments.

