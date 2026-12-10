import { render,screen,waitFor,within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach,expect,it,vi } from 'vitest'
import { LeadWorkspace } from './LeadWorkspace'
import { AppShell } from '../shell/AppShell'
import { canOverseeTeam,loadTeamSnapshot,loadTeamOperations,appendTeamOperation } from './teamApi'
import { commandResults,findCommandPage } from '../command/commandSearch'

vi.mock('./teamApi',async importOriginal=>({...await importOriginal(),loadTeamSnapshot:vi.fn(),loadTeamOperations:vi.fn(),appendTeamOperation:vi.fn()}))
const lead={id:'lead-one',username:'lead_one',initials:'LO',role:'agent',workspace_role:'lead'}
const member={id:'member-one',username:'member_one',initials:'MO',role:'agent',workspace_role:'member'}
const other={id:'member-two',username:'member_two',initials:'MT',role:'agent',workspace_role:'member'}
const members=[lead,member,other].map(p=>({...p,status:'active'}))
const now=new Date().toISOString()
let ops
beforeEach(()=>{
 ops=[]
 loadTeamSnapshot.mockImplementation(async(_id,ids)=>({members,usage:members.filter(m=>!ids.length||ids.includes(m.id)).map(m=>({user_id:m.id,event_type:'process_open',count:2})),notes:[],feedback:[]}))
 loadTeamOperations.mockImplementation(async()=>[...ops])
 appendTeamOperation.mockImplementation(async(id,action)=>{const row={...action,id:'action-'+(ops.length+1),actor_id:id,actor_name:'lead_one',created_at:now};ops.unshift(row);return {id:row.id}})
})
it('gates Lead Workspace and search to admin and leads while retaining Team Updates for members',()=>{
 expect(canOverseeTeam(lead)).toBe(true)
 expect(canOverseeTeam(member)).toBe(false)
 expect(findCommandPage('lead_workspace',false,false)).toBeNull()
 expect(findCommandPage('lead_workspace',false,true)?.id).toBe('lead_workspace')
 expect(commandResults('Lead Workspace',{isLead:false}).some(r=>r.id==='lead_workspace')).toBe(false)
 expect(commandResults('Lead Workspace',{isLead:true}).some(r=>r.id==='lead_workspace')).toBe(true)
 const {rerender}=render(<AppShell profile={member}/>)
 expect(screen.queryByRole('button',{name:'Open Lead Workspace'})).not.toBeInTheDocument()
 expect(screen.getByRole('button',{name:'Open Team Updates'})).toBeInTheDocument()
 rerender(<AppShell profile={lead}/>)
 expect(screen.getByRole('button',{name:'Open Lead Workspace'})).toBeInTheDocument()
 expect(screen.queryByRole('button',{name:'Agent Experience Lab'})).not.toBeInTheDocument()
 expect(screen.queryByRole('button',{name:'Team Management'})).not.toBeInTheDocument()
})
it('filters real member identifiers, preserves selection across tabs, and distinguishes no selection from all members',async()=>{
 const user=userEvent.setup()
 render(<LeadWorkspace profile={lead}/>)
 await screen.findByRole('heading',{name:'Team activity'})
 await user.click(screen.getByText(/Filter agents \/ members/))
 await user.click(screen.getByRole('button',{name:'Clear selection'}))
 await waitFor(()=>expect(loadTeamSnapshot).toHaveBeenLastCalledWith(lead.id,['00000000-0000-0000-0000-000000000000'],expect.any(String),expect.any(String)))
 await user.click(screen.getByRole('checkbox',{name:'member_one · member'}))
 await waitFor(()=>expect(loadTeamSnapshot).toHaveBeenLastCalledWith(lead.id,[member.id],expect.any(String),expect.any(String)))
 await user.click(screen.getByRole('button',{name:'Usage analytics'}))
 const table=await screen.findByRole('table')
 expect(within(table).getByText('member_one')).toBeInTheDocument()
 expect(within(table).queryByText('member_two')).not.toBeInTheDocument()
})
it('creates an announcement draft and publishes it without editing original records',async()=>{
 const user=userEvent.setup()
 render(<LeadWorkspace profile={lead}/>)
 await screen.findByRole('heading',{name:'Team activity'})
 await user.click(screen.getByRole('button',{name:'Announcements'}))
 await user.type(screen.getByLabelText('Subject'),'Team reminder')
 await user.type(screen.getByLabelText('Message'),'Read the updated guide.')
 await user.click(screen.getByRole('button',{name:'Save announcement draft'}))
 await user.click(await screen.findByRole('button',{name:'Publish announcement'}))
 await waitFor(()=>expect(appendTeamOperation).toHaveBeenLastCalledWith(lead.id,expect.objectContaining({kind:'announcement_published',record_id:'action-1',status:'published',title:'Team reminder'})))
})
it('lets members acknowledge their own coaching but not enter oversight',async()=>{
 const user=userEvent.setup()
 ops=[{id:'coach-one',actor_id:lead.id,actor_name:'lead_one',subject_id:member.id,kind:'coaching',status:'',title:'Review guide',body:'Please review the guide.',created_at:now}]
 render(<LeadWorkspace profile={member} memberView/>)
 expect(screen.queryByRole('button',{name:'Usage analytics'})).not.toBeInTheDocument()
 await user.click(screen.getByRole('button',{name:'My coaching'}))
 await user.click(await screen.findByRole('button',{name:'Acknowledge coaching'}))
 await waitFor(()=>expect(appendTeamOperation).toHaveBeenCalledWith(member.id,expect.objectContaining({kind:'coaching_ack',record_id:'coach-one',status:'acknowledged'})))
 expect(await screen.findByRole('button',{name:'Acknowledged'})).toBeDisabled()
})

