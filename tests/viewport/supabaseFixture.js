// Browser-only QA fixture. This Vite alias is never used by the production build.
const params=new URLSearchParams(window.location.search)
const role=params.get('role')||'creator_admin'
const account=role==='lead'?{role:'agent',workspace_role:'lead'}:role==='member'?{role:'agent',workspace_role:'member'}:{role:'creator_admin',workspace_role:'member'}
const profile={id:'qa-account',username:'qa_account',initials:'QA',...account,status:'active',ozzie_intro_seen_at:'2026-12-10T00:00:00Z',must_change_password:false}
function from(table){
 let rows=table==='zoom_profiles'?[profile]:table==='zoom_storage_guardrail'?[{status:'safe',database_bytes:1048576,limit_bytes:524288000,checked_at:new Date().toISOString()}]:[]
 let single=false
 const query={then(resolve,reject){return Promise.resolve({data:single?rows[0]||null:rows,error:null,count:rows.length}).then(resolve,reject)}}
 for(const method of ['select','order','range','limit','gte','lt','or','is','not','neq','in','insert','update','upsert','delete'])query[method]=()=>query
 query.eq=(key,value)=>{rows=rows.filter(row=>row[key]===value);return query}
 for(const method of ['single','maybeSingle'])query[method]=()=>{single=true;return query}
 return query
}
export const supabaseConfigured=true
export const supabase={from,auth:{getSession:async()=>({data:{session:{user:{id:profile.id}}},error:null}),getUser:async()=>({data:{user:{id:profile.id}},error:null}),signOut:async()=>({error:null})},rpc:async name=>({data:name==='zoom_team_snapshot'?{members:[],usage:[],notes:[],feedback:[]}: {},error:null}),functions:{invoke:async()=>({data:[],error:null})}}
