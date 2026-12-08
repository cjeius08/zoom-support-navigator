import { supabase } from './supabaseClient'
import { validateAttachments } from '../features/feedback/attachmentRules'

const BUCKET = 'zoom-private-feedback'
export async function currentFeedbackUser(expectedUserId) {
  if (!supabase) throw new Error('Feedback connection is unavailable. Please retry.')
  let { data, error } = await supabase.auth.getUser()
  // A transient expired-token response may be recoverable using the existing
  // account's refresh token. Never restore a session from a profile alone.
  if ((error || !data?.user?.id) && typeof supabase.auth.getSession === 'function') {
    const { data: sessionData } = await supabase.auth.getSession()
    const session = sessionData?.session
    if (session?.user?.id && expectedUserId && session.user.id !== expectedUserId) {
      throw new Error('The signed-in account changed in another tab. Refresh Ozzie before submitting feedback.')
    }
    if (session?.refresh_token && typeof supabase.auth.refreshSession === 'function') {
      const refreshed = await supabase.auth.refreshSession()
      if (!refreshed.error && refreshed.data?.session) {
        const verified = await supabase.auth.getUser()
        data = verified.data
        error = verified.error
      }
    }
  }
  if (error || !data?.user?.id) {
    // Do not impersonate the displayed profile if the authenticated session is lost.
    if (error && !['AuthSessionMissingError', 'AuthApiError'].includes(error.name)) throw error
    throw new Error('Your secure session could not be verified. Sign in again in this browser and retry. Your feedback has not been submitted.')
  }
  if (expectedUserId && data.user.id !== expectedUserId) {
    throw new Error('The signed-in account changed in another tab. Refresh Ozzie before submitting feedback.')
  }
  return data.user.id
}

export async function uploadFeedbackFiles(recipientId, senderId, files = []) {
  const problem = validateAttachments(files)
  if (problem) throw new Error(problem)
  const bucket = supabase.storage.from(BUCKET)
  const uploaded = []
  try {
    for (const file of files) {
      const path = [recipientId, senderId, crypto.randomUUID()].join('/')
      const { error } = await bucket.upload(path, file, { upsert: false, contentType: 'application/octet-stream' })
      if (error) throw error
      uploaded.push({ path, name: file.name, size: file.size, type: file.type || 'application/octet-stream' })
    }
    return uploaded
  } catch (error) {
    await removeUnlinkedFeedbackFiles(uploaded)
    throw error
  }
}

export async function removeUnlinkedFeedbackFiles(files) {
  if (!files.length) return
  try { await supabase.storage.from(BUCKET).remove(files.map(file => file.path)) } catch { /* Best effort; RLS blocks deleting referenced files. */ }
}

export async function downloadFeedbackFile(file) {
  const { data, error } = await supabase.storage.from(BUCKET).download(file.path)
  if (error) throw error
  const url = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }))
  const link = document.createElement('a')
  link.href = url
  link.download = String(file.name || 'attachment').replace(/[\\/]/g, '_')
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function loadOwnFeedback() {
  const userId = await currentFeedbackUser()
  const { data, error } = await supabase.from('zoom_feedback_reports')
    .select('id,type,what_noticed,suggested_change,status,created_at,attachments')
    .eq('reporter_user_id', userId).order('created_at', { ascending: false }).limit(200)
  if (error) throw error
  return data || []
}

export async function loadPrivateMessages(recipientId, feedbackId = null) {
  let query = supabase.from('zoom_private_feedback_messages')
    .select('id,recipient_user_id,sender_user_id,feedback_id,body,attachments,created_at')
    .eq('recipient_user_id', recipientId)
  query = feedbackId ? query.eq('feedback_id', feedbackId) : query.is('feedback_id', null)
  const { data, error } = await query.order('created_at', { ascending: false }).limit(200)
  if (error) throw error
  return (data || []).reverse()
}

export async function sendPrivateMessage({ recipientId, feedbackId = null, body, files = [] }) {
  const senderId = await currentFeedbackUser()
  const text = body.trim()
  if (!text && !files.length) throw new Error('Enter a message or attach a file.')
  if (text.length > 4000) throw new Error('Keep messages under 4000 characters.')
  const attachments = await uploadFeedbackFiles(recipientId, senderId, files)
  try {
    const { error } = await supabase.from('zoom_private_feedback_messages').insert({
      recipient_user_id: recipientId, sender_user_id: senderId, feedback_id: feedbackId, body: text, attachments
    })
    if (error) throw error
  } catch (error) {
    await removeUnlinkedFeedbackFiles(attachments)
    throw error
  }
}
