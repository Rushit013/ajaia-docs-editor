import { MarkdownManager } from "@tiptap/markdown"
import { createContentExtensions } from "@/lib/editor/extensions"
import type { TipTapDoc } from "@/lib/types"

export function markdownToDoc(source: string): TipTapDoc {
  const manager = new MarkdownManager({ extensions: createContentExtensions() })
  return manager.parse(source) as TipTapDoc
}
