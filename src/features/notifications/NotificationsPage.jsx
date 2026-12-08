import { useState } from 'react'
import './notifications.css'

const TITLES={new_feedback:'New feedback report',feedback_reply:'New feedback reply',direct_message:'New private message',status_changed:'Feedback status updated'}
const STATUS={new:'Submitted',reviewing:'Under review',planned:'Planned',resolved:'Resolved',closed:'Closed',dismissed:'Dismissed'}
export function NotificationsPage({notifications,onOpen}) {
  const [filter,setFilter]=useState('all')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState('')
  const visible=notifications.items.filter(item=>filter==='all'||(filter==='unread'?!item.read_at:item.kind===filter))
  async function act(item,open=false) {
    setBusy(item?.id||'all')
    setError('')
    try { await notifications.markRead(item?.id||null); if(open) onOpen(item) }
    catch(err){setError(err.message||'Could not mark as read.')}
    finally{setBusy('')}
  }
  return <section className="console-view ozzie-notifications">
    <header className="notice-heading"><div><p className="eyebrow">Your workspace</p><h1>Notifications</h1><p>Feedback, replies, private messages and report status updates.</p></div><div className="notice-actions"><button type="button" onClick={notifications.refresh}>Refresh</button><button type="button" disabled={!notifications.unread||!!busy} onClick={()=>act(null)}>Mark all as read</button></div></header>
    <nav className="notice-filters" aria-label="Filter notifications">{[['all','All'],['unread','Unread ('+notifications.unread+')'],['new_feedback','New feedback'],['feedback_reply','Replies'],['direct_message','Direct messages'],['status_changed','Status updates']].map(([id,label])=><button type="button" key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}</nav>
    {(error||notifications.error)&&<p role="alert">{error||notifications.error}</p>}
    {notifications.loading&&<p role="status">Loading notifications…</p>}
    {!notifications.loading&&!notifications.error&&!visible.length&&<div className="notice-empty"><h2>You're all caught up</h2><p>New activity will appear here automatically.</p></div>}
    <div className="notice-list">{visible.map(item=><article className={'notice-row'+(!item.read_at?' unread':'')} key={item.id}><div className="notice-icon" aria-hidden="true">{item.kind==='new_feedback'?'✉':item.kind==='status_changed'?'✓':'↪'}</div><div className="notice-copy"><div><strong>{TITLES[item.kind]||'New activity'}</strong>{!item.read_at&&<span className="notice-unread">Unread</span>}</div><p>{item.actor_name} · {item.kind==='status_changed'?(STATUS[item.detail]||item.detail):item.detail}</p><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time></div><div className="notice-actions"><button type="button" disabled={!!busy} onClick={()=>act(item,true)}>Open</button>{!item.read_at&&<button type="button" disabled={!!busy} onClick={()=>act(item)}>Mark as read</button>}</div></article>)}</div>
    <p className="notice-foot">Updates automatically while Ozzie is open. Only you can see notifications addressed to your account.</p>
  </section>
}
