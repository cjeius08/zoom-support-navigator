import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { HostSupportDrawer } from './HostSupportDrawer'
import { HOST_GUIDED_ROUTES } from '../../data/hostGuidedRoutes'
import { HOST_ROADBLOCKS } from '../../data/arbitratorHostSupport'

it('requires Host confirmation before showing troubleshooting', async () => {
  const user = userEvent.setup()
  const route = HOST_GUIDED_ROUTES.find(item => item.id === 'host-waiting-room-guided')
  render(<HostSupportDrawer route={route} onClose={() => {}} />)

  expect(screen.getByText(/Confirm before proceeding/i)).toBeInTheDocument()
  expect(screen.queryByText(/Approved troubleshooting/i)).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Yes' }))
  expect(screen.getByText(/Is Waiting Room enabled/i)).toBeInTheDocument()
})

it('checks basic hardware connection before referring an unrecognized device', async () => {
  const user = userEvent.setup()
  const route = HOST_GUIDED_ROUTES.find(item => item.id === 'host-audio-guided')
  render(<HostSupportDrawer route={route} onClose={() => {}} />)

  await user.click(screen.getByRole('button', { name: 'Others cannot hear the arbitrator' }))
  await user.click(screen.getByRole('button', { name: 'USB headset/device' }))
  await user.click(screen.getByRole('button', { name: 'No' }))
  expect(screen.getByText(/Does the operating system\/device now recognize/i)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'No / not resolved' }))

  expect(screen.getByText('Tier 1 roadblock')).toBeInTheDocument()
  const roadblockCard = screen.getByText('Tier 1 roadblock').closest('.host-roadblock-card')
  expect(within(roadblockCard).getByRole('heading', { name: /not recognized by the device itself/i })).toBeInTheDocument()
  expect(within(roadblockCard).getByText(/device manufacturer or appropriate hardware support/i)).toBeInTheDocument()
})

it('adds a direct roadblock to the existing Call Documentation handoff without changing the form', async () => {
  const user = userEvent.setup()
  const onAddToDocumentation = vi.fn()
  const roadblock = HOST_ROADBLOCKS.find(item => item.id === 'roadblock-account-permission')
  render(<HostSupportDrawer roadblock={roadblock} onClose={() => {}} onAddToDocumentation={onAddToDocumentation} />)

  const dialog = screen.getByRole('dialog')
  expect(within(dialog).getByText(/Suggested agent wording/i)).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: /Add roadblock to Call Documentation/i }))

  expect(onAddToDocumentation).toHaveBeenCalledTimes(1)
  expect(onAddToDocumentation.mock.calls[0][0].exactIssue).toMatch(/Zoom account, sign-in, license/i)
  expect(onAddToDocumentation.mock.calls[0][0].resolutionNextSteps).toMatch(/Suggested wording/i)
  expect(onAddToDocumentation.mock.calls[0][0].stepsResult).toBe('No troubleshooting actions recorded in this guide.')
})


it('lets the agent go back after a confirmation misclick', async () => {
  const user = userEvent.setup()
  const route = HOST_GUIDED_ROUTES.find(item => item.id === 'host-waiting-room-guided')
  render(<HostSupportDrawer route={route} onClose={() => {}} />)

  expect(screen.getByText(/Is the arbitrator signed in with assigned credentials/i)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Yes' }))
  expect(screen.getByText(/Is Waiting Room enabled/i)).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: /Back to previous troubleshooting step/i }))
  expect(screen.getByText(/Is the arbitrator signed in with assigned credentials/i)).toBeInTheDocument()
  expect(screen.queryByText(/Is Waiting Room enabled/i)).not.toBeInTheDocument()
})

