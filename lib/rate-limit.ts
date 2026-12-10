// Remembers when each person submitted recently: key → list of times
const hits = new Map<string, number[]>()

export function isRateLimited(key: string, limit = 20, windowMs = 60_000) {
  const now = Date.now()

  // keep only the times within the last minute
  const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs)

  if (recent.length >= limit) {
    hits.set(key, recent)
    return true // too many
  }

  recent.push(now)
  hits.set(key, recent)
  return false // fine
}
