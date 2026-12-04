# Walkthrough video

Target length: 3–5 minutes. Record the deployed site: https://ajaia-docs-editor-git-main-rushit013.vercel.app/

Final URL, after you upload the recording: [ADD WALKTHROUGH VIDEO URL]

Sign in as testdev34@yopmail.com with password Test@123 for the first account. Use a second account you created for the sharing section. Use a normal window and a private window. Do not read the password aloud if the video will be public.

## 1. Introduction (20–30 seconds)

**Show:** The dashboard, already signed in, with the Ajaia sidebar.

**Say:** This is Ajaia Docs, a collaborative editor built for the assignment. The site is a Next.js app. Accounts and documents are in Supabase. Live typing goes through a separate collaboration server, not through the page refresh.

**Do:** Point at the sidebar: New document, Import, the document filters, and the account name.

## 2. Dashboard and document creation (40 seconds)

**Show:** The document list, then a new document opening.

**Say:** The dashboard splits documents I own from documents shared with me. Search filters by title. Trash is for documents I delete, and they stay recoverable until I delete them permanently.

**Do:** Click **New document**. Wait until the editor opens. Change the title and pause so the new title is visible. Click **Documents** and show the new row back on the dashboard, then open it again.

## 3. Rich-text editing and saving (50 seconds)

**Show:** The sticky toolbar and the page body. Scroll the page once so the toolbar stays put.

**Say:** Formatting is bold, italic, underline, strikethrough, three heading levels, font size, lists, quote, and link. The status next to Share moves to Saving while I type and back to Saved when the collaboration server stores the document. I am not clicking a save button.

**Do:** Type a short sentence. Apply bold and Heading 1. Scroll. If a second window is already open on the same document, show the text appear there. If the second window is not ready yet, say you will show that during sharing.

## 4. File upload and import (40 seconds)

**Show:** The dashboard Import dialog, then the imported document.

**Say:** Import accepts `.txt`, `.md`, and `.docx` up to 2 MB. A Word file keeps headings and paragraphs. Images and tables are left out. Other file types are rejected.

**Do:** Import a small `.txt` or `.md` whose contents you can read on camera. Show those words in the editor, not an empty page. If you have a moment, show the error for an unsupported file. Do not spend the whole section on the error.

## 5. Document sharing with another user (50 seconds)

**Show:** The Share dialog, then the second account.

**Say:** I can share with someone who already has an account, as a viewer or an editor. I can also turn on anyone with the link. The database stores a hash of that link, not the raw token. A viewer can read the document. The toolbar is still on screen, and the editor does not accept edits. Share is hidden for that role.

**Do:** Share the document with the second account as a viewer, or as an editor if you want the live-typing shot. Open the second session. Show the document under **Shared with me**, not under the owner's shared list. Open it. If the permission is editor, type in the second window and show the first window update. If you use the link, open `/s/...` in a private window that is signed out and show the document without a login redirect.

Skip commenter, or say in one sentence that commenter can be selected but the signed-in document page does not open for that role yet.

## 6. Architecture and technical decisions (40 seconds)

**Show:** A simple diagram is enough: browser, Next.js, Hocuspocus, Supabase. You can show `ARCHITECTURE.md` or draw it. Then show the editor status as Saved.

**Say:** The page never gets the service-role key. Supabase Row Level Security limits what a signed-in user can read. The collaboration process is the only place that key is set, and it is what writes the Yjs state. Two browsers do not post the whole document at each other. Yjs merges the edits. That is why this is two deployed services, Vercel for the site and Render for the socket, instead of one serverless app.

**Do:** Mention Trash only if you have run `0004_trash.sql`. If you have not, say delete is not on camera because Trash needs that migration.

## 7. AI workflow and tradeoffs (30 seconds)

**Show:** `AI_WORKFLOW.md` scrolled to the debugging section, or the editor if you would rather stay in the product.

**Say:** I used Cursor to plan and implement against the spec. I still checked the running app. The important misses were an import that saved and then showed a blank page, a socket that closed before it connected, and an account menu that crashed the dashboard. Those were fixed by reading the actual failure, not by regenerating the app. History and comments are stored and not shown, and that is an intentional cut for time.

**Do:** Do not claim a test suite you did not run. You can say unit tests exist and are run with `npm test` if you have run them.

## 8. Conclusion (10 seconds)

**Show:** The dashboard.

**Say:** That is Ajaia Docs: create, format, import, share, and edit together, with the limits I just named.

**Do:** Stop the recording. Upload it, then replace [ADD WALKTHROUGH VIDEO URL] in this file and in `SUBMISSION.md`.
