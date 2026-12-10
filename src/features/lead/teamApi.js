import { supabase } from '../../lib/supabaseClient'
import { currentFeedbackUser } from '../../lib/privateFeedbackApi'

export function canOverseeTeam(profile) {
  return profile?.role === 'creator_admin' || (profile?.role === 'agent' && profile?.workspace_role === 'lead')
}
export async function loadTeamSnapshot(userId, members, start, end) {
  await currentFeedbackUser(userId)
  const {data,error}=await supabase.rpc('zoom_team_snapshot',{p_members:members,p_start:start,p_end:end})
  if(error)throw error
  return data
}
export async function loadTeamOperations(userId) {
  await currentFeedbackUser(userId)
  const rows=[]
  for(let offset=0;;offset+=500){
    const {data,error}=await supabase.from('zoom_team_operations').select('id,actor_id,actor_name,subject_id,record_id,kind,status,title,body,created_at').order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499)
    if(error)throw error
    rows.push(...(data||[]))
    if(!data||data.length<500)return rows
  }
}
export async function appendTeamOperation(userId,action) {
  await currentFeedbackUser(userId)
  const {data,error}=await supabase.from('zoom_team_operations').insert({
    kind:action.kind,subject_id:action.subject_id||null,record_id:action.record_id||null,
    status:action.status||'',title:action.title||'',body:action.body||''
  }).select('id').single()
  if(error)throw error
  if(!data?.id)throw Error('Action was not confirmed.')
  return data
}
export function filterTeamRows(rows,memberIds,key='user_id') {
  return rows.filter(row=>!memberIds.length||memberIds.includes(row[key]))
}
export function latestAction(rows,kind,id){
  return rows.filter(row=>row.kind===kind&&row.record_id===id).sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id))[0]
}
