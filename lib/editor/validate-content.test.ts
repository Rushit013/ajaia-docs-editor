import { describe, expect, it } from "vitest"
import { emptyDocument } from "@/lib/editor/empty-document"
import { validateContent } from "@/lib/editor/validate-content"

const sample = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Weekly notes" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Ship the " },
        { type: "text", text: "editor", marks: [{ type: "bold" }] },
        {
          type: "text",
          text: " today",
          marks: [{ type: "textStyle", attrs: { fontSize: "18px" } }],
        },
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Import" }] }],
        },
      ],
    },
  ],
}

describe("validateContent", () => {
  it("accepts the stored sample document", () => {
    expect(validateContent(sample)).toBe(true)
  })

  it("rejects a font size that carries extra css", () => {
    const invalid = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Hi",
              marks: [{ type: "textStyle", attrs: { fontSize: "12px;color:red" } }],
            },
          ],
        },
      ],
    }
    expect(validateContent(invalid)).toBe(false)
  })

  it("rejects an image node", () => {
    expect(
      validateContent({
        type: "doc",
        content: [{ type: "image", attrs: { src: "https://example.com/a.png" } }],
      }),
    ).toBe(false)
  })

  it("accepts an empty paragraph document", () => {
    expect(validateContent(emptyDocument)).toBe(true)
  })
})
