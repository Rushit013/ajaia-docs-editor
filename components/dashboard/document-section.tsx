import { DocumentRow } from "@/components/dashboard/document-row"
import type { DocumentListItem } from "@/lib/types"

export function DocumentSection({
  title,
  documents,
  empty,
  showActions = false,
}: {
  title: string
  documents: Array<DocumentListItem & { updatedLabel: string }>
  empty: string
  showActions?: boolean
}) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-medium text-zinc-500">{title}</h2>
      {documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-10 text-center">
          <p className="text-sm text-zinc-600">{empty}</p>
          {showActions ? (
            <p className="mt-1 text-sm text-zinc-500">Create a blank document or import a file.</p>
          ) : null}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          {documents.map((document) => (
            <DocumentRow key={document.id} document={document} />
          ))}
        </div>
      )}
    </section>
  )
}
