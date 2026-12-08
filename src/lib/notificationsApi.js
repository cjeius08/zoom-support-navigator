import { supabase } from './supabaseClient'
import { currentFeedbackUser } from './privateFeedbackApi'

export async function loadNotifications(userId) {
  if (!supabase || !userId) return { items: [], unread: 0 }
  await currentFeedbackUser(userId)
  const [list, count] = await Promise.all([
    supabase.from('zoom_feedback_notifications').select('id,actor_name,kind,feedback_id,conversation_user_id,detail,created_at,read_at').eq('user_id',userId).order('created_at',{ascending:false}).limit(200),
    supabase.from('zoom_feedback_notifications').select('id',{count:'exact',head:true}).eq('user_id',userId).is('read_at',null),
  ])
  if (list.error) throw list.error
  if (count.error) throw count.error
  return {items:list.data || [],unread:count.count || 0}
}
export async function markNotificationsRead(userId, id = null) {
  await currentFeedbackUser(userId)
  let query = supabase.from('zoom_feedback_notifications').update({read_at:new Date().toISOString()}).eq('user_id',userId).is('read_at',null)
  if (id) query = query.eq('id',id)
  const {error} = await query
  if (error) throw error
}
