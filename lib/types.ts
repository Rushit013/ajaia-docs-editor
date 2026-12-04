export type Permission = "viewer" | "commenter" | "editor"
export type AccessRole = "owner" | Permission

export type TipTapMark = {
  type: "bold" | "italic" | "underline" | "strike" | "code" | "textStyle"
  attrs?: { fontSize?: string }
}

export type TipTapNode = {
  type: string
  attrs?: { level?: number; language?: string | null }
  text?: string
  marks?: TipTapMark[]
  content?: TipTapNode[]
}

export type TipTapDoc = {
  type: "doc"
  content: TipTapNode[]
}

export type ActionErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONFLICT"
  | "IMPORT_UNSUPPORTED"
  | "IMPORT_FAILED"

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ActionErrorCode; message: string } }

export type DocumentListItem = {
  id: string
  title: string
  updatedAt: string
  owner: { id: string; displayName: string }
  access: AccessRole
}

export type LinkAccess = "restricted" | "anyone_with_link"

export type DocumentDetail = {
  id: string
  title: string
  content: TipTapDoc
  contentVersion: number
  createdAt: string
  updatedAt: string
  owner: { id: string; displayName: string; email: string }
  access: AccessRole
  editorsCanShare: boolean
  linkAccess: LinkAccess
  linkPermission: Permission
  linkActive: boolean
}

export type ShareRecord = {
  id: string
  permission: Permission
  createdAt: string
  user: { id: string; email: string; displayName: string }
}

export type ProfileSummary = {
  id: string
  email: string
  displayName: string
}

export type CommentRecord = {
  id: string
  body: string
  quote: string | null
  parentId: string | null
  resolved: boolean
  createdAt: string
  author: { id: string; displayName: string }
}

export type VersionRecord = {
  id: string
  versionNumber: number
  label: string | null
  createdAt: string
  authorName: string
  snapshot: TipTapDoc
}

export type AccessRequestRecord = {
  id: string
  createdAt: string
  requester: { id: string; displayName: string; email: string }
}

export type SaveStatus = "saved" | "dirty" | "saving" | "error" | "connecting" | "offline"
