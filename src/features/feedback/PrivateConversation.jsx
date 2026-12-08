import { useEffect, useState } from 'react'
import { AttachmentPicker } from './AttachmentPicker'
import { downloadFeedbackFile, loadPrivateMessages, sendPrivateMessage } from '../../lib/privateFeedbackApi'
import { formatAttachmentSize } from './attachmentRules'

export function FeedbackFiles({ files = [] }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  if (!files.length) return null
  async function download(file) {
    setBusy(file.path)
    setError('')
    try { await downloadFeedbackFile(file) } catch (err) { setError(err.message || 'Download failed.') } finally { setBusy('') }
  }
  return <div className="private-feedback-files"><ul className="private-attachment-list">{files.map(file =>
    <li key={file.path}><span>{file.name} · {formatAttachmentSize(file.size)}</span><button type="button" disabled={!!busy} onClick={() => download(file)}>Download</button></li>
  )}</ul>{error && <p role="alert">{error}</p>}</div>
}

export function PrivateConversation({ recipientId, feedbackId = null, title = 'Private messages', ownUserId }) {
  const [messages, setMessages] = useState([])
  const [body, setBody] = useState('')
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let active = true
    loadPrivateMessages(recipientId, feedbackId).then(items => {
      if (active) { setMessages(items); setLoading(false) }
    }).catch(err => { if (active) { setError(err.message || 'Could not load conversation.'); setLoading(false) } })
    return () => { active = false }
  }, [recipientId, feedbackId, revision])

  async function send(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await sendPrivateMessage({ recipientId, feedbackId, body, files })
      setBody('')
      setFiles([])
      setRevision(value => value + 1)
    } catch (err) { setError(err.message || 'Could not send message.') }
    finally { setSaving(false) }
  }

  return <section className="private-conversation" aria-label={title}>
    <header><h3>{title}</h3><button type="button" disabled={saving || loading} onClick={() => { setLoading(true); setError(''); setRevision(value => value + 1) }}>Refresh messages</button></header>
    <p><small>Private to this member and authorized workspace administrators. Do not include customer or confidential call details.</small></p>
    {loading ? <p role="status">Loading messages…</p> : <div className="private-message-history">{messages.length === 0 ? <p>No messages yet.</p> : messages.map(message =>
      <article key={message.id} className={message.sender_user_id === ownUserId ? 'private-message own-message' : 'private-message'}>
        <header><strong>{message.sender_user_id === ownUserId ? 'You' : message.sender_user_id === recipientId ? 'Member' : 'Workspace admin'}</strong><time>{new Date(message.created_at).toLocaleString()}</time></header>
        {message.body && <p>{message.body}</p>}<FeedbackFiles files={message.attachments || []} />
      </article>
    )}</div>}
    <form onSubmit={send}><label>Message<textarea value={body} maxLength={4000} disabled={saving} onChange={event => setBody(event.target.value)} /></label>
      <AttachmentPicker files={files} onChange={setFiles} disabled={saving} />
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={saving || loading || (!body.trim() && !files.length)}>{saving ? 'Sending…' : 'Send private message'}</button>
    </form>
  </section>
}
