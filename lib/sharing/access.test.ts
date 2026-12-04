import { describe, expect, it } from "vitest"
import { createShareToken, hashShareToken } from "@/lib/sharing/token"
import { resolveLinkRole } from "@/lib/sharing/access"

describe("share tokens", () => {
  it("stores a hash instead of the token", () => {
    const { token, hash } = createShareToken()
    expect(token).not.toBe(hash)
    expect(hash).toBe(hashShareToken(token))
    expect(hash).toMatch(/^[a-f0-9]{64}$/)
  })

  it("gives different tokens different hashes", () => {
    const first = createShareToken()
    const second = createShareToken()
    expect(first.hash).not.toBe(second.hash)
  })
})

describe("link access", () => {
  it("returns the link permission when the link is active", () => {
    expect(
      resolveLinkRole({
        linkAccess: "anyone_with_link",
        linkPermission: "editor",
        revoked: false,
      }),
    ).toBe("editor")
  })

  it("rejects restricted and revoked links", () => {
    expect(
      resolveLinkRole({
        linkAccess: "restricted",
        linkPermission: "editor",
        revoked: false,
      }),
    ).toBeNull()
    expect(
      resolveLinkRole({
        linkAccess: "anyone_with_link",
        linkPermission: "viewer",
        revoked: true,
      }),
    ).toBeNull()
  })
})