it('lists only active regular members as coaching recipients and announcement targets',async()=>{
 const user=userEvent.setup()
 const anotherLead={...lead,id:'lead-two',username:'lead_two',status:'active'}
 const inactive={...other,id:'inactive',username:'inactive_member',status:'inactive'}
 loadTeamSnapshot.mockResolvedValue({members:[...members,anotherLead,inactive],usage:[],notes:[],feedback:[]})
 render(<LeadWorkspace profile={lead}/>)
 await screen.findByRole('heading',{name:'Team activity'})
 await user.click(screen.getByRole('button',{name:'Coaching',exact:true}))
 const recipient=screen.getByLabelText('Recipient')
 expect(within(recipient).getByRole('option',{name:'member_one'})).toBeInTheDocument()
 expect(within(recipient).getByRole('option',{name:'member_two'})).toBeInTheDocument()
 for(const name of ['lead_one','lead_two','inactive_member']) expect(within(recipient).queryByRole('option',{name})).not.toBeInTheDocument()
 await user.click(screen.getByText(/Filter agents \/ members/))
 expect(screen.queryByRole('checkbox',{name:'lead_one · lead'})).not.toBeInTheDocument()
 expect(screen.getByRole('checkbox',{name:'member_one · member'})).toBeInTheDocument()
 await user.selectOptions(recipient,member.id)
 await user.type(screen.getByLabelText('Subject'),'Guide review')
 await user.type(screen.getByLabelText('Message'),'Please review the guide.')
 await user.click(screen.getByRole('button',{name:'Send coaching'}))
 await waitFor(()=>expect(appendTeamOperation).toHaveBeenCalledWith(lead.id,expect.objectContaining({kind:'coaching',subject_id:member.id})))
 await user.click(screen.getByRole('button',{name:'Announcements',exact:true}))
 expect(within(screen.getByLabelText('Recipient')).queryByRole('option',{name:'lead_two'})).not.toBeInTheDocument()
})

it('submits process suggestions with supporting files and reference links',async()=>{
 const user=userEvent.setup()
 render(<LeadWorkspace profile={lead}/>)
 await screen.findByRole('heading',{name:'Team activity'})
 await user.click(screen.getByRole('button',{name:'Process suggestions'}))
 await user.type(screen.getByLabelText('Subject'),'Updated PDF procedure')
 await user.type(screen.getByLabelText('Message'),'Please review the attached guide.')
 const file=new File(['example PDF'],'guide.pdf',{type:'application/pdf'})
 await user.upload(screen.getByLabelText('Attach supporting files'),file)
 expect(screen.getByText(/guide.pdf ·/)).toBeInTheDocument()
 await user.type(screen.getByLabelText('Reference links (optional)'),'https://example.com/guide')
 await user.click(screen.getByRole('button',{name:'Submit suggestion'}))
 await waitFor(()=>expect(appendTeamOperation).toHaveBeenCalledWith(lead.id,expect.objectContaining({kind:'suggestion',subject_id:lead.id,files:[file],referenceText:'https://example.com/guide'})))
})
it('does not display another lead’s actions even if returned to the client',async()=>{
 const user=userEvent.setup()
 ops=[{id:'private-a',actor_id:lead.id,actor_name:'lead_one',kind:'announcement_published',status:'published',title:'My announcement',body:'Mine',created_at:now},{id:'private-b',actor_id:'lead-two',actor_name:'lead_two',kind:'announcement_published',status:'published',title:'Other lead announcement',body:'Not mine',created_at:now},{id:'private-s',actor_id:'lead-two',actor_name:'lead_two',kind:'suggestion',status:'submitted',title:'Other lead suggestion',body:'Not mine',created_at:now}]
 render(<LeadWorkspace profile={lead}/>)
 await screen.findByRole('heading',{name:'Team activity'})
 await user.click(screen.getByRole('button',{name:'Announcements'}))
 expect(await screen.findByText('My announcement')).toBeInTheDocument()
 expect(screen.queryByText('Other lead announcement')).not.toBeInTheDocument()
 await user.click(screen.getByRole('button',{name:'Process suggestions'}))
 expect(screen.queryByText('Other lead suggestion')).not.toBeInTheDocument()
})
