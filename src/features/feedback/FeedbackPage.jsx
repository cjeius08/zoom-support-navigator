import { useState } from 'react'
import { FeedbackForm } from './FeedbackForm'
import { FeedbackInbox } from './FeedbackInbox'

export function FeedbackPage({ onSubmit, onCancel = () => {} }) {
  const [sent, setSent] = useState(false)
  const [inbox, setInbox] = useState(false)
  return <section className="console-view feedback-page"><p className="eyebrow">Support Console</p><h1>Feedback</h1><p>Report missing information, a process issue, or a Console improvement. Your report includes only the page context you choose—not customer or call content.</p><div className="private-feedback-tabs"><button type="button" aria-pressed={!inbox} onClick={() => setInbox(false)}>New feedback</button><button type="button" aria-pressed={inbox} onClick={() => setInbox(true)}>My messages</button></div>{inbox ? <FeedbackInbox /> : sent ? <div className="empty-state"><h2>Feedback sent</h2><p>Thank you. JA can review the report in the Feedback Queue.</p><button onClick={() => setSent(false)}>Send another report</button></div> : <div className="feedback-form-panel"><FeedbackForm context={{ route_id: 'feedback', page_label: 'Feedback' }} onCancel={onCancel} onSubmit={async (payload) => { await onSubmit(payload); setSent(true) }} /></div>}</section>
}
