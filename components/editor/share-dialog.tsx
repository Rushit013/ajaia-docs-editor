"use client"

import { useEffect, useState } from "react"
import { Globe, Link2, Lock } from "lucide-react"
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
      <DialogContent
        className="gap-5 rounded-2xl p-6 shadow-2xl sm:max-w-lg"
        overlayClassName="bg-black/40 backdrop-blur-xs"
      >
        <DialogHeader>
          <DialogTitle className="pr-8 text-lg font-semibold text-[#111827]">Share “{title}”</DialogTitle>
          <DialogDescription>
            {accessMode === "anyone_with_link"
              ? "Anyone with the link can open this document."
              : "Only people you add can open this document."}
          </DialogDescription>
        </DialogHeader>
        {canManageLink ? (
          <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
            <div className="flex items-start gap-2">
              {accessMode === "anyone_with_link" ? (
                <Globe className="mt-0.5 size-4 text-[#6B7280]" />
              ) : (
                <Lock className="mt-0.5 size-4 text-[#6B7280]" />
              )}
              <div>
                <p className="text-sm font-medium text-[#111827]">General access</p>
                <p className="text-xs text-[#6B7280]">
                  {accessMode === "anyone_with_link"
                    ? "People with the link get the role you choose."
                    : "Only invited people can open this document."}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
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
                <SelectTrigger className="w-full bg-white" aria-label="General access">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="restricted">Restricted</SelectItem>
                  <SelectItem value="anyone_with_link">Anyone with the link</SelectItem>
                </SelectContent>
              </Select>
              {accessMode === "anyone_with_link" ? (
                <PermissionSelect
                  value={linkRole}
                  onChange={(value) => {
                    setLinkRole(value)
                    void setLinkAccess({ documentId, linkAccess: "anyone_with_link", linkPermission: value })
                  }}
                />
              ) : null}
            </div>
            {link ? (
              <input
                readOnly
                aria-label="Share link"
                value={link}
                className="w-full rounded-lg border border-[#E5E7EB] bg-white px-2 py-1.5 text-xs text-[#6B7280]"
              />
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!link) return
                  void navigator.clipboard.writeText(link).then(
                    () => setCopied("Copied!"),
                    () => setCopied("Select the link above and copy it"),
                  )
                }}
                disabled={!link}
              >
                <Link2 />
                {copied === "Copied!" ? "Copied!" : "Copy link"}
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
              <p className="text-xs text-[#6B7280]">The current link still works. Reset it to copy a new URL.</p>
            ) : null}
            {copied && copied !== "Copied!" ? <p className="text-xs text-[#111827]">{copied}</p> : null}
            <label className="flex items-start gap-2 text-sm text-[#111827]">
              <input
                type="checkbox"
                className="mt-1"
                checked={editorsCanShare}
                onChange={(event) => {
                  void setEditorsCanShare({ documentId, enabled: event.target.checked })
                }}
              />
              <span>
                Editors can share
                <span className="mt-0.5 block text-xs font-normal text-[#6B7280]">Editors can invite other people.</span>
              </span>
            </label>
          </div>
        ) : null}
        <form className="flex flex-col gap-2 sm:flex-row sm:items-center" onSubmit={onShare}>
          <Label htmlFor="share-email" className="sr-only">
            Email
          </Label>
          <Input
            id="share-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email"
            required
            className="flex-1"
          />
          <PermissionSelect value={permission} onChange={setPermission} />
          <Button type="submit" disabled={pending}>
            {pending ? "Sharing…" : "Share"}
          </Button>
        </form>
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <div>
          <p className="mb-2 text-sm font-medium text-[#111827]">People with access</p>
          {loading ? <p className="text-sm text-[#6B7280]">Loading people…</p> : null}
          {!loading && shares.length === 0 ? <p className="text-sm text-[#6B7280]">No one else has access.</p> : null}
          {shares.map((share) => (
            <div key={share.id} className="flex items-center gap-3 py-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#F4F4F5] text-xs font-semibold text-[#111827]">
                {share.user.displayName.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[#111827]">{share.user.displayName}</p>
                <p className="truncate text-xs text-[#6B7280]">{share.user.email}</p>
              </div>
              <PermissionSelect value={share.permission} onChange={(value) => void onPermission(share, value)} />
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
