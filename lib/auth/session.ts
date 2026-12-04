import type { SupabaseClient } from "@supabase/supabase-js"
import { io } from "next/cache"
import { hasSupabaseEnv } from "@/lib/supabase/env"
import { createClient } from "@/lib/supabase/server"

export type SessionContext = {
  supabase: SupabaseClient
  userId: string
  email: string
}

export async function getSessionUser(): Promise<SessionContext | null> {
  await io()
  if (!hasSupabaseEnv()) return null
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (error || !userId) return null
  const email = typeof data.claims.email === "string" ? data.claims.email : ""
  return { supabase, userId, email }
}
