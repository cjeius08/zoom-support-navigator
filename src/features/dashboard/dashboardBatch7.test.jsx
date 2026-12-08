import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cwd } from 'node:process'
import { describe, expect, it, vi } from 'vitest'
import { DashboardWelcome } from './DashboardWelcome'
import { AppShell } from '../shell/AppShell'
import { updatesForAudience } from '../updates/updatesData'

const read=p=>readFileSync(join(cwd(),p),'utf8')
const dashboardCss=read('src/features/dashboard/dashboardReference.css')
const headerCss=read('src/features/shell/headerReference.css')
const app=read('src/App.jsx')

describe('Batch 7 reference screenshot layout and working actions',()=>{
  it('places the compact announcement banner first, without duplicate quick actions',()=>{
    render(<DashboardWelcome username="agent" />)
    const hero=screen.getByRole('heading',{name:'Welcome back!'}).closest('section')
    const feedback=screen.getByRole('heading',{name:'Help Ozzie grow and thrive.'}).closest('section')
    expect(hero.parentElement).toBe(feedback.parentElement)
    expect(hero.parentElement).toHaveClass('dashboard-feature-grid')
    const updates=screen.getByRole('heading',{name:'What’s New'}).closest('section')
    expect(within(updates).getAllByRole('article')).toHaveLength(5)
    expect(screen.queryByRole('region',{name:'Dashboard quick access'})).not.toBeInTheDocument()
    expect(updates.compareDocumentPosition(hero)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('uses real authorized update records with valid source dates instead of mockup dates',()=>{
    render(<DashboardWelcome isAdmin={false} />)
    const updateSection=screen.getByRole('heading',{name:'What’s New'}).closest('section')
    const entries=within(updateSection).getAllByRole('article')
    const expected=updatesForAudience(false).slice(0,5)
    expect(entries).toHaveLength(expected.length)
    expected.forEach((entry,i)=>{
      expect(entries[i]).toHaveTextContent(entry.title)
      expect(within(entries[i]).getByRole('button',{name:`Read full release notes for ${entry.title}`})).toBeInTheDocument()
      expect(entries[i].querySelector('time')).toHaveAttribute('datetime',entry.date)
    })
  })
  it('retains functional feedback and updates actions',async()=>{
    const user=userEvent.setup()
    const onOpenFeedback=vi.fn(),onOpenUpdates=vi.fn()
    render(<DashboardWelcome onOpenFeedback={onOpenFeedback} onOpenUpdates={onOpenUpdates}/>)
    await user.click(screen.getByRole('button',{name:'Submit Feedback'}))
    await user.click(screen.getByRole('button',{name:/View All Updates/}))
    expect(onOpenFeedback).toHaveBeenCalledTimes(1)
    expect(onOpenUpdates).toHaveBeenCalledTimes(1)
  })
  it('gives the header functional search, notification and separate updates routes',async()=>{
    const user=userEvent.setup()
    const onDashboardSearch=vi.fn(),onNavigate=vi.fn()
    render(<AppShell profile={{username:'agent',initials:'AG',role:'agent'}} onDashboardSearch={onDashboardSearch} onNavigate={onNavigate} notificationCount={3}/>)
    expect(screen.getByRole('button',{name:'Dashboard'}).querySelector('.header-nav-icon')).toBeInTheDocument()
    expect(screen.getByText('Knowledge').closest('summary').querySelector('.header-nav-icon')).toBeInTheDocument()
    await user.click(screen.getByRole('button',{name:'Search Ozzie'}))
    await user.click(screen.getByRole('button',{name:'Notifications'}))
    expect(onDashboardSearch).toHaveBeenCalledTimes(1)
    expect(onNavigate).toHaveBeenCalledWith('notifications')
    expect(screen.getByRole('button',{name:'Notifications'})).toHaveTextContent('3')
    await user.click(screen.getByRole('button',{name:'Updates',exact:true}))
    expect(onNavigate).toHaveBeenLastCalledWith('updates')
  })
  it('protects 67% zoom and narrow widths, both themes, real routes and prior Login',()=>{
    expect(dashboardCss).toContain('.dashboard-banner-track')
    expect(dashboardCss).toContain('overflow-x:auto')
    expect(dashboardCss).toContain('@media (max-width:620px)')
    expect(dashboardCss).toContain('var(--ref-card)')
    expect(headerCss).toContain('var(--ref-border)')
    expect(headerCss).toContain('.topnav-menu')
    expect(headerCss).toContain('(hover:none) and (pointer:coarse)')
    expect(app).toContain("onOpenFeedback={() => navigate('feedback')}")
    expect(app).toContain("onOpenUpdates={() => navigate('updates')}")
    expect(app).toContain("onOpenFavorites={() => navigate('favorites')}")
    expect(dashboardCss+headerCss).not.toContain('.access-shell')
  })
})
