import { generateJSON } from "@tiptap/html"
import mammoth from "mammoth"
import { createContentExtensions } from "@/lib/editor/extensions"
import type { TipTapDoc } from "@/lib/types"

export async function docxToDoc(bytes: Uint8Array): Promise<TipTapDoc> {
  const result = await mammoth.convertToHtml(
    { buffer: Buffer.from(bytes) },
    {
      externalFileAccess: false,
      convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
    },
  )
  const html = result.value.replace(/<img\b[^>]*>/gi, "")
  return generateJSON(html, createContentExtensions()) as TipTapDoc
}
