import { Suspense } from "react"
import { redirect } from "next/navigation"
import { getSessionUser } from "@/lib/auth/session"

async function HomeGate() {
  const session = await getSessionUser()
  redirect(session ? "/dashboard" : "/login")
  return null
}

export default function Home() {
  return (
    <Suspense fallback={<main className="min-h-full bg-zinc-50" />}>
      <HomeGate />
    </Suspense>
  )
}
