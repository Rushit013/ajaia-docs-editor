import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { EditorShell } from "@/components/editor/editor-shell"
import { getSessionUser } from "@/lib/auth/session"
import { getDocument, getOwnProfile } from "@/lib/documents/queries"

function EditorLoading() {
  return (
    <div className="min-h-full bg-zinc-50">
      <div className="h-14 border-b border-zinc-200 bg-white" />
      <div className="mx-auto mt-6 h-[70vh] max-w-[816px] animate-pulse bg-zinc-200" />
    </div>
  )
}

async function DocumentContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await getSessionUser()
  if (!session) redirect("/login")

  const document = await getDocument(session.supabase, id)
  if (!document) {
    return (
      <main className="mx-auto flex min-h-full max-w-lg flex-col justify-center gap-3 px-6">
        <h1 className="text-xl font-semibold">This document is unavailable</h1>
        <Link href="/dashboard" className="text-sm text-zinc-600 underline">
          Documents
        </Link>
      </main>
    )
  }

  const profile = await getOwnProfile(session.supabase, session.userId, session.email)
  return (
    <Suspense fallback={<EditorLoading />}>
      <EditorShell document={document} user={{ id: profile.id, name: profile.displayName }} />
    </Suspense>
  )
}

export default function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<EditorLoading />}>
      <DocumentContent params={params} />
    </Suspense>
  )
}
