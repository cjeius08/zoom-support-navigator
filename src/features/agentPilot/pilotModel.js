import { approvedQuickAnswer } from '../navigator/answerFirst'
import { commandResults } from '../command/commandSearch'
import { FLEX_HUB_REFERENCE } from '../../data/flexHubReference'
import { PROCESSES } from '../../data/processes'
import { routeById } from '../navigator/commonIssueRoutes'
import { HOST_SUPPORT_TOPICS } from '../../data/arbitratorHostSupport'

export function evaluateCaller(text, role) {
  const clean = text.trim().slice(0,400)
  if (!clean) return null
  const answer = approvedQuickAnswer(clean, {role})
  const results = commandResults(clean,{role,isAdmin:false}).filter(item=>['host','roadblock','issue','process','faq','hub_reference','source_document'].includes(item.kind)||(item.kind==='page'&&item.id==='flex_hub'&&item.section))
  return {answer,results:results.slice(0,5)}
}
export function pilotSearchEvent(result,role) {
  // No raw caller utterance, note text, user identity or customer metadata.
  return {role, outcome:result.answer?.status==='coverage_gap'?'coverage_gap':result.answer?'verified':result.results.length?'references_only':'no_match', topic:result.answer?.id||'unclassified'}
}
export function tally(items,key) {
  const counts = new Map()
  for(const item of items){const value=String(item[key]||'Unknown');counts.set(value,(counts.get(value)||0)+1)}
  return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))
}
export function guideTitle(item) {
  if(!item)return 'No recent guide'
  const id=item.itemId||''
  return (item.itemType==='process'?PROCESSES.find(p=>p.id===id)?.title:id.startsWith('host:')?HOST_SUPPORT_TOPICS.find(t=>t.id===id.slice(5))?.title:routeById(id)?.title)||'Recently viewed reference'
}
const topic=id=>FLEX_HUB_REFERENCE.topics.find(t=>t.id===id)
export const SCENARIOS=[
  {id:'schedule',title:'A hearing has moved',caller:'I moved my hearing to Friday. Should I create a different Zoom meeting link?',choices:['Create a replacement meeting link.','Keep the assigned PMI and update the participant invitation.','Cancel the assigned PMI.'],correct:1,topic:'scheduling',explanation:topic('scheduling').points[3],follow:'Who is responsible for distributing the updated invitation?',followChoices:['The arbitrator','A random participant','Zoom support'],followCorrect:0,followExplanation:topic('scheduling').points[0]},
  {id:'access',title:'Hub sign-in trouble',caller:'I received a Welcome Email, but I am using a different email to sign in. Is that okay?',choices:['Use any Microsoft account.','Create a new Zoom login.','Use the exact invited email.'],correct:2,topic:'onboarding',explanation:topic('onboarding').points[2],follow:'Access still fails with the invited email. What does the approved guide say to check?',followChoices:['Share the folder publicly.','Check whether the arbitrator contacted the help contact in the welcome pack.','Tell them to change their assigned account credentials.'],followCorrect:1,followExplanation:topic('onboarding').points[3]},
  {id:'recording',title:'Recording boundary',caller:'Can I turn off the hearing recording?',choices:['Stop recording and restart whenever convenient.','Recording must remain active.','Turn off recording if every participant agrees.'],correct:1,topic:'rules',explanation:topic('rules').points[2],follow:'The arbitrator now asks about a break specifically. What is the safe guidance?',followChoices:['Assume a break is an exception.','Tell them recording is optional.','Do not infer an exception; seek program-owner confirmation for the break-specific policy.'],followCorrect:2,followExplanation:'The approved recording rule requires recording to remain active; the existing Ozzie answer-first guide marks break-specific policy as requiring program-owner confirmation.'}
]
export function buildDraft({role,device,issue,actions,result,next}) {
  const fields=[['Caller role',role],['Device / platform',device],['Reason for the call',issue],['Steps actually attempted',actions],['Observed result',result],['Next steps',next]]
  return fields.map(([label,value])=>label+': '+(String(value||'').trim()||'Not recorded')).join('\n')
}
export function readPilot(id){try{return JSON.parse(sessionStorage.getItem('ozzie.agentPilot.v1:'+id)||'{}')||{}}catch{return {}}}
export function writePilot(id,value){try{sessionStorage.setItem('ozzie.agentPilot.v1:'+id,JSON.stringify(value))}catch{/* tab storage unavailable */}}
export function clearAgentPilot(id){try{sessionStorage.removeItem('ozzie.agentPilot.v1:'+id)}catch{/* storage unavailable */}}
