export function shortId(id: string): string {
  return id.slice(0, 8)
}

export function taskDisplayName(t: {
  id: string
  key?: string | null
  title?: string | null
}): string {
  const rawKey = t.key?.trim() ?? ""
  const key = rawKey && rawKey !== t.id ? rawKey : ""
  const title = t.title?.trim() ?? ""
  if (key && title) return `${key} · ${title}`
  if (key) return key
  if (title) return title
  return shortId(t.id)
}
