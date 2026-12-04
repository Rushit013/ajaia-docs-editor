import { Suspense } from "react"
import Link from "next/link"
import { io } from "next/cache"
import { EditorShell } from "@/components/editor/editor-shell"
import { openByToken } from "@/app/documents/collab-actions"
import { RequestAccessForm } from "@/components/editor/request-access-form"
import { getSessionUser } from "@/lib/auth/session"
import { getOwnProfile } from "@/lib/documents/queries"

async function ShareContent({ params }: { params: Promise<{ token: string }> }) {
  await io()
  const { token } = await params
  const opened = await openByToken(token)
  const session = await getSessionUser()
  if (!opened.ok || !opened.data.role) {
    return (
      <main className="mx-auto flex min-h-full max-w-lg flex-col justify-center gap-3 px-6">
        <h1 className="text-xl font-semibold">You need access</h1>
        <p className="text-sm text-zinc-600">
          This document is restricted. Ask the owner for access, or open a newer link.
        </p>
        {session && opened.ok ? <RequestAccessForm documentId={opened.data.documentId} /> : <Link href="/login" className="text-sm underline">Sign in</Link>}
      </main>
    )
  }

  const profile = session ? await getOwnProfile(session.supabase, session.userId, session.email) : null
  const role = opened.data.role
  return (
    <EditorShell
      shareToken={token}
      user={{ id: profile?.id ?? "guest", name: profile?.displayName ?? "Guest" }}
      document={{
        id: opened.data.documentId,
        title: opened.data.title,
        content: opened.data.content,
        contentVersion: 1,
        createdAt: "",
        updatedAt: "",
        owner: { id: "", displayName: opened.data.ownerName, email: "" },
        access: role,
        editorsCanShare: false,
        linkAccess: "anyone_with_link",
        linkPermission: role,
        linkActive: true,
      }}
    />
  )
}

export default function SharePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<main className="min-h-full bg-[#f8f9fa]" />}>
      <ShareContent params={params} />
    </Suspense>
  )
}
