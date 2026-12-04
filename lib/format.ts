export function formatUpdatedAt(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  const datePart = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date)
  const timePart = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date)
  return `${datePart} • ${timePart}`
}

export function accessLabel(access: "editor" | "commenter" | "viewer") {
  if (access === "editor") return "Can edit"
  if (access === "commenter") return "Can comment"
  return "Can view"
}
