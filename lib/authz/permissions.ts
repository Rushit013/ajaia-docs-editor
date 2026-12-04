import type { AccessRole } from "@/lib/types"

export function canEdit(role: AccessRole) {
  return role === "owner" || role === "editor"
}

export function canComment(role: AccessRole) {
  return role === "owner" || role === "editor" || role === "commenter"
}

export function canManageShares(role: AccessRole, editorsCanShare = false) {
  return role === "owner" || (role === "editor" && editorsCanShare)
}

export function canRestore(role: AccessRole) {
  return role === "owner" || role === "editor"
}

export function canDelete(role: AccessRole) {
  return role === "owner"
}
