import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

vi.mock('../../lib/callNotesApi', () => ({
  loadOwnCallNotes: vi.fn().mockResolvedValue([]),
  saveOwnCallNote: vi.fn().mockResolvedValue({ id: 'note-1', created_at: '2026-09-19T01:30:00Z', expires_at: '2026-12-18T01:30:00Z' }),
}))

import { CallDocumentation } from './CallDocumentation'
import { formatCallDocumentation } from './callDocumentationFormat'

function dispatchPointer(target, type, properties) {
  // JSDOM does not reliably supply PointerEvent coordinates.
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.entries(properties).forEach(([key, value]) => {
    Object.defineProperty(event, key, { configurable: true, value })
  })
  fireEvent(target, event)
}

it('formats the approved documentation fields in a copy-ready order', () => {
  const text = formatCallDocumentation({
    callerName: 'Sample Caller',
    phoneNumber: '555-0100',
    dateTime: '2026-09-19T01:30',
    callerRef: 'REF-123',
    reasonForCall: 'Audio & Video',
    device: 'Windows',
    accessContext: 'Zoom desktop app',
    exactIssue: 'Cannot hear the meeting.',
    stepsResult: 'Selected the correct speaker; test tone worked.',
    resolutionNextSteps: 'Meeting audio restored.',
    recommendedContact: '',
    outcome: 'Resolved',
  })

  expect(text).toContain('Caller Name: Sample Caller')
  expect(text).toContain('Date and Time: 2026-09-19 01:30')
  expect(text).toContain('Reason for the Call: Audio & Video')
  expect(text).toContain('Device / Platform: Windows')
  expect(text).toContain('Steps Attempted + Result: Selected the correct speaker; test tone worked.')
  expect(text).toContain('Recommended Contact (if referred): —')
  expect(text).toContain('Call Outcome: Resolved')
})

it('keeps the dock hidden until the agent opens the global tool', () => {
  render(<CallDocumentation open={false} />)
  expect(screen.queryByRole('complementary', { name: /Call Documentation/i })).not.toBeInTheDocument()
})

it('lets an agent document a call and copy the generated summary from the dock', async () => {
  const user = userEvent.setup()
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  })

  render(<CallDocumentation open />)

  await user.type(screen.getByLabelText('Caller name'), 'Sample Caller')
  await user.type(screen.getByLabelText('Phone number'), '555-0100')
  await user.type(screen.getByLabelText(/Caller ref/i), 'REF-123')
  await user.selectOptions(screen.getByLabelText(/Reason for the Call/i), 'Audio & Video')
  await user.selectOptions(screen.getByLabelText('Device / platform'), 'Windows')
  await user.type(screen.getByLabelText(/Device and access/i), 'Zoom desktop app')
  await user.type(screen.getByLabelText(/Exact issue/i), 'Cannot hear the meeting.')
  await user.type(screen.getByLabelText(/Steps attempted \+ result/i), 'Selected the correct speaker; test tone worked.')
  await user.type(screen.getByLabelText(/Resolution \/ next steps/i), 'Meeting audio restored.')
  await user.click(screen.getByRole('button', { name: 'Resolved' }))

  await user.click(screen.getByText('Documentation preview'))
  expect(screen.getByText(/Caller Name: Sample Caller/i)).toBeInTheDocument()
  expect(screen.getByText(/Call Outcome: Resolved/i)).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Copy documentation' }))
  expect(writeText).toHaveBeenCalledTimes(1)
  expect(writeText.mock.calls[0][0]).toContain('Reason for the Call: Audio & Video')
  expect(writeText.mock.calls[0][0]).toContain('Exact Issue: Cannot hear the meeting.')
  expect(screen.getByRole('button', { name: 'Copied documentation' })).toBeInTheDocument()
})

it('opens the Google call report with the mapped Ozzie reporting fields pre-filled', async () => {
  const user = userEvent.setup()
  const open = vi.spyOn(window, 'open').mockImplementation(() => null)

  render(<CallDocumentation open />)

  await user.type(screen.getByLabelText(/Caller ref/i), 'TEST-123')
  await user.selectOptions(screen.getByLabelText(/Reason for the Call/i), 'Audio & Video')
  await user.click(screen.getByRole('button', { name: 'Resolved' }))
  await user.click(screen.getByRole('button', { name: 'Open pre-filled Google report' }))

  expect(open).toHaveBeenCalledTimes(1)
  const [url, target, features] = open.mock.calls[0]
  expect(target).toBe('_blank')
  expect(features).toBe('noopener,noreferrer')
  expect(url).toContain('entry.1395919275=TEST-123')
  expect(url).toContain('entry.594573595=Audio+%26+Video')
  expect(url).toContain('entry.865679921=Resolved')
  expect(url).not.toContain('callerName')
  expect(url).not.toContain('exactIssue')

  open.mockRestore()
})

