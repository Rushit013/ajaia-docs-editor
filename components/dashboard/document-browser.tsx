"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Files, Inbox, LayoutGrid, List, Search, Trash2, Users } from "lucide-react"
import { DocumentSection } from "@/components/dashboard/document-section"
import { AppShell } from "@/components/shell/app-shell"
import type { DocumentListItem, ProfileSummary } from "@/lib/types"

type Filter = "all" | "mine" | "shared" | "trash"
type Layout = "list" | "grid"

const filters: { id: Filter; label: string; icon: typeof Files }[] = [
  { id: "all", label: "All documents", icon: Files },
  { id: "mine", label: "My documents", icon: Inbox },
  { id: "shared", label: "Shared with me", icon: Users },
  { id: "trash", label: "Trash", icon: Trash2 },
]

export function DocumentBrowser({
  profile,
  owned,
  shared,
  trashed,
}: {
  profile: ProfileSummary
  owned: Array<DocumentListItem & { updatedLabel: string }>
  shared: Array<DocumentListItem & { updatedLabel: string }>
  trashed: Array<DocumentListItem & { updatedLabel: string }>
}) {
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const [layout, setLayout] = useState<Layout>("list")
  const searchRef = useRef<HTMLInputElement>(null)
  const needle = query.trim().toLowerCase()
  const ownedVisible = useMemo(
    () => (needle ? owned.filter((item) => item.title.toLowerCase().includes(needle)) : owned),
    [owned, needle],
  )
  const sharedVisible = useMemo(
    () => (needle ? shared.filter((item) => item.title.toLowerCase().includes(needle)) : shared),
    [shared, needle],
  )
  const trashedVisible = useMemo(
    () => (needle ? trashed.filter((item) => item.title.toLowerCase().includes(needle)) : trashed),
    [trashed, needle],
  )

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const navigation = filters.map((item) => {
    const Icon = item.icon
    const active = filter === item.id
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setFilter(item.id)}
        className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm whitespace-nowrap focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:outline-none ${
          active ? "bg-white font-medium text-[#111827] shadow-sm" : "text-[#6B7280] hover:bg-white/70 hover:text-[#111827]"
        }`}
      >
        <Icon className="size-4" />
        {item.label}
      </button>
    )
  })

  return (
    <AppShell profile={profile} navigation={navigation}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">Documents</h1>
        <div className="flex items-center gap-2">
          <label className="relative block w-full max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search documents..."
              aria-label="Search documents"
              className="h-10 w-full rounded-lg border border-transparent bg-[#F3F4F6] pr-14 pl-9 text-sm text-[#111827] outline-none focus:border-[#E5E7EB] focus:bg-white focus:ring-2 focus:ring-[#4F46E5]"
            />
            <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded-md border border-[#E5E7EB] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#6B7280]">
              ⌘K
            </kbd>
          </label>
          <div className="flex rounded-lg border border-[#E5E7EB] bg-white p-0.5">
            <button
              type="button"
              aria-label="List view"
              aria-pressed={layout === "list"}
              onClick={() => setLayout("list")}
              className={`rounded-md p-1.5 focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${layout === "list" ? "bg-[#F3F4F6] text-[#111827]" : "text-[#6B7280]"}`}
            >
              <List className="size-4" />
            </button>
            <button
              type="button"
              aria-label="Grid view"
              aria-pressed={layout === "grid"}
              onClick={() => setLayout("grid")}
              className={`rounded-md p-1.5 focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${layout === "grid" ? "bg-[#F3F4F6] text-[#111827]" : "text-[#6B7280]"}`}
            >
              <LayoutGrid className="size-4" />
            </button>
          </div>
        </div>
      </div>
      {filter === "trash" ? (
        <DocumentSection title="Trash" documents={trashedVisible} empty="Trash is empty" layout={layout} trashed />
      ) : null}
      {filter === "all" || filter === "mine" ? (
        <DocumentSection
          title="My documents"
          documents={ownedVisible}
          empty="No documents yet"
          showActions
          layout={layout}
        />
      ) : null}
      {filter === "all" || filter === "shared" ? (
        <DocumentSection title="Shared with me" documents={sharedVisible} empty="Nothing has been shared with you." layout={layout} />
      ) : null}
    </AppShell>
  )
}
