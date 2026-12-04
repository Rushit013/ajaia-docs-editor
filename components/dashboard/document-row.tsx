"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Trash2 } from "lucide-react"
import { deleteDocument } from "@/app/documents/actions"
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
}: {
  document: DocumentListItem & { updatedLabel: string }
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onDelete() {
    setPending(true)
    setError(null)
    const result = await deleteDocument({ documentId: document.id })
    if (!result.ok) {
      setError(result.error.message)
      setPending(false)
      return
    }
    setOpen(false)
    router.refresh()
  }

  return (
    <div className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3 last:border-b-0">
      <Link href={`/documents/${document.id}`} className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-zinc-900">{document.title}</span>
        <span className="mt-0.5 block truncate text-xs text-zinc-500">
          {document.owner.displayName}
          <span aria-hidden="true"> · </span>
          {document.updatedLabel}
          {document.access !== "owner" ? (
            <span className="ml-2 rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">
              {accessLabel(document.access)}
            </span>
          ) : null}
        </span>
      </Link>
      {document.access === "owner" ? (
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogTrigger
            render={<Button variant="ghost" size="icon-sm" aria-label={`Delete ${document.title}`} />}
          >
            <Trash2 />
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this document?</AlertDialogTitle>
              <AlertDialogDescription>
                {document.title} and its shares will be removed.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
              <Button variant="destructive" onClick={() => void onDelete()} disabled={pending}>
                {pending ? "Deleting…" : "Delete"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  )
}
