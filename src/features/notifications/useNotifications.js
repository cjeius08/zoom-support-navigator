import { useCallback, useEffect, useState } from 'react'
import { loadNotifications, markNotificationsRead } from '../../lib/notificationsApi'

export function useNotifications(userId) {
  const [data,setData] = useState({owner:null,items:[],unread:0,error:'',loading:!!userId})
  const [revision,setRevision] = useState(0)
  const refresh = useCallback(() => setRevision(value=>value+1),[])
  useEffect(()=>{
    if (!userId) return undefined
    let active = true
    let busy = false
    async function load() {
      if (busy || !active) return
      busy = true
      try {
        const result = await loadNotifications(userId)
        if(active) setData({...result,owner:userId,error:'',loading:false})
      } catch(error) {
        if(active) setData({owner:userId,items:[],unread:0,error:error.message || 'Notifications unavailable.',loading:false})
      } finally { busy=false }
    }
    load()
    const timer = window.setInterval(()=>{if(!document.hidden) load()},30000)
    window.addEventListener('focus',load)
    document.addEventListener('visibilitychange',load)
    return ()=>{active=false;window.clearInterval(timer);window.removeEventListener('focus',load);document.removeEventListener('visibilitychange',load)}
  },[userId,revision])
  async function markRead(id = null) {
    await markNotificationsRead(userId,id)
    setData(current=>{
      if (current.owner !== userId) return current
      const unreadMarked = id ? current.items.some(item=>item.id===id&&!item.read_at) : current.unread
      return {...current,unread:Math.max(0,current.unread-Number(unreadMarked)),items:current.items.map(item=>!id||item.id===id?{...item,read_at:item.read_at||new Date().toISOString()}:item)}
    })
    refresh()
  }
  return {...(data.owner===userId ? data : {items:[],unread:0,error:'',loading:!!userId}),refresh,markRead}
}
