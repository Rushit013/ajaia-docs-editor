import Placeholder from "@tiptap/extension-placeholder"
import { createContentExtensions } from "@/lib/editor/extensions"

export function createEditorExtensions(collaboration = false) {
  return [
    ...createContentExtensions(collaboration),
    Placeholder.configure({ placeholder: "Start writing…" }),
  ]
}
