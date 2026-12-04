import { Suspense } from "react"
import { redirect } from "next/navigation"
import { AuthForm } from "@/components/auth/auth-form"
import { getSessionUser } from "@/lib/auth/session"
import { hasSupabaseEnv } from "@/lib/supabase/env"

async function LoginGate() {
  const session = await getSessionUser()
  if (session) redirect("/dashboard")
  return (
    <main className="flex min-h-full items-center justify-center bg-zinc-50 px-4 py-10">
      <AuthForm configured={hasSupabaseEnv()} />
    </main>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="min-h-full bg-zinc-50" />}>
      <LoginGate />
    </Suspense>
  )
}
