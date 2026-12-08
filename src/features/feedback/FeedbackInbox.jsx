import { useEffect, useState } from 'react'
import { currentFeedbackUser, loadOwnFeedback } from '../../lib/privateFeedbackApi'
import { FeedbackFiles, PrivateConversation } from './PrivateConversation'

export function FeedbackInbox() {
  const [state, setState] = useState({ loading: true, userId: '', reports: [], error: '' })
  const [selected, setSelected] = useState('direct')
  useEffect(() => {
    let active = true
    Promise.all([currentFeedbackUser(), loadOwnFeedback()]).then(([userId, reports]) => {
      if (active) setState({ loading: false, userId, reports, error: '' })
    }).catch(error => { if (active) setState({ loading: false, userId: '', reports: [], error: error.message }) })
    return () => { active = false }
  }, [])
  if (state.loading) return <p role="status">Loading your feedback and messages…</p>
  if (state.error) return <p role="alert">{state.error}</p>
  const report = state.reports.find(item => item.id === selected)
  return <div className="private-inbox">
    <div className="private-inbox-list"><h2>My feedback & messages</h2>
      <button type="button" aria-pressed={selected === 'direct'} onClick={() => setSelected('direct')}>Direct messages</button>
      {state.reports.map(item => <button type="button" key={item.id} aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}><strong>{item.what_noticed}</strong><small>{item.status} · {new Date(item.created_at).toLocaleDateString()}</small></button>)}
    </div>
    <div className="private-inbox-detail">
      {report && <section><h3>Your original report</h3><p>{report.what_noticed}</p><FeedbackFiles files={report.attachments || []} /></section>}
      <PrivateConversation key={selected} recipientId={state.userId} feedbackId={report?.id || null} ownUserId={state.userId} title={report ? 'Feedback conversation' : 'Messages with workspace admin'} />
    </div>
  </div>
}
