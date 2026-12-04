import type { TipTapDoc } from "@/lib/types"

export const emptyDocument: TipTapDoc = {
  type: "doc",
  content: [{ type: "paragraph" }],
}
