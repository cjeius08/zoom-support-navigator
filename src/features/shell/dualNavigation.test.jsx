import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cwd } from 'node:process'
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

it('keeps all expandable sidebar groups in normal document flow with compact labels', () => {
  const { container } = render(<AppShell profile={{username:'admin',initials:'AD',role:'creator_admin'}} />)
  const side = screen.getByRole('navigation', {name:'Primary navigation'})
  const groups = [...side.querySelectorAll('details.topnav-dropdown')]
  expect(groups).toHaveLength(4)
  for (const group of groups) {
    expect(group.parentElement).toBe(side)
    expect(group.querySelector(':scope > .topnav-menu')).toBeInTheDocument()
    expect(group.nextElementSibling).not.toBeNull()
  }
  expect(side.querySelector('.ozzie-side-settings')).toBeInTheDocument()
  expect(container.querySelector('.ozzie-workspace-top')).toBeInTheDocument()
  const css = readFileSync(join(cwd(), 'src/features/shell/dualNavigation.css'), 'utf8')
  expect(css).toMatch(/> details\.topnav-dropdown\s*\{[^}]*height:\s*auto\s*!important[^}]*flex:\s*0 0 auto\s*!important/)
  expect(css).toMatch(/details\.topnav-dropdown\[open\] > \.topnav-menu\s*\{[^}]*grid-auto-rows:\s*max-content\s*!important/)
  expect(css).toMatch(/\.topnav-menu > button small\s*\{\s*display:\s*none\s*!important/)
  expect(css).toMatch(/\.topnav-menu > button\s*\{[^}]*grid-template-columns:\s*1rem minmax\(0, 1fr\)\s*!important/)
})

it('groups all minimized tools in a shared top stack without moving the feedback shortcut', () => {
  const css = readFileSync(join(cwd(), 'src/features/shell/dualNavigation.css'), 'utf8')
  expect(css).toMatch(/> \.documentation-dock\.documentation-dock-minimized\s*\{[^}]*top:\s*calc\(var\(--ozzie-minimized-tool-top\) \+ var\(--tool-stack-offset, 0rem\)\)[^}]*bottom:\s*auto\s*!important/)
  expect(css).not.toMatch(/body:has\([^)]*documentation-dock-mini-chip[^)]*\) \.global-feedback-fab/)
  expect(css).toContain('max-height:540px')
  expect(css).toContain('var(--tool-stack-index, 0)')
  expect(css).toContain('var(--ozzie-minimized-tool-space, 0rem)')
  render(<AppShell profile={{username:'agent',initials:'AG',role:'agent'}} />)
  expect(screen.getByRole('button', {name:'Report an issue'})).toHaveAttribute('title','Report an issue')
})
