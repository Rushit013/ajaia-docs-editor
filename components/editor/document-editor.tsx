"use client"

import { EditorContent, type Editor } from "@tiptap/react"

export function DocumentEditor({ editor }: { editor: Editor | null }) {
  return <EditorContent editor={editor} />
}
