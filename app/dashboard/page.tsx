import { Suspense } from "react"
import { redirect } from "next/navigation"
import { DashboardLoading } from "@/components/dashboard/dashboard-loading"
import { DocumentBrowser } from "@/components/dashboard/document-browser"
import { getSessionUser } from "@/lib/auth/session"
import { getOwnProfile, listOwnedDocuments, listSharedDocuments, listTrashedDocuments } from "@/lib/documents/queries"
import { formatUpdatedAt } from "@/lib/format"
import type { DocumentListItem } from "@/lib/types"

async function DashboardContent() {
  const session = await getSessionUser()
  if (!session) redirect("/login")

  const [profile, owned, shared, trashed] = await Promise.all([
    getOwnProfile(session.supabase, session.userId, session.email),
    listOwnedDocuments(session.supabase, session.userId),
    listSharedDocuments(session.supabase, session.userId),
    listTrashedDocuments(session.supabase, session.userId),
  ])
  const ownedDocuments = withUpdatedLabel(owned)
  const sharedDocuments = withUpdatedLabel(shared)
  const trashedDocuments = withUpdatedLabel(trashed)

  return <DocumentBrowser profile={profile} owned={ownedDocuments} shared={sharedDocuments} trashed={trashedDocuments} />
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
