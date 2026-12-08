// Refresh recovery only: never put call content into persistent localStorage.
// One account per browser tab, expiring after eight hours. Saved notes stay in Supabase.
const DRAFT_KEY = 'ozzie.callDraft.session.v1'
const TOOLS_KEY = 'ozzie.liveTools.session.v1'
const MAX_AGE = 8 * 60 * 60 * 1000
function read(key, userId) {
  if (!userId) return null
  try {
    const raw = window.sessionStorage.getItem(key)
    if (!raw) return null
    const record = JSON.parse(raw)
    if (record.userId !== userId || !Number.isFinite(record.savedAt) || Date.now() - record.savedAt > MAX_AGE || record.savedAt > Date.now()) {
      window.sessionStorage.removeItem(key)
      return null
    }
    return record.value
  } catch { return null }
}
function write(key, userId, value) {
  if (!userId) return false
  try {
    window.sessionStorage.setItem(key, JSON.stringify({ userId, savedAt: Date.now(), value }))
    return true
  } catch { return false }
}
export function readCallDraft(userId) {
  const value = read(DRAFT_KEY, userId)
  if (!value || typeof value.draft !== 'object' || value.draft === null) return null
  return { draft: value.draft, activeNoteId: typeof value.activeNoteId === 'string' ? value.activeNoteId : null }
}
export function writeCallDraft(userId, draft, activeNoteId) {
  return write(DRAFT_KEY, userId, { draft, activeNoteId })
}
export function readLiveTools(userId) {
  const stored = read(TOOLS_KEY, userId)
  return Object.fromEntries(['documentation', 'scope_check', 'readiness'].map(key => [
    key, ['open', 'minimized', 'closed'].includes(stored?.[key]) ? stored[key] : 'closed',
  ]))
}
export function writeLiveTools(userId, tools) {
  return write(TOOLS_KEY, userId, tools)
}
export function clearCallRecovery() {
  try { window.sessionStorage.removeItem(DRAFT_KEY); window.sessionStorage.removeItem(TOOLS_KEY) } catch { /* Storage may be disabled. */ }
}
