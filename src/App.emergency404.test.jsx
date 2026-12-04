import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from './App'
import * as authApi from './lib/authApi'

vi.mock('./lib/authApi', async importOriginal => ({
  ...await importOriginal(),
  getCurrentProfile: vi.fn(async () => null),
  signOut: vi.fn(async () => undefined),
}))

beforeEach(() => {
  vi.stubEnv('VITE_OZZIE_EMERGENCY_404', 'true')
  vi.mocked(authApi.getCurrentProfile).mockResolvedValue(null)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

it('hides the entire workspace by default, with a login only on explicit admin entry', async () => {
  render(<App />)
  expect(await screen.findByRole('heading', {name:'Page Not Found'})).toBeInTheDocument()
  expect(screen.queryByRole('button', {name:'Sign In'})).not.toBeInTheDocument()
  expect(screen.queryByRole('button', {name:'Activate Account'})).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {name:'Admin access'}))
  expect(await screen.findByRole('heading', {name:'Welcome Back!'})).toBeInTheDocument()
  expect(screen.getByLabelText('Username')).toBeInTheDocument()
  expect(screen.getByLabelText('Password')).toBeInTheDocument()
  expect(screen.queryByRole('button', {name:'Activate Account'})).not.toBeInTheDocument()
})

it('blocks a restored regular member session and offers switching to admin login', async () => {
  vi.mocked(authApi.getCurrentProfile).mockResolvedValue({
    id:'user-member-1',username:'regular',role:'member',status:'active',ozzie_intro_seen_at:'2026-11-01T00:00:00Z',
  })
  render(<App />)
  expect(await screen.findByRole('heading', {name:'Page Not Found'})).toBeInTheDocument()
  expect(screen.queryByRole('navigation', {name:'Workspace navigation'})).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {name:'Switch account'}))
  await waitFor(() => expect(authApi.signOut).toHaveBeenCalledOnce())
  expect(await screen.findByRole('heading', {name:'Welcome Back!'})).toBeInTheDocument()
})

it('allows an existing verified creator_admin session into the full workspace', async () => {
  vi.mocked(authApi.getCurrentProfile).mockResolvedValue({
    id:'user-admin-1',username:'admin',role:'creator_admin',status:'active',ozzie_intro_seen_at:'2026-11-01T00:00:00Z',
  })
  render(<App />)
  await waitFor(() => expect(screen.queryByRole('heading', {name:'Page Not Found'})).not.toBeInTheDocument())
  expect(await screen.findByRole('heading', {name:'Welcome back!'})).toBeInTheDocument()
})
