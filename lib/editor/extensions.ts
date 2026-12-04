import StarterKit from "@tiptap/starter-kit"
import { FontSize, TextStyle } from "@tiptap/extension-text-style"

export function createContentExtensions(collaboration = false) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      ...(collaboration ? { undoRedo: false } : {}),
      link: {
        openOnClick: false,
        autolink: true,
      },
    }),
    TextStyle,
    FontSize,
  ]
}
