"use client"

import { useEffect, useRef, useState } from "react"
import type { HocuspocusProvider } from "@hocuspocus/provider"
import { addComment, listComments, listVersions, restoreVersion, setCommentResolved } from "@/app/documents/collab-actions"
import { renameDocument, saveDocument } from "@/app/documents/actions"
import { DocumentEditor } from "@/components/editor/document-editor"
import { DocumentTitle } from "@/components/editor/document-title"
import { EditorToolbar } from "@/components/editor/editor-toolbar"
import { EditorTopBar } from "@/components/editor/editor-top-bar"
import { ShareDialog } from "@/components/editor/share-dialog"
import { useCollaboration, type Peer } from "@/components/editor/use-collaboration"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import type { CommentRecord, DocumentDetail, SaveStatus, TipTapDoc, VersionRecord } from "@/lib/types"
import { ySyncPluginKey, absolutePositionToRelativePosition } from "y-prosemirror"
import * as Y from "yjs"

const STORE_WAIT_MS = 2500
const OFFLINE_SAVE_MS = 1000

function waitForStored(provider: HocuspocusProvider) {
  return new Promise<boolean>((resolve) => {
    let settled = false
    const finish = (stored: boolean) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      provider.off("stateless", onStateless)
      resolve(stored)
    }
    const onStateless = ({ payload }: { payload: string }) => {
      if (payload === "stored") finish(true)
    }
    const timer = window.setTimeout(() => finish(false), STORE_WAIT_MS)
    provider.on("stateless", onStateless)
    provider.disconnect()
  })
}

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
  const [title, setTitle] = useState(document.title)
  const [titleError, setTitleError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const savedTitle = useRef(document.title)
  const titleRef = useRef(title)
  titleRef.current = title
  const versionRef = useRef(document.contentVersion)
  const savedBody = useRef(JSON.stringify(document.content))
  const saveQueue = useRef(Promise.resolve(true))
  const persistInFlight = useRef<Promise<boolean> | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [token, setToken] = useState<string | null>(shareToken ? JSON.stringify({ kind: "link", shareToken }) : null)
  const loadSharesRef = { current: () => {} }
  const collab = useCollaboration({
    documentId: document.id,
    token,
    user,
    editable: canEdit,
    initialContent: document.content,
  })
  const collabRef = useRef(collab)
  collabRef.current = collab
  const offlineTimer = useRef<number | null>(null)

  useEffect(() => {
    if (shareToken) return
    const supabase = createClient()
    void supabase.auth.getSession().then(({ data }) => {
      const accessToken = data.session?.access_token
      if (accessToken) setToken(JSON.stringify({ kind: "user", accessToken }))
    })
  }, [shareToken])

  async function persistTitle(next: string) {
    const trimmed = next.trim()
    if (!canEdit || !trimmed || trimmed === savedTitle.current) return
    const result = await renameDocument({ documentId: document.id, title: trimmed })
    if (!result.ok) {
      setTitleError(result.error.message)
      return
    }
    savedTitle.current = result.data.title
    setTitleError(null)
  }

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void persistTitle(title)
    }, 600)
    return () => window.clearTimeout(handle)
  }, [title, document.id, canEdit])

  function enqueueBodySave(content: TipTapDoc) {
    const run = saveQueue.current.then(() => writeBody(content))
    saveQueue.current = run.then(
      () => true,
      () => false,
    )
    return run
  }

  async function writeBody(content: TipTapDoc) {
    const serialized = JSON.stringify(content)
    if (serialized === savedBody.current) return true
    const titleToSave = titleRef.current.trim()
    if (!titleToSave) {
      setSaveError("Enter a title.")
      collabRef.current.setStatus("error")
      return false
    }
    collabRef.current.setStatus("saving")
    const result = await saveDocument({
      documentId: document.id,
      title: titleToSave,
      content,
      baseVersion: versionRef.current,
    })
    if (!result.ok) {
      setSaveError(result.error.message)
      collabRef.current.setStatus("error")
      return false
    }
    savedBody.current = serialized
    versionRef.current = result.data.contentVersion
    setSaveError(null)
    collabRef.current.setStatus("saved")
    return true
  }

  function persistBody() {
    if (persistInFlight.current) return persistInFlight.current
    const run = flushBody()
    persistInFlight.current = run
    void run.finally(() => {
      persistInFlight.current = null
    })
    return run
  }

  async function flushBody() {
    if (!canEdit) return true
    const editor = collabRef.current.editor
    if (!editor) return true
    if (offlineTimer.current) {
      window.clearTimeout(offlineTimer.current)
      offlineTimer.current = null
    }
    const content = editor.getJSON() as TipTapDoc
    const provider = collabRef.current.provider
    const status = collabRef.current.status
    if (provider?.synced && (provider.hasUnsyncedChanges || status === "saving" || status === "dirty")) {
      const stored = await waitForStored(provider)
      if (stored) {
        savedBody.current = JSON.stringify(content)
        return true
      }
    } else if (provider?.synced) {
      return true
    } else if (provider) {
      provider.disconnect()
    }
    return enqueueBodySave(content)
  }

  const persistBodyRef = useRef(persistBody)
  persistBodyRef.current = persistBody

  useEffect(() => {
    const onHide = () => {
      void persistBodyRef.current()
    }
    window.addEventListener("pagehide", onHide)
    return () => window.removeEventListener("pagehide", onHide)
  }, [])

  useEffect(() => {
    const editor = collab.editor
    if (!editor || !canEdit) return
    const onUpdate = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (!transaction.docChanged) return
      if (collabRef.current.provider?.synced) return
      collabRef.current.setStatus("saving")
      if (offlineTimer.current) window.clearTimeout(offlineTimer.current)
      offlineTimer.current = window.setTimeout(() => {
        offlineTimer.current = null
        const json = collabRef.current.editor?.getJSON()
        if (json) void enqueueBodySave(json as TipTapDoc)
      }, OFFLINE_SAVE_MS)
    }
    editor.on("update", onUpdate)
    return () => {
      editor.off("update", onUpdate)
      if (offlineTimer.current) {
        window.clearTimeout(offlineTimer.current)
        offlineTimer.current = null
        void enqueueBodySave(editor.getJSON() as TipTapDoc)
      }
    }
  }, [collab.editor, canEdit])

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
  }

  return (
    <div className="min-h-full bg-[#F9FAFB] text-gray-900">
      <EditorTopBar
        title={title}
        editable={canEdit}
        status={collab.status}
        onTitleChange={setTitle}
        onTitleBlur={() => void persistTitle(title)}
        canShare={canShare}
        peers={collab.peers}
        toolbar={<EditorToolbar editor={collab.editor} />}
        onBack={() => {
          void persistBody().then((saved) => {
            if (saved) window.location.href = "/dashboard"
          })
        }}
        onShare={() => {
          setShareOpen(true)
          loadSharesRef.current()
        }}
      />
      <div className="min-h-[calc(100vh-56px)] bg-[#F9FAFB] px-4 py-8">
        <div className="mx-auto min-h-[78vh] max-w-[820px] rounded-xl border border-gray-200/80 bg-white px-6 pt-10 pb-16 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:px-12">
          <DocumentTitle title={title} editable={canEdit} onChange={setTitle} onBlur={() => void persistTitle(title)} />
          {titleError ? <p className="mb-4 text-sm text-red-700">{titleError}</p> : null}
          {saveError ? <p className="mb-4 text-sm text-red-700">{saveError}</p> : null}
          <DocumentEditor editor={collab.editor} />
        </div>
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