it('returns from an immediate roadblock to the exact previous confirmation', async () => {
  const user = userEvent.setup()
  const route = HOST_GUIDED_ROUTES.find(item => item.id === 'host-audio-guided')
  render(<HostSupportDrawer route={route} onClose={() => {}} />)

  await user.click(screen.getByRole('button', { name: 'Others cannot hear the arbitrator' }))
  await user.click(screen.getByRole('button', { name: 'USB headset/device' }))
  await user.click(screen.getByRole('button', { name: 'No' }))
  expect(screen.getByText(/Does the operating system\/device now recognize/i)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'No / not resolved' }))

  expect(screen.getByText('Tier 1 roadblock')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Back to previous troubleshooting step/i }))

  expect(screen.getByText(/Does the operating system\/device now recognize/i)).toBeInTheDocument()
  expect(screen.queryByText('Tier 1 roadblock')).not.toBeInTheDocument()
})

it('keeps Back navigation when troubleshooting redirects into another Host guide', async () => {
  const user = userEvent.setup()
  const route = HOST_GUIDED_ROUTES.find(item => item.id === 'host-controls-guided')
  render(<HostSupportDrawer route={route} onClose={() => {}} />)

  await user.click(screen.getByRole('button', { name: 'Yes' }))
  expect(screen.getByText(/already inside the correct hearing/i)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'No' }))

  expect(screen.getByRole('heading', { name: /Start or join the hearing as host/i })).toBeInTheDocument()
  expect(screen.getByText(/signed in to Zoom using the assigned credentials/i)).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: /Back to previous troubleshooting step/i }))
  expect(screen.getByRole('heading', { name: /Host controls are missing/i })).toBeInTheDocument()
  expect(screen.getByText(/already inside the correct hearing/i)).toBeInTheDocument()
})


it('shows the Host Common Issue suggested script with its official Zoom source', () => {
  const route = HOST_GUIDED_ROUTES.find(item => item.id === 'host-controls-guided')
  render(<HostSupportDrawer route={route} onClose={() => {}} />)

  const dialog = screen.getByRole('dialog', { name: /Host controls are missing/i })
  const scriptCard = within(dialog).getByLabelText('Suggested agent script')
  expect(within(scriptCard).getByText(/meeting host/i)).toBeInTheDocument()
  expect(within(scriptCard).getByRole('link', { name: /Verify in Zoom Support/i }))
    .toHaveAttribute('href', expect.stringContaining('KB0065164'))
  expect(within(scriptCard).getByRole('button', { name: 'Copy Script' })).toBeInTheDocument()
})

it('does not diagnose account permissions when a requested host control remains missing', async () => {
  const user = userEvent.setup()
  const route = HOST_GUIDED_ROUTES.find(item => item.id === 'host-controls-guided')
  render(<HostSupportDrawer route={route} onClose={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'No', exact: true }))
  await user.click(screen.getByRole('button', { name: 'No / not resolved' }))
  expect(screen.getByText('No referral condition has been confirmed.')).toBeInTheDocument()
  expect(screen.queryByText('Tier 1 roadblock')).not.toBeInTheDocument()
})

it('does not record an unperformed Host step or auto-select a referral when verification is unavailable', async () => {
  const user = userEvent.setup()
  const onAddToDocumentation = vi.fn()
  const route = HOST_GUIDED_ROUTES.find(item => item.id === 'host-audio-guided')
  render(<HostSupportDrawer route={route} initialDevice="Windows" onClose={() => {}} onAddToDocumentation={onAddToDocumentation} />)
  await user.click(screen.getByRole('button', { name: 'Others cannot hear the arbitrator' }))
  await user.click(screen.getByRole('button', { name: 'Built-in microphone/speaker' }))
  await user.click(screen.getByRole('button', { name: 'Yes', exact: true }))
  await user.click(screen.getByRole('button', { name: 'Cannot perform / verify this step' }))
  expect(screen.getByText('No referral condition has been confirmed.')).toBeInTheDocument()
  const relevant = screen.getByLabelText('Relevant documented conditions')
  expect(within(relevant).getByText(/not recognized by the device itself/i)).toBeInTheDocument()
  expect(within(relevant).queryByText(/Proceeding continuation/i)).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Document unresolved issue' }))
  const note = onAddToDocumentation.mock.calls[0][0]
  expect(note.stepsResult).not.toContain('Troubleshooting performed:')
  expect(note.outcome).toBe('')
  expect(note.resolutionNextSteps).toMatch(/no referral condition has been confirmed/i)
})
