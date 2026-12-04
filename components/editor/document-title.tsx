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
    return <h1 className="mb-5 text-[32px] font-bold tracking-tight text-gray-900">{title}</h1>
  }

  return (
    <input
      value={title}
      aria-label="Document title"
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
      className="mb-5 w-full border-0 bg-transparent text-[32px] font-bold tracking-tight text-gray-900 placeholder:text-gray-300 focus:outline-none"
      placeholder="Untitled document"
    />
  )
}
