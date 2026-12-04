"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { failure, success } from "@/lib/actions/result"
import { getSessionUser } from "@/lib/auth/session"
import { canDelete, canEdit, canManageShares } from "@/lib/authz/permissions"
import { emptyDocument } from "@/lib/editor/empty-document"
import { validateContent } from "@/lib/editor/validate-content"
import { docxToDoc } from "@/lib/import/docx-to-doc"
import { markdownToDoc } from "@/lib/import/markdown-to-doc"
import { textToDoc } from "@/lib/import/text-to-doc"
import { isDocxZip, titleFromFilename, validateUpload } from "@/lib/import/validate-file"
import {
  getAccess,
  getDocument,
  listShareRecords,
} from "@/lib/documents/queries"
import {
  documentIdSchema,
  renameSchema,
  revokeSchema,
  saveSchema,
  shareSchema,
  shareUpdateSchema,
} from "@/lib/validation/schemas"
import type { AccessRole, ActionResult, Permission, ShareRecord, TipTapDoc } from "@/lib/types"

async function requireUser() {
  const session = await getSessionUser()
  if (!session) return null
  return session
}

function validationMessage(issues: { message: string }[]) {
  return issues[0]?.message ?? "Check the form and try again."
}

async function mayShare(
  session: NonNullable<Awaited<ReturnType<typeof requireUser>>>,
  documentId: string,
  access: AccessRole,
) {
  if (access === "owner") return true
  if (access !== "editor") return false
  const { data, error } = await session.supabase
    .from("documents")
    .select("editors_can_share")
    .eq("id", documentId)
    .maybeSingle()
  if (error) {
    console.error(JSON.stringify({ action: "mayShare", code: error.code, message: error.message, details: error.details, hint: error.hint }))
    return false
  }
  return canManageShares(access, (data as { editors_can_share?: boolean } | null)?.editors_can_share === true)
}

export async function createDocument(): Promise<ActionResult<{ id: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")

  const id = crypto.randomUUID()
  const { error } = await session.supabase.from("documents").insert({
    id,
    owner_id: session.userId,
    title: "Untitled document",
    content: emptyDocument,
  })

  if (error) {
    console.error(
      JSON.stringify({
        action: "createDocument",
        userId: session.userId,
        code: error.code ?? null,
        message: error.message,
        details: error.details ?? null,
        hint: error.hint ?? null,
      }),
    )
    return failure("VALIDATION", error.message)
  }

  revalidatePath("/dashboard")
  redirect(`/documents/${id}`)
}

export async function renameDocument(input: {
  documentId: string
  title: string
}): Promise<ActionResult<{ title: string; updatedAt: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")

  const parsed = renameSchema.safeParse(input)
  if (!parsed.success) return failure("VALIDATION", validationMessage(parsed.error.issues))

  const access = await getAccess(session.supabase, parsed.data.documentId)
  if (!access) return failure("NOT_FOUND", "This document is unavailable.")
  if (!canEdit(access)) return failure("FORBIDDEN", "You cannot rename this document.")

  const { data, error } = await session.supabase
    .from("documents")
    .update({ title: parsed.data.title })
    .eq("id", parsed.data.documentId)
    .select("title, updated_at")
    .maybeSingle()

  if (error || !data) return failure("NOT_FOUND", "This document is unavailable.")
  const row = data as { title: string; updated_at: string }
  revalidatePath("/dashboard")
  revalidatePath(`/documents/${parsed.data.documentId}`)
  return success({ title: row.title, updatedAt: row.updated_at })
}

