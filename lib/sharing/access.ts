import type { Permission } from "@/lib/types"

export function resolveLinkRole(link: {
  linkAccess: "restricted" | "anyone_with_link"
  linkPermission: Permission
  revoked: boolean
}): Permission | null {
  if (link.linkAccess !== "anyone_with_link" || link.revoked) return null
  return link.linkPermission
}
