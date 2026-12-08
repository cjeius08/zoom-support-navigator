import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  currentFeedbackUser: vi.fn(),
  loadOwnFeedback: vi.fn(),
  loadPrivateMessages: vi.fn(),
  sendPrivateMessage: vi.fn(),
  downloadFeedbackFile: vi.fn(),
}))
vi.mock('../../lib/privateFeedbackApi', () => api)
import { FeedbackPage } from './FeedbackPage'

beforeEach(() => {
  vi.clearAllMocks()
  api.currentFeedbackUser.mockResolvedValue('member-a')
  api.loadOwnFeedback.mockResolvedValue([
    {id:'report-a', type:'not_working', status:'new', what_noticed:'Search is not working', suggested_change:'Improve search', created_at:'2026-12-08T10:00:00Z', attachments:[]},
    {id:'report-b', type:'ui_ux', status:'resolved', what_noticed:'Previous layout issue', created_at:'2026-12-07T10:00:00Z', attachments:[]}
  ])
  api.loadPrivateMessages.mockResolvedValue([])
  api.sendPrivateMessage.mockResolvedValue(undefined)
})

it('separates direct messages and reports with readable statuses, filters and one conversation', async () => {
  const user = userEvent.setup()
  render(<FeedbackPage onSubmit={vi.fn()}/>)
  await user.click(screen.getByRole('button', {name:'My messages'}))
  const list = screen.getByRole('region', {name:'My feedback reports'})
  await within(list).findByText('Search is not working')
  expect(within(list).getByText('Submitted')).toBeVisible()
  await user.click(within(list).getByRole('button', {name:/Something not working.*Submitted.*Search is not working/}))
  const detail = screen.getByRole('region', {name:'Selected conversation'})
  expect(within(detail).getByText('Your original report')).toBeVisible()
  expect(within(detail).getByText('Improve search')).toBeVisible()
  await user.click(within(list).getByRole('button', {name:'Completed'}))
  expect(within(list).queryByText('Search is not working')).not.toBeInTheDocument()
  expect(within(list).getByText('Previous layout issue')).toBeVisible()
  await user.click(within(list).getByRole('button', {name:/Direct messages/}))
  expect(within(detail).queryByText('Your original report')).not.toBeInTheDocument()
  expect(within(detail).getByRole('region', {name:'Messages with workspace admin'})).toBeVisible()
})

it('keeps message and multiple attachment controls available in the selected conversation', async () => {
  const user = userEvent.setup()
  render(<FeedbackPage onSubmit={vi.fn()}/>)
  await user.click(screen.getByRole('button', {name:'My messages'}))
  const detail = await screen.findByRole('region', {name:'Messages with workspace admin'})
  await user.type(within(detail).getByLabelText('Message'), 'Sample private reply')
  const image = new File(['image'], 'screen.png', {type:'image/png'})
  const jpg = new File(['image'], 'second.jpg', {type:'image/jpeg'})
  await user.upload(within(detail).getByLabelText('Add screenshots or files'), [image,jpg])
  await user.click(within(detail).getByRole('button', {name:'Send private message'}))
  expect(api.sendPrivateMessage).toHaveBeenCalledWith({recipientId:'member-a',feedbackId:null,body:'Sample private reply',files:[image,jpg]})
})
