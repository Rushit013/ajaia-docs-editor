"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { FileText, Trash2 } from "lucide-react"
import { deleteDocument, permanentlyDeleteDocument, restoreDocument } from "@/app/documents/actions"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { accessLabel } from "@/lib/format"
import type { DocumentListItem } from "@/lib/types"

export function DocumentRow({
  document,
  layout = "list",
  trashed = false,
}: {
  document: DocumentListItem & { updatedLabel: string }
  layout?: "list" | "grid"
  trashed?: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: typeof deleteDocument) {
    setPending(true)
    setError(null)
    const result = await action({ documentId: document.id })
    if (!result.ok) {
      setError(result.error.message)
      setPending(false)
      return
    }
    setOpen(false)
    router.refresh()
  }

  async function onRestore() {
    setPending(true)
    setError(null)
    const result = await restoreDocument({ documentId: document.id })
    if (!result.ok) {
      setError(result.error.message)
      setPending(false)
      return
    }
    router.refresh()
  }

  const badge =
    document.access === "owner" ? null : (
      <span
        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
          document.access === "editor" ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-700"
        }`}
      >
        {accessLabel(document.access)}
      </span>
    )

  const remove = trashed ? (
    <div className="flex items-center gap-1">
      {error && !open ? <p className="text-xs text-red-700">{error}</p> : null}
      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => void onRestore()}>
        Restore
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogTrigger
          render={
            <Button type="button" variant="ghost" size="sm" className="text-red-600 hover:bg-red-50 hover:text-red-600" />
          }
        >
          Delete
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete permanently?</AlertDialogTitle>
            <AlertDialogDescription>{document.title} and its shares will be removed.</AlertDialogDescription>
          </AlertDialogHeader>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void run(permanentlyDeleteDocument)} disabled={pending}>
              {pending ? "Deleting…" : "Delete permanently"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  ) : document.access === "owner" ? (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Delete ${document.title}`}
            className="opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-600"
          />
        }
      >
        <Trash2 />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Move this document to Trash?</AlertDialogTitle>
          <AlertDialogDescription>{document.title} will stay in Trash until you delete it permanently.</AlertDialogDescription>
        </AlertDialogHeader>
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button variant="destructive" onClick={() => void run(deleteDocument)} disabled={pending}>
            {pending ? "Moving…" : "Move to Trash"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ) : null

  if (layout === "grid") {
    return (
      <div className="group relative rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-sm transition hover:shadow-md">
        <Link href={`/documents/${document.id}`} className="block">
          <FileText className="size-4 text-[#6B7280]" />
          <span className="mt-3 block truncate text-sm font-medium text-[#111827]">{document.title}</span>
          <span className="mt-1 block truncate text-xs text-[#6B7280]">{document.owner.displayName}</span>
          <span className="mt-2 flex items-center gap-2 text-xs text-[#6B7280]">
            {document.updatedLabel}
            {badge}
          </span>
        </Link>
        <div className="absolute top-3 right-3">{remove}</div>
      </div>
    )
  }

  return (
    <div className="group flex items-center gap-3 border-b border-[#E5E7EB] px-4 py-3 last:border-b-0 hover:bg-[#FAFAFA]">
      <FileText className="size-4 shrink-0 text-[#6B7280]" />
      <Link
        href={`/documents/${document.id}`}
        className="grid min-w-0 flex-1 grid-cols-1 gap-1 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.1fr)] sm:items-center"
      >
        <span className="truncate text-sm font-medium text-[#111827]">{document.title}</span>
        <span className="truncate text-sm text-[#6B7280]">{document.owner.displayName}</span>
        <span className="flex items-center gap-2 text-sm text-[#6B7280]">
          <span className="truncate">{document.updatedLabel}</span>
          {badge}
        </span>
      </Link>
      {remove}
    </div>
  )
}
