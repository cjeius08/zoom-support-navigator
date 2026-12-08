import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { NotificationsPage } from './NotificationsPage'
const items=[
{id:'n1',kind:'feedback_reply',actor_name:'Workspace admin',feedback_id:'report-1',conversation_user_id:'member-a',detail:'You received a private message.',created_at:'2026-12-08T14:00:00Z',read_at:null},
{id:'n2',kind:'direct_message',actor_name:'Workspace admin',feedback_id:null,conversation_user_id:'member-a',detail:'You received a private message.',created_at:'2026-12-08T13:00:00Z',read_at:'2026-12-08T13:10:00Z'}
]
it('filters unread notices and opens the exact conversation after marking it read',async()=>{
  const user=userEvent.setup()
  const markRead=vi.fn().mockResolvedValue(undefined)
  const onOpen=vi.fn()
  render(<NotificationsPage notifications={{items,unread:1,refresh:vi.fn(),markRead}} onOpen={onOpen}/>)
  await user.click(screen.getByRole('button',{name:'Unread (1)'}))
  expect(screen.queryByText('New private message')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button',{name:'Open'}))
  await waitFor(()=>expect(markRead).toHaveBeenCalledWith('n1'))
  expect(onOpen).toHaveBeenCalledWith(items[0])
  await user.click(screen.getByRole('button',{name:'Mark all as read'}))
  await waitFor(()=>expect(markRead).toHaveBeenCalledWith(null))
})