export async function saveDocument(input: {
  documentId: string
  title: string
  content: unknown
  baseVersion: number
}): Promise<ActionResult<{ contentVersion: number; updatedAt: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")

  const parsed = saveSchema.safeParse(input)
  if (!parsed.success) return failure("VALIDATION", validationMessage(parsed.error.issues))
  if (!validateContent(parsed.data.content)) {
    return failure("VALIDATION", "The document content is not valid.")
  }

  const access = await getAccess(session.supabase, parsed.data.documentId)
  if (!access) return failure("NOT_FOUND", "This document is unavailable.")
  if (!canEdit(access)) return failure("FORBIDDEN", "You cannot edit this document.")

  const { data, error } = await session.supabase
    .from("documents")
    .update({
      title: parsed.data.title,
      content: parsed.data.content,
      content_version: parsed.data.baseVersion + 1,
    })
    .eq("id", parsed.data.documentId)
    .eq("content_version", parsed.data.baseVersion)
    .select("content_version, updated_at")

  if (error) return failure("VALIDATION", "The document could not be saved.")
  const row = Array.isArray(data) ? data[0] : null
  if (!row) return failure("CONFLICT", "This document was saved somewhere else.")

  const saved = row as { content_version: number; updated_at: string }
  revalidatePath("/dashboard")
  revalidatePath(`/documents/${parsed.data.documentId}`)
  return success({
    contentVersion: saved.content_version,
    updatedAt: saved.updated_at,
  })
}

export async function fetchDocumentState(documentId: string): Promise<
  ActionResult<{ title: string; content: TipTapDoc; contentVersion: number }>
> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const parsed = documentIdSchema.safeParse(documentId)
  if (!parsed.success) return failure("VALIDATION", "This document is unavailable.")

  const document = await getDocument(session.supabase, parsed.data)
  if (!document) return failure("NOT_FOUND", "This document is unavailable.")
  return success({
    title: document.title,
    content: document.content,
    contentVersion: document.contentVersion,
  })
}

export async function deleteDocument(input: {
  documentId: string
}): Promise<ActionResult<{ id: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const parsed = documentIdSchema.safeParse(input.documentId)
  if (!parsed.success) return failure("VALIDATION", "This document is unavailable.")

  const access = await getAccess(session.supabase, parsed.data)
  if (!access) return failure("NOT_FOUND", "This document is unavailable.")
  if (!canDelete(access)) return failure("FORBIDDEN", "Only the owner can delete this document.")

  const { error } = await session.supabase
    .from("documents")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", parsed.data)
  if (error) {
    console.error(
      JSON.stringify({
        action: "deleteDocument",
        code: error.code ?? null,
        message: error.message,
      }),
    )
    if (error.code === "42703" || error.code === "PGRST204") {
      return failure(
        "VALIDATION",
        "Trash is not ready yet. Run supabase/migrations/0004_trash.sql in the Supabase SQL editor.",
      )
    }
    return failure("VALIDATION", "The document could not be moved to Trash.")
  }

  revalidatePath("/dashboard")
  return success({ id: parsed.data })
}

export async function restoreDocument(input: {
  documentId: string
}): Promise<ActionResult<{ id: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const parsed = documentIdSchema.safeParse(input.documentId)
  if (!parsed.success) return failure("VALIDATION", "This document is unavailable.")

  const access = await getAccess(session.supabase, parsed.data)
  if (!access) return failure("NOT_FOUND", "This document is unavailable.")
  if (!canDelete(access)) return failure("FORBIDDEN", "Only the owner can restore this document.")

  const { error } = await session.supabase.from("documents").update({ deleted_at: null }).eq("id", parsed.data)
  if (error) return failure("VALIDATION", "The document could not be restored.")

  revalidatePath("/dashboard")
  return success({ id: parsed.data })
}

export async function permanentlyDeleteDocument(input: {
  documentId: string
}): Promise<ActionResult<{ id: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const parsed = documentIdSchema.safeParse(input.documentId)
  if (!parsed.success) return failure("VALIDATION", "This document is unavailable.")

  const access = await getAccess(session.supabase, parsed.data)
  if (!access) return failure("NOT_FOUND", "This document is unavailable.")
  if (!canDelete(access)) return failure("FORBIDDEN", "Only the owner can delete this document.")

  const { error } = await session.supabase.from("documents").delete().eq("id", parsed.data)
  if (error) return failure("VALIDATION", "The document could not be deleted.")

  revalidatePath("/dashboard")
  return success({ id: parsed.data })
}

