"use client"

import { useEffect, useState } from "react"
import { addComment, listComments, listVersions, restoreVersion, setCommentResolved } from "@/app/documents/collab-actions"
import { renameDocument } from "@/app/documents/actions"
import { DocumentEditor } from "@/components/editor/document-editor"
import { DocumentTitle } from "@/components/editor/document-title"
import { EditorToolbar } from "@/components/editor/editor-toolbar"
import { EditorTopBar } from "@/components/editor/editor-top-bar"
import { ShareDialog } from "@/components/editor/share-dialog"
import { useCollaboration, type Peer } from "@/components/editor/use-collaboration"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import type { CommentRecord, DocumentDetail, SaveStatus, VersionRecord } from "@/lib/types"
import { ySyncPluginKey, absolutePositionToRelativePosition } from "y-prosemirror"
import * as Y from "yjs"

export function EditorShell({
  document,
  shareToken,
  user,
}: {
  document: DocumentDetail
  shareToken?: string
  user: { id: string; name: string }
}) {
  const canEdit = document.access === "owner" || document.access === "editor"
  const canShare = document.access === "owner" || (document.access === "editor" && document.editorsCanShare)
  const canComment = document.access !== "viewer"
  const [title, setTitle] = useState(document.title)
  const [shareOpen, setShareOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [token, setToken] = useState<string | null>(shareToken ? JSON.stringify({ kind: "link", shareToken }) : null)
  const loadSharesRef = { current: () => {} }
  const collab = useCollaboration({
    documentId: document.id,
    token,
    user,
    editable: canEdit,
  })

  useEffect(() => {
    if (shareToken) return
    const supabase = createClient()
    void supabase.auth.getSession().then(({ data }) => {
      const accessToken = data.session?.access_token
      if (accessToken) setToken(JSON.stringify({ kind: "user", accessToken }))
    })
  }, [shareToken])

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (title.trim() && title !== document.title && canEdit) {
        void renameDocument({ documentId: document.id, title: title.trim() })
      }
    }, 600)
    return () => window.clearTimeout(handle)
  }, [title, document.id, document.title, canEdit])

  function addSelectionComment() {
    const editor = collab.editor
    if (!editor) return
    const { from, to } = editor.state.selection
    const quote = editor.state.doc.textBetween(from, to, " ")
    const body = window.prompt("Comment")
    if (!body) return
    const sync = ySyncPluginKey.getState(editor.state)
    let anchor: unknown = null
    if (sync?.type && sync.binding?.mapping) {
      const start = absolutePositionToRelativePosition(from, sync.type, sync.binding.mapping)
      const end = absolutePositionToRelativePosition(to, sync.type, sync.binding.mapping)
      anchor = { start: Y.relativePositionToJSON(start), end: Y.relativePositionToJSON(end) }
    }
    void addComment({ documentId: document.id, body, quote, anchor })
    setCommentsOpen(true)
  }

  return (
    <div className="min-h-full bg-[#f8f9fa] text-zinc-900">
      <EditorTopBar
        status={collab.status}
        canShare={canShare}
        peers={collab.peers}
        onBack={() => {
          window.location.href = "/dashboard"
        }}
        onShare={() => {
          setShareOpen(true)
          loadSharesRef.current()
        }}
        onHistory={() => setHistoryOpen(true)}
      />
      <div className="mx-auto flex w-full max-w-6xl gap-4 px-4 py-6">
        <div className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-[816px] border border-zinc-200 bg-white">
            <DocumentTitle title={title} editable={canEdit} onChange={setTitle} onBlur={() => undefined} />
            <EditorToolbar editor={collab.editor} onComment={canComment ? addSelectionComment : undefined} />
            <DocumentEditor editor={collab.editor} />
          </div>
        </div>
        {historyOpen ? (
          <HistoryPanel
            documentId={document.id}
            canRestore={document.access === "owner" || document.access === "editor"}
            onClose={() => setHistoryOpen(false)}
          />
        ) : null}
        {commentsOpen ? (
          <CommentsPanel documentId={document.id} canComment={canComment} onClose={() => setCommentsOpen(false)} />
        ) : null}
      </div>
      {canShare ? (
        <ShareDialog
          documentId={document.id}
          title={title}
          open={shareOpen}
          onOpenChange={setShareOpen}
          loadRef={loadSharesRef}
          linkAccess={document.linkAccess}
          linkPermission={document.linkPermission}
          linkActive={document.linkActive}
          editorsCanShare={document.editorsCanShare}
          canManageLink={document.access === "owner"}
        />
      ) : null}
    </div>
  )
}

