import { afterEach, expect, it, vi } from 'vitest'
import { clearCallRecovery, readCallDraft, readLiveTools, writeCallDraft, writeLiveTools } from './callDraftRecovery'
afterEach(() => { clearCallRecovery(); vi.useRealTimers() })
it('restores the exact open or minimized tool state for the same user', () => {
  const tools = { documentation: 'minimized', scope_check: 'open', readiness: 'closed' }
  expect(writeLiveTools('a', tools)).toBe(true)
  expect(readLiveTools('a')).toEqual(tools)
  expect(readLiveTools('b').documentation).toBe('closed')
  expect(readLiveTools('a').documentation).toBe('closed')
})
it('retains the note identity and clears recovery on sign-out', () => {
  expect(writeCallDraft('a', { callerRef: 'SAMPLE' }, 'note-a')).toBe(true)
  expect(readCallDraft('a')).toEqual({ draft: { callerRef: 'SAMPLE' }, activeNoteId: 'note-a' })
  clearCallRecovery()
  expect(readCallDraft('a')).toBeNull()
})
it('expires stale drafts', () => {
  vi.useFakeTimers()
  writeCallDraft('a', { callerRef: 'SAMPLE' }, null)
  vi.advanceTimersByTime(8 * 60 * 60 * 1000 + 1)
  expect(readCallDraft('a')).toBeNull()
})
