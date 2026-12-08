import { beforeEach, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ getUser: vi.fn(), getSession: vi.fn(), refreshSession: vi.fn(), insert: vi.fn() }))
vi.mock('./supabaseClient', () => ({ supabase: { auth: { getUser: mocks.getUser, getSession: mocks.getSession, refreshSession: mocks.refreshSession }, from: () => ({ insert: mocks.insert }) } }))
import { submitFeedback } from './feedbackApi'
beforeEach(() => { vi.resetAllMocks(); mocks.insert.mockResolvedValue({ error: null }) })
it('uses the verified signed-in user when submitting feedback', async () => {
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'member-a' } }, error: null })
  await submitFeedback({ what_noticed: 'Sample report' }, 'member-a')
  expect(mocks.insert).toHaveBeenCalledWith({ what_noticed: 'Sample report', reporter_user_id: 'member-a' })
})
it('recovers a valid existing session before submitting', async () => {
  mocks.getUser.mockResolvedValueOnce({ data: { user: null }, error: { name: 'AuthApiError' } }).mockResolvedValueOnce({ data: { user: { id: 'member-a' } }, error: null })
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'member-a' }, refresh_token: 'sample' } } })
  mocks.refreshSession.mockResolvedValue({ data: { session: { user: { id: 'member-a' } } }, error: null })
  await submitFeedback({ what_noticed: 'Sample report' }, 'member-a')
  expect(mocks.refreshSession).toHaveBeenCalledOnce()
  expect(mocks.insert).toHaveBeenCalledOnce()
})
it('blocks switched accounts and missing sessions without submitting', async () => {
  mocks.getUser.mockResolvedValueOnce({ data: { user: { id: 'member-b' } }, error: null })
  await expect(submitFeedback({ what_noticed: 'Sample report' }, 'member-a')).rejects.toThrow(/account changed/)
  mocks.getUser.mockResolvedValueOnce({ data: { user: null }, error: { name: 'AuthSessionMissingError' } })
  mocks.getSession.mockResolvedValue({ data: { session: null } })
  await expect(submitFeedback({ what_noticed: 'Sample report' }, 'member-a')).rejects.toThrow(/secure session/)
  expect(mocks.insert).not.toHaveBeenCalled()
})
