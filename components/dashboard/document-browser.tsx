"use client"

import { useMemo, useState } from "react"
import { DocumentSection } from "@/components/dashboard/document-section"
import type { DocumentListItem } from "@/lib/types"

export function DocumentBrowser({
  owned,
  shared,
}: {
  owned: Array<DocumentListItem & { updatedLabel: string }>
  shared: Array<DocumentListItem & { updatedLabel: string }>
}) {
  const [query, setQuery] = useState("")
  const needle = query.trim().toLowerCase()
  const ownedVisible = useMemo(
    () => (needle ? owned.filter((item) => item.title.toLowerCase().includes(needle)) : owned),
    [owned, needle],
  )
  const sharedVisible = useMemo(
    () => (needle ? shared.filter((item) => item.title.toLowerCase().includes(needle)) : shared),
    [shared, needle],
  )

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-medium tracking-tight">Documents</h1>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search documents"
          aria-label="Search documents"
          className="h-9 w-full max-w-xs border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-400"
        />
      </div>
      <DocumentSection title="My documents" documents={ownedVisible} empty="No documents yet" showActions />
      <DocumentSection title="Shared with me" documents={sharedVisible} empty="Nothing has been shared with you." />
    </div>
  )
}
