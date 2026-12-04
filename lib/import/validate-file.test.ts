import { describe, expect, it } from "vitest"
import { MAX_UPLOAD_BYTES, validateUpload } from "@/lib/import/validate-file"

describe("validateUpload", () => {
  it("accepts a text file under 2 MB", () => {
    expect(validateUpload({ name: "notes.txt", type: "text/plain", size: 20 })).toEqual({
      ok: true,
      extension: "txt",
    })
  })

  it("rejects an executable extension", () => {
    const result = validateUpload({ name: "run.exe", type: "", size: 20 })
    expect(result.ok).toBe(false)
  })

  it("rejects a file one byte over the limit", () => {
    const result = validateUpload({
      name: "notes.txt",
      type: "text/plain",
      size: MAX_UPLOAD_BYTES + 1,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("VALIDATION")
  })

  it("rejects a docx file sent as plain text", () => {
    const result = validateUpload({ name: "paper.docx", type: "text/plain", size: 100 })
    expect(result.ok).toBe(false)
  })

  it("accepts markdown with the markdown mime type", () => {
    expect(validateUpload({ name: "notes.md", type: "text/markdown", size: 100 })).toEqual({
      ok: true,
      extension: "md",
    })
  })
})
