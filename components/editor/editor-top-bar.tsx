"use client"

import { Button } from "@/components/ui/button"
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
  status,
  canShare,
  peers,
  onBack,
  onShare,
  onHistory,
}: {
  status: SaveStatus
  canShare: boolean
  peers: { id: string; name: string; color: string }[]
  onBack: () => void
  onShare: () => void
  onHistory: () => void
}) {
  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-zinc-200 bg-white px-4 py-2 md:px-6">
      <button type="button" onClick={onBack} className="text-sm font-medium text-zinc-800">
        Ajaia
      </button>
      <div className="ml-auto flex items-center gap-2">
        <div className="flex -space-x-1">
          {peers.map((peer) => (
            <span
              key={peer.id}
              title={peer.name}
              className="inline-flex size-7 items-center justify-center rounded-full border border-white text-xs text-white"
              style={{ backgroundColor: peer.color }}
            >
              {peer.name.slice(0, 1).toUpperCase()}
            </span>
          ))}
        </div>
        <span className={`text-sm ${status === "error" || status === "offline" ? "text-red-700" : "text-zinc-500"}`}>
          {labels[status]}
        </span>
        <Button type="button" size="sm" variant="outline" onClick={onHistory}>
          Version history
        </Button>
        {canShare ? (
          <Button type="button" size="sm" onClick={onShare}>
            Share
          </Button>
        ) : null}
      </div>
    </div>
  )
}