function HistoryPanel({
  documentId,
  canRestore,
  onClose,
}: {
  documentId: string
  canRestore: boolean
  onClose: () => void
}) {
  const [versions, setVersions] = useState<VersionRecord[]>([])
  const [preview, setPreview] = useState<VersionRecord | null>(null)
  useEffect(() => {
    void listVersions({ documentId }).then((result) => {
      if (result.ok) setVersions(result.data)
    })
  }, [documentId])

  return (
    <aside className="w-80 shrink-0 border border-zinc-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium">Version history</h2>
        <button type="button" className="text-sm text-zinc-500" onClick={onClose}>Close</button>
      </div>
      <ul className="space-y-2">
        {versions.length === 0 ? <li className="text-sm text-zinc-500">No saved versions yet.</li> : null}
        {versions.map((version) => (
          <li key={version.id}>
            <button type="button" className="w-full text-left text-sm" onClick={() => setPreview(version)}>
              <span className="block font-medium">Version {version.versionNumber}</span>
              <span className="text-zinc-500">{version.authorName} · {new Date(version.createdAt).toLocaleString()}</span>
            </button>
          </li>
        ))}
      </ul>
      {preview ? (
        <div className="mt-4 border-t border-zinc-200 pt-3">
          <p className="mb-2 text-xs text-zinc-500">Older version, read only</p>
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap text-sm">{JSON.stringify(preview.snapshot, null, 2)}</pre>
          {canRestore ? (
            <Button
              className="mt-3"
              size="sm"
              onClick={() => {
                if (!window.confirm("Restore this version? The current text is kept in history.")) return
                void restoreVersion({ documentId, versionId: preview.id })
              }}
            >
              Restore this version
            </Button>
          ) : null}
        </div>
      ) : null}
    </aside>
  )
}

function CommentsPanel({
  documentId,
  canComment,
  onClose,
}: {
  documentId: string
  canComment: boolean
  onClose: () => void
}) {
  const [comments, setComments] = useState<CommentRecord[]>([])
  const [reply, setReply] = useState("")
  const [replyTo, setReplyTo] = useState<string | null>(null)

  function refresh() {
    void listComments({ documentId }).then((result) => {
      if (result.ok) setComments(result.data)
    })
  }

  useEffect(() => {
    refresh()
  }, [documentId])

  return (
    <aside className="w-80 shrink-0 border border-zinc-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium">Comments</h2>
        <button type="button" className="text-sm text-zinc-500" onClick={onClose}>Close</button>
      </div>
      <ul className="space-y-3">
        {comments.map((comment) => (
          <li key={comment.id} className={comment.parentId ? "ml-4" : ""}>
            <p className="text-sm font-medium">{comment.author.displayName}</p>
            {comment.quote ? <p className="text-xs text-zinc-500">“{comment.quote}”</p> : null}
            <p className="text-sm">{comment.body}</p>
            {comment.resolved ? <p className="text-xs text-zinc-500">Resolved</p> : null}
            {canComment ? (
              <div className="mt-1 flex gap-2 text-xs">
                <button type="button" onClick={() => setReplyTo(comment.id)}>Reply</button>
                <button type="button" onClick={() => void setCommentResolved({ documentId, commentId: comment.id, resolved: !comment.resolved }).then(refresh)}>
                  {comment.resolved ? "Reopen" : "Resolve"}
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {canComment && replyTo ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={(event) => {
            event.preventDefault()
            void addComment({ documentId, body: reply, parentId: replyTo }).then(() => {
              setReply("")
              setReplyTo(null)
              refresh()
            })
          }}
        >
          <textarea className="w-full border border-zinc-200 p-2 text-sm" value={reply} onChange={(event) => setReply(event.target.value)} />
          <Button type="submit" size="sm">Reply</Button>
        </form>
      ) : null}
    </aside>
  )
}

export type { Peer, SaveStatus }
