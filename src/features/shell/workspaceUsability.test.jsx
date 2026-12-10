import { readFileSync } from 'node:fs'
import { cwd } from 'node:process'
import { join } from 'node:path'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { AppShell } from './AppShell'

it('lets a keyboard user bypass the permanent navigation and focus the current workspace',async()=>{
  const user=userEvent.setup()
  render(<AppShell profile={{id:'keyboard-test',username:'agent_test',initials:'AT',role:'agent'}} currentView="navigator"><h1>Support content</h1></AppShell>)
  const skip=screen.getByRole('link',{name:'Skip to workspace content'})
  await user.tab()
  expect(skip).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('main')).toHaveFocus()
  expect(screen.getByRole('main')).toHaveAttribute('id','workspace-content')
})
it('loads the final usability layer after the legacy brand and shell styles',()=>{
  const main=readFileSync(join(cwd(),'src/main.jsx'),'utf8')
  const css=readFileSync(join(cwd(),'src/features/theme/workspaceUsability.css'),'utf8')
  expect(main.indexOf("import './features/theme/workspaceUsability.css'")).toBeGreaterThan(main.indexOf("import './features/shell/headerNavRevamp.css'"))
  expect(css).toContain('prefers-reduced-motion:reduce')
  expect(css).toContain('scroll-margin-block-end:5rem')
  expect(css).toContain('minmax(min(100%,10rem),1fr)')
  expect(css).toContain('.mf-show-detail .mf-list')
  expect(css).toContain('.showing-detail .fb-inbox-list')
  expect(css).toContain('min-height:44px')
  const reports=readFileSync(join(cwd(),'src/features/admin/AdminViews.jsx'),'utf8')
  expect(reports).not.toContain('<div className="usage-table-wrap">')
  expect(reports).toContain('tabIndex={0} role="region" aria-label="Scrollable report table"')
})
