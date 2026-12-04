import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from './App'
import * as authApi from './lib/authApi'

vi.mock('./lib/authApi', async importOriginal => ({
  ...await importOriginal(),
  getCurrentProfile: vi.fn(async () => null),
  signOut: vi.fn(async () => undefined),
}))

const profile = role => ({
  id: 'user-' + role, username: role, role, status: 'active',
  ozzie_intro_seen_at: '2026-11-01T00:00:00Z',
})

beforeEach(() => {
  vi.stubEnv('VITE_OZZIE_EMERGENCY_404', 'true')
  window.history.replaceState(null, '', '/')
  vi.mocked(authApi.getCurrentProfile).mockResolvedValue(null)
})

afterEach(() => {
  window.history.replaceState(null, '', '/')
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

it('shows a non-interactive 404 at the ordinary URL, with no login or account links', async () => {
  render(<App />)
  expect(await screen.findByRole('heading', {name:'Page Not Found'})).toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(screen.queryByRole('link')).not.toBeInTheDocument()
})

it('shows existing login only at the explicit admin entry URL', async () => {
  window.history.replaceState(null, '', '/?admin=1')
  render(<App />)
  expect(await screen.findByRole('heading', {name:'Welcome Back!'})).toBeInTheDocument()
  expect(screen.getByLabelText('Username')).toBeInTheDocument()
  expect(screen.getByLabelText('Password')).toBeInTheDocument()
  expect(screen.queryByRole('button', {name:'Activate Account'})).not.toBeInTheDocument()
})

it('blocks restored member sessions at the public URL without controls', async () => {
  vi.mocked(authApi.getCurrentProfile).mockResolvedValue(profile('member'))
  render(<App />)
  await waitFor(() => expect(authApi.getCurrentProfile).toHaveBeenCalled())
  expect(screen.getByRole('heading', {name:'Page Not Found'})).toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})

it('denies a nonadmin profile at the admin entry; permits switching accounts there only', async () => {
  window.history.replaceState(null, '', '/?admin=1')
  vi.mocked(authApi.getCurrentProfile).mockResolvedValue(profile('member'))
  render(<App />)
  expect(await screen.findByRole('heading', {name:'Page Not Found'})).toBeInTheDocument()
  expect(screen.queryByRole('navigation', {name:'Workspace navigation'})).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {name:'Switch account'}))
  await waitFor(() => expect(authApi.signOut).toHaveBeenCalledOnce())
  expect(await screen.findByRole('heading', {name:'Welcome Back!'})).toBeInTheDocument()
})

it('allows verified creator_admin into the original workspace at the admin entry', async () => {
  window.history.replaceState(null, '', '/?admin=1')
  vi.mocked(authApi.getCurrentProfile).mockResolvedValue(profile('creator_admin'))
  render(<App />)
  expect(await screen.findByRole('heading', {name:'Welcome back!'})).toBeInTheDocument()
  expect(screen.queryByRole('heading', {name:'Page Not Found'})).not.toBeInTheDocument()
})

it('keeps the ordinary URL unavailable even with an existing admin session', async () => {
  vi.mocked(authApi.getCurrentProfile).mockResolvedValue(profile('creator_admin'))
  render(<App />)
  await waitFor(() => expect(authApi.getCurrentProfile).toHaveBeenCalled())
  expect(screen.getByRole('heading', {name:'Page Not Found'})).toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})