export async function listShares(input: {
  documentId: string
}): Promise<ActionResult<ShareRecord[]>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const parsed = documentIdSchema.safeParse(input.documentId)
  if (!parsed.success) return failure("VALIDATION", "This document is unavailable.")

  const access = await getAccess(session.supabase, parsed.data)
  if (!access) return failure("NOT_FOUND", "This document is unavailable.")
  if (!(await mayShare(session, parsed.data, access))) {
    return failure("FORBIDDEN", "You cannot manage sharing.")
  }

  const { error, shares } = await listShareRecords(session.supabase, parsed.data)
  if (error) return failure("VALIDATION", "The share list could not be loaded.")
  return success(shares)
}

async function lookupRecipient(session: NonNullable<Awaited<ReturnType<typeof requireUser>>>, email: string) {
  const { data, error } = await session.supabase.rpc("lookup_profile_by_email", {
    lookup_email: email,
  })
  if (error) return { error: failure<ShareRecord>("VALIDATION", "The person could not be found.") }
  const row = Array.isArray(data) ? data[0] : data
  if (!row || typeof row !== "object" || !("id" in row)) {
    return {
      error: failure<ShareRecord>("NOT_FOUND", "No registered user uses that email."),
    }
  }
  const profile = row as { id: string; email: string; display_name: string }
  if (profile.id === session.userId) {
    return {
      error: failure<ShareRecord>("VALIDATION", "You already own this document."),
    }
  }
  return { profile }
}

export async function shareDocument(input: {
  documentId: string
  email: string
  permission: Permission
}): Promise<ActionResult<ShareRecord>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const parsed = shareSchema.safeParse(input)
  if (!parsed.success) return failure("VALIDATION", validationMessage(parsed.error.issues))

  const access = await getAccess(session.supabase, parsed.data.documentId)
  if (!access) return failure("NOT_FOUND", "This document is unavailable.")
  if (!(await mayShare(session, parsed.data.documentId, access))) {
    return failure("FORBIDDEN", "You cannot share this document.")
  }

  const recipient = await lookupRecipient(session, parsed.data.email)
  if ("error" in recipient && recipient.error) return recipient.error

  const profile = recipient.profile
  if (!profile) return failure("NOT_FOUND", "No registered user uses that email.")

  const insert = await session.supabase
    .from("document_shares")
    .insert({
      document_id: parsed.data.documentId,
      shared_with_user_id: profile.id,
      permission: parsed.data.permission,
    })
    .select("id, permission, created_at")
    .maybeSingle()

  let row = insert.data as { id: string; permission: Permission; created_at: string } | null
  if (insert.error?.code === "23505") {
    const update = await session.supabase
      .from("document_shares")
      .update({ permission: parsed.data.permission })
      .eq("document_id", parsed.data.documentId)
      .eq("shared_with_user_id", profile.id)
      .select("id, permission, created_at")
      .maybeSingle()
    if (update.error || !update.data) {
      return failure("VALIDATION", "The share could not be updated.")
    }
    row = update.data as { id: string; permission: Permission; created_at: string }
  } else if (insert.error || !row) {
    return failure("VALIDATION", "The document could not be shared.")
  }

  revalidatePath("/dashboard")
  return success({
    id: row.id,
    permission: row.permission,
    createdAt: row.created_at,
    user: {
      id: profile.id,
      email: profile.email,
      displayName: profile.display_name,
    },
  })
}

