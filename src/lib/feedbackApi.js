import { supabase } from './supabaseClient'
import { currentFeedbackUser, removeUnlinkedFeedbackFiles, uploadFeedbackFiles } from './privateFeedbackApi'

export async function submitFeedback(payload, expectedUserId) {
  const userId = await currentFeedbackUser(expectedUserId)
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
