import { useEffect, useState } from 'react'
import { currentFeedbackUser, loadOwnFeedback } from '../../lib/privateFeedbackApi'
import { FeedbackFiles, PrivateConversation } from './PrivateConversation'

const LABELS = { new: 'Submitted', reviewing: 'Under review', planned: 'Planned', resolved: 'Resolved', closed: 'Closed', dismissed: 'Dismissed' }
const TYPES = { missing_information:'Missing information', incorrect_outdated:'Incorrect or outdated', not_working:'Something not working', ui_ux:'UI/UX issue', change_suggestion:'Change suggestion' }
const label = status => LABELS[status] || status || 'Submitted'
const date = value => value ? new Date(value).toLocaleDateString(undefined, { month:'short', day:'numeric', year:'numeric' }) : 'Date unavailable'
const kind = value => TYPES[value] || 'Feedback report'

export function FeedbackInbox({ initialTarget = null }) {
  const [state, setState] = useState({ loading: true, userId: '', reports: [], error: '' })
  const [selected, setSelected] = useState(initialTarget?.feedback_id || 'direct')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [revision, setRevision] = useState(0)
  const [showDetail, setShowDetail] = useState(!!initialTarget)

  useEffect(() => {
    let active = true
    Promise.all([currentFeedbackUser(), loadOwnFeedback()]).then(([userId, reports]) => {
      if (active) setState({ loading: false, userId, reports, error: '' })
    }).catch(error => { if (active) setState({ loading: false, userId: '', reports: [], error: error.message || 'Could not load your reports.' }) })
    return () => { active = false }
  }, [revision])

  function refresh() {
    setState(current => ({ ...current, loading: true, error: '' }))
    setRevision(value => value + 1)
  }
  function choose(id) { setSelected(id); setShowDetail(true) }
  const report = state.reports.find(item => item.id === selected)
  const visible = state.reports.filter(item => {
    const active = ['new','reviewing','planned'].includes(item.status)
    return (filter === 'all' || (filter === 'active' ? active : !active)) && [item.what_noticed, item.suggested_change, kind(item.type), label(item.status)].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
  return <div className="mf-inbox">
    <div className="mf-inbox-heading"><div><h2>My inbox</h2><p>Choose a conversation or check your submitted reports.</p></div><button type="button" onClick={refresh} disabled={state.loading}>Refresh inbox</button></div>
    {state.loading && <p role="status">Loading your reports…</p>}
    {state.error && <div role="alert" className="mf-error">{state.error} <button type="button" onClick={refresh}>Try again</button></div>}
    <div className={'mf-grid' + (showDetail ? ' mf-show-detail' : '')}>
      <section className="mf-list" aria-label="My feedback reports">
        <button className="mf-direct" type="button" aria-pressed={selected === 'direct'} onClick={() => choose('direct')}><strong>Direct messages</strong><small>Private chat with workspace admin</small></button>
        <div className="mf-list-heading"><h3>My reports</h3><span>{state.reports.length}</span></div>
        <label className="mf-search">Search reports<input type="search" value={query} placeholder="Search your reports…" onChange={event => setQuery(event.target.value)} /></label>
        <div className="mf-filters" aria-label="Filter my reports">{[['all','All'],['active','Open'],['completed','Completed']].map(([value,text]) => <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{text}</button>)}</div>
        <div className="mf-report-list">
          {visible.map(item => <button className="mf-report" type="button" key={item.id} aria-pressed={selected === item.id} onClick={() => choose(item.id)}><span className="mf-report-top"><small>{kind(item.type)}</small><span className={'mf-status mf-status-'+item.status}>{label(item.status)}</span></span><strong>{item.what_noticed || 'Feedback report'}</strong><span className="mf-report-meta">{date(item.created_at)}{item.attachments?.length ? ' · '+item.attachments.length+' attachment'+(item.attachments.length === 1 ? '' : 's') : ''}</span></button>)}
          {!state.loading && !visible.length && <p className="mf-empty">{state.reports.length ? 'No matching reports.' : 'Your submitted reports will appear here.'}</p>}
        </div>
      </section>
      <section className="mf-detail" aria-label="Selected conversation">
        <button type="button" className="mf-back" onClick={() => setShowDetail(false)}>← Back to inbox</button>
        {report && <section className="mf-original"><div className="mf-original-head"><h3>Your original report</h3><span className={'mf-status mf-status-'+report.status}>{label(report.status)}</span></div><p className="mf-muted">{kind(report.type)} · {date(report.created_at)}</p><p className="mf-report-body">{report.what_noticed}</p>{report.suggested_change && <><h4>Your suggested change</h4><p className="mf-report-body">{report.suggested_change}</p></>}{!!report.attachments?.length && <><h4>Attachments ({report.attachments.length})</h4><FeedbackFiles files={report.attachments}/></>}</section>}
        {state.userId && (selected === 'direct' || report) ? <PrivateConversation key={selected} recipientId={state.userId} feedbackId={report?.id || null} ownUserId={state.userId} title={report ? 'Feedback conversation' : 'Messages with workspace admin'} /> : <p className="mf-empty">{state.loading ? 'Connecting to your inbox…' : 'Select an available conversation.'}</p>}
      </section>
    </div>
  </div>
}
