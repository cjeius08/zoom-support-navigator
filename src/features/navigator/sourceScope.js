// Runtime Tier 1 scope overlay. Source documents stay intact; only their
// permitted action sections become live-call instructions.
// Basis: current supplied Support Boundaries / Referral PDF pp. 3–11,
// and the named original process sections. No external troubleshooting added.
const cuts = {
 'zoom-audio-troubleshooting': [
  ['6. Check Security Software','8. Perform General Troubleshooting'],
 ],
 'zoom-error-unable-to-establish-secure-connection-to-zoom': [
  ['Step 5 — Check for Calendar and Contact Integration','Step 7 — Check macOS Updates and Restart'],
 ],
 'using-participant-controls-in-a-zoom-meeting': [
  ['D. Android / iOS - Use Zoom AI Features','E. Zoom Web App - Access the Meeting Controls'],
 ],
 'using-bluetooth-headphones-with-zoom-on-android-ios': [
  ['C. Windows - Use a Zoom-Certified Native Bluetooth Headset','Quick Guide / Remember the Process'],
 ],
 'uninstalling-and-reinstalling-the-zoom-application': [
  ['Optional Advanced Method — CleanZoom','B. macOS'],
  ['Optional Advanced Method — Remove Keychain Entries','D. Android'],
  ['F. Zoom Rooms','After Reinstalling — Confirm the Result'],
 ],
}
const boundary = 'Use the current Zoom Basic Support Boundaries, Decision Path & Referral Process. Stop if the next action requires locked account access, advanced device/network support, security changes, or a proceeding decision. Do not infer the cause or next contact from the symptom alone.'
export function tier1Source(process){
 let text=String(process.text || '')
 const sections=cuts[process.id]||[]
 for(const [start,end] of sections){
  const a=text.indexOf(start),z=text.indexOf(end,a+start.length)
  // Fail closed if a source version changes and a known restricted section
  // can no longer be safely identified.
  if(a<0||z<=a)return {...process,text:'',scopeGap:true,scopeNotice:'The source section has changed and its Tier 1 path needs review. Open the original document and current support boundary.'}
  text=text.slice(0,a)+text.slice(z)
 }
 // The account administrator section precedes the actual device-transfer
 // process. Remove it from the executable guide input, retain original source.
 if(process.id==='transferring-meetings-and-webinars-between-devices'){
  const a=text.indexOf('Enable Meeting and Webinar Transfer - Account Administrators')
  const z=text.indexOf('Process / Step-by-Step Guide',a)
  if(a<0||z<=a)return {...process,text:'',scopeGap:true,scopeNotice:boundary}
  text=text.slice(0,a)+text.slice(z)
 }
 if(process.id==='troubleshooting-when-you-cant-join-a-zoom-meeting'){
  // The original source makes CleanZoom conditional; no program-specific
  // authorization for this advanced removal is established in the supplied PDFs.
  text=text.split('\n').filter(line=>!line.includes('CleanZoom')).join('\n')
 }
 // Do not surface superseded referral scripts or generic quick flows from
 // mixed-scope documents. The original wording remains in Source Pages.
 if(sections.length||(process.sourceDisclosure && process.id!=='zoom-basic-support-boundaries-decision-path-referral-process')){
  const stop=text.search(/\n(?:When to Stop and Refer for Additional Assistance|Quick Guide \/ Remember the Process|6\. Quick Guide \/ Remember the Process|Easy Troubleshooting Flow for Training)\b/i)
  if(stop>=0)text=text.slice(0,stop)
 }
 return {...process,text,visualReferences:sections.length || process.sourceDisclosure ? [] : process.visualReferences,scopeNotice:boundary}
}
export const TIER1_REFERRAL_SOURCE='Zoom Basic Support Boundaries, Decision Path & Referral Process (current supplied PDF, pp. 7–11)'
export const TIER1_SCOPE_NOTICE=boundary
