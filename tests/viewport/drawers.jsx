import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import '../../src/App.jsx'
import '../../src/ozzie-brand-polish.css'
import '../../src/features/shell/headerNavRevamp.css'
import '../../src/features/theme/workspaceUsability.css'
import '../../src/features/admin/inviteReadability.css'
import '../../src/features/theme/viewportReflow.css'
import { AppShell } from '../../src/features/shell/AppShell'
import { ProcessDrawer } from '../../src/features/navigator/ProcessDrawer'
import { CommonIssueDrawer } from '../../src/features/navigator/CommonIssueDrawer'
import { HostSupportDrawer } from '../../src/features/navigator/HostSupportDrawer'
import { CompactCallTracker } from '../../src/features/navigator/CompactCallTracker'
import { PROCESSES } from '../../src/data/processes'
import { COMMON_ISSUE_ROUTES } from '../../src/features/navigator/commonIssueRoutes'
import { HOST_GUIDED_ROUTES } from '../../src/data/hostGuidedRoutes'
const theme=new URLSearchParams(location.search).get('theme')==='night'?'night':'day'
document.documentElement.dataset.theme=theme
function Harness(){
 const [kind,setKind]=useState(''),[stage,setStage]=useState(0),[minimized,setMinimized]=useState(false)
 const tracker=<CompactCallTracker placement="drawer" index={stage} onChange={setStage} minimized={minimized} onMinimizedChange={setMinimized}/>
 const close=()=>setKind('')
 return <AppShell profile={{id:'qa',role:'creator_admin',username:'qa',initials:'QA'}} theme={theme}>
 <button onClick={()=>setKind('process')}>Test process drawer</button>
 <button onClick={()=>setKind('common')}>Test common issue drawer</button>
 <button onClick={()=>setKind('host')}>Test host drawer</button>
 {kind==='process'&&<ProcessDrawer process={PROCESSES[0]} onClose={close} onOpenTraining={()=>{}} callTracker={tracker}/>}
 {kind==='common'&&<CommonIssueDrawer route={COMMON_ISSUE_ROUTES[0]} callContext={{role:'Participant',device:'Windows'}} onClose={close} onOpenProcess={()=>{}} onOpenRoute={()=>{}} callTracker={tracker}/>}
 {kind==='host'&&<HostSupportDrawer route={HOST_GUIDED_ROUTES.find(r=>r.id==='host-waiting-room-guided')} onClose={close} callTracker={tracker}/>}
 </AppShell>
}
createRoot(document.getElementById('root')).render(<Harness/>)
