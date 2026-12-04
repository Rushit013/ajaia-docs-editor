"use client"

import { useEffect, useState } from "react"
import type { Editor } from "@tiptap/react"
import {
  Bold,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const FONT_SIZES = ["12px", "14px", "16px", "18px", "24px"]

export function EditorToolbar({ editor, onComment }: { editor: Editor | null; onComment?: () => void }) {
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!editor) return
    const update = () => setTick((value) => value + 1)
    editor.on("transaction", update)
    return () => {
      editor.off("transaction", update)
    }
  }, [editor])

  if (!editor) return <div className="h-10" />

  const currentSize =
    (editor.getAttributes("textStyle").fontSize as string | undefined) ?? "16px"

  function applySize(value: string | null) {
    if (!value || !editor) return
    const chain = editor.chain().focus()
    if (value === "16px") chain.unsetFontSize().run()
    else chain.setFontSize(value).run()
  }

  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-zinc-200 px-4 py-2 md:px-16">
      <ToolButton
        label="Bold"
        active={editor.isActive("bold")}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold />
      </ToolButton>
      <ToolButton
        label="Italic"
        active={editor.isActive("italic")}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic />
      </ToolButton>
      <ToolButton
        label="Underline"
        active={editor.isActive("underline")}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <Underline />
      </ToolButton>
      <ToolButton
        label="Heading 1"
        active={editor.isActive("heading", { level: 1 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
      >
        <Heading1 />
      </ToolButton>
      <ToolButton
        label="Heading 2"
        active={editor.isActive("heading", { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 />
      </ToolButton>
      <ToolButton
        label="Heading 3"
        active={editor.isActive("heading", { level: 3 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3 />
      </ToolButton>
      <ToolButton
        label="Paragraph"
        active={editor.isActive("paragraph")}
        onClick={() => editor.chain().focus().setParagraph().run()}
      >
        <Pilcrow />
      </ToolButton>
      <Select value={FONT_SIZES.includes(currentSize) ? currentSize : "16px"} onValueChange={applySize}>
        <SelectTrigger className="w-[88px]" aria-label="Font size">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {FONT_SIZES.map((size) => (
            <SelectItem key={size} value={size}>
              {size.replace("px", "")}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <ToolButton
        label="Bulleted list"
        active={editor.isActive("bulletList")}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List />
      </ToolButton>
      <ToolButton
        label="Numbered list"
        active={editor.isActive("orderedList")}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered />
      </ToolButton>
      <ToolButton
        label="Strikethrough"
        active={editor.isActive("strike")}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <Strikethrough />
      </ToolButton>
      <ToolButton
        label="Quote"
        active={editor.isActive("blockquote")}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <Quote />
      </ToolButton>
      <ToolButton
        label="Link"
        active={editor.isActive("link")}
        onClick={() => {
          const previous = editor.getAttributes("link").href as string | undefined
          const href = window.prompt("Link URL", previous ?? "https://")
          if (href === null) return
          if (href === "") {
            editor.chain().focus().unsetLink().run()
            return
          }
          editor.chain().focus().setLink({ href }).run()
        }}
      >
        <Link2 />
      </ToolButton>
      <ToolButton label="Undo" active={false} onClick={() => editor.chain().focus().undo().run()}>
        <Undo2 />
      </ToolButton>
      <ToolButton label="Redo" active={false} onClick={() => editor.chain().focus().redo().run()}>
        <Redo2 />
      </ToolButton>
      {onComment ? (
        <Button type="button" size="sm" variant="outline" onClick={onComment}>
          Comment
        </Button>
      ) : null}
    </div>
  )
}

function ToolButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Button
      type="button"
      size="icon-sm"
      variant={active ? "secondary" : "ghost"}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
