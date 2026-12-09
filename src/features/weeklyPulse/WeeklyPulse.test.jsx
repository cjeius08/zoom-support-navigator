import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { WeeklyPulse } from './WeeklyPulse'
import { PILOT_QUESTIONS, pilotScore, restorePilot, searchPilotGuides } from './pilotQuestions'
import { AppShell } from '../shell/AppShell'
import { findCommandPage, commandResults } from '../command/commandSearch'

beforeEach(()=>sessionStorage.clear())

it('contains exactly five source-backed questions, including two real guide searches',()=>{
  expect(PILOT_QUESTIONS.map(q=>q.kind)).toEqual(['knowledge','knowledge','scenario','explore','explore'])
  expect(searchPilotGuides('recording').some(t=>t.id==='rules')).toBe(true)
  expect(searchPilotGuides('transcript').some(t=>t.id==='transcripts')).toBe(true)
  expect(searchPilotGuides('SharePoint').every(t=>!t.pending)).toBe(true)
  expect(pilotScore(Object.fromEntries(PILOT_QUESTIONS.map(q=>[q.id,q.correct])))).toBe(5)
})

it('plays all five questions, restores progress across remount, and opens a real guide from results',async()=>{
  const user=userEvent.setup(), onOpenGuide=vi.fn(),onExplore=vi.fn()
  const first=render(<WeeklyPulse userId="admin-pilot-test" onExplore={onExplore} onOpenGuide={onOpenGuide}/>)
  await user.click(screen.getByRole('button',{name:/Start pilot challenge/}))
  await user.click(screen.getByRole('button',{name:/exact email address that received/}))
  await user.click(screen.getByRole('button',{name:'Confident'}))
  await user.click(screen.getByRole('button',{name:/Next question/}))
  first.unmount()
  render(<WeeklyPulse userId="admin-pilot-test" onExplore={onExplore} onOpenGuide={onOpenGuide}/>)
  expect(screen.getByText('Question 2 of 5')).toBeVisible()
  expect(restorePilot('other-account').stage).toBe('intro')
  await user.click(screen.getByRole('button',{name:/Use the assigned credentials/}))
  await user.click(screen.getByRole('button',{name:/Next question/}))
  await user.click(screen.getByRole('button',{name:/Update the invitation/}))
  await user.click(screen.getByRole('button',{name:/Next question/}))
  await user.click(screen.getByRole('button',{name:/Explore the full Ozzie workspace/}))
  expect(onExplore).toHaveBeenCalledOnce()
  await user.type(screen.getByRole('searchbox',{name:'Search Ozzie guides'}),'recording')
  await user.click(screen.getByRole('button',{name:/Meeting rules & recording/}))
  await user.click(screen.getByRole('button',{name:/Next question/}))
  await user.type(screen.getByRole('searchbox',{name:'Search Ozzie guides'}),'transcript')
  await user.click(screen.getByRole('button',{name:/Transcripts subfolder/}))
  await user.click(screen.getByRole('button',{name:'Finish challenge'}))
  expect(screen.getByText('100%')).toBeVisible()
  expect(screen.getByText('5/5 correct')).toBeVisible()
  await user.click(screen.getByText(/Question 1 · Process knowledge/))
  await user.click(screen.getAllByRole('button',{name:/Open related guide/})[0])
  expect(onOpenGuide).toHaveBeenCalledWith('onboarding')
  await user.click(screen.getByRole('button',{name:/Practice again/}))
  expect(screen.getByText('Question 1 of 5')).toBeVisible()
})

it('hides the pilot navigation and search result from members and leads',()=>{
  const {rerender}=render(<AppShell profile={{username:'member',role:'agent',workspace_role:'member'}}/>)
  expect(screen.queryByRole('button',{name:'Weekly Pulse admin pilot'})).not.toBeInTheDocument()
  rerender(<AppShell profile={{username:'lead',role:'agent',workspace_role:'lead'}}/>)
  expect(screen.queryByRole('button',{name:'Weekly Pulse admin pilot'})).not.toBeInTheDocument()
  rerender(<AppShell profile={{username:'admin',role:'creator_admin'}}/>)
  expect(screen.getByRole('button',{name:'Weekly Pulse admin pilot'})).toBeInTheDocument()
  expect(findCommandPage('weekly_pulse',false)).toBeNull()
  expect(findCommandPage('weekly_pulse',true)?.id).toBe('weekly_pulse')
  expect(commandResults('weekly pulse',{isAdmin:false}).some(x=>x.id==='weekly_pulse')).toBe(false)
  expect(commandResults('weekly pulse',{isAdmin:false}).some(x=>x.id==='weekly-pulse-admin-pilot-20261209')).toBe(false)
})
