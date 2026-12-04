import StarterKit from "@tiptap/starter-kit"
import { FontSize, TextStyle } from "@tiptap/extension-text-style"

export function createContentExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      undoRedo: false,
      link: { openOnClick: false },
    }),
    TextStyle,
    FontSize,
  ]
}
