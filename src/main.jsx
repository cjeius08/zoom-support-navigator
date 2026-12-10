import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './ozzie-brand-polish.css'
import './features/shell/headerNavRevamp.css'
import './features/theme/workspaceUsability.css'
import './features/admin/inviteReadability.css'
import './features/theme/viewportReflow.css'

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
