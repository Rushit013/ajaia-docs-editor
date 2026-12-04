export function formatUpdatedAt(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date)
}

export function accessLabel(access: "editor" | "commenter" | "viewer") {
  if (access === "editor") return "Can edit"
  if (access === "commenter") return "Can comment"
  return "Can view"
}
