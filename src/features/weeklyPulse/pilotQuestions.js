import { FLEX_HUB_REFERENCE } from '../../data/flexHubReference'

const topic = id => FLEX_HUB_REFERENCE.topics.find(item => item.id === id)
const source = id => topic(id)?.source || FLEX_HUB_REFERENCE.title

// Pilot questions use verified agent-facing guidance only. No pending
// SharePoint sign-in paths, break-specific recording assumptions or private data.
export const PILOT_ID = 'weekly-pulse-admin-pilot-v1'
export const PILOT_QUESTIONS = [
  {id:'access',kind:'knowledge',label:'Process knowledge',prompt:'An arbitrator needs to sign in to the Flex Arbitration Hub. Which email address should they use?',options:[
    {id:'work',text:'Any current work email address'},
    {id:'invited',text:'The exact email address that received the Welcome Email'},
    {id:'personal',text:'Any personal Microsoft account'},
    {id:'zoom',text:'A newly created Zoom account email'}
  ],correct:'invited',topicId:'onboarding',explanation:topic('onboarding').points[2],source:source('onboarding')},
  {id:'account',kind:'knowledge',label:'Process knowledge',prompt:'What is required before the first login to the assigned Zoom account?',options:[
    {id:'activate',text:'Complete a separate account activation'},
    {id:'reset',text:'Reset the assigned password first'},
    {id:'new',text:'Create a new Zoom username'},
    {id:'welcome',text:'Use the assigned credentials from the Welcome Email; no separate activation'}
  ],correct:'welcome',topicId:'credentials',explanation:topic('credentials').points.slice(0,2).join(' '),source:source('credentials')},
  {id:'reschedule',kind:'scenario',label:'Call scenario',prompt:'An arbitrator says the hearing has moved to another date. They ask whether their assigned PMI link must change. What guidance matches the approved process?',options:[
    {id:'same',text:'Update the invitation sent to participants and keep the same assigned PMI link'},
    {id:'newlink',text:'Replace the PMI with a new meeting link for the new date'},
    {id:'cancel',text:'Cancel the assigned PMI in Zoom and create another'},
    {id:'participant',text:'Ask a participant to create and distribute a replacement link'}
  ],correct:'same',topicId:'scheduling',explanation:topic('scheduling').points[3],source:source('scheduling')},
  {id:'find-recording',kind:'explore',label:'Explore Ozzie',prompt:'A caller asks whether recording can be turned off. Find the approved guide that explains the recording rule.',correct:'rules',topicId:'rules',explanation:topic('rules').points[2],source:source('rules')},
  {id:'find-transcript',kind:'explore',label:'Explore Ozzie',prompt:'An arbitrator wants to locate the completed hearing transcript. Find the guide that explains where completed Verbit transcripts are placed.',correct:'transcripts',topicId:'transcripts',explanation:topic('transcripts').points[3],source:source('transcripts')},
]

export function searchPilotGuides(query) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return FLEX_HUB_REFERENCE.topics.filter(item => !item.pending && words.every(word =>
    [item.label,item.keywords,item.summary,...(item.points || []),...(item.steps || [])].join(' ').toLowerCase().includes(word)
  ))
}

export function pilotScore(answers) {
  return PILOT_QUESTIONS.filter(question => answers[question.id] === question.correct).length
}

export function newPilotState() {
  return {stage:'intro',index:0,answers:{},confidence:{}}
}
export function restorePilot(userId) {
  if (!userId) return newPilotState()
  try {
    const data = JSON.parse(sessionStorage.getItem(PILOT_ID + ':' + userId) || 'null')
    if (!data || !['intro','quiz','results'].includes(data.stage) || !Number.isInteger(data.index) || data.index < 0 || data.index >= PILOT_QUESTIONS.length) return newPilotState()
    const answers = {}, confidence = {}
    for (const q of PILOT_QUESTIONS) {
      const value = data.answers?.[q.id]
      if (q.kind === 'explore' ? FLEX_HUB_REFERENCE.topics.some(t => !t.pending && t.id === value) : q.options.some(o => o.id === value)) answers[q.id] = value
      if (['confident','somewhat','unsure'].includes(data.confidence?.[q.id])) confidence[q.id] = data.confidence[q.id]
    }
    return {stage:data.stage === 'results' && Object.keys(answers).length !== 5 ? 'quiz' : data.stage,index:data.index,answers,confidence}
  } catch { return newPilotState() }
}
export function savePilot(userId,state) {
  if (!userId) return false
  try { sessionStorage.setItem(PILOT_ID + ':' + userId,JSON.stringify(state)); return true } catch { return false }
}
export function clearPilot(userId) {
  try { if(userId) sessionStorage.removeItem(PILOT_ID + ':' + userId) } catch { /* browser storage unavailable */ }
}
