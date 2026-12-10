import { supabase } from '../../lib/supabaseClient'
import { validateAttachments } from '../feedback/attachmentRules'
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
    const {data,error}=await supabase.from('zoom_team_operations').select('id,actor_id,actor_name,subject_id,record_id,kind,status,title,body,created_at,attachments,reference_links').order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499)
    if(error)throw error
    rows.push(...(data||[]))
    if(!data||data.length<500)return rows
  }
}
const EVIDENCE_BUCKET='zoom-suggestion-evidence'
export function parseSuggestionLinks(value) {
  const links=String(value||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  if(links.length>10)throw Error('Add up to 10 reference links.')
  for(const link of links){
    let url
    try{url=new URL(link)}catch{throw Error('Enter a valid HTTPS link on each line.')}
    if(url.protocol!=='https:'||!url.hostname||url.username||url.password||/\s/.test(link)||link.length>2048)throw Error('Use HTTPS reference links without embedded credentials.')
  }
  return [...new Set(links)]
}
export async function downloadSuggestionFile(userId,file) {
  await currentFeedbackUser(userId)
  const {data,error}=await supabase.storage.from(EVIDENCE_BUCKET).download(file.path)
  if(error)throw error
  const url=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}))
  const a=document.createElement('a')
  a.href=url;a.download=String(file.name||'attachment').replace(/[\\/]/g,'_')
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export async function appendTeamOperation(userId,action) {
  await currentFeedbackUser(userId)
  const files=action.files||[]
  const links=parseSuggestionLinks(action.referenceText)
  if(action.kind!=='suggestion'&&(files.length||links.length))throw Error('Evidence is only supported for process suggestions.')
  const problem=validateAttachments(files)
  if(problem)throw Error(problem)
  const uploaded=[]
  const bucket=files.length?supabase.storage.from(EVIDENCE_BUCKET):null
  try{
    for(const file of files){
      const path=userId+'/'+crypto.randomUUID()
      const {error}=await bucket.upload(path,file,{upsert:false,contentType:'application/octet-stream'})
      if(error)throw error
      uploaded.push({path,name:file.name.slice(0,255),size:file.size,type:file.type||'application/octet-stream'})
    }
    await currentFeedbackUser(userId)
    const {data,error}=await supabase.from('zoom_team_operations').insert({
      kind:action.kind,subject_id:action.subject_id||null,record_id:action.record_id||null,
      status:action.status||'',title:action.title||'',body:action.body||'',
      attachments:uploaded,reference_links:links
    }).select('id').single()
    if(error)throw error
    if(!data?.id)throw Error('Action was not confirmed.')
    return data
  }catch(error){
    if(uploaded.length){try{await bucket.remove(uploaded.map(file=>file.path))}catch{/* linked evidence cannot be removed */}}
    throw error
  }
}
export function filterTeamRows(rows,memberIds,key='user_id') {
  return rows.filter(row=>!memberIds.length||memberIds.includes(row[key]))
}
export function latestAction(rows,kind,id){
  return rows.filter(row=>row.kind===kind&&row.record_id===id).sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id))[0]
}
