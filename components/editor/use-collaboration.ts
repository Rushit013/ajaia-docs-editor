"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { getSchema } from "@tiptap/core"
import { useEditor } from "@tiptap/react"
import Collaboration from "@tiptap/extension-collaboration"
import { prosemirrorJSONToYXmlFragment, ySyncPluginKey } from "y-prosemirror"
import CollaborationCaret from "@tiptap/extension-collaboration-caret"
import { HocuspocusProvider } from "@hocuspocus/provider"
import * as Y from "yjs"
import { createContentExtensions } from "@/lib/editor/extensions"
import { createEditorExtensions } from "@/lib/editor/editor-extensions"
import { collaboratorColor } from "@/lib/editor/collaborator-color"
import type { SaveStatus, TipTapDoc } from "@/lib/types"

export type Peer = { id: string; name: string; color: string }

function seedFragment(ydoc: Y.Doc, json: TipTapDoc | null | undefined) {
  if (!json) return
  const fragment = ydoc.getXmlFragment("default")
  if (fragment.length > 0) return
  try {
    const schema = getSchema(createContentExtensions())
    ydoc.transact(() => {
      prosemirrorJSONToYXmlFragment(schema, json, fragment)
    })
  } catch (error) {
    console.error(JSON.stringify({ action: "seedFragment", message: error instanceof Error ? error.message : "seed failed" }))
  }
}

export function useCollaboration(options: {
  documentId: string
  token: string | null
  user: { id: string; name: string }
  editable: boolean
  initialContent?: TipTapDoc | null
}) {
  const [status, setStatus] = useState<SaveStatus>(options.token ? "connecting" : "offline")
  const [peers, setPeers] = useState<Peer[]>([])
  const [provider, setProvider] = useState<HocuspocusProvider | null>(null)
  const [collabReady, setCollabReady] = useState(!options.token)
  const ydoc = useMemo(() => new Y.Doc(), [options.documentId])
  const previousDoc = useRef<Y.Doc | null>(null)
  const initialContent = useRef(options.initialContent)
  initialContent.current = options.initialContent
  const color = collaboratorColor(options.user.id)

  useEffect(() => {
    const previous = previousDoc.current
    previousDoc.current = ydoc
    if (previous && previous !== ydoc) previous.destroy()
  }, [ydoc])

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_COLLAB_URL
    if (!url || !options.token) {
      setProvider(null)
      setCollabReady(true)
      setStatus("offline")
      return
    }

    setCollabReady(false)
    const next = new HocuspocusProvider({
      url,
      name: options.documentId,
      document: ydoc,
      token: options.token,
    })
    const onStatus = ({ status: socket }: { status: string }) => {
      if (socket === "connecting") setStatus("connecting")
      if (socket === "connected" && next.synced && !next.hasUnsyncedChanges) setStatus("saved")
      if (socket === "disconnected") setStatus("offline")
    }
    const onSynced = () => {
      seedFragment(ydoc, initialContent.current)
      setCollabReady(true)
      if (!next.hasUnsyncedChanges) setStatus("saved")
    }
    const onUnsynced = ({ number }: { number: number }) => {
      if (number === 0 && next.synced) setStatus((current) => (current === "saving" ? current : "saved"))
    }
    const onStateless = ({ payload }: { payload: string }) => {
      if (payload === "stored") setStatus("saved")
    }
    const onDocUpdate = (_update: Uint8Array, origin: unknown) => {
      if (origin === ySyncPluginKey && next.synced) setStatus("saving")
    }
    const onAwareness = () => {
      const states = next.awareness?.getStates()
      if (!states) return
      const peersNext: Peer[] = []
      states.forEach((state, clientId) => {
        if (clientId === next.awareness?.clientID) return
        const user = state.user as { id?: string; name?: string; color?: string } | undefined
        if (!user?.name) return
        peersNext.push({
          id: String(clientId),
          name: user.name,
          color: user.color ?? collaboratorColor(user.id ?? String(clientId)),
        })
      })
      setPeers(peersNext)
    }

    next.on("status", onStatus)
    next.on("synced", onSynced)
    next.on("unsyncedChanges", onUnsynced)
    next.on("stateless", onStateless)
    next.awareness?.on("change", onAwareness)
    ydoc.on("update", onDocUpdate)
    if (next.synced) {
      seedFragment(ydoc, initialContent.current)
      setCollabReady(true)
      if (!next.hasUnsyncedChanges) setStatus("saved")
    }
    setProvider(next)

    return () => {
      next.off("status", onStatus)
      next.off("synced", onSynced)
      next.off("unsyncedChanges", onUnsynced)
      next.off("stateless", onStateless)
      next.awareness?.off("change", onAwareness)
      ydoc.off("update", onDocUpdate)
      next.destroy()
      setProvider(null)
      setCollabReady(!options.token)
      setPeers([])
    }
  }, [options.documentId, options.token, ydoc])

  const collaborate = provider !== null && collabReady
  const editor = useEditor(
    {
      immediatelyRender: false,
      editable: options.editable,
      content: collaborate ? undefined : options.initialContent ?? undefined,
      extensions: [
        ...createEditorExtensions(collaborate),
        ...(collaborate
          ? [
              Collaboration.configure({ document: ydoc }),
              CollaborationCaret.configure({
                provider,
                user: { id: options.user.id, name: options.user.name, color },
                render: (user) => {
                  const cursor = document.createElement("span")
                  cursor.className = "collaboration-carets__caret"
                  cursor.style.borderColor = String(user.color ?? color)
                  const label = document.createElement("span")
                  label.className = "collaboration-carets__label"
                  label.style.backgroundColor = String(user.color ?? color)
                  label.textContent = String(user.name ?? "Someone")
                  cursor.append(label)
                  return cursor
                },
              }),
            ]
          : []),
      ],
      editorProps: {
        attributes: {
          class: "ajaia-editor min-h-[60vh] px-1 pb-24 outline-none",
          spellcheck: "true",
        },
      },
      onUpdate: ({ transaction }) => {
        if (!provider) return
        const meta = transaction.getMeta(ySyncPluginKey) as { isChangeOrigin?: boolean } | undefined
        if (meta?.isChangeOrigin) return
        setStatus("saving")
      },
    },
    [ydoc, provider, collabReady, options.editable, options.documentId],
  )

  return { editor, status, peers, provider, setStatus }
}
