import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { AppShell } from './AppShell'
import { Navigator } from '../navigator/Navigator'

it('provides direct workspace header and sidebar shortcuts without changing routes', () => {
  const onNavigate = vi.fn(), onDashboardSearch = vi.fn(), onOpenMySavedNotes = vi.fn()
  render(<AppShell profile={{username:'agent',initials:'AG',role:'agent'}} onNavigate={onNavigate} onDashboardSearch={onDashboardSearch} onOpenMySavedNotes={onOpenMySavedNotes}/>)
  const top = screen.getByRole('navigation', {name:'Workspace navigation'})
  const side = screen.getByRole('navigation', {name:'Primary navigation'})
  expect(within(top).getByRole('button', {name:'Support Workspace'})).toHaveAttribute('aria-current','page')
  fireEvent.click(within(top).getByRole('button', {name:'Knowledge & Guides'}))
  expect(onNavigate).toHaveBeenLastCalledWith('process_documents')
  fireEvent.click(within(top).getByRole('button', {name:'Training'}))
  expect(onNavigate).toHaveBeenLastCalledWith('training')
  fireEvent.click(within(top).getByRole('button', {name:'Updates'}))
  expect(onNavigate).toHaveBeenLastCalledWith('updates')
  fireEvent.click(within(side).getByRole('button', {name:'Dashboard'}))
  expect(onNavigate).toHaveBeenLastCalledWith('navigator')
  fireEvent.click(within(side).getByRole('button', {name:'Open Flex Hub workspace'}))
  expect(onNavigate).toHaveBeenLastCalledWith('flex_hub')
  fireEvent.click(within(side).getByRole('button', {name:'Search from sidebar'}))
  expect(onDashboardSearch).toHaveBeenCalledOnce()
  fireEvent.click(within(side).getByRole('button', {name:'Open personal saved notes'}))
  expect(onOpenMySavedNotes).toHaveBeenCalledWith('')
  expect(within(side).queryByText('Admin', {exact:true})).not.toBeInTheDocument()
  fireEvent.click(within(side).getByRole('button', {name:'Settings'}))
  expect(screen.getByRole('heading', {name:'Appearance'})).toBeInTheDocument()
})

it('prioritizes the update banner and live support workspace above optional dashboard panels', () => {
  render(<Navigator />)
  const banner = screen.getByRole('region', {name:'What’s New'})
  const workspace = screen.getByRole('region', {name:'Live support workspace'})
  const library = screen.getByRole('region', {name:'Navigator library'})
  const welcome = screen.getByRole('heading', {name:'Welcome back!'})
  expect(banner.compareDocumentPosition(workspace) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(workspace.compareDocumentPosition(library) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(library.compareDocumentPosition(welcome) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})
