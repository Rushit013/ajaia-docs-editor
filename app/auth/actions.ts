"use server"

import { redirect } from "next/navigation"
import { failure } from "@/lib/actions/result"
import { createClient } from "@/lib/supabase/server"
import { hasSupabaseEnv } from "@/lib/supabase/env"
import { signInSchema, signUpSchema } from "@/lib/validation/schemas"
import type { ActionResult } from "@/lib/types"

export async function signIn(input: {
  email: string
  password: string
}): Promise<ActionResult<{ redirectTo: string }>> {
  if (!hasSupabaseEnv()) {
    return failure(
      "VALIDATION",
      "Supabase is not configured. Add the URL and publishable key to .env.local.",
    )
  }

  const parsed = signInSchema.safeParse(input)
  if (!parsed.success) {
    return failure("VALIDATION", parsed.error.issues[0]?.message ?? "Check the form and try again.")
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error) return failure("VALIDATION", "Those credentials are incorrect.")
  redirect("/dashboard")
}

export async function signUp(input: {
  email: string
  password: string
  displayName: string
}): Promise<ActionResult<{ redirectTo: string }>> {
  if (!hasSupabaseEnv()) {
    return failure(
      "VALIDATION",
      "Supabase is not configured. Add the URL and publishable key to .env.local.",
    )
  }

  const parsed = signUpSchema.safeParse(input)
  if (!parsed.success) {
    return failure("VALIDATION", parsed.error.issues[0]?.message ?? "Check the form and try again.")
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { display_name: parsed.data.displayName } },
  })

  if (error) {
    const message = /already/i.test(error.message)
      ? "An account with that email already exists."
      : "The account could not be created."
    return failure("VALIDATION", message)
  }

  if (!data.session) {
    return failure("VALIDATION", "Confirm your email, then sign in.")
  }

  redirect("/dashboard")
}

export async function signOut(): Promise<void> {
  if (hasSupabaseEnv()) {
    const supabase = await createClient()
    await supabase.auth.signOut()
  }
  redirect("/login")
}
