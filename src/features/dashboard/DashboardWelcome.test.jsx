import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { DashboardWelcome } from './DashboardWelcome'

it('shows the five newest member announcements and opens their full release notes', () => {
  const onOpenUpdates = vi.fn()
  render(<DashboardWelcome isAdmin={false} onOpenUpdates={onOpenUpdates} />)
  expect(screen.queryByRole('heading', { name: 'Clearer Team Member Invite Codes' })).not.toBeInTheDocument()

  expect(screen.getByRole('heading', { name: 'Source-grounded Troubleshooting and Referrals' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Compact Window Scaling and Readability' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Personal Lead Workspace and Suggestion Attachments' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Lead Workspace and Team Updates' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Workspace Readability and Usability Improvements' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Private Feedback Replies and File Attachments' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Easier Navigation — Sidebar and Workspace Tabs' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Cleaner Dashboard — Updates Banner and Direct Support Access' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Agent Experience Lab — Admin Workflow Pilot' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Weekly Pulse — Interactive Admin Pilot' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Temporary Unavailable Page — Admin Workspace Only' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Search 2.0 — Easier Queries and Faster Source Discovery' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Search Across Ozzie — Guides, Videos, Documents, Training and Updates' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Easier Knowledge Navigation — Three Support Areas and Expanded Flex Hub' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Floating Call Documentation and Clearer Saved-Note Owners' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Recording Questions — More Relevant First Answers' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'More Accurate Host Search and Mobile Call Support' })).not.toBeInTheDocument()

  expect(screen.queryByRole('heading', { name: 'Smooth Navigation — Quick Page and Tool Transitions' })).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: /Read full release notes for Source-grounded Troubleshooting/ }))
  expect(onOpenUpdates).toHaveBeenCalledTimes(1)
})

it('uses a compact announcement banner instead of duplicate quick access cards', () => {
  const onOpenUpdates = vi.fn()
  render(<DashboardWelcome onOpenUpdates={onOpenUpdates} />)
  expect(screen.getByRole('region', { name: 'What’s New' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Quick Access' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Previous update' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Next update' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Pause update rotation' }))
  expect(screen.getByRole('button', { name: 'Resume update rotation' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'View All Updates' }))
  expect(onOpenUpdates).toHaveBeenCalledTimes(1)
})

it('shows the newest admin-only pilots in the administrator banner', () => {
  render(<DashboardWelcome isAdmin />)
  expect(screen.getByRole('heading', { name: 'Clearer Team Member Invite Codes' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Source-grounded Troubleshooting and Referrals' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Compact Window Scaling and Readability' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Personal Lead Workspace and Suggestion Attachments' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Lead Workspace and Team Updates' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Workspace Readability and Usability Improvements' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Agent Experience Lab — Admin Workflow Pilot' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Weekly Pulse — Interactive Admin Pilot' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Temporary Unavailable Page — Admin Workspace Only' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Organized Admin Feedback Queue and Private Messaging' })).not.toBeInTheDocument()
})