it('requires the three reporting fields before opening the Google report', async () => {
  const user = userEvent.setup()
  const open = vi.spyOn(window, 'open').mockImplementation(() => null)

  render(<CallDocumentation open />)
  await user.click(screen.getByRole('button', { name: 'Open pre-filled Google report' }))

  expect(open).not.toHaveBeenCalled()
  expect(screen.getByRole('alert')).toHaveTextContent(/Caller ref, Reason for the Call, and Call outcome/i)

  open.mockRestore()
})

it('keeps the draft when the global dock is minimized or temporarily closed', async () => {
  const user = userEvent.setup()
  const { rerender } = render(<CallDocumentation open />)

  await user.type(screen.getByLabelText('Caller name'), 'Persistent Caller')
  await user.type(screen.getByLabelText(/Exact issue/i), 'Persistent issue')

  rerender(<CallDocumentation open minimized />)
  expect(screen.getByLabelText('Call Documentation minimized')).toBeInTheDocument()
  expect(screen.getByText(/2 fields in draft/i)).toBeInTheDocument()
  expect(screen.queryByLabelText('Caller name')).not.toBeInTheDocument()

  rerender(<CallDocumentation open />)
  expect(screen.getByLabelText('Caller name')).toHaveValue('Persistent Caller')
  expect(screen.getByLabelText(/Exact issue/i)).toHaveValue('Persistent issue')

  rerender(<CallDocumentation open={false} />)
  expect(screen.queryByLabelText('Caller name')).not.toBeInTheDocument()

  rerender(<CallDocumentation open />)
  expect(screen.getByLabelText('Caller name')).toHaveValue('Persistent Caller')
})

it('clears the temporary draft only after confirmation', async () => {
  const user = userEvent.setup()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)

  render(<CallDocumentation open />)

  await user.type(screen.getByLabelText('Caller name'), 'Sample Caller')
  await user.type(screen.getByLabelText(/Exact issue/i), 'Test issue')
  await user.click(screen.getByRole('button', { name: 'Resolved' }))
  await user.click(screen.getByRole('button', { name: 'Clear' }))

  expect(confirm).toHaveBeenCalled()
  expect(screen.getByLabelText('Caller name')).toHaveValue('')
  expect(screen.getByLabelText(/Exact issue/i)).toHaveValue('')
  expect(screen.getByRole('button', { name: 'Resolved' })).toHaveAttribute('aria-pressed', 'false')

  confirm.mockRestore()
})

it('sends a saved-note Open action to the dedicated saved notes page', async () => {
  const callNotesApi = await import('../../lib/callNotesApi')
  callNotesApi.loadOwnCallNotes.mockResolvedValueOnce([{
    id: 'note-follow',
    caller_ref: 'CASE-OPEN',
    device: 'Windows',
    outcome: 'Not Resolved',
    created_at: '2026-09-22T02:30:00Z',
    expires_at: '2026-12-21T02:30:00Z',
    draft: { callerRef: 'CASE-OPEN', outcome: 'Not Resolved' },
  }])
  const user = userEvent.setup()
  const onOpenSavedNotes = vi.fn()
  render(<CallDocumentation open onOpenSavedNotes={onOpenSavedNotes} />)

  await user.click(await screen.findByText(/Saved notes \(1\)/i))
  await user.click(screen.getByRole('button', { name: 'Open' }))
  expect(onOpenSavedNotes).toHaveBeenCalledWith('note-follow')
})

