"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useEditor } from "@tiptap/react"
import Collaboration from "@tiptap/extension-collaboration"
import { ySyncPluginKey } from "y-prosemirror"
import CollaborationCaret from "@tiptap/extension-collaboration-caret"
import { HocuspocusProvider } from "@hocuspocus/provider"
import * as Y from "yjs"
import { createEditorExtensions } from "@/lib/editor/editor-extensions"
import { collaboratorColor } from "@/lib/editor/collaborator-color"
import type { SaveStatus } from "@/lib/types"

export type Peer = { id: string; name: string; color: string }

export function useCollaboration(options: {
  documentId: string
  token: string | null
  user: { id: string; name: string }
  editable: boolean
}) {
  const [status, setStatus] = useState<SaveStatus>(options.token ? "connecting" : "offline")
  const [peers, setPeers] = useState<Peer[]>([])
  const [provider, setProvider] = useState<HocuspocusProvider | null>(null)
  const ydoc = useMemo(() => new Y.Doc(), [options.documentId])
  const previousDoc = useRef<Y.Doc | null>(null)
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
      setStatus("offline")
      return
    }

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
    if (next.synced && !next.hasUnsyncedChanges) setStatus("saved")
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
      setPeers([])
    }
  }, [options.documentId, options.token, ydoc])

  const editor = useEditor(
    {
      immediatelyRender: false,
      editable: options.editable,
      extensions: [
        ...createEditorExtensions(true),
        Collaboration.configure({ document: ydoc }),
        ...(provider
          ? [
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
          class: "ajaia-editor min-h-[60vh] px-6 pb-24 outline-none md:px-16",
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
    [ydoc, provider, options.editable],
  )

  return { editor, status, peers, provider }
}
