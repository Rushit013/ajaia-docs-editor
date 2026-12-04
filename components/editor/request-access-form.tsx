"use client"

import { useState } from "react"
import { requestAccess } from "@/app/documents/collab-actions"
import { Button } from "@/components/ui/button"

export function RequestAccessForm({ documentId }: { documentId: string }) {
  const [message, setMessage] = useState<string | null>(null)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void requestAccess({ documentId }).then((result) => {
          setMessage(result.ok ? "Request sent." : result.error.message)
        })
      }}
    >
      <Button type="submit">Request access</Button>
      {message ? <p className="mt-2 text-sm text-zinc-600">{message}</p> : null}
    </form>
  )
}
