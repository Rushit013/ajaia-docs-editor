"use server"

import { io, revalidatePath } from "next/cache"
import { failure, success } from "@/lib/actions/result"
import { getSessionUser } from "@/lib/auth/session"
import { canComment, canManageShares, canRestore } from "@/lib/authz/permissions"
import { getAccess } from "@/lib/documents/queries"
import { asTipTapDoc } from "@/lib/editor/validate-content"
import { emptyDocument } from "@/lib/editor/empty-document"
import { createShareToken } from "@/lib/sharing/token"
import { documentIdSchema, permissionSchema } from "@/lib/validation/schemas"
import type {
  AccessRequestRecord,
  AccessRole,
  ActionResult,
  CommentRecord,
  LinkAccess,
  Permission,
  TipTapDoc,
  VersionRecord,
} from "@/lib/types"
import { z } from "zod"

async function requireUser() {
  const session = await getSessionUser()
  return session
}

async function shareRole(session: NonNullable<Awaited<ReturnType<typeof requireUser>>>, documentId: string) {
  const access = await getAccess(session.supabase, documentId)
  if (!access) return { access: null as AccessRole | null, editorsCanShare: false }
  const { data, error } = await session.supabase
    .from("documents")
    .select("editors_can_share")
    .eq("id", documentId)
    .maybeSingle()
  if (error) {
    console.error(JSON.stringify({ action: "shareRole", code: error.code, message: error.message, details: error.details, hint: error.hint }))
    return { access, editorsCanShare: false }
  }
  return {
    access,
    editorsCanShare: (data as { editors_can_share?: boolean } | null)?.editors_can_share === true,
  }
}

export async function setLinkAccess(input: {
  documentId: string
  linkAccess: LinkAccess
  linkPermission: Permission
}): Promise<ActionResult<{ linkActive: boolean; token?: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const parsed = z
    .object({
      documentId: documentIdSchema,
      linkAccess: z.enum(["restricted", "anyone_with_link"]),
      linkPermission: permissionSchema,
    })
    .safeParse(input)
  if (!parsed.success) return failure("VALIDATION", "Check the sharing settings.")

  const access = await getAccess(session.supabase, parsed.data.documentId)
  if (access !== "owner") return failure("FORBIDDEN", "Only the owner can change the link.")

  const patch: Record<string, unknown> = {
    link_access: parsed.data.linkAccess,
    link_permission: parsed.data.linkPermission,
  }
  if (parsed.data.linkAccess === "restricted") {
    patch.link_revoked_at = new Date().toISOString()
  } else {
    patch.link_revoked_at = null
    const { data: existing } = await session.supabase
      .from("documents")
      .select("link_token_hash")
      .eq("id", parsed.data.documentId)
      .maybeSingle()
    if (!(existing as { link_token_hash?: string | null } | null)?.link_token_hash) {
      const created = createShareToken()
      patch.link_token_hash = created.hash
      const { error } = await session.supabase.from("documents").update(patch).eq("id", parsed.data.documentId)
      if (error) return failure("VALIDATION", error.message)
      return success({ linkActive: true, token: created.token })
    }
  }

  const { error } = await session.supabase.from("documents").update(patch).eq("id", parsed.data.documentId)
  if (error) return failure("VALIDATION", error.message)
  return success({ linkActive: parsed.data.linkAccess === "anyone_with_link" })
}

export async function regenerateLink(input: {
  documentId: string
}): Promise<ActionResult<{ token: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const parsed = documentIdSchema.safeParse(input.documentId)
  if (!parsed.success) return failure("VALIDATION", "This document is unavailable.")
  const access = await getAccess(session.supabase, parsed.data)
  if (access !== "owner") return failure("FORBIDDEN", "Only the owner can reset the link.")
  const created = createShareToken()
  const { error } = await session.supabase
    .from("documents")
    .update({
      link_token_hash: created.hash,
      link_access: "anyone_with_link",
      link_revoked_at: null,
    })
    .eq("id", parsed.data)
  if (error) return failure("VALIDATION", error.message)
  return success({ token: created.token })
}

