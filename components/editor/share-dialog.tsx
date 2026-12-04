"use client"

import { useEffect, useState } from "react"
import {
  listShares,
  revokeShare,
  shareDocument,
  updateSharePermission,
} from "@/app/documents/actions"
import { regenerateLink, setEditorsCanShare, setLinkAccess } from "@/app/documents/collab-actions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { LinkAccess, Permission, ShareRecord } from "@/lib/types"

export function ShareDialog({
  documentId,
  open,
  onOpenChange,
  loadRef,
  title,
  linkAccess,
  linkPermission,
  linkActive,
  editorsCanShare,
  canManageLink,
}: {
  documentId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  loadRef: { current: () => void }
  title: string
  linkAccess: LinkAccess
  linkPermission: Permission
  linkActive: boolean
  editorsCanShare: boolean
  canManageLink: boolean
}) {
  const [email, setEmail] = useState("")
  const [permission, setPermission] = useState<Permission>("viewer")
  const [shares, setShares] = useState<ShareRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [link, setLink] = useState<string | null>(null)
  const [accessMode, setAccessMode] = useState<LinkAccess>(linkAccess)
  const [linkRole, setLinkRole] = useState<Permission>(linkPermission)

  async function loadShares() {
    setLoading(true)
    setError(null)
    const result = await listShares({ documentId })
    setLoading(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setShares(result.data)
  }

  useEffect(() => {
    loadRef.current = () => {
      void loadShares()
    }
  })

  async function onShare(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const result = await shareDocument({ documentId, email, permission })
    setPending(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setEmail("")
    setShares((current) => {
      const next = current.filter((share) => share.user.id !== result.data.user.id)
      return [...next, result.data]
    })
  }

  async function onPermission(share: ShareRecord, next: Permission) {
    const result = await updateSharePermission({
      documentId,
      sharedWithUserId: share.user.id,
      permission: next,
    })
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setShares((current) => current.map((item) => (item.id === share.id ? result.data : item)))
  }

  async function onRemove(share: ShareRecord) {
    const result = await revokeShare({ documentId, sharedWithUserId: share.user.id })
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setShares((current) => current.filter((item) => item.id !== share.id))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share “{title}”</DialogTitle>
          <DialogDescription>
            {accessMode === "anyone_with_link" ? "Anyone with the link can open this document." : "Only people you add can open this document."}
          </DialogDescription>
        </DialogHeader>
        {canManageLink ? (
          <div className="space-y-2 rounded-md border border-zinc-200 p-3">
            <p className="text-sm font-medium">General access</p>
            <Select
              value={accessMode}
              onValueChange={(next) => {
                if (next !== "restricted" && next !== "anyone_with_link") return
                setAccessMode(next)
                void setLinkAccess({ documentId, linkAccess: next, linkPermission: linkRole }).then((result) => {
                  if (!result.ok) {
                    setError(result.error.message)
                    return
                  }
                  if (result.data.token) {
                    const url = `${window.location.origin}/s/${result.data.token}`
                    setLink(url)
                  }
                  if (next === "restricted") setLink(null)
                })
              }}
            >
              <SelectTrigger className="w-full" aria-label="General access">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="restricted">Restricted</SelectItem>
                <SelectItem value="anyone_with_link">Anyone with the link</SelectItem>
              </SelectContent>
            </Select>
            {accessMode === "anyone_with_link" ? (
              <PermissionSelect value={linkRole} onChange={(value) => {
                setLinkRole(value)
                void setLinkAccess({ documentId, linkAccess: "anyone_with_link", linkPermission: value })
              }} />
            ) : null}
            {link ? (
              <input
                readOnly
                aria-label="Share link"
                value={link}
                className="w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs text-zinc-700"
              />
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!link) return
                  void navigator.clipboard.writeText(link).then(
                    () => setCopied("Link copied"),
                    () => setCopied("Select the link above and copy it"),
                  )
                }}
                disabled={!link}
              >
                Copy link
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  void regenerateLink({ documentId }).then((result) => {
                    if (!result.ok) {
                      setError(result.error.message)
                      return
                    }
                    const url = `${window.location.origin}/s/${result.data.token}`
                    setLink(url)
                    setAccessMode("anyone_with_link")
                    setCopied("New link ready")
                  })
                }}
              >
                {linkActive || link ? "Reset link" : "Create link"}
              </Button>
            </div>
            {!link && linkActive ? (
              <p className="text-xs text-zinc-500">The current link still works. Reset it to copy a new URL.</p>
            ) : null}
            {copied ? <p className="text-xs text-zinc-700">{copied}</p> : null}
            <label className="flex items-center gap-2 text-sm text-zinc-600">
              <input
                type="checkbox"
                checked={editorsCanShare}
                onChange={(event) => {
                  void setEditorsCanShare({ documentId, enabled: event.target.checked })
                }}
              />
              Editors can share
            </label>
          </div>
        ) : null}
        <form className="space-y-3" onSubmit={onShare}>
          <div className="space-y-1.5">
            <Label htmlFor="share-email">Email</Label>
            <Input
              id="share-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <div className="flex items-end gap-2">
            <div className="space-y-1.5">
              <Label>Permission</Label>
              <PermissionSelect value={permission} onChange={setPermission} />
            </div>
            <Button type="submit" disabled={pending}>
              {pending ? "Sharing…" : "Share"}
            </Button>
          </div>
        </form>
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <div className="space-y-2">
          {loading ? <p className="text-sm text-zinc-500">Loading people…</p> : null}
          {!loading && shares.length === 0 ? (
            <p className="text-sm text-zinc-500">No one else has access.</p>
          ) : null}
          {shares.map((share) => (
            <div key={share.id} className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{share.user.displayName}</p>
                <p className="truncate text-xs text-zinc-500">{share.user.email}</p>
              </div>
              <PermissionSelect
                value={share.permission}
                onChange={(value) => void onPermission(share, value)}
              />
              <Button type="button" variant="ghost" size="sm" onClick={() => void onRemove(share)}>
                Remove
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function PermissionSelect({
  value,
  onChange,
}: {
  value: Permission
  onChange: (value: Permission) => void
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next === "viewer" || next === "commenter" || next === "editor") onChange(next)
      }}
    >
      <SelectTrigger className="w-[120px]" aria-label="Permission">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="viewer">Viewer</SelectItem>
        <SelectItem value="commenter">Commenter</SelectItem>
        <SelectItem value="editor">Editor</SelectItem>
      </SelectContent>
    </Select>
  )
}
