import { describe, expect, it } from "vitest"
import { textToDoc } from "@/lib/import/text-to-doc"

describe("textToDoc", () => {
  it("turns each line into a paragraph", () => {
    const doc = textToDoc("Hello\nWorld")
    expect(doc.content).toEqual([
      { type: "paragraph", content: [{ type: "text", text: "Hello" }] },
      { type: "paragraph", content: [{ type: "text", text: "World" }] },
    ])
  })

  it("keeps markup characters as text", () => {
    const doc = textToDoc("<script>alert(1)</script>")
    expect(doc.content[0]).toEqual({
      type: "paragraph",
      content: [{ type: "text", text: "<script>alert(1)</script>" }],
    })
  })

  it("removes a leading byte order mark", () => {
    const doc = textToDoc("\uFEFFhello")
    expect(doc.content[0]).toEqual({
      type: "paragraph",
      content: [{ type: "text", text: "hello" }],
    })
  })
})
