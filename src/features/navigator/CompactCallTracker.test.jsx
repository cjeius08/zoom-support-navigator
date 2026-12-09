import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { CompactCallTracker } from './CompactCallTracker'

it('minimizes the floating tracker, preserves stage and script, then restores',async()=>{
  const user=userEvent.setup()
  function Harness(){
    const [index,setIndex]=useState(0)
    return <CompactCallTracker index={index} onChange={setIndex}/>
  }
  render(<Harness/>)
  await user.click(screen.getByRole('button',{name:'Next Call Stage'}))
  expect(screen.getByText('Stage 2 / 11')).toBeVisible()
  await user.click(screen.getByRole('button',{name:'View script'}))
  expect(screen.getByRole('region',{name:'Compact Approved Call Flow Tracker'})).toHaveClass('compact-call-tracker--reading')
  await user.click(screen.getByRole('button',{name:'Minimize Live Call Flow'}))
  expect(screen.getByText('Stage 2 / 11')).toBeVisible()
  expect(screen.queryByRole('button',{name:'Next Call Stage'})).not.toBeInTheDocument()
  expect(screen.getByRole('region',{name:'Compact Approved Call Flow Tracker'})).toHaveClass('compact-call-tracker--minimized')
  await user.click(screen.getByRole('button',{name:'Restore Live Call Flow'}))
  expect(screen.getByRole('button',{name:'Hide script'})).toBeVisible()
  expect(screen.getByText('Stage 2 / 11')).toBeVisible()
})

it('keeps the minimized state when moving between home and a guide drawer',async()=>{
  const user=userEvent.setup()
  function Harness(){
    const [minimized,setMinimized]=useState(false)
    const [drawer,setDrawer]=useState(false)
    return <><button onClick={()=>setDrawer(value=>!value)}>Switch placement</button><CompactCallTracker key={drawer?'drawer':'home'} placement={drawer?'drawer':'home'} index={3} minimized={minimized} onMinimizedChange={setMinimized}/></>
  }
  render(<Harness/>)
  await user.click(screen.getByRole('button',{name:'Minimize Live Call Flow'}))
  await user.click(screen.getByRole('button',{name:'Switch placement'}))
  expect(screen.getByRole('button',{name:'Restore Live Call Flow'})).toBeVisible()
  expect(screen.getByText('Stage 4 / 11')).toBeVisible()
  await user.click(screen.getByRole('button',{name:'Restore Live Call Flow'}))
  expect(screen.getByRole('button',{name:'Next Call Stage in guide'})).toBeVisible()
})
