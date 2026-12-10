import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import App from './App'

const fixture = vi.hoisted(() => ({ role: 'creator_admin', id: 'qa-account', workspaceRole: 'member' }))

// Entirely in-memory fixture: this suite never uses production credentials,
// makes network requests, or writes any actual account/feedback/usage records.
vi.mock('./lib/supabaseClient', () => {
  const profile = () => ({ id: fixture.id, username: 'qa_account', initials: 'QA', role: fixture.role, workspace_role: fixture.workspaceRole, status: 'active', ozzie_intro_seen_at: '2026-12-10T00:00:00Z', must_change_password: false })
  function from(table) {
    let rows = table === 'zoom_profiles' ? [profile()] : table === 'zoom_storage_guardrail' ? [{ status:'safe', database_bytes:1048576,limit_bytes:524288000, checked_at:'2026-12-10T00:00:00Z' }] : []
    let single = false
    const query = { then(resolve,reject) { return Promise.resolve({data:single?rows[0]||null:rows,error:null,count:rows.length}).then(resolve,reject) } }
    for(const method of ['select','order','range','limit','gte','lt','or','is','not','neq','in']) query[method]=()=>query
    query.eq=(key,value)=>{ rows=rows.filter(row=>row[key]===value);return query }
    for(const method of ['single','maybeSingle']) query[method]=()=>{single=true;return query}
    for(const method of ['insert','update','upsert','delete']) query[method]=()=>query
    return query
  }
  return {supabaseConfigured:true,supabase:{from,auth:{getSession:async()=>({data:{session:{user:{id:fixture.id}}},error:null}),getUser:async()=>({data:{user:{id:fixture.id}},error:null}),signOut:async()=>({error:null})},rpc:async(name)=>({data:name==='zoom_team_snapshot'?{members:[],usage:[],notes:[],feedback:[]}: {},error:null})}}
})

const common = [
  ['Open Team Updates','team_updates'],
  ['Open personal saved notes','my_saved_notes'],
  ['Open notifications','notifications'],
  ['Open Flex Hub workspace','flex_hub'],
  ['Open learning workspace','training'],
  ['Favorites','favorites'],
  ['Process Documents','process_documents'],
  ['What’s New / Updates','updates'],
  ['Feedback','feedback'],
  ['Dashboard','navigator'],
]
const admin = [
  ['Open Lead Workspace','lead_workspace'],
  ['Weekly Pulse admin pilot','weekly_pulse'],
  ['Agent Experience Lab','agent_pilot'],
  ['Admin Home','admin'],
  ['Team Management','team'],
  ['Avatar Library','avatar_library'],
  ['Saved Notes','saved_notes'],
  ['Usage Analytics','usage'],
  ['Feedback Queue','feedback_queue'],
]

async function visitRoutes(container,routes){
  for(const [label,route] of routes){
    const nav=screen.getByRole('navigation',{name:'Primary navigation'})
    const button=nav.querySelector('button[aria-label="'+label+'"]')
    expect(button, label).toBeTruthy()
    const details=button.closest('details')
    if(details) details.open=true
    fireEvent.click(button)
    await waitFor(()=>expect(container.querySelector('.ozzie-dual-nav')).toHaveAttribute('data-view',route))
    const main=screen.getByRole('main')
    expect(main).toHaveAttribute('id','workspace-content')
    expect(main.textContent.length).toBeGreaterThan(10)
    expect(within(main).queryByText('Page unavailable.')).not.toBeInTheDocument()
  }
}

it('mounts every top-level workspace through real administrator navigation',async()=>{
  fixture.role='creator_admin';fixture.workspaceRole='member'
  localStorage.setItem('ozzie-workspace-theme','day')
  const {container}=render(<App/>)
  await screen.findByRole('navigation',{name:'Primary navigation'})
  expect(document.documentElement.dataset.theme).toBe('day')
  await visitRoutes(container,[...common,...admin])
},30000)

it('mounts member workspaces in Night Mode without revealing administrator navigation',async()=>{
  fixture.role='agent';fixture.workspaceRole='member'
  localStorage.setItem('ozzie-workspace-theme','night')
  const {container}=render(<App/>)
  const nav=await screen.findByRole('navigation',{name:'Primary navigation'})
  expect(document.documentElement.dataset.theme).toBe('night')
  for(const [label] of admin) expect(nav.querySelector('button[aria-label="'+label+'"]')).toBeNull()
  await visitRoutes(container,common)
  localStorage.removeItem('ozzie-workspace-theme')
},30000)