export async function setEditorsCanShare(input: {
  documentId: string
  enabled: boolean
}): Promise<ActionResult<{ enabled: boolean }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const access = await getAccess(session.supabase, input.documentId)
  if (access !== "owner") return failure("FORBIDDEN", "Only the owner can change this.")
  const { error } = await session.supabase
    .from("documents")
    .update({ editors_can_share: input.enabled })
    .eq("id", input.documentId)
  if (error) return failure("VALIDATION", error.message)
  return success({ enabled: input.enabled })
}

export async function openByToken(token: string): Promise<
  ActionResult<{
    documentId: string
    title: string
    content: TipTapDoc
    role: Permission | null
    ownerName: string
  }>
> {
  await io()
  const { createClient } = await import("@/lib/supabase/server")
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("open_shared_document", { raw_token: token })
  if (error) {
    console.error(JSON.stringify({ action: "openByToken", code: error.code, message: error.message }))
    return failure("NOT_FOUND", "This link is not available.")
  }
  const row = Array.isArray(data) ? data[0] : data
  if (!row || typeof row !== "object" || !("document_id" in row)) {
    return failure("NOT_FOUND", "This link is not available.")
  }
  const record = row as {
    document_id: string
    title: string
    content: unknown
    role: Permission | null
    owner_display_name: string
  }
  return success({
    documentId: record.document_id,
    title: record.title,
    content: asTipTapDoc(record.content) ?? emptyDocument,
    role: record.role,
    ownerName: record.owner_display_name,
  })
}

export async function requestAccess(input: { documentId: string }): Promise<ActionResult<{ id: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to request access.")
  const { data, error } = await session.supabase
    .from("access_requests")
    .insert({ document_id: input.documentId, requester_id: session.userId })
    .select("id")
    .maybeSingle()
  if (error?.code === "23505") return success({ id: "existing" })
  if (error || !data) return failure("VALIDATION", error?.message ?? "The request could not be sent.")
  return success({ id: (data as { id: string }).id })
}

export async function listAccessRequests(input: {
  documentId: string
}): Promise<ActionResult<AccessRequestRecord[]>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const access = await getAccess(session.supabase, input.documentId)
  if (access !== "owner") return failure("FORBIDDEN", "Only the owner can see requests.")
  const { data, error } = await session.supabase
    .from("access_requests")
    .select("id, created_at, requester:profiles!access_requests_requester_id_fkey(id, display_name, email)")
    .eq("document_id", input.documentId)
  if (error) return failure("VALIDATION", error.message)
  const requests = ((data ?? []) as Array<Record<string, unknown>>).flatMap((row) => {
    const requester = Array.isArray(row.requester) ? row.requester[0] : row.requester
    if (!requester || typeof requester !== "object") return []
    const person = requester as { id: string; display_name: string; email: string }
    return [
      {
        id: String(row.id),
        createdAt: String(row.created_at),
        requester: { id: person.id, displayName: person.display_name, email: person.email },
      },
    ]
  })
  return success(requests)
}

export async function approveAccessRequest(input: {
  requestId: string
  documentId: string
  permission: Permission
}): Promise<ActionResult<{ id: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const access = await getAccess(session.supabase, input.documentId)
  if (access !== "owner") return failure("FORBIDDEN", "Only the owner can approve requests.")
  const { data: request } = await session.supabase
    .from("access_requests")
    .select("requester_id")
    .eq("id", input.requestId)
    .maybeSingle()
  const requesterId = (request as { requester_id?: string } | null)?.requester_id
  if (!requesterId) return failure("NOT_FOUND", "That request is gone.")
  const { error } = await session.supabase.from("document_shares").insert({
    document_id: input.documentId,
    shared_with_user_id: requesterId,
    permission: input.permission,
  })
  if (error && error.code !== "23505") return failure("VALIDATION", error.message)
  await session.supabase.from("access_requests").delete().eq("id", input.requestId)
  revalidatePath("/dashboard")
  return success({ id: input.requestId })
}

