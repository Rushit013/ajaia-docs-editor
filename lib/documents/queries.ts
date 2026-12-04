import type { SupabaseClient } from "@supabase/supabase-js"
import { canDelete, canEdit, canManageShares } from "@/lib/authz/permissions"
import { emptyDocument } from "@/lib/editor/empty-document"
import { asTipTapDoc } from "@/lib/editor/validate-content"
import type {
  AccessRole,
  DocumentDetail,
  DocumentListItem,
  ProfileSummary,
  ShareRecord,
} from "@/lib/types"

type QueryError = { message: string; code?: string } | null

type OwnerFields = {
  id: string
  display_name: string
  email?: string
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isUuid(value: string) {
  return UUID_PATTERN.test(value)
}

function missingColumn(error: { code?: string } | null | undefined) {
  return error?.code === "42703" || error?.code === "PGRST204"
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function logQueryError(action: string, error: { message: string; code?: string; details?: string; hint?: string }) {
  console.error(
    JSON.stringify({
      action,
      code: error.code ?? null,
      message: error.message,
      details: error.details ?? null,
      hint: error.hint ?? null,
    }),
  )
}

function asOwner(value: unknown): OwnerFields | null {
  const row = one(value as OwnerFields | OwnerFields[] | null)
  if (!row || typeof row.id !== "string" || typeof row.display_name !== "string") return null
  return row
}

export async function getAccess(
  supabase: SupabaseClient,
  documentId: string,
): Promise<AccessRole | null> {
  const { data, error } = await supabase.rpc("document_access", { doc_id: documentId })
  if (error || typeof data !== "string") return null
  if (data === "owner" || data === "editor" || data === "viewer") return data
  return null
}

export async function getOwnProfile(
  supabase: SupabaseClient,
  userId: string,
  fallbackEmail: string,
): Promise<ProfileSummary> {
  const { data } = await supabase
    .from("profiles")
    .select("id, email, display_name")
    .eq("id", userId)
    .maybeSingle()

  const row = data as { id: string; email: string; display_name: string } | null
  return {
    id: row?.id ?? userId,
    email: row?.email ?? fallbackEmail,
    displayName: row?.display_name || fallbackEmail || "Account",
  }
}

export async function listOwnedDocuments(
  supabase: SupabaseClient,
  userId: string,
): Promise<DocumentListItem[]> {
  const filtered = await supabase
    .from("documents")
    .select("id, title, updated_at, owner:profiles!documents_owner_id_fkey(id, display_name)")
    .eq("owner_id", userId)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
  const result =
    filtered.error && missingColumn(filtered.error)
      ? await supabase
          .from("documents")
          .select("id, title, updated_at, owner:profiles!documents_owner_id_fkey(id, display_name)")
          .eq("owner_id", userId)
          .order("updated_at", { ascending: false })
      : filtered
  const { data, error } = result

  if (error) {
    logQueryError("listOwnedDocuments", error)
    throw error
  }
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const owner = asOwner(row.owner)
    return {
      id: String(row.id),
      title: String(row.title),
      updatedAt: String(row.updated_at),
      owner: {
        id: owner?.id ?? userId,
        displayName: owner?.display_name ?? "Owner",
      },
      access: "owner" as const,
    }
  })
}

function asPermission(value: unknown): "editor" | "commenter" | "viewer" {
  if (value === "editor" || value === "commenter" || value === "viewer") return value
  return "viewer"
}

function toSharedItem(document: Record<string, unknown>, permission: unknown): DocumentListItem | null {
  if (typeof document.id !== "string" || typeof document.title !== "string") return null
  const owner = asOwner(document.owner)
  return {
    id: document.id,
    title: document.title,
    updatedAt: String(document.updated_at ?? ""),
    owner: {
      id: owner?.id ?? "",
      displayName: owner?.display_name ?? "Owner",
    },
    access: asPermission(permission),
  }
}

export async function listTrashedDocuments(
  supabase: SupabaseClient,
  userId: string,
): Promise<DocumentListItem[]> {
  if (!isUuid(userId)) return []
  const { data, error } = await supabase
    .from("documents")
    .select("id, title, updated_at, owner:profiles!documents_owner_id_fkey(id, display_name)")
    .eq("owner_id", userId)
    .not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false })
  if (missingColumn(error)) return []
  if (error) {
    logQueryError("listTrashedDocuments", error)
    throw error
  }
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const owner = asOwner(row.owner)
    return {
      id: String(row.id),
      title: String(row.title),
      updatedAt: String(row.updated_at),
      owner: {
        id: owner?.id ?? userId,
        displayName: owner?.display_name ?? "Owner",
      },
      access: "owner" as const,
    }
  })
}

