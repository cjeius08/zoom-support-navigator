import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { NotFound404 } from './NotFound404'

it('shows an unbranded 404 without any Ozzie app content or public guide links', () => {
  const onAdminAccess = vi.fn()
  render(<NotFound404 onAdminAccess={onAdminAccess} />)
  expect(screen.getByRole('heading', {name:'Page Not Found'})).toBeInTheDocument()
  expect(screen.getByText('404')).toBeInTheDocument()
  expect(screen.queryByRole('link')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', {name:'Sign In'})).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {name:'Admin access'}))
  expect(onAdminAccess).toHaveBeenCalledOnce()
})

it('lets a nonadmin account safely switch out without exposing the workspace', () => {
  const onSwitchAccount = vi.fn()
  render(<NotFound404 onSwitchAccount={onSwitchAccount} />)
  expect(screen.queryByRole('button', {name:'Admin access'})).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {name:'Switch account'}))
  expect(onSwitchAccount).toHaveBeenCalledOnce()
})
