# Ajaia Docs

A collaborative document editor. Accounts, documents, and permissions live in Supabase. Simultaneous editing uses a small Hocuspocus server and Yjs.

## Run locally

1. Copy `.env.example` to `.env.local` and fill in the Supabase URL, publishable key, and service-role key.
2. In the Supabase SQL editor, run the files in `supabase/migrations` in order: `0001_init.sql`, `0002_fix_document_select_policy.sql`, `0003_collaboration.sql`.
3. Turn off email confirmation under Authentication → Sign In / Providers → Email.
4. Start both processes:

```bash
npm run dev
npm run collab
```

Open http://127.0.0.1:3000.

`SUPABASE_SERVICE_ROLE_KEY` is read only by `npm run collab`. Do not expose it to the browser.

## Two-person test

1. Sign in as the owner and create a document.
2. Click Share, set general access to Anyone with the link, and copy the URL.
3. Open that URL in a private window.
4. Type in both windows. Each side should see the other text without refreshing, along with the other cursor.
5. Version history appears in the editor header after a few minutes of edits, or when the last person leaves.

## Tests

```bash
npm test
```
