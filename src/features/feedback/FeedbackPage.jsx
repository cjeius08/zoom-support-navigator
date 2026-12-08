import { useState } from 'react'
import { FeedbackForm } from './FeedbackForm'
import { FeedbackInbox } from './FeedbackInbox'
import './memberFeedback.css'

export function FeedbackPage({ onSubmit, onCancel = () => {}, initialTarget = null }) {
  const [sent, setSent] = useState(false)
  const [inbox, setInbox] = useState(!!initialTarget)
  return <section className="console-view feedback-page member-feedback">
    <header className="mf-heading"><p className="eyebrow">Support workspace</p><h1>Feedback & Messages</h1><p>Report an issue, track your feedback, or contact your workspace admin privately.</p></header>
    <nav className="mf-tabs" aria-label="Feedback navigation">
      <button type="button" aria-pressed={!inbox} onClick={() => setInbox(false)}>New feedback</button>
      <button type="button" aria-pressed={inbox} onClick={() => setInbox(true)}>My messages</button>
    </nav>
    <div hidden={!inbox}>{inbox && <FeedbackInbox initialTarget={initialTarget} />}</div>
    <div hidden={inbox}>
      {sent ? <div className="mf-success"><h2>Feedback sent</h2><p>Your report is ready for admin review. Follow its progress or continue the conversation in My messages.</p><div className="mf-actions"><button type="button" onClick={() => setInbox(true)}>View my messages</button><button type="button" onClick={() => setSent(false)}>Send another report</button></div></div> : <div className="feedback-form-panel mf-form"><FeedbackForm context={{ route_id: 'feedback', page_label: 'Feedback' }} onCancel={onCancel} onSubmit={async payload => { await onSubmit(payload); setSent(true) }} /></div>}
    </div>
  </section>
}
