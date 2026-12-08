import { useEffect, useRef, useState } from 'react'
import { assetUrl } from '../../lib/assetUrl'
import { formatConsoleDate, updatesForAudience } from '../updates/updatesData'

function DashIcon({ type }) {
  const paths = {
    search: <><circle cx="10.7" cy="10.7" r="6.2" /><path d="m15.3 15.3 4.8 4.8" /></>,
    favorite: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.3L12 17.3l-5.6 3 1.1-6.3L3 9.6l6.2-.9L12 3Z" />,
    training: <><path d="m2.5 9 9.5-5 9.5 5-9.5 5-9.5-5Z" /><path d="M6 11.2V17c3.2 2.5 8.8 2.5 12 0v-5.8M21.5 9v7" /></>,
    feedback: <><path d="M5 4h14v13H9l-4 3V4Z" /><path d="M8 8h8M8 12h6" /></>,
    updates: <><path d="M4 10v4l11 3V7L4 10Zm11-2 4-2v12l-4-2M6 14l1 5h3" /></>,
    arrow: <path d="m5 12 14 0m-6-6 6 6-6 6" />,
  }
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill={type === 'favorite' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[type]}</svg>
}

function UpdateCard({ entry, index, onOpenUpdates }) {
  return <article className="dashboard-banner-item">
    <span className="dashboard-banner-tag">{index === 0 ? 'Latest' : 'Update'}</span>
    <div className="dashboard-banner-copy">
      <h3>{entry.title}</h3>
      <time dateTime={entry.date}>{formatConsoleDate(entry.date, { short: true })}</time>
    </div>
    <button type="button" className="dashboard-banner-link" title={entry.title} onClick={onOpenUpdates}
      aria-label={`Read full release notes for ${entry.title}`} />
  </article>
}

function UpdatesBanner({ latest, onOpenUpdates }) {
  const track = useRef(null)
  const [paused, setPaused] = useState(false)
  const [interacting, setInteracting] = useState(false)
  const [focused, setFocused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(preference.matches)
    preference.addEventListener?.('change', update)
    return () => preference.removeEventListener?.('change', update)
  }, [])
  function move(direction, smooth = true) {
    const el = track.current
    if (!el || typeof el.scrollTo !== 'function') return
    const step = (el.firstElementChild?.getBoundingClientRect().width || el.clientWidth) + 8
    const limit = Math.max(0, el.scrollWidth - el.clientWidth)
    const target = direction > 0
      ? (el.scrollLeft >= limit - 2 ? 0 : Math.min(limit, el.scrollLeft + step))
      : (el.scrollLeft <= 2 ? limit : Math.max(0, el.scrollLeft - step))
    el.scrollTo({ left: target, behavior: smooth && !reducedMotion ? 'smooth' : 'auto' })
  }
  useEffect(() => {
    if (paused || interacting || focused || reducedMotion || latest.length < 2) return undefined
    const timer = window.setInterval(() => {
      const el = track.current
      if (!el || document.hidden || typeof el.scrollTo !== 'function') return
      const limit = Math.max(0, el.scrollWidth - el.clientWidth)
      if (limit < 2) return
      const step = (el.firstElementChild?.getBoundingClientRect().width || el.clientWidth) + 8
      el.scrollTo({ left: el.scrollLeft >= limit - 2 ? 0 : Math.min(limit, el.scrollLeft + step), behavior: 'smooth' })
    }, 6500)
    return () => window.clearInterval(timer)
  }, [paused, interacting, focused, reducedMotion, latest.length])
  return <section className="dashboard-updates-banner" aria-labelledby="dashboard-updates-title"
    onMouseEnter={() => setInteracting(true)} onMouseLeave={() => setInteracting(false)}
    onFocusCapture={() => setFocused(true)}
    onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}>
    <div className="dashboard-banner-heading">
      <span className="dashboard-section-symbol"><DashIcon type="updates" /></span>
      <h2 id="dashboard-updates-title">What’s New</h2>
    </div>
    <div className="dashboard-banner-track" ref={track} aria-label="Recent announcements">
      {latest.map((entry,index) => <UpdateCard key={entry.id} entry={entry} index={index} onOpenUpdates={onOpenUpdates}/>)}
    </div>
    <div className="dashboard-banner-controls">
      <button type="button" aria-label="Previous update" onClick={() => { setPaused(true); move(-1) }}>‹</button>
      <button type="button" aria-label="Next update" onClick={() => { setPaused(true); move(1) }}>›</button>
      {!reducedMotion && <button type="button" aria-label={paused ? 'Resume update rotation' : 'Pause update rotation'} onClick={() => setPaused(value => !value)}>{paused ? '▶' : 'Ⅱ'}</button>}
      <button type="button" className="dashboard-banner-all" onClick={onOpenUpdates}>View All Updates <span aria-hidden="true">→</span></button>
    </div>
  </section>
}

export function DashboardWelcome({
  username = '',
  roleLabel = 'Member',
  isAdmin = false,
  onSearch = () => {},
  onOpenTraining = () => {},
  onOpenFeedback = () => {},
  onOpenUpdates = () => {},
  bannerOnly = false,
  hideBanner = false,
}) {
  const latest = updatesForAudience(isAdmin).slice(0,5)

  return <div className="dashboard-welcome-wrap dashboard-compact-welcome">
    {!hideBanner && <UpdatesBanner latest={latest} onOpenUpdates={onOpenUpdates} />}
    {!bannerOnly && <div className="dashboard-feature-grid">
      <section className="dashboard-welcome-hero" aria-labelledby="dashboard-welcome-title">
        <div className="dashboard-welcome-copy">
          <p className="dashboard-welcome-eyebrow">OZZIE — OGLETREE SUPPORT WORKSPACE <span className="dashboard-role-label">· {roleLabel}</span></p>
          <h1 id="dashboard-welcome-title">Welcome back!</h1>
          <p className="dashboard-welcome-subtitle">Your central hub for call flows, knowledge, training and everything you need to support our customers with confidence.{username ? <> <strong>{username}</strong></> : null}</p>
          <div className="dashboard-welcome-actions">
            <button type="button" className="dashboard-hero-primary" onClick={onSearch}>
              Start with Smart Search <span aria-hidden="true">→</span>
            </button>
            <button type="button" className="dashboard-hero-secondary" onClick={onOpenTraining}>Explore training</button>
          </div>
        </div>
        <div className="dashboard-welcome-mascot">
          <img src={assetUrl('assets/ozzie-welcome-open-arms.webp')} alt="Ozzie owl mascot" />
        </div>
      </section>

      <section className="dashboard-feedback-card" aria-labelledby="dashboard-feedback-title">
        <div className="dashboard-feedback-copy">
          <span className="dashboard-feedback-icon" aria-hidden="true"><DashIcon type="feedback" /></span>
          <h2 id="dashboard-feedback-title">Help Ozzie grow and thrive.</h2>
          <p>If you see bugs, errors or anything that needs to be added just submit your feedback!</p>
          <button type="button" className="dashboard-feedback-button" onClick={onOpenFeedback}>
            <DashIcon type="arrow" /> Submit Feedback
          </button>
        </div>
        <img className="dashboard-feedback-mascot" src={assetUrl('assets/ozzie-feedback-idea.webp')} alt="" aria-hidden="true" />
        <div className="dashboard-feedback-footnote">Your feedback helps make Ozzie better for everyone!</div>
      </section>
    </div>}

  </div>
}
