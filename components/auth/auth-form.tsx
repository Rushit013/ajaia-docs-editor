"use client"

import { useState } from "react"
import { signIn, signUp } from "@/app/auth/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function AuthForm({ configured }: { configured: boolean }) {
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in")
  const [error, setError] = useState<string | null>(
    configured ? null : "Supabase is not configured. Add the URL and publishable key to .env.local.",
  )
  const [pending, setPending] = useState(false)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!configured) return
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError(null)
    const result =
      mode === "sign-in"
        ? await signIn({
            email: String(form.get("email") ?? ""),
            password: String(form.get("password") ?? ""),
          })
        : await signUp({
            email: String(form.get("email") ?? ""),
            password: String(form.get("password") ?? ""),
            displayName: String(form.get("displayName") ?? ""),
          })
    if (result && !result.ok) {
      setError(result.error.message)
      setPending(false)
    }
  }

  return (
    <div className="w-full max-w-[400px] rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
      <div className="mb-6">
        <p className="text-xl font-semibold tracking-tight text-zinc-900">Ajaia</p>
        <p className="mt-1 text-sm text-zinc-500">A quiet place to write and share documents.</p>
      </div>
      <div className="mb-4 grid grid-cols-2 rounded-lg bg-zinc-100 p-1 text-sm">
        <button
          type="button"
          className={`rounded-md px-3 py-1.5 ${mode === "sign-in" ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500"}`}
          onClick={() => {
            setMode("sign-in")
            setError(configured ? null : error)
          }}
        >
          Sign in
        </button>
        <button
          type="button"
          className={`rounded-md px-3 py-1.5 ${mode === "sign-up" ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500"}`}
          onClick={() => setMode("sign-up")}
        >
          Create account
        </button>
      </div>
      <form className="space-y-4" onSubmit={onSubmit}>
        {mode === "sign-up" ? (
          <div className="space-y-1.5">
            <Label htmlFor="displayName">Name</Label>
            <Input id="displayName" name="displayName" autoComplete="name" required />
          </div>
        ) : null}
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
            minLength={mode === "sign-up" ? 8 : undefined}
            required
          />
        </div>
        {error ? (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={pending || !configured}>
          {pending ? (mode === "sign-in" ? "Signing in…" : "Creating account…") : mode === "sign-in" ? "Sign in" : "Create account"}
        </Button>
      </form>
    </div>
  )
}
