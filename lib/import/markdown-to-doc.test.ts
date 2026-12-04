import { describe, expect, it } from "vitest"
import { validateContent } from "@/lib/editor/validate-content"
import { markdownToDoc } from "@/lib/import/markdown-to-doc"

describe("markdownToDoc", () => {
  it("turns a heading and bold text into editor nodes", () => {
    const doc = markdownToDoc("# Title\n\n**bold**")
    expect(validateContent(doc)).toBe(true)
    const heading = doc.content.find((node) => node.type === "heading")
    expect(heading?.attrs?.level).toBe(1)
    const bold = doc.content
      .flatMap((node) => node.content ?? [])
      .some((node) => node.marks?.some((mark) => mark.type === "bold"))
    expect(bold).toBe(true)
  })
})
