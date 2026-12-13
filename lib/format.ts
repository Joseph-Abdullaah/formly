const DAY = 24 * 60 * 60 * 1000

/**
 * "just now", "5 minutes ago", "2 hours ago", "yesterday", then a date like
 * "3 Oct" (or "3 Oct 2025" in another year). Format on the server and pass the
 * string down, so server and browser render the same text.
 */
export function formatRelative(date: Date | string, now: Date = new Date()) {
  const d = typeof date === "string" ? new Date(date) : date
  const diff = now.getTime() - d.getTime()
  const minutes = Math.round(diff / 60000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24 && d.getDate() === now.getDate()) return `${hours} hour${hours === 1 ? "" : "s"} ago`
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (d.getTime() >= startOfToday - DAY) return "yesterday"
  return formatDate(d, now)
}

/** "3 Oct", or "3 Oct 2025" when it isn't this year. */
export function formatDate(date: Date | string, now: Date = new Date()) {
  const d = typeof date === "string" ? new Date(date) : date
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  })
}

/** "9 Oct, 09:41" for response timestamps. */
export function formatDateTime(date: Date | string) {
  const d = typeof date === "string" ? new Date(date) : date
  return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
}