it('shows the approved reporting options without duplicate or misspelled dispositions', () => {
  render(<CallDocumentation open />)

  expect(screen.getByText(/Protected workspace note · retained for 90 days/i)).toBeInTheDocument()
  expect(screen.getByText(/Workspace Admin can review, manage, and delete saved notes for reporting and follow-up/i)).toBeInTheDocument()
  expect(screen.getByText(/Do not enter passwords, full payment card numbers, government IDs/i)).toBeInTheDocument()
  expect(screen.getByText(/Zoom Basic Support Boundaries, Decision Path & Referral Process/i)).toBeInTheDocument()
  expect(screen.getByLabelText(/Reason for the Call/i)).toBeInTheDocument()
  expect(screen.getByRole('option', { name: 'Join & Access' })).toBeInTheDocument()
  expect(screen.getByRole('option', { name: 'Disconnected / Dropped Call' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Resolved' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Not Resolved' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Not Resolved | Escalated' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Callback | Resolved' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Callback | Not Resolved' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Dropped Call' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Partially Resolved' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Referred for Additional Assistance' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Follow-Up Required' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'No Issue Found / General Assistance' })).not.toBeInTheDocument()
})


it('merges an explicit Guided Process handoff into the draft without overwriting caller details or auto-saving', async () => {
  const api = await import('../../lib/callNotesApi')
  api.saveOwnCallNote.mockClear()
  const user = userEvent.setup()
  const onPrefillApplied = vi.fn()

  const { rerender } = render(<CallDocumentation open onPrefillApplied={onPrefillApplied} />)

  await user.type(screen.getByLabelText('Caller name'), 'Existing Caller')
  await user.type(screen.getByLabelText(/Caller ref/i), 'CASE-77')
  await user.type(screen.getByLabelText(/Exact issue/i), 'Caller wording already captured.')
  await user.type(screen.getByLabelText(/Steps attempted \+ result/i), 'Manual step already documented.')

  rerender(<CallDocumentation
    open
    onPrefillApplied={onPrefillApplied}
    prefill={{
      id: 'guided-handoff-1',
      device: 'Windows',
      exactIssue: 'I can’t hear anyone',
      stepsResult: 'Approved guide used: Speaker Guide\n1. Check speaker — Resolved',
      resolutionNextSteps: 'Resolved on approved step: Check speaker.',
      outcome: 'Resolved',
    }}
  />)

  expect(screen.getByLabelText('Caller name')).toHaveValue('Existing Caller')
  expect(screen.getByLabelText(/Caller ref/i)).toHaveValue('CASE-77')
  expect(screen.getByLabelText(/Exact issue/i)).toHaveValue('Caller wording already captured.')
  expect(screen.getByLabelText('Device / platform')).toHaveValue('Windows')
  expect(screen.getByLabelText(/Steps attempted \+ result/i).value).toContain('Manual step already documented.')
  expect(screen.getByLabelText(/Steps attempted \+ result/i).value).toContain('Approved guide used: Speaker Guide')
  expect(screen.getByLabelText(/Resolution \/ next steps/i)).toHaveValue('Resolved on approved step: Check speaker.')
  expect(screen.getByRole('button', { name: 'Resolved' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByText(/Guided troubleshooting added to this draft. Review it before saving/i)).toBeInTheDocument()
  expect(onPrefillApplied).toHaveBeenCalledWith('guided-handoff-1')
  expect(api.saveOwnCallNote).not.toHaveBeenCalled()
})


it('clears only the current unsaved documentation state when a New Call reset is confirmed', async () => {
  const api = await import('../../lib/callNotesApi')
  api.saveOwnCallNote.mockClear()
  const user = userEvent.setup()
  const { rerender } = render(<CallDocumentation open resetToken={0} />)

  await user.type(screen.getByLabelText('Caller name'), 'Previous Caller')
  await user.type(screen.getByLabelText(/Caller ref/i), 'PREV-101')
  await user.type(screen.getByLabelText(/Exact issue/i), 'Previous call issue')
  expect(screen.getByLabelText('Caller name')).toHaveValue('Previous Caller')

  rerender(<CallDocumentation open resetToken={1} />)

  expect(screen.getByLabelText('Caller name')).toHaveValue('')
  expect(screen.getByLabelText(/Caller ref/i)).toHaveValue('')
  expect(screen.getByLabelText(/Exact issue/i)).toHaveValue('')
  expect(screen.getByLabelText('Device / platform')).toHaveValue('')
  expect(api.saveOwnCallNote).not.toHaveBeenCalled()
})

it('moves the floating note without changing its form or losing the draft', async () => {
  window.localStorage.removeItem('ozzie.callDocumentation.windowLayout.v1')
  const user = userEvent.setup()
  const { rerender, container } = render(<CallDocumentation open />)
  await user.type(screen.getByLabelText(/Exact issue/i), 'Keep this draft while moving')
  const panel = container.querySelector('.documentation-dock-floating')
  const header = screen.getByLabelText(/Move Call Documentation window with arrow keys/i)
  const oldX = parseFloat(panel.style.getPropertyValue('--call-window-x'))
  const oldY = parseFloat(panel.style.getPropertyValue('--call-window-y'))
  dispatchPointer(header, 'pointerdown', { pointerId: 17, pointerType: 'mouse', button: 0, clientX: 100, clientY: 120 })
  dispatchPointer(header, 'pointermove', { pointerId: 17, clientX: 50, clientY: 150 })
  dispatchPointer(header, 'pointerup', { pointerId: 17 })
  expect(parseFloat(panel.style.getPropertyValue('--call-window-x'))).toBeLessThan(oldX)
  expect(parseFloat(panel.style.getPropertyValue('--call-window-y'))).toBeGreaterThan(oldY)
  expect(screen.getByLabelText(/Exact issue/i)).toHaveValue('Keep this draft while moving')
  const movedX = panel.style.getPropertyValue('--call-window-x')
  rerender(<CallDocumentation open minimized />)
  expect(screen.getByLabelText('Call Documentation minimized')).toBeInTheDocument()
  rerender(<CallDocumentation open />)
  expect(container.querySelector('.documentation-dock-floating').style.getPropertyValue('--call-window-x')).toBe(movedX)
  expect(screen.getByLabelText(/Exact issue/i)).toHaveValue('Keep this draft while moving')
  window.localStorage.removeItem('ozzie.callDocumentation.windowLayout.v1')
})

it('supports bounded resize and accessible keyboard repositioning', () => {
  window.localStorage.removeItem('ozzie.callDocumentation.windowLayout.v1')
  const { container } = render(<CallDocumentation open />)
  const panel = container.querySelector('.documentation-dock-floating')
  const resize = screen.getByRole('button', { name: 'Resize Call Documentation' })
  const originalWidth = parseFloat(panel.style.getPropertyValue('--call-window-width'))
  fireEvent.keyDown(resize, { key: 'ArrowLeft' })
  expect(parseFloat(panel.style.getPropertyValue('--call-window-width'))).toBeLessThan(originalWidth)
  const header = screen.getByLabelText(/Move Call Documentation window with arrow keys/i)
  const originalY = parseFloat(panel.style.getPropertyValue('--call-window-y'))
  fireEvent.keyDown(header, { key: 'ArrowDown' })
  expect(parseFloat(panel.style.getPropertyValue('--call-window-y'))).toBeGreaterThan(originalY)
  dispatchPointer(resize, 'pointerdown', { pointerId: 22, pointerType: 'mouse', button: 0, clientX: 200, clientY: 220 })
  dispatchPointer(resize, 'pointermove', { pointerId: 22, clientX: 15000, clientY: 15000 })
  dispatchPointer(resize, 'pointerup', { pointerId: 22 })
  expect(parseFloat(panel.style.getPropertyValue('--call-window-width'))).toBeLessThanOrEqual(window.innerWidth - 24)
  expect(parseFloat(panel.style.getPropertyValue('--call-window-height'))).toBeLessThanOrEqual(window.innerHeight - 24)
  window.localStorage.removeItem('ozzie.callDocumentation.windowLayout.v1')
})

it('restores an unsaved draft across a same-account refresh and isolates a switched account', async () => {
  window.sessionStorage.clear()
  const first = render(<CallDocumentation open recoveryUserId="account-a" />)
  fireEvent.change(screen.getByLabelText(/Caller ref/i), { target: { value: 'RECOVERY-TEST' } })
  fireEvent.change(screen.getByLabelText(/Exact issue/i), { target: { value: 'Draft remains after refresh' } })
  first.unmount()
  const refreshed = render(<CallDocumentation open recoveryUserId="account-a" />)
  expect(screen.getByLabelText(/Caller ref/i)).toHaveValue('RECOVERY-TEST')
  expect(screen.getByLabelText(/Exact issue/i)).toHaveValue('Draft remains after refresh')
  refreshed.unmount()
  const other = render(<CallDocumentation open recoveryUserId="account-b" />)
  expect(screen.getByLabelText(/Caller ref/i)).toHaveValue('')
  expect(screen.getByLabelText(/Exact issue/i)).toHaveValue('')
  other.unmount()
  window.sessionStorage.clear()
})
