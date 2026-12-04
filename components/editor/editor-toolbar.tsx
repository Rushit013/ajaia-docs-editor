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

export function EditorToolbar({ editor }: { editor: Editor | null }) {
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
    <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-gray-200/80 bg-gray-50/90 p-1">
      <ToolGroup>
        <ToolButton label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
          <Bold />
        </ToolButton>
        <ToolButton label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <Italic />
        </ToolButton>
        <ToolButton label="Underline" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          <Underline />
        </ToolButton>
        <ToolButton label="Strikethrough" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}>
          <Strikethrough />
        </ToolButton>
      </ToolGroup>
      <Divider />
      <ToolGroup>
        <ToolButton label="Heading 1" active={editor.isActive("heading", { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
          <Heading1 />
        </ToolButton>
        <ToolButton label="Heading 2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
          <Heading2 />
        </ToolButton>
        <ToolButton label="Heading 3" active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
          <Heading3 />
        </ToolButton>
        <ToolButton label="Paragraph" active={editor.isActive("paragraph")} onClick={() => editor.chain().focus().setParagraph().run()}>
          <Pilcrow />
        </ToolButton>
        <Select value={FONT_SIZES.includes(currentSize) ? currentSize : "16px"} onValueChange={applySize}>
          <SelectTrigger
            className="h-8 rounded-md border-0 bg-transparent px-2.5 text-xs font-medium text-gray-700 shadow-none hover:bg-gray-200/60"
            aria-label="Font size"
            onMouseDown={(event) => event.preventDefault()}
          >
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
      </ToolGroup>
      <Divider />
      <ToolGroup>
        <ToolButton label="Bulleted list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          <List />
        </ToolButton>
        <ToolButton label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          <ListOrdered />
        </ToolButton>
        <ToolButton label="Quote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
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
      </ToolGroup>
      <Divider />
      <ToolGroup>
        <ToolButton label="Undo" active={false} onClick={() => editor.chain().focus().undo().run()}>
          <Undo2 />
        </ToolButton>
        <ToolButton label="Redo" active={false} onClick={() => editor.chain().focus().redo().run()}>
          <Redo2 />
        </ToolButton>
      </ToolGroup>
    </div>
  )
}

function ToolGroup({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-0.5">{children}</div>
}

function Divider() {
  return <span className="mx-1 h-4 w-px bg-gray-200" aria-hidden="true" />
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
      variant="ghost"
      aria-label={label}
      aria-pressed={active}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`flex size-8 items-center justify-center rounded-md text-gray-600 transition hover:bg-gray-200/60 hover:text-gray-900 [&_svg]:size-4 ${active ? "bg-white text-gray-900 shadow-2xs ring-1 ring-gray-200/80" : ""}`}
    >
      {children}
    </Button>
  )
}
