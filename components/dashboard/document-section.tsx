import { DocumentRow } from "@/components/dashboard/document-row"
import type { DocumentListItem } from "@/lib/types"

export function DocumentSection({
  title,
  documents,
  empty,
  showActions = false,
  layout = "list",
  trashed = false,
}: {
  title: string
  documents: Array<DocumentListItem & { updatedLabel: string }>
  empty: string
  showActions?: boolean
  layout?: "list" | "grid"
  trashed?: boolean
}) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-medium text-[#6B7280]">{title}</h2>
      {documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-white px-6 py-10 text-center">
          <p className="text-sm text-[#6B7280]">{empty}</p>
          {showActions ? <p className="mt-1 text-sm text-[#6B7280]">Create a blank document or import a file.</p> : null}
        </div>
      ) : layout === "grid" ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {documents.map((document) => (
            <DocumentRow key={document.id} document={document} layout="grid" trashed={trashed} />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white shadow-sm">
          <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.1fr)] gap-3 border-b border-[#E5E7EB] px-4 py-2 text-xs font-medium text-[#6B7280] sm:grid sm:pl-11">
            <span>Name</span>
            <span>Owner / Shared by</span>
            <span>Last modified</span>
          </div>
          {documents.map((document) => (
            <DocumentRow key={document.id} document={document} trashed={trashed} />
          ))}
        </div>
      )}
    </section>
  )
}
