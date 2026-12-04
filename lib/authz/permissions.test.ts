import { describe, expect, it } from "vitest"
import { canComment, canDelete, canEdit, canManageShares, canRestore } from "@/lib/authz/permissions"

describe("permissions", () => {
  it("lets the owner delete, share, edit, comment, and restore", () => {
    expect(canDelete("owner")).toBe(true)
    expect(canManageShares("owner")).toBe(true)
    expect(canEdit("owner")).toBe(true)
    expect(canComment("owner")).toBe(true)
    expect(canRestore("owner")).toBe(true)
  })

  it("lets an editor change content without sharing or deleting", () => {
    expect(canEdit("editor")).toBe(true)
    expect(canComment("editor")).toBe(true)
    expect(canRestore("editor")).toBe(true)
    expect(canManageShares("editor")).toBe(false)
    expect(canManageShares("editor", true)).toBe(true)
    expect(canDelete("editor")).toBe(false)
  })

  it("lets a commenter comment without editing", () => {
    expect(canComment("commenter")).toBe(true)
    expect(canEdit("commenter")).toBe(false)
    expect(canRestore("commenter")).toBe(false)
    expect(canManageShares("commenter")).toBe(false)
  })

  it("gives a viewer no write permissions", () => {
    expect(canEdit("viewer")).toBe(false)
    expect(canComment("viewer")).toBe(false)
    expect(canManageShares("viewer")).toBe(false)
    expect(canDelete("viewer")).toBe(false)
  })
})
