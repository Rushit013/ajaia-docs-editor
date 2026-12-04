"use client"

export function DocumentTitle({
  title,
  editable,
  onChange,
  onBlur,
}: {
  title: string
  editable: boolean
  onChange: (title: string) => void
  onBlur: () => void
}) {
  if (!editable) {
    return <h1 className="px-6 py-8 text-3xl font-semibold tracking-tight text-zinc-900 md:px-16">{title}</h1>
  }

  return (
    <input
      value={title}
      aria-label="Document title"
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
      className="w-full bg-transparent px-6 py-8 text-3xl font-semibold tracking-tight text-zinc-900 outline-none placeholder:text-zinc-300 md:px-16"
      placeholder="Untitled document"
    />
  )
}
