"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { FileUp, Plus } from "lucide-react"
import { createDocument } from "@/app/documents/actions"
import { AccountMenu } from "@/components/shell/account-menu"
import { ImportDialog } from "@/components/dashboard/import-dialog"
import { Button } from "@/components/ui/button"
import type { ProfileSummary } from "@/lib/types"

export function AppShell({
  profile,
  children,
}: {
  profile: ProfileSummary
  children: React.ReactNode
}) {
  const router = useRouter()
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  async function onCreate() {
    setCreating(true)
    setCreateError(null)
    try {
      const result = await createDocument()
      if (result && !result.ok) {
        setCreateError(result.error.message)
        router.refresh()
      }
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="min-h-full bg-zinc-50 text-zinc-900">
      <div className="flex min-h-full flex-col md:flex-row">
        <aside className="hidden w-60 shrink-0 flex-col border-r border-zinc-200 bg-white md:flex">
          <div className="px-4 py-5">
            <p className="text-lg font-semibold tracking-tight">Ajaia</p>
          </div>
          <div className="flex flex-col gap-2 px-3">
            <Button onClick={() => void onCreate()} disabled={creating}>
              <Plus />
              {creating ? "Creating…" : "New document"}
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <FileUp />
              Import
            </Button>
            {createError ? (
              <p className="px-1 text-xs text-red-700" role="alert">
                {createError}
              </p>
            ) : null}
          </div>
          <div className="mt-auto border-t border-zinc-200 p-3">
            <AccountMenu profile={profile} />
          </div>
        </aside>
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3 md:hidden">
          <p className="text-lg font-semibold tracking-tight">Ajaia</p>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => void onCreate()} disabled={creating}>
              <Plus />
              New
            </Button>
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              Import
            </Button>
            <AccountMenu profile={profile} />
          </div>
        </div>
        {createError ? (
          <p className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700 md:hidden" role="alert">
            {createError}
          </p>
        ) : null}
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  )
}