export async function listComments(input: { documentId: string }): Promise<ActionResult<CommentRecord[]>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const access = await getAccess(session.supabase, input.documentId)
  if (!access) return failure("FORBIDDEN", "You cannot view comments.")
  const { data, error } = await session.supabase
    .from("document_comments")
    .select("id, body, quote, parent_id, resolved_at, created_at, author:profiles!document_comments_author_id_fkey(id, display_name)")
    .eq("document_id", input.documentId)
    .order("created_at", { ascending: true })
  if (error) return failure("VALIDATION", error.message)
  const comments = ((data ?? []) as Array<Record<string, unknown>>).flatMap((row) => {
    const author = Array.isArray(row.author) ? row.author[0] : row.author
    if (!author || typeof author !== "object") return []
    const person = author as { id: string; display_name: string }
    return [
      {
        id: String(row.id),
        body: String(row.body),
        quote: row.quote ? String(row.quote) : null,
        parentId: row.parent_id ? String(row.parent_id) : null,
        resolved: row.resolved_at != null,
        createdAt: String(row.created_at),
        author: { id: person.id, displayName: person.display_name },
      },
    ]
  })
  return success(comments)
}

export async function addComment(input: {
  documentId: string
  body: string
  quote?: string
  parentId?: string
  anchor?: unknown
}): Promise<ActionResult<{ id: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to comment.")
  const access = await getAccess(session.supabase, input.documentId)
  if (!access || !canComment(access)) return failure("FORBIDDEN", "You cannot comment.")
  const body = input.body.trim()
  if (!body) return failure("VALIDATION", "Write a comment first.")
  const { data, error } = await session.supabase
    .from("document_comments")
    .insert({
      document_id: input.documentId,
      author_id: session.userId,
      body,
      quote: input.quote ?? null,
      parent_id: input.parentId ?? null,
      anchor: input.anchor ?? null,
    })
    .select("id")
    .maybeSingle()
  if (error || !data) return failure("VALIDATION", error?.message ?? "The comment could not be saved.")
  return success({ id: (data as { id: string }).id })
}

export async function setCommentResolved(input: {
  documentId: string
  commentId: string
  resolved: boolean
}): Promise<ActionResult<{ id: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const access = await getAccess(session.supabase, input.documentId)
  if (!access || (access !== "owner" && access !== "editor" && !canComment(access))) {
    return failure("FORBIDDEN", "You cannot change this comment.")
  }
  const { error } = await session.supabase
    .from("document_comments")
    .update({ resolved_at: input.resolved ? new Date().toISOString() : null })
    .eq("id", input.commentId)
  if (error) return failure("VALIDATION", error.message)
  return success({ id: input.commentId })
}

export async function listVersions(input: { documentId: string }): Promise<ActionResult<VersionRecord[]>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const access = await getAccess(session.supabase, input.documentId)
  if (!access) return failure("NOT_FOUND", "This document is unavailable.")
  const { data, error } = await session.supabase
    .from("document_versions")
    .select("id, version_number, snapshot, label, created_at, created_by, author:profiles!document_versions_created_by_fkey(display_name)")
    .eq("document_id", input.documentId)
    .order("version_number", { ascending: false })
  if (error) return failure("VALIDATION", error.message)
  const versions = ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const author = Array.isArray(row.author) ? row.author[0] : row.author
    const name =
      author && typeof author === "object" && "display_name" in author
        ? String((author as { display_name: string }).display_name)
        : "Someone"
    return {
      id: String(row.id),
      versionNumber: Number(row.version_number),
      label: row.label ? String(row.label) : null,
      createdAt: String(row.created_at),
      authorName: name,
      snapshot: asTipTapDoc(row.snapshot) ?? emptyDocument,
    }
  })
  return success(versions)
}

export async function restoreVersion(input: {
  documentId: string
  versionId: string
}): Promise<ActionResult<{ restored: boolean }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const access = await getAccess(session.supabase, input.documentId)
  if (!access || !canRestore(access)) return failure("FORBIDDEN", "You cannot restore versions.")
  const { data } = await session.supabase.auth.getSession()
  const accessToken = data.session?.access_token
  if (!accessToken) return failure("UNAUTHENTICATED", "Sign in again to restore.")
  const base = process.env.COLLAB_HTTP_URL ?? process.env.NEXT_PUBLIC_COLLAB_URL?.replace(/^ws/, "http") ?? "http://127.0.0.1:1234"
  const response = await fetch(`${base}/restore`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ documentId: input.documentId, versionId: input.versionId }),
  })
  if (!response.ok) {
    const message = await response.text()
    return failure("VALIDATION", message || "The version could not be restored.")
  }
  return success({ restored: true })
}
