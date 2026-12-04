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
  navigation,
  children,
}: {
  profile: ProfileSummary
  navigation?: React.ReactNode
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
    <div className="min-h-full bg-[#FAFAFA] text-[#111827]">
      <div className="flex min-h-full flex-col md:flex-row">
        <aside className="hidden min-h-screen w-64 shrink-0 flex-col border-r border-[#E5E7EB] bg-[#F4F4F5] md:flex">
          <div className="flex items-center gap-2.5 px-4 py-5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#18181B] text-sm font-semibold text-white">
              A
            </span>
            <p className="text-base font-semibold tracking-tight">Ajaia</p>
          </div>
          <div className="flex flex-col gap-2 px-3">
            <Button className="w-full" onClick={() => void onCreate()} disabled={creating}>
              <Plus />
              {creating ? "Creating…" : "New document"}
            </Button>
            <Button variant="ghost" className="w-full justify-start" onClick={() => setImportOpen(true)}>
              <FileUp />
              Import
            </Button>
            {createError ? (
              <p className="px-1 text-xs text-red-700" role="alert">
                {createError}
              </p>
            ) : null}
          </div>
          {navigation ? <nav className="mt-6 flex flex-col gap-1 px-3">{navigation}</nav> : null}
          <div className="mt-auto border-t border-[#E5E7EB] p-3">
            <AccountMenu profile={profile} />
          </div>
        </aside>
        <div className="flex items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-4 py-3 md:hidden">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-[#18181B] text-xs font-semibold text-white">
              A
            </span>
            <p className="text-base font-semibold tracking-tight">Ajaia</p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => void onCreate()} disabled={creating}>
              <Plus />
              New
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setImportOpen(true)}>
              Import
            </Button>
            <AccountMenu profile={profile} compact />
          </div>
        </div>
        {navigation ? <div className="flex gap-1 overflow-x-auto border-b border-[#E5E7EB] bg-[#F4F4F5] px-3 py-2 md:hidden">{navigation}</div> : null}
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
