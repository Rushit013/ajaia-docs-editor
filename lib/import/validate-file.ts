export const MAX_UPLOAD_BYTES = 2_097_152

const EXTENSIONS = ["txt", "md", "markdown", "docx"] as const
export type UploadExtension = (typeof EXTENSIONS)[number]

const MIME: Record<UploadExtension, string[]> = {
  txt: ["", "text/plain"],
  md: ["", "text/plain", "text/markdown", "text/x-markdown"],
  markdown: ["", "text/plain", "text/markdown", "text/x-markdown"],
  docx: ["", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
}

export type UploadCheck =
  | { ok: true; extension: UploadExtension }
  | { ok: false; code: "IMPORT_UNSUPPORTED" | "VALIDATION"; message: string }

export function validateUpload(input: {
  name: string
  type: string
  size: number
}): UploadCheck {
  if (input.name.includes("\0")) {
    return {
      ok: false,
      code: "IMPORT_UNSUPPORTED",
      message: "This file type is not supported.",
    }
  }
  if (input.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      code: "VALIDATION",
      message: "File is larger than 2 MB.",
    }
  }

  const dot = input.name.lastIndexOf(".")
  const extension = (dot >= 0 ? input.name.slice(dot + 1) : "").toLowerCase()
  if (!EXTENSIONS.includes(extension as UploadExtension)) {
    return {
      ok: false,
      code: "IMPORT_UNSUPPORTED",
      message: "Use a .txt, .md, or .docx file.",
    }
  }

  const mime = input.type.trim().toLowerCase()
  const allowed = MIME[extension as UploadExtension]
  if (!allowed.includes(mime)) {
    return {
      ok: false,
      code: "IMPORT_UNSUPPORTED",
      message: "This file type is not supported.",
    }
  }

  return { ok: true, extension: extension as UploadExtension }
}

export function isDocxZip(bytes: Uint8Array) {
  return bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b
}

export function titleFromFilename(name: string) {
  const dot = name.lastIndexOf(".")
  const stem = (dot > 0 ? name.slice(0, dot) : name).replace(/\s+/g, " ").trim()
  return stem.slice(0, 200) || "Imported document"
}