export async function updateSharePermission(input: {
  documentId: string
  sharedWithUserId: string
  permission: Permission
}): Promise<ActionResult<ShareRecord>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const parsed = shareUpdateSchema.safeParse(input)
  if (!parsed.success) return failure("VALIDATION", validationMessage(parsed.error.issues))

  const access = await getAccess(session.supabase, parsed.data.documentId)
  if (!access) return failure("NOT_FOUND", "This document is unavailable.")
  if (!(await mayShare(session, parsed.data.documentId, access))) {
    return failure("FORBIDDEN", "You cannot change sharing.")
  }

  const { data, error } = await session.supabase
    .from("document_shares")
    .update({ permission: parsed.data.permission })
    .eq("document_id", parsed.data.documentId)
    .eq("shared_with_user_id", parsed.data.sharedWithUserId)
    .select(
      "id, permission, created_at, user:profiles!document_shares_shared_with_user_id_fkey(id, email, display_name)",
    )
    .maybeSingle()

  if (error || !data) return failure("NOT_FOUND", "That share no longer exists.")
  const row = data as {
    id: string
    permission: Permission
    created_at: string
    user: { id: string; email: string; display_name: string } | { id: string; email: string; display_name: string }[]
  }
  const user = Array.isArray(row.user) ? row.user[0] : row.user
  if (!user) return failure("NOT_FOUND", "That share no longer exists.")

  return success({
    id: row.id,
    permission: row.permission,
    createdAt: row.created_at,
    user: { id: user.id, email: user.email, displayName: user.display_name },
  })
}

export async function revokeShare(input: {
  documentId: string
  sharedWithUserId: string
}): Promise<ActionResult<{ id: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")
  const parsed = revokeSchema.safeParse(input)
  if (!parsed.success) return failure("VALIDATION", validationMessage(parsed.error.issues))

  const access = await getAccess(session.supabase, parsed.data.documentId)
  if (!access) return failure("NOT_FOUND", "This document is unavailable.")
  if (!(await mayShare(session, parsed.data.documentId, access))) {
    return failure("FORBIDDEN", "You cannot revoke sharing.")
  }

  const { data, error } = await session.supabase
    .from("document_shares")
    .delete()
    .eq("document_id", parsed.data.documentId)
    .eq("shared_with_user_id", parsed.data.sharedWithUserId)
    .select("id")
    .maybeSingle()

  if (error || !data) return failure("NOT_FOUND", "That share no longer exists.")
  revalidatePath("/dashboard")
  revalidatePath(`/documents/${parsed.data.documentId}`)
  return success({ id: (data as { id: string }).id })
}

export async function importDocument(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const session = await requireUser()
  if (!session) return failure("UNAUTHENTICATED", "Sign in to continue.")

  const file = formData.get("file")
  if (!(file instanceof File)) return failure("VALIDATION", "Choose a file to import.")

  const check = validateUpload({ name: file.name, type: file.type, size: file.size })
  if (!check.ok) return failure(check.code, check.message)

  const bytes = new Uint8Array(await file.arrayBuffer())
  let content: TipTapDoc
  try {
    if (check.extension === "txt") {
      content = textToDoc(new TextDecoder("utf-8", { fatal: false }).decode(bytes))
    } else if (check.extension === "md" || check.extension === "markdown") {
      content = markdownToDoc(new TextDecoder("utf-8", { fatal: false }).decode(bytes))
    } else {
      if (!isDocxZip(bytes)) {
        return failure("IMPORT_FAILED", "This file could not be converted into a document.")
      }
      content = await docxToDoc(bytes)
    }
  } catch {
    return failure("IMPORT_FAILED", "This file could not be converted into a document.")
  }

  if (!validateContent(content)) {
    return failure("IMPORT_FAILED", "This file could not be converted into a document.")
  }

  const id = crypto.randomUUID()
  const { error } = await session.supabase.from("documents").insert({
    id,
    owner_id: session.userId,
    title: titleFromFilename(file.name),
    content,
  })

  if (error) {
    console.error(
      JSON.stringify({
        action: "importDocument",
        userId: session.userId,
        code: error.code ?? null,
        message: error.message,
        details: error.details ?? null,
        hint: error.hint ?? null,
      }),
    )
    return failure("IMPORT_FAILED", error.message)
  }

  revalidatePath("/dashboard")
  redirect(`/documents/${id}`)
}
