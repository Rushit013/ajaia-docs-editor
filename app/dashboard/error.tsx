"use client"

import { Button } from "@/components/ui/button"

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-full flex-col items-start justify-center gap-4 bg-zinc-50 px-6">
      <h1 className="text-xl font-semibold">The documents could not be loaded.</h1>
      <Button type="button" onClick={() => reset()}>
        Retry
      </Button>
    </main>
  )
}
