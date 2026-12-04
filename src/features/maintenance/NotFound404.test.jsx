import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { NotFound404 } from './NotFound404'

it('renders a plain 404 with no links or interactive admin controls', () => {
  render(<NotFound404 />)
  expect(screen.getByRole('heading', {name:'Page Not Found'})).toBeInTheDocument()
  expect(screen.getByText('404')).toBeInTheDocument()
  expect(screen.queryByRole('link')).not.toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})

it('supports switching accounts when explicitly requested by the admin entry', () => {
  const onSwitchAccount = vi.fn()
  render(<NotFound404 onSwitchAccount={onSwitchAccount} />)
  expect(screen.queryByRole('button', {name:'Admin access'})).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {name:'Switch account'}))
  expect(onSwitchAccount).toHaveBeenCalledOnce()
})
