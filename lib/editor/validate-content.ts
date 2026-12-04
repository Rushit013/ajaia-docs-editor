import type { TipTapDoc, TipTapNode } from "@/lib/types"

const ALLOWED_NODES = new Set([
  "doc",
  "paragraph",
  "text",
  "heading",
  "bulletList",
  "orderedList",
  "listItem",
  "hardBreak",
  "blockquote",
  "codeBlock",
  "horizontalRule",
])

const ALLOWED_MARKS = new Set([
  "bold",
  "italic",
  "underline",
  "strike",
  "code",
  "link",
  "textStyle",
])

const FONT_SIZE = /^(12|14|16|18|24)px$/
const MAX_NODES = 5000
const MAX_JSON_LENGTH = 1_500_000

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function keysAllowed(value: Record<string, unknown>, allowed: string[]) {
  return Object.keys(value).every((key) => allowed.includes(key))
}

export function validateContent(value: unknown): value is TipTapDoc {
  if (!isRecord(value) || value.type !== "doc" || !Array.isArray(value.content)) {
    return false
  }

  let count = 0

  const visit = (node: unknown, isRoot = false): boolean => {
    count += 1
    if (count > MAX_NODES || !isRecord(node) || typeof node.type !== "string") {
      return false
    }
    if (!ALLOWED_NODES.has(node.type)) return false
    if (!keysAllowed(node, ["type", "attrs", "text", "marks", "content"])) return false

    if (node.type === "text") {
      if (typeof node.text !== "string" || node.content !== undefined) return false
      return validateMarks(node.marks)
    }

    if ("text" in node) return false
    if (node.type === "heading") {
      if (!isRecord(node.attrs) || !keysAllowed(node.attrs, ["level"])) return false
      if (node.attrs.level !== 1 && node.attrs.level !== 2 && node.attrs.level !== 3) {
        return false
      }
    } else if (node.type === "codeBlock") {
      if (node.attrs !== undefined) {
        if (!isRecord(node.attrs) || !keysAllowed(node.attrs, ["language"])) return false
        const language = node.attrs.language
        if (language !== null && language !== undefined && typeof language !== "string") {
          return false
        }
      }
    } else if (node.attrs !== undefined && !isRoot) {
      if (!isRecord(node.attrs) || Object.keys(node.attrs).length > 0) return false
    }

    if (node.type === "hardBreak" || node.type === "horizontalRule") {
      return node.content === undefined
    }

    if (node.content === undefined) return true
    if (!Array.isArray(node.content)) return false
    return node.content.every((child) => visit(child))
  }

  const valid = visit(value, true)
  if (!valid) return false
  return JSON.stringify(value).length <= MAX_JSON_LENGTH
}

function validateMarks(marks: unknown) {
  if (marks === undefined) return true
  if (!Array.isArray(marks)) return false
  return marks.every((mark) => {
    if (!isRecord(mark) || typeof mark.type !== "string") return false
    if (!ALLOWED_MARKS.has(mark.type)) return false
    if (!keysAllowed(mark, ["type", "attrs"])) return false
    if (mark.type === "link") {
      if (!isRecord(mark.attrs) || typeof mark.attrs.href !== "string") return false
      return /^(https?:|mailto:)/.test(mark.attrs.href)
    }
    if (mark.type === "textStyle") {
      if (!isRecord(mark.attrs) || !keysAllowed(mark.attrs, ["fontSize"])) return false
      return typeof mark.attrs.fontSize === "string" && FONT_SIZE.test(mark.attrs.fontSize)
    }
    return mark.attrs === undefined || (isRecord(mark.attrs) && Object.keys(mark.attrs).length === 0)
  })
}

export function asTipTapDoc(value: unknown): TipTapDoc | null {
  return validateContent(value) ? value : null
}

export function isTipTapNode(value: unknown): value is TipTapNode {
  return isRecord(value) && typeof value.type === "string"
}
