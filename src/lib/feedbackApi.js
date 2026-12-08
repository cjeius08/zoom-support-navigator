import { supabase } from './supabaseClient'
import { removeUnlinkedFeedbackFiles, uploadFeedbackFiles } from './privateFeedbackApi'

export async function submitFeedback(payload) {
  const { data: session } = await supabase.auth.getSession()
  const userId = session.session?.user.id
  if (!userId) throw new Error('You must be signed in.')
  const { files = [], ...report } = payload
  const attachments = files.length ? await uploadFeedbackFiles(userId, userId, files) : []
  try {
    const { error } = await supabase.from('zoom_feedback_reports').insert({
      ...report, reporter_user_id: userId, ...(attachments.length ? { attachments } : {})
    })
    if (error) throw error
  } catch (error) {
    await removeUnlinkedFeedbackFiles(attachments)
    throw error
  }
}
