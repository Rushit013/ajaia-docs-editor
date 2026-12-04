"use client"

import { ArrowLeft, Globe, Loader2 } from "lucide-react"
import type { SaveStatus } from "@/lib/types"

const labels: Record<SaveStatus, string> = {
  dirty: "Unsaved changes",
  saving: "Saving…",
  saved: "Saved",
  error: "Could not save",
  connecting: "Connecting…",
  offline: "Offline",
}

export function EditorTopBar({
  title,
  editable = false,
  status,
  canShare,
  peers,
  toolbar,
  onBack,
  onShare,
  onTitleChange,
  onTitleBlur,
}: {
  title: string
  editable?: boolean
  status: SaveStatus
  canShare: boolean
  peers: { id: string; name: string; color: string }[]
  toolbar: React.ReactNode
  onBack: () => void
  onShare: () => void
  onTitleChange?: (title: string) => void
  onTitleBlur?: () => void
}) {
  const busy = status === "saving" || status === "connecting" || status === "dirty"
  const calm = status === "saved"

  return (
    <div className="sticky top-0 z-30 grid grid-cols-[minmax(0,1fr)_auto] border-b border-gray-200 bg-white/95 backdrop-blur lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center">
      <div className="flex h-14 min-w-0 items-center gap-3 px-4">
        <button type="button" onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          <span className="flex size-7 items-center justify-center rounded-md bg-zinc-900 text-xs text-white">A</span>
          Ajaia
        </button>
        <span className="h-4 w-px bg-gray-200" aria-hidden="true" />
        <div className="flex min-w-0 items-center gap-1.5 text-sm">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-gray-600 transition hover:bg-gray-100 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
          >
            <ArrowLeft className="size-4 shrink-0" />
            Documents
          </button>
          <span className="text-gray-300">/</span>
          {editable ? (
            <input
              value={title}
              aria-label="Document title"
              onChange={(event) => onTitleChange?.(event.target.value)}
              onBlur={onTitleBlur}
              className="w-full max-w-[8rem] min-w-0 bg-transparent font-medium text-gray-900 outline-none sm:max-w-[16rem]"
            />
          ) : (
            <span className="max-w-[8rem] truncate font-medium text-gray-900 sm:max-w-[16rem]">{title}</span>
          )}
        </div>
      </div>
      <div className="col-span-2 flex h-11 items-center justify-center border-t border-gray-100 px-4 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:h-14 lg:border-t-0">
        <div className="mx-auto max-w-full overflow-x-auto">{toolbar}</div>
      </div>
      <div className="flex h-14 items-center justify-end gap-3 pr-4 lg:col-start-3">
        <div className="flex -space-x-2">
          {peers.map((peer) => (
            <span
              key={peer.id}
              title={peer.name}
              className="inline-flex size-7 items-center justify-center rounded-full text-xs font-medium text-white ring-2 ring-white"
              style={{ backgroundColor: peer.color }}
            >
              {peer.name.slice(0, 1).toUpperCase()}
            </span>
          ))}
        </div>
        <span className={`inline-flex items-center gap-1.5 text-xs text-gray-500 ${status === "error" || status === "offline" ? "text-red-700" : ""}`}>
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : calm ? <span className="size-2 rounded-full bg-emerald-500" /> : null}
          {labels[status]}
        </span>
        {canShare ? (
          <button
            type="button"
            onClick={onShare}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
          >
            <Globe className="size-4" />
            Share
          </button>
        ) : null}
      </div>
    </div>
  )
}