export async function listSharedDocuments(
  supabase: SupabaseClient,
  userId: string,
): Promise<DocumentListItem[]> {
  if (!isUuid(userId)) return []
  const embedded =
    "document_id, permission, created_at, document:documents!document_shares_document_id_fkey(id, title, updated_at, deleted_at, owner:profiles!documents_owner_id_fkey(id, display_name))"
  const embeddedWithoutDeleted =
    "document_id, permission, created_at, document:documents!document_shares_document_id_fkey(id, title, updated_at, owner:profiles!documents_owner_id_fkey(id, display_name))"
  const first = await supabase
    .from("document_shares")
    .select(embedded)
    .eq("shared_with_user_id", userId)
    .order("created_at", { ascending: false })
  const result =
    first.error && missingColumn(first.error)
      ? await supabase
          .from("document_shares")
          .select(embeddedWithoutDeleted)
          .eq("shared_with_user_id", userId)
          .order("created_at", { ascending: false })
      : first
  const { data, error } = result

  if (error) {
    logQueryError("listSharedDocuments", error)
    if (error.code === "22P02") return []
    throw error
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>
  const missingIds = rows.flatMap((row) => {
    const embedded = one(row.document as Record<string, unknown> | Record<string, unknown>[] | null)
    const id = row.document_id
    if (embedded || typeof id !== "string" || !isUuid(id)) return []
    return [id]
  })
  const fallback = new Map<string, Record<string, unknown>>()
  if (missingIds.length > 0) {
    const withDeleted = await supabase
      .from("documents")
      .select("id, title, updated_at, deleted_at, owner:profiles!documents_owner_id_fkey(id, display_name)")
      .in("id", missingIds)
    const loaded =
      withDeleted.error && missingColumn(withDeleted.error)
        ? await supabase
            .from("documents")
            .select("id, title, updated_at, owner:profiles!documents_owner_id_fkey(id, display_name)")
            .in("id", missingIds)
        : withDeleted
    if (loaded.error) {
      logQueryError("listSharedDocuments", loaded.error)
      if (loaded.error.code === "22P02") return []
    } else {
      for (const document of (loaded.data ?? []) as Array<Record<string, unknown>>) {
        fallback.set(String(document.id), document)
      }
    }
  }

  const items = rows.flatMap((row) => {
    const embedded = one(row.document as Record<string, unknown> | Record<string, unknown>[] | null)
    const document = embedded ?? fallback.get(String(row.document_id))
    if (!document || document.deleted_at) return []
    const item = toSharedItem(document, row.permission)
    return item ? [item] : []
  })

  return items.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
}

export async function getDocument(
  supabase: SupabaseClient,
  documentId: string,
): Promise<DocumentDetail | null> {
  const access = await getAccess(supabase, documentId)
  if (!access) return null

  let data: Record<string, unknown> | null = null
  let error: { message: string } | null = null
  const extended = await supabase
    .from("documents")
    .select(
      "id, title, content, content_version, created_at, updated_at, editors_can_share, link_access, link_permission, link_token_hash, link_revoked_at, owner:profiles!documents_owner_id_fkey(id, display_name, email)",
    )
    .eq("id", documentId)
    .maybeSingle()

  if (extended.error) {
    console.error(
      JSON.stringify({
        action: "getDocument",
        code: extended.error.code,
        message: extended.error.message,
        details: extended.error.details,
        hint: extended.error.hint,
      }),
    )
    const basic = await supabase
      .from("documents")
      .select(
        "id, title, content, content_version, created_at, updated_at, owner:profiles!documents_owner_id_fkey(id, display_name, email)",
      )
      .eq("id", documentId)
      .maybeSingle()
    data = (basic.data as Record<string, unknown> | null) ?? null
    error = basic.error
  } else {
    data = (extended.data as Record<string, unknown> | null) ?? null
  }

  if (error) throw error
  if (!data) return null

  const row = data as Record<string, unknown>
  const owner = asOwner(row.owner)
  const content = asTipTapDoc(row.content) ?? emptyDocument
  if (!owner?.email) return null

  return {
    id: String(row.id),
    title: String(row.title),
    content,
    contentVersion: Number(row.content_version),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    owner: {
      id: owner.id,
      displayName: owner.display_name,
      email: owner.email,
    },
    access,
    editorsCanShare: row.editors_can_share === true,
    linkAccess: row.link_access === "anyone_with_link" ? "anyone_with_link" : "restricted",
    linkPermission:
      row.link_permission === "editor" || row.link_permission === "commenter"
        ? row.link_permission
        : "viewer",
    linkActive: Boolean(row.link_token_hash) && row.link_revoked_at == null && row.link_access === "anyone_with_link",
  }
}

export async function listShareRecords(
  supabase: SupabaseClient,
  documentId: string,
): Promise<{ error: QueryError; shares: ShareRecord[] }> {
  const { data, error } = await supabase
    .from("document_shares")
    .select(
      "id, permission, created_at, user:profiles!document_shares_shared_with_user_id_fkey(id, email, display_name)",
    )
    .eq("document_id", documentId)
    .order("created_at", { ascending: true })

  if (error) return { error, shares: [] }

  const shares = ((data ?? []) as Array<Record<string, unknown>>).flatMap((row) => {
    const user = asOwner(row.user)
    if (!user?.email) return []
    return [
      {
        id: String(row.id),
        permission: row.permission === "editor" ? "editor" : "viewer",
        createdAt: String(row.created_at),
        user: {
          id: user.id,
          email: user.email,
          displayName: user.display_name,
        },
      } satisfies ShareRecord,
    ]
  })

  return { error: null, shares }
}

export { canDelete, canEdit, canManageShares }
