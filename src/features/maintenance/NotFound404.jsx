import { useEffect } from 'react'
import './NotFound404.css'

/**
 * Emergency UI lock for publicly hosted GitHub Pages.
 * IMPORTANT: GitHub Pages still serves JS/assets publicly; this is NOT a
 * server-side access control or a genuine HTTP 404 status for the root URL.
 */
export function NotFound404({ onAdminAccess, onSwitchAccount, onRetrySession }) {
  useEffect(() => {
    const oldTitle = document.title
    document.title = '404 — Page Not Found'
    return () => { document.title = oldTitle }
  }, [])

  return <main className="ozzie-notfound" aria-labelledby="ozzie-notfound-heading">
    <section className="ozzie-notfound-content">
      <p className="ozzie-notfound-code" aria-hidden="true">404</p>
      <h1 id="ozzie-notfound-heading">Page Not Found</h1>
      <p>This page is currently unavailable.</p>
      <div className="ozzie-notfound-admin">
        {onSwitchAccount
          ? <button type="button" onClick={onSwitchAccount}>Switch account</button>
          : <button type="button" onClick={onAdminAccess}>Admin access</button>}
        {onRetrySession && <button type="button" onClick={onRetrySession}>Retry connection</button>}
      </div>
    </section>
  </main>
}
