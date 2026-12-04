import { Suspense } from "react"
import { redirect } from "next/navigation"
import { DashboardLoading } from "@/components/dashboard/dashboard-loading"
import { DocumentBrowser } from "@/components/dashboard/document-browser"
import { AppShell } from "@/components/shell/app-shell"
import { getSessionUser } from "@/lib/auth/session"
import { getOwnProfile, listOwnedDocuments, listSharedDocuments } from "@/lib/documents/queries"
import { formatUpdatedAt } from "@/lib/format"
import type { DocumentListItem } from "@/lib/types"

async function DashboardContent() {
  const session = await getSessionUser()
  if (!session) redirect("/login")

  const [profile, owned, shared] = await Promise.all([
    getOwnProfile(session.supabase, session.userId, session.email),
    listOwnedDocuments(session.supabase, session.userId),
    listSharedDocuments(session.supabase),
  ])
  const ownedDocuments = withUpdatedLabel(owned)
  const sharedDocuments = withUpdatedLabel(shared)

  return (
    <AppShell profile={profile}>
      <DocumentBrowser owned={ownedDocuments} shared={sharedDocuments} />
    </AppShell>
  )
}

function withUpdatedLabel(documents: DocumentListItem[]) {
  return documents.map((document) => ({
    ...document,
    updatedLabel: formatUpdatedAt(document.updatedAt),
  }))
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardContent />
    </Suspense>
  )
}
