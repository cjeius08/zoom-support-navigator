import { useEffect, useMemo, useRef, useState } from 'react'
import { PROCESSES } from '../../data/processes'
import { findFlexHubTopic, flexHubSearchEntry, matchesFlexHubReference } from '../../data/flexHubReference'
import { searchOzzieContent } from '../command/ozzieContentSearch'
import { commandResults } from '../command/commandSearch'
import { isUnverifiedParticipantSearch, normalizeSupportQuery } from '../command/supportSearchLanguage'
import '../knowledge/flexHubReference.css'
import { ProcessDrawer } from './ProcessDrawer'
import { LiveVisitors } from './LiveVisitors'
import { searchParticipantProcesses, searchProcesses } from './smartSearch'
import { approvedQuickAnswer } from './answerFirst'
import { buildSearchSuggestions, isRecordingPolicySearch, isRecordingSourceRelevant } from './searchSuggestions'
import { AnswerFirstCard } from './AnswerFirstCard'
import { CompactCallTracker } from './CompactCallTracker'
import { LiveCallFlow, LiveCallFlowDetails } from './LiveCallFlow'
import { CommonIssueDrawer } from './CommonIssueDrawer'
import { HostSupportDrawer } from './HostSupportDrawer'
import { HostLibrary } from './HostLibrary'
import { COMMON_ISSUE_ROUTES, routeById, searchCommonIssueRoutes } from './commonIssueRoutes'
import { FavoriteToggle } from '../favorites/FavoriteToggle'
import { useDialogFocus } from '../../lib/useDialogFocus'
import { ESCALATION_REQUIREMENTS, FAQ_ITEMS, ROADBLOCK_MATRIX, SUPPORT_HELPFUL_LINKS } from '../../data/supportReference'
import { HOST_GUIDED_ROUTES } from '../../data/hostGuidedRoutes'
import { HOST_ROADBLOCKS } from '../../data/arbitratorHostSupport'
import { DashboardWelcome } from '../dashboard/DashboardWelcome'
import { guidedRouteForHostTopic, hostFaqItems, hostProcesses, searchHostRoadblocks, searchHostTopics } from '../../data/hostExperience'

const NOOP = () => {}
const SEARCH_MODE_KEY = 'ozzie.answerFirst.mode.v1'
function initialSearchMode() {
  try { return window.localStorage.getItem(SEARCH_MODE_KEY) === 'classic' ? 'classic' : 'answers' }
  catch { return 'answers' }
}
function persistSearchMode(mode) {
  try { window.localStorage.setItem(SEARCH_MODE_KEY, mode) }
  catch { /* Navigation still works when local storage is disabled. */ }
}

const categories = [
  ['join', 'Joining Meetings', 'Links, waiting rooms, access errors'],
  ['audio', 'Audio & Microphone', 'Hear, speak, test, Bluetooth'],
  ['video', 'Camera & Video', 'Camera, self-view, video settings'],
  ['controls', 'Meeting Controls', 'Participants, icons, chat, reactions'],
  ['sharing', 'Screen Sharing', 'Share screen, desktop, content'],
  ['devices', 'Devices & App', 'Mobile, transfer, reinstall'],
  ['support', 'Support Boundaries', 'Locate → Describe → Guide → Confirm'],
]

const FASTEST_ROUTE_IDS = ['cant-join', 'waiting-entry', 'cant-hear', 'cant-be-heard', 'camera-not-working']
const SEARCH_CONTENT_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'flex', label: 'Flex Hub' },
  { id: 'training', label: 'Training' },
  { id: 'documents', label: 'Documents' },
  { id: 'updates', label: 'Updates' },
  { id: 'pages', label: 'Pages' },
]
function contentCategory(item) {
  if (item.kind === 'hub_reference') return 'flex'
  if (item.kind === 'training_section' || item.kind === 'video') return 'training'
  if (item.kind === 'source_document') return 'documents'
  if (item.kind === 'update') return 'updates'
  return 'pages'
}
const EMPTY_CALL_CONTEXT = { device: null, role: 'Host', hearingStatus: null, impact: null, status: null }

const categoryIconPaths = {
  join: 'M5 4h9v16H5z M14 12h6 M17 9l3 3-3 3 M9 12h.01',
  audio: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z M5 11a7 7 0 0 0 14 0 M12 18v3 M9 21h6',
  video: 'M4 6h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z M17 10l5-3v10l-5-3Z',
  controls: 'M4 6h5 M15 6h5 M12 3v6 M4 12h9 M17 12h3 M15 9v6 M4 18h3 M11 18h9 M9 15v6',
  sharing: 'M4 4h16v11H4z M8 20h8 M12 15v5 M12 11V6 M9 9l3-3 3 3',
  devices: 'M7 3h10v18H7z M10 6h4 M11 18h2',
  support: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M6 6l3 3 M15 15l3 3 M18 6l-3 3 M9 15l-3 3',
}


function CategoryIcon({ type }) {
  return <span className={`category-icon category-icon-${type}`} data-testid="category-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d={categoryIconPaths[type]} /></svg></span>
}

function FavoriteRouteCard({
  route,
  onOpen,
  favorite = false,
  busy = false,
  onToggleFavorite = () => {},
  fast = false,
  showType = false,
}) {
  return <article className="favorite-card-shell">
    <button type="button" className={`route-card${fast ? ' route-card-fast' : ''}`} onClick={onOpen}>
      {showType ? <span className="result-type-badge">Common Issue</span> : fast ? <span>{route.group}</span> : null}
      <strong>{route.title}</strong>
      <small>{route.subtitle}</small>
      <b>Open Quick Guide →</b>
    </button>
    <FavoriteToggle
      active={favorite}
      busy={busy}
      compact
      className="favorite-card-toggle"
      label={route.title}
      onToggle={onToggleFavorite}
    />
  </article>
}

function FavoriteProcessCard({
  process,
  onOpen,
  favorite = false,
  busy = false,
  onToggleFavorite = () => {},
}) {
  return <article className="favorite-card-shell">
    <button type="button" className="process-card" onClick={onOpen}>
      <small className="result-type-badge">Process Guide</small>
      <strong>{process.title}</strong>
      <span>{process.purpose}</span>
      <div className="process-meta">
        {process.images?.length > 0 && <span>{process.images.length} source {process.images.length === 1 ? 'page' : 'pages'}</span>}
        {process.visualReferences?.length > 0 && <span>{process.visualReferences.length} Zoom {process.visualReferences.length === 1 ? 'visual' : 'visuals'}</span>}
      </div>
      <b>Open process →</b>
    </button>
    <FavoriteToggle
      active={favorite}
      busy={busy}
      compact
      className="favorite-card-toggle"
      label={process.title}
      onToggle={onToggleFavorite}
    />
  </article>
}

export function Navigator({ theme = 'day', onThemeChange = () => {}, isAdmin = false, onOpenTraining = () => {}, onOpenGlobalResult = () => {}, onOpenFavorites = () => {}, onOpenFeedback = () => {}, onOpenUpdates = () => {}, profile = null, onOpenFlexHub = () => {}, onTrackEvent, onAddToDocumentation = null, onNewCall = () => {}, initialProcessId = null, initialCommonIssueId = null, initialRole = 'Host', commandLaunch = null, onCallerRoleChange = NOOP, onCommandConsumed = NOOP, onReportContextChange = () => {}, isFavorite = () => false, isFavoriteBusy = () => false, onToggleFavorite = () => {}, onResourceViewed = NOOP, onOpenDeviceSandbox = () => {} }) {
  const [category, setCategory] = useState(null)
  const [query, setQuery] = useState('')
  const [searchContentFilter, setSearchContentFilter] = useState('all')
  const [selected, setSelected] = useState(null)
  const [processLaunchContext, setProcessLaunchContext] = useState(null)
  const [selectedRoute, setSelectedRoute] = useState(null)
  const [selectedHostRoute, setSelectedHostRoute] = useState(null)
  const [selectedHostRoadblock, setSelectedHostRoadblock] = useState(null)
  const [callContext, setCallContext] = useState(() => ({ ...EMPTY_CALL_CONTEXT, role: initialRole }))
  const [commonIssueTab, setCommonIssueTab] = useState('Find the Right Guide')
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [activeSuggestion, setActiveSuggestion] = useState(-1)
  const [libraryTab, setLibraryTab] = useState('fastest')
  const [zoomLibraryTab, setZoomLibraryTab] = useState('fastest')
  const [faqFocusLabel, setFaqFocusLabel] = useState('')
  const [callFlowExpanded, setCallFlowExpanded] = useState(false)
  const [searchMode, setSearchMode] = useState(initialSearchMode)
  const [callStageIndex, setCallStageIndex] = useState(0)
  const [callTrackerMinimized, setCallTrackerMinimized] = useState(false)
  const [newCallConfirmOpen, setNewCallConfirmOpen] = useState(false)
  const newCallDialogRef = useRef(null)
  const searchInputRef = useRef(null)

  useDialogFocus(newCallDialogRef, newCallConfirmOpen, () => setNewCallConfirmOpen(false))

  useEffect(() => {
    if (!initialProcessId) return
    const process = PROCESSES.find(item => item.id === initialProcessId)
    if (!process) return
    setSelectedRoute(null)
    setProcessLaunchContext(null)
    setSelected(process)
    onResourceViewed('process', process.id)
    onTrackEvent?.({
      eventType: 'process_open',
      routeId: 'navigator',
      processId: process.id,
      categoryId: process.category,
      toolId: 'feedback_queue',
    })
  }, [initialProcessId, onResourceViewed, onTrackEvent])

  useEffect(() => {
    if (!initialCommonIssueId) return
    // Host shortcuts reuse the existing allowed common_issue Favorites type,
    // with a namespaced ID to avoid collisions with Participant routes.
    if (initialCommonIssueId.startsWith('host:')) {
      const topicId = initialCommonIssueId.slice('host:'.length)
      const route = guidedRouteForHostTopic(topicId)
      if (!route) return
      setSelected(null)
      setSelectedRoute(null)
      setSelectedHostRoadblock(null)
      setSelectedHostRoute(route)
      setCallContext(current => current.role === 'Host' && current.status === 'active'
        ? current
        : { ...current, role: 'Host', status: 'active' })
      return
    }
    if (initialCommonIssueId.startsWith('host-roadblock:')) {
      const roadblockId = initialCommonIssueId.slice('host-roadblock:'.length)
      const roadblock = HOST_ROADBLOCKS.find(item => item.id === roadblockId)
      if (!roadblock) return
      setSelected(null)
      setSelectedRoute(null)
      setSelectedHostRoute(null)
      setSelectedHostRoadblock(roadblock)
      setCallContext(current => current.role === 'Host' && current.status === 'active'
        ? current
        : { ...current, role: 'Host', status: 'active' })
      return
    }
    const route = routeById(initialCommonIssueId)
    if (!route) return
    setSelected(null)
    setSelectedRoute(route)
    setCommonIssueTab('Find the Right Guide')
    onResourceViewed('common_issue', route.id)
  }, [initialCommonIssueId, onResourceViewed])

  useEffect(() => {
    if (!commandLaunch?.id) return
    const role = commandLaunch.role === 'Participant' ? 'Participant' : 'Host'
    const { kind, id } = commandLaunch
    // Defend the caller-role boundary again at the actual launch site;
    // never trust a search result object as an authority to open a route.
    const process = kind === 'process' ? (role === 'Host' ? hostProcesses(PROCESSES) : PROCESSES).find(item => item.id === id) : null
    const issue = kind === 'issue' && role === 'Participant' ? routeById(id) : null
    const hostRoute = kind === 'host' && role === 'Host' ? guidedRouteForHostTopic(id) : null
    const roadblock = kind === 'roadblock' && role === 'Host' ? HOST_ROADBLOCKS.find(item => item.id === id) : null
    const approvedFaqs = role === 'Host' ? hostFaqItems(FAQ_ITEMS) : FAQ_ITEMS
    const faq = kind === 'faq' ? approvedFaqs.find(item => item.label === id) : null
    if (!process && !issue && !hostRoute && !roadblock && !faq) {
      onCommandConsumed()
      return
    }
    setCallContext(current => ({ ...current, role, status: faq ? current.status : 'active' }))
    onCallerRoleChange(role)
    setSelected(null)
    setSelectedRoute(null)
    setSelectedHostRoute(null)
    setSelectedHostRoadblock(null)
    setProcessLaunchContext(null)
    if (process) {
      setSelected(process)
      onResourceViewed('process', process.id)
    } else if (issue) {
      setSelectedRoute(issue)
      setCommonIssueTab('Find the Right Guide')
      onResourceViewed('common_issue', issue.id)
    } else if (hostRoute) {
      setSelectedHostRoute(hostRoute)
    } else if (roadblock) {
      setSelectedHostRoadblock(roadblock)
    } else if (faq) {
      setQuery('')
      setSuggestionsOpen(false)
      setLibraryTab('faq')
      setFaqFocusLabel(faq.label)
    }
    onCommandConsumed()
  }, [commandLaunch, onResourceViewed, onCallerRoleChange, onCommandConsumed])

  useEffect(() => {
    if (!faqFocusLabel || libraryTab !== 'faq') return undefined
    const frame = window.requestAnimationFrame(() => {
      const focusedCard = document.querySelector('.faq-command-target')
      focusedCard?.focus()
      focusedCard?.scrollIntoView?.({ block: 'center', behavior: 'auto' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [faqFocusLabel, libraryTab])

  useEffect(() => {
    const libraryTabLabels = { fastest: 'Fastest Routes', common: 'Common Issues', processes: 'Process Guides', faq: 'FAQ', roadblocks: 'Roadblock Matrix' }
    onReportContextChange({
      selected_tab: selectedRoute ? commonIssueTab : libraryTabLabels[libraryTab] || libraryTab,
      current_section: selectedHostRoute ? 'Host guided support drawer' : selectedHostRoadblock ? 'Host roadblock drawer' : selectedRoute ? 'Common Issue drawer' : selected ? 'Process Guide drawer' : category || null,
      active_device: callContext.device,
      active_caller_role: callContext.role,
      active_common_issue: selectedHostRoute ? `host:${selectedHostRoute.topicId}` : selectedHostRoadblock ? `host-roadblock:${selectedHostRoadblock.id}` : selectedRoute?.id ?? null,
      process_id: selected?.id ?? null,
      category_id: selectedRoute?.categoryId ?? selected?.category ?? category ?? null,
    })
  }, [libraryTab, commonIssueTab, callContext.device, callContext.role, selectedHostRoute, selectedHostRoadblock, selectedRoute, selected, category, onReportContextChange])

  const isHost = callContext.role === 'Host'
  const normalizedQuery = normalizeSupportQuery(query)
  const quickAnswer = useMemo(() => approvedQuickAnswer(normalizedQuery, { role: callContext.role }), [normalizedQuery, callContext.role])
  const approvedHostProcesses = useMemo(() => hostProcesses(PROCESSES), [])
  const participantSearchMatches = useMemo(() => normalizedQuery ? searchParticipantProcesses(PROCESSES, normalizedQuery) : [], [normalizedQuery])
  const participantRouteMatches = useMemo(() => normalizedQuery ? searchCommonIssueRoutes(normalizedQuery) : [], [normalizedQuery])
  const hostTopicMatches = useMemo(() => normalizedQuery ? searchHostTopics(normalizedQuery) : [], [normalizedQuery])
  const hostRoadblockMatches = useMemo(() => normalizedQuery ? searchHostRoadblocks(normalizedQuery) : [], [normalizedQuery])
  const hostProcessSearchMatches = useMemo(
    () => normalizedQuery ? searchProcesses(approvedHostProcesses, normalizedQuery).filter(process => !isRecordingPolicySearch(normalizedQuery) || isRecordingSourceRelevant(process)) : [],
    [normalizedQuery, approvedHostProcesses],
  )
  const searchMatches = useMemo(() => {
    const matches = isHost ? hostProcessSearchMatches : participantSearchMatches
    const broadBreakout = /^(?:meeting )?breakout(?: rooms?)?$/i.test(query.trim())
    if (!broadBreakout) return matches
    const priorityId = isHost ? 'managing-meeting-breakout-rooms' : 'participating-in-meeting-breakout-rooms'
    return [...matches].sort((left, right) => Number(right.id === priorityId) - Number(left.id === priorityId))
  }, [isHost, query, hostProcessSearchMatches, participantSearchMatches])
  const routeMatches = isHost ? [] : participantRouteMatches
  const processMatches = useMemo(() => {
    if (isHost) return searchMatches

    const processesById = new Map(PROCESSES.map(process => [process.id, process]))
    const related = routeMatches.flatMap(route => route.processIds ?? []).map(id => processesById.get(id)).filter(Boolean)
    const seen = new Set()
    return [...related, ...searchMatches].filter(process => {
      if (seen.has(process.id)) return false
      seen.add(process.id)
      return true
    })
  }, [isHost, routeMatches, searchMatches])

  const categoryProcesses = useMemo(() => {
    if (!category) return []
    const source = isHost ? approvedHostProcesses : PROCESSES
    return source.filter(process => process.category === category)
  }, [category, isHost, approvedHostProcesses])
  const fastestRoutes = useMemo(() => FASTEST_ROUTE_IDS.map(routeById).filter(Boolean), [])

  const globalResults = useMemo(() => {
    if (!normalizedQuery) return []
    const context = { role: callContext.role, isAdmin }
    const indexed = searchOzzieContent(normalizedQuery, { ...context, limit: 35 })
    const pages = commandResults(normalizedQuery, context).filter(item => item.kind === 'page' && item.id !== 'navigator')
    return [...indexed, ...pages]
      .filter((item,index,items) => items.findIndex(other => other.kind === item.kind && other.id === item.id) === index)
  }, [normalizedQuery, callContext.role, isAdmin])
  const filteredGlobalResults = globalResults
    .filter(item => searchContentFilter === 'all' || contentCategory(item) === searchContentFilter)
    .slice(0, 6)
  const hubTopic = isHost ? findFlexHubTopic(normalizedQuery) : null
  const hubMatch = isHost && (matchesFlexHubReference(normalizedQuery) || quickAnswer?.guide?.kind === 'flex_hub')
  const suggestions = normalizedQuery ? buildSearchSuggestions({
    query: normalizedQuery, isHost, quickAnswer, hubMatch, hubReference: flexHubSearchEntry(normalizedQuery),
    hostTopicMatches, hostRoadblockMatches, processMatches, routeMatches,
    globalResults: globalResults.slice(0, 6),
  }) : []
  const showSuggestions = suggestionsOpen && suggestions.length > 0

  function updateCallContext(patch = {}) {
    setCallContext(current => ({ ...current, ...patch, status: 'active' }))
  }

  function resolveCurrentCall() {
    setCallContext(current => ({ ...current, status: 'resolved' }))
  }

  function closeSelectedProcess() {
    setSelected(null)
    if (callContext.status === 'resolved') setCallContext({ ...EMPTY_CALL_CONTEXT })
  }

  function closeHostSupport() {
    setSelectedHostRoute(null)
    setSelectedHostRoadblock(null)
  }

  function confirmNewCall() {
    setSelected(null)
    setSelectedRoute(null)
    setSelectedHostRoute(null)
    setSelectedHostRoadblock(null)
    setProcessLaunchContext(null)
    setCallContext({ ...EMPTY_CALL_CONTEXT })
    setCommonIssueTab('Find the Right Guide')
    setQuery('')
    setSuggestionsOpen(false)
    setActiveSuggestion(-1)
    setCategory(null)
    setLibraryTab('fastest')
    setFaqFocusLabel('')
    setCallFlowExpanded(false)
    setCallStageIndex(0)
    setNewCallConfirmOpen(false)
    onNewCall?.()
    onTrackEvent?.({
      eventType: 'new_call_reset',
      routeId: 'navigator',
      toolId: 'new_call',
    })
  }

  function switchLibraryTab(nextTab) {
    setLibraryTab(nextTab)
    if (nextTab !== 'common') setZoomLibraryTab(nextTab)
    setCategory(null)
    setQuery('')
    setSuggestionsOpen(false)
    setActiveSuggestion(-1)
    onTrackEvent?.({ eventType: 'tool_open', routeId: 'navigator', toolId: `navigator_tab_${nextTab}` })
  }

  function openProcess(process, toolId = 'process_card', launchContext = null) {
    if (!process) return
    setSelectedRoute(null)
    setSelectedHostRoute(null)
    setSelectedHostRoadblock(null)
    setCommonIssueTab('Find the Right Guide')
    setProcessLaunchContext(launchContext)
    setCallContext(current => ({ ...current, status: 'active' }))
    setSelected(process)
    onResourceViewed('process', process.id)
    onTrackEvent?.({
      eventType: 'process_open',
      routeId: 'navigator',
      processId: process.id,
      categoryId: process.category,
      toolId,
    })
  }

  function openRoute(route, toolId = 'common_issue', contextPatch = null) {
    if (!route) return
    setSelected(null)
    setSelectedHostRoute(null)
    setSelectedHostRoadblock(null)
    setProcessLaunchContext(null)
    setCallContext(current => ({ ...current, ...(contextPatch || {}), status: 'active' }))
    setCommonIssueTab('Find the Right Guide')
    setSelectedRoute(route)
    onResourceViewed('common_issue', route.id)
    onTrackEvent?.({
      eventType: 'tool_open',
      routeId: 'navigator',
      categoryId: route.categoryId,
      toolId: `common_issue_${route.id}_${toolId}`,
    })
  }

  function openHostGuidedRoute(guidedRoute, toolId = 'host_route') {
    if (!guidedRoute) return
    setSelected(null)
    setSelectedRoute(null)
    setSelectedHostRoadblock(null)
    setProcessLaunchContext(null)
    setSelectedHostRoute(guidedRoute)
    setCallContext(current => ({ ...current, role: 'Host', status: 'active' }))
    onTrackEvent?.({
      eventType: 'tool_open',
      routeId: 'navigator',
      toolId: `host_route_${guidedRoute.id}_${toolId}`,
    })
  }

  function openHostTopic(topic, toolId = 'host_topic') {
    openHostGuidedRoute(guidedRouteForHostTopic(topic?.id), toolId)
  }

  function openHostRoadblock(roadblock, toolId = 'host_roadblock') {
    if (!roadblock) return
    setSelected(null)
    setSelectedRoute(null)
    setSelectedHostRoute(null)
    setProcessLaunchContext(null)
    setSelectedHostRoadblock(roadblock)
    setCallContext(current => ({ ...current, role: 'Host', status: 'active' }))
    onTrackEvent?.({
      eventType: 'tool_open',
      routeId: 'navigator',
      toolId: `host_roadblock_${roadblock.id}_${toolId}`,
    })
  }

  function selectCallerRole(role) {
    if (role === callContext.role) return
    setSelected(null)
    setSelectedRoute(null)
    setSelectedHostRoute(null)
    setSelectedHostRoadblock(null)
    setProcessLaunchContext(null)
    setCallContext(current => ({ ...current, role, status: current.status || null }))
    onCallerRoleChange(role)
    setFaqFocusLabel('')
    setQuery('')
    setSuggestionsOpen(false)
    setActiveSuggestion(-1)
    setCategory(null)
    onTrackEvent?.({
      eventType: 'caller_role_selected',
      routeId: 'navigator',
      toolId: `caller_role_${role.toLowerCase()}`,
    })
  }

  function openApprovedAnswerGuide(target) {
    if (!target?.kind || !target.id) return
    if (target.kind === 'flex_hub') {
      onOpenFlexHub(target.id)
    } else if (target.kind === 'host' && isHost) {
      openHostGuidedRoute(guidedRouteForHostTopic(target.id), 'answer_first')
    } else if (target.kind === 'route' && !isHost) {
      openRoute(routeById(target.id), 'answer_first')
    } else if (target.kind === 'faq') {
      const allowed = isHost ? hostFaqItems(FAQ_ITEMS) : FAQ_ITEMS
      if (!allowed.some(item => item.label === target.id)) return
      setLibraryTab('faq')
      setFaqFocusLabel(target.id)
      setQuery('')
      setSuggestionsOpen(false)
    }
  }

  function switchSearchMode() {
    const next = searchMode === 'answers' ? 'classic' : 'answers'
    setSearchMode(next)
    persistSearchMode(next)
    setSuggestionsOpen(false)
    setActiveSuggestion(-1)
    onTrackEvent?.({ eventType: 'tool_open', routeId: 'navigator', toolId: `search_mode_${next}` })
  }

  function selectSuggestion(suggestion) {
    if (suggestion.kind === 'approved_answer') openApprovedAnswerGuide(suggestion.answer?.guide)
    else if (suggestion.kind === 'flex_hub') onOpenFlexHub(quickAnswer?.guide?.kind === 'flex_hub' ? quickAnswer.guide.id : hubTopic?.id || null)
    else if (suggestion.kind === 'global') onOpenGlobalResult(suggestion.result)
    else if (suggestion.kind === 'host') openHostTopic(suggestion.topic, 'search_suggestion')
    else if (suggestion.kind === 'roadblock') openHostRoadblock(suggestion.roadblock, 'search_suggestion')
    else if (suggestion.kind === 'route') openRoute(suggestion.route, 'search_suggestion')
    else if (suggestion.process) openProcess(suggestion.process, 'search_suggestion')
    setSuggestionsOpen(false)
    setActiveSuggestion(-1)
  }

  function handleSearchKeyDown(event) {
    if (event.key === 'Escape') {
      setSuggestionsOpen(false)
      setActiveSuggestion(-1)
      return
    }
    if (!suggestions.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setSuggestionsOpen(true)
      setActiveSuggestion(current => current >= suggestions.length - 1 ? 0 : current + 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setSuggestionsOpen(true)
      setActiveSuggestion(current => current <= 0 ? suggestions.length - 1 : current - 1)
    } else if (event.key === 'Enter' && activeSuggestion >= 0) {
      event.preventDefault()
      selectSuggestion(suggestions[activeSuggestion])
    }
  }

  const callContextSummary = callContext.status
    ? [callContext.device, callContext.role === 'Host' ? 'Host / Arbitrator' : callContext.role].filter(Boolean).join(' · ')
    : 'Ready for a new caller'

  return <section className={`navigator${searchMode === "answers" ? " navigator-answer-first" : ""}`} id="navigator" aria-label="Support Navigator">
    <DashboardWelcome isAdmin={isAdmin} onOpenUpdates={onOpenUpdates} bannerOnly />
    <section className="navigator-top-workspace" aria-label="Live support workspace">
      <section className="smart-search-card" aria-labelledby="smart-search-title">
        <div className="smart-search-heading">
          <p className="eyebrow">Support workspace</p>
          <h1 id="smart-search-title">Find the next step</h1>
          <p>Search across Ozzie: support guides, Flex Hub, training videos, source documents, updates and workspace pages.</p>
        </div>

        <div className="smart-search-mode" role="group" aria-label="Search display preference">
          <button type="button" onClick={switchSearchMode} aria-pressed={searchMode === 'classic'}>
            {searchMode === 'answers' ? 'Switch to Classic Search' : 'Enable Answer-First Search'}
          </button>
          <small>{searchMode === 'answers' ? 'Verified quick guidance with full guides below' : 'Original Ozzie search results; saved on this device'}</small>
        </div>
        <div className="search-combobox" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) { setSuggestionsOpen(false); setActiveSuggestion(-1) } }}>
          <svg className="smart-search-icon" aria-hidden="true" viewBox="0 0 24 24" focusable="false">
            <circle cx="11" cy="11" r="7" />
            <path d="m16.2 16.2 4.3 4.3" />
          </svg>
          <input
            ref={searchInputRef}
            role="combobox"
            aria-label="Search support processes"
            aria-autocomplete="list"
            aria-controls="support-search-suggestions"
            aria-expanded={showSuggestions}
            aria-activedescendant={showSuggestions && activeSuggestion >= 0 ? `support-search-option-${activeSuggestion}` : undefined}
            value={query}
            onFocus={() => { if (query.trim()) setSuggestionsOpen(true) }}
            onKeyDown={handleSearchKeyDown}
            onChange={event => {
              const nextQuery = event.target.value
              setQuery(nextQuery)
              setCategory(null)
              setSuggestionsOpen(Boolean(nextQuery.trim()))
              setActiveSuggestion(-1)
            }}
            placeholder="Try: mic not working, Verbit, transcript, saved notes, video training…"
          />
          {showSuggestions && <div className="search-suggestions" id="support-search-suggestions" role="listbox" aria-label="Search suggestions">
            {suggestions.map((suggestion, index) => {
              const item = suggestion.answer || suggestion.reference || suggestion.topic || suggestion.roadblock || suggestion.route || suggestion.process || suggestion.result
              const isIssue = ['approved_answer', 'host', 'route'].includes(suggestion.kind)
              const description = suggestion.kind === 'global' ? item.description : suggestion.kind === 'approved_answer' ? item.answer : suggestion.kind === 'flex_hub' ? item.purpose : suggestion.kind === 'host'
                ? 'Host / Arbitrator guided troubleshooting'
                : suggestion.kind === 'roadblock'
                  ? item.trigger
                  : suggestion.kind === 'route'
                    ? item.subtitle
                    : item.purpose
              const categoryLabel = suggestion.kind === 'global' ? item.category : suggestion.kind === 'approved_answer' ? 'Approved Answer' : suggestion.kind === 'flex_hub' ? 'Knowledge Reference' : suggestion.kind === 'host'
                ? 'Host Guide'
                : suggestion.kind === 'roadblock'
                  ? 'Tier 1 Roadblock'
                  : suggestion.kind === 'route'
                    ? 'Common Issue'
                    : 'Process Guide'
              return <button
                type="button"
                role="option"
                id={`support-search-option-${index}`}
                className={`search-suggestion${isIssue ? ' search-suggestion-route' : ''}`}
                aria-selected={activeSuggestion === index}
                tabIndex={-1}
                key={`${suggestion.kind}-${item.id}`}
                onMouseMove={() => setActiveSuggestion(index)}
                onClick={() => selectSuggestion(suggestion)}
              >
                <span className="search-suggestion-copy"><strong>{suggestion.kind === 'approved_answer' ? item.heading : item.title}</strong><small>{description}</small></span>
                <span className="search-suggestion-category">{categoryLabel}</span>
              </button>
            })}
          </div>}
        </div>

        {globalResults.length > 0 && <section className="ozzie-all-results" aria-label="More matches across Ozzie">
          <h3>Other matches across Ozzie</h3>
          <div className="smart-search-examples" role="group" aria-label="Filter other matches across Ozzie">
            <span>Show</span>
            {SEARCH_CONTENT_FILTERS.map(filter => <button type="button" key={filter.id}
              aria-pressed={searchContentFilter === filter.id}
              onClick={() => setSearchContentFilter(filter.id)}>{filter.label}</button>)}
          </div>
          {filteredGlobalResults.length > 0
            ? <div className="ozzie-all-result-list">{filteredGlobalResults.map(item => <button type="button" key={`${item.kind}-${item.id}`} onClick={() => onOpenGlobalResult(item)}>
              <span><strong>{item.title}</strong><small>{item.category} · {item.description}</small></span><span aria-hidden="true">→</span>
            </button>)}</div>
            : <p className="answer-first-disclaimer">No matches in this reference category. <button type="button" onClick={() => setSearchContentFilter('all')}>Show all results</button></p>}
        </section>}
        {hubMatch && <div className="hub-search-action"><button type="button" onClick={onOpenFlexHub}>Flex Arbitration Hub Reference — open the approved PMI, onboarding, scheduling, and recording rules →</button></div>}
        <div className="smart-search-examples" aria-label="Example searches">
          <span>Try</span>
          {(isHost ? ['no host controls', 'cant share', 'mic not working', 'stop recording'] : ['cant share', 'cant find chat', 'waiting for host']).map(example => <button
            type="button"
            key={example}
            onClick={() => {
              setQuery(example)
              setCategory(null)
              setSuggestionsOpen(true)
              setActiveSuggestion(-1)
            }}
          >{example}</button>)}
        </div>

        {searchMode === 'answers' && quickAnswer && <AnswerFirstCard answer={quickAnswer} onOpenGuide={openApprovedAnswerGuide} />}
        {searchMode === 'answers' && !quickAnswer && query.trim().length >= 12 &&
          ((!isHost && isUnverifiedParticipantSearch(normalizedQuery)) ||
            (!hostTopicMatches.length && !hostRoadblockMatches.length && !routeMatches.length && !processMatches.length)) &&
          <p className="answer-first-disclaimer answer-first-no-match">
            No verified quick answer for this wording yet. Related references are not a substitute for an approved caller procedure. Try a shorter symptom or topic; if the guide is missing, <button type="button" onClick={onOpenFeedback}>report missing information</button>.
          </p>}

        <span className="sr-only" role="status" aria-live="polite">{query.trim() ? (isHost ? `${hostTopicMatches.length} Host ${hostTopicMatches.length === 1 ? 'route' : 'routes'}, ${hostRoadblockMatches.length} ${hostRoadblockMatches.length === 1 ? 'roadblock' : 'roadblocks'}, and ${processMatches.length} approved ${processMatches.length === 1 ? 'Process Guide' : 'Process Guides'}.` : `${routeMatches.length} common issue ${routeMatches.length === 1 ? 'route' : 'routes'} and ${processMatches.length} related ${processMatches.length === 1 ? 'Process Guide' : 'Process Guides'}.`) : ''}</span>
      </section>

      <LiveCallFlow
        expanded={callFlowExpanded}
        onExpandedChange={setCallFlowExpanded}
      />
    </section>

    <div className="home-utilities-row" aria-label="Home display controls">
      <div className="home-appearance-toggle" role="group" aria-label="Display mode">
        <button type="button" aria-label="Day Mode" title="Day Mode" aria-pressed={theme === 'day'} onClick={() => onThemeChange('day')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M19.07 4.93l-1.41 1.41M6.34 17.66l-1.41 1.41"/></svg>
          <span>Day</span>
        </button>
        <button type="button" aria-label="Night Mode" title="Night Mode" aria-pressed={theme === 'night'} onClick={() => onThemeChange('night')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 14.3A9 9 0 0 1 9.7 3.2 9 9 0 1 0 20.8 14.3Z"/></svg>
          <span>Night</span>
        </button>
      </div>
      {isAdmin && <LiveVisitors />}
    </div>
    <section className="navigator-session-bar" aria-label="Current call session">
      <div>
        <small>Current call</small>
        <strong>{callContextSummary}</strong>
      </div>
      <div className="navigator-role-switch" aria-label="Caller role">
        <span>Caller role</span>
        <div>
          <button type="button" aria-pressed={callContext.role === 'Host'} onClick={() => selectCallerRole('Host')}>Host / Arbitrator</button>
          <button type="button" aria-pressed={callContext.role === 'Participant'} onClick={() => selectCallerRole('Participant')}>Participant</button>
        </div>
      </div>
      {callContext.status === 'active' && <button type="button" className="navigator-new-call-button" onClick={() => setNewCallConfirmOpen(true)}>
        New Call
      </button>}
    </section>

    {callFlowExpanded && <LiveCallFlowDetails onClose={() => setCallFlowExpanded(false)} />}

    <section className="navigator-library" aria-label="Navigator library">
      <div className="navigator-library-tabs navigator-support-areas" role="tablist" aria-label="Support areas">
        <button type="button" role="tab" aria-selected={libraryTab === 'common'} aria-controls="navigator-library-panel" onClick={() => switchLibraryTab('common')}>Common Issues</button>
        <button type="button" role="tab" aria-selected={libraryTab !== 'common'} aria-controls="navigator-library-panel" onClick={() => switchLibraryTab(zoomLibraryTab)}>Zoom Troubleshooting</button>
        <button type="button" role="tab" aria-selected={false} onClick={() => onOpenFlexHub(null)}>Flex Arbitration Hub</button>
      </div>
      {libraryTab !== 'common' && <div className="navigator-library-tabs navigator-zoom-subtabs" role="tablist" aria-label="Navigator views">
        <button type="button" role="tab" aria-selected={libraryTab === 'fastest'} aria-controls="navigator-library-panel" onClick={() => switchLibraryTab('fastest')}>Fastest Routes</button>
        <button type="button" role="tab" aria-selected={libraryTab === 'processes'} aria-controls="navigator-library-panel" onClick={() => switchLibraryTab('processes')}>Process Guides</button>
        <button type="button" role="tab" aria-selected={libraryTab === 'faq'} aria-controls="navigator-library-panel" onClick={() => switchLibraryTab('faq')}>FAQ</button>
        <button type="button" role="tab" aria-selected={libraryTab === 'roadblocks'} aria-controls="navigator-library-panel" onClick={() => switchLibraryTab('roadblocks')}>Roadblock Matrix</button>
      </div>}

      <div id="navigator-library-panel" className="navigator-tab-panel" role="tabpanel">
        {isHost ? <HostLibrary
          libraryTab={libraryTab}
          query={query}
          topicMatches={hostTopicMatches}
          roadblockMatches={hostRoadblockMatches}
          processMatches={processMatches}
          processes={PROCESSES}
          faqItems={FAQ_ITEMS}
          focusFaqLabel={faqFocusLabel}
          onOpenTopic={topic => openHostTopic(topic, 'host_library')}
          onOpenRoadblock={roadblock => openHostRoadblock(roadblock, 'host_library')}
          onOpenProcess={process => openProcess(process, 'host_process')}
          isFavorite={isFavorite}
          isFavoriteBusy={isFavoriteBusy}
          onToggleFavorite={onToggleFavorite}
        /> : query.trim() ? <section id="search-results" className="combined-search-results" aria-live="polite">
          <div className="search-results-heading">
            <p className="eyebrow">Smart Search</p>
            <h2>Results for “{query}”</h2>
            <p>Common caller issues are shown first. Approved Process Guides remain available underneath for the full procedure.</p>
          </div>

          <section className="search-result-block" aria-labelledby="common-search-heading">
            <div className="search-result-block-heading">
              <h3 id="common-search-heading">Common Issues</h3>
              <span>{routeMatches.length}</span>
            </div>
            {routeMatches.length > 0 ? <div className="route-browser-grid">
              {routeMatches.map(route => <FavoriteRouteCard
                key={route.id}
                route={route}
                showType
                onOpen={() => openRoute(route, 'search_result')}
                favorite={isFavorite('common_issue', route.id)}
                busy={isFavoriteBusy('common_issue', route.id)}
                onToggleFavorite={() => onToggleFavorite('common_issue', route.id)}
              />)}
            </div> : <div className="navigator-empty-state">No reviewed Common Issue route matches this search yet.</div>}
          </section>

          <section className="search-result-block" aria-labelledby="process-search-heading">
            <div className="search-result-block-heading">
              <h3 id="process-search-heading">Process Guides</h3>
              <span>{processMatches.length}</span>
            </div>
            {processMatches.length > 0 ? <div className="process-grid">
              {processMatches.map(process => <FavoriteProcessCard
                key={process.id}
                process={process}
                onOpen={() => openProcess(process, 'search_result')}
                favorite={isFavorite('process', process.id)}
                busy={isFavoriteBusy('process', process.id)}
                onToggleFavorite={() => onToggleFavorite('process', process.id)}
              />)}
            </div> : <div className="navigator-empty-state">No approved Process Guide matches this search.</div>}
          </section>
        </section> : <>
          {libraryTab === 'fastest' && <section aria-labelledby="fastest-routes-heading">
            <p className="eyebrow">Live-call shortcuts</p>
            <h2 id="fastest-routes-heading">Fastest Routes</h2>
            <p className="navigator-tab-intro">Keep the original high-frequency routes one click away. Start with the caller’s symptom, not a document title.</p>
            <div className="fastest-route-grid">
              {fastestRoutes.map(route => <FavoriteRouteCard
                key={route.id}
                route={route}
                fast
                onOpen={() => openRoute(route, 'fastest_route')}
                favorite={isFavorite('common_issue', route.id)}
                busy={isFavoriteBusy('common_issue', route.id)}
                onToggleFavorite={() => onToggleFavorite('common_issue', route.id)}
              />)}
            </div>
          </section>}

          {libraryTab === 'common' && <section aria-labelledby="common-issues-heading">
            <p className="eyebrow">Browse by caller language</p>
            <h2 id="common-issues-heading">Common Issues</h2>
            <p className="navigator-tab-intro">All reviewed live-call routes, grouped by what the caller is experiencing.</p>
            <div className="common-issue-browser">
              {[...new Set(COMMON_ISSUE_ROUTES.map(route => route.group))].map(group => <section className="route-group" key={group}>
                <h3>{group}</h3>
                <div className="route-browser-grid">
                  {COMMON_ISSUE_ROUTES.filter(route => route.group === group).map(route => <FavoriteRouteCard
                    key={route.id}
                    route={route}
                    onOpen={() => openRoute(route, 'common_issues_tab')}
                    favorite={isFavorite('common_issue', route.id)}
                    busy={isFavoriteBusy('common_issue', route.id)}
                    onToggleFavorite={() => onToggleFavorite('common_issue', route.id)}
                  />)}
                </div>
              </section>)}
            </div>
          </section>}

          {libraryTab === 'faq' && <section className="support-reference-view faq-compact-view" aria-labelledby="support-faq-heading">
            <p className="eyebrow">Need to know</p>
            <h2 id="support-faq-heading">Need to Know / FAQ</h2>
            <p className="navigator-tab-intro">Quick reference for the account and meeting behaviors agents are most likely to explain during an arbitrator support call.</p>
            <div className="support-faq-grid">
              {[...FAQ_ITEMS].sort((a,b) => Number(b.label === faqFocusLabel) - Number(a.label === faqFocusLabel)).map(item => <article
                className={`support-reference-card ${item.label === faqFocusLabel ? 'faq-command-target' : ''}`}
                tabIndex={item.label === faqFocusLabel ? -1 : undefined}
                key={item.label}>
                <h3>{item.label}</h3>
                <p>{item.answer}</p>
                {item.points?.length > 0 && <ul>
                  {item.points.map(point => <li key={point}>{point}</li>)}
                </ul>}
              </article>)}
            </div>
            <aside className="support-helpful-links" aria-labelledby="support-links-heading">
              <div>
                <p className="eyebrow">Official resource</p>
                <h3 id="support-links-heading">Helpful links</h3>
              </div>
              {SUPPORT_HELPFUL_LINKS.map(link => <a key={link.url} href={link.url} target="_blank" rel="noreferrer">{link.label} ↗</a>)}
            </aside>
          </section>}

          {libraryTab === 'roadblocks' && <section className="support-reference-view" aria-labelledby="roadblock-matrix-heading">
            <p className="eyebrow">Tier 1 boundaries & handoff</p>
            <h2 id="roadblock-matrix-heading">Roadblock Matrix</h2>
            <p className="navigator-tab-intro">Use this when a boundary is identified at any point. Confirm what Tier 1 can do, the correct next action or referral, and the suggested language to use.</p>

            <div className="roadblock-matrix" role="table" aria-label="Roadblock Matrix">
              <div className="roadblock-matrix-header" role="row">
                <span role="columnheader">Roadblock</span>
                <span role="columnheader">Agent Boundary</span>
                <span role="columnheader">Next Step / Contact</span>
                <span role="columnheader">Suggested Agent Language</span>
              </div>
              {ROADBLOCK_MATRIX.map(item => <article className="roadblock-matrix-row" role="row" key={item.roadblock}>
                <div role="cell">
                  <span className="roadblock-cell-label">Roadblock</span>
                  <strong>{item.roadblock}</strong>
                </div>
                <div role="cell">
                  <span className="roadblock-cell-label">Agent Boundary</span>
                  <p>{item.boundary}</p>
                </div>
                <div role="cell">
                  <span className="roadblock-cell-label">Next Step / Contact</span>
                  <p>{item.contact}</p>
                </div>
                <div role="cell">
                  <span className="roadblock-cell-label">Suggested Agent Language</span>
                  <p className="roadblock-script">“{item.language}”</p>
                </div>
              </article>)}
            </div>

            <section className="escalation-reference" aria-labelledby="escalation-reference-heading">
              <div className="escalation-reference-heading">
                <p className="eyebrow">Escalation checklist</p>
                <h3 id="escalation-reference-heading">When submitting an Alaga escalation</h3>
                <p>Provide the required information from the approved support-boundary process so the next reviewer has the context needed to continue.</p>
              </div>
              <div className="escalation-requirements-grid">
                {ESCALATION_REQUIREMENTS.map(item => <article key={item.label}>
                  <strong>{item.label}</strong>
                  <p>{item.detail}</p>
                </article>)}
              </div>
            </section>
          </section>}

          {libraryTab === 'processes' && <section aria-labelledby="process-guides-heading">
            <p className="eyebrow">Approved documentation</p>
            <h2 id="process-guides-heading">Process Guides</h2>
            <p className="navigator-tab-intro">Browse the approved internal procedures by support area. These remain the full-process reference behind the faster Common Issue routes.</p>
            <div className="category-grid">{categories.map(([id,name,description])=><button key={id} aria-pressed={category === id} onClick={()=>{setCategory(id);onTrackEvent?.({eventType:'category_open',routeId:'navigator',categoryId:id})}}><CategoryIcon type={id} /><strong>{name}</strong><span>{description}</span></button>)}</div>
            {category && <section className="process-guide-results" aria-live="polite">
              <div className="search-result-block-heading">
                <h3>{categories.find(c=>c[0]===category)?.[1]}</h3>
                <span>{categoryProcesses.length}</span>
              </div>
              <div className="process-grid">{categoryProcesses.map(process => <FavoriteProcessCard
                key={process.id}
                process={process}
                onOpen={() => openProcess(process, 'process_card')}
                favorite={isFavorite('process', process.id)}
                busy={isFavoriteBusy('process', process.id)}
                onToggleFavorite={() => onToggleFavorite('process', process.id)}
              />)}</div>
            </section>}
          </section>}
        </>}
      </div>
    </section>
    <DashboardWelcome
      hideBanner
      username={profile?.username || ''}
      roleLabel={isAdmin ? 'Admin' : profile?.workspace_role === 'lead' ? 'Lead' : 'Member'}
      isAdmin={isAdmin}
      onOpenFeedback={onOpenFeedback}
      onOpenUpdates={onOpenUpdates}
      onSearch={() => searchInputRef.current?.focus()}
      onOpenTraining={onOpenTraining}
      onOpenFavorites={onOpenFavorites}
    />
    <section className="home-sandbox-launch" aria-labelledby="home-sandbox-title">
      <div className="home-sandbox-copy">
        <p className="eyebrow">Interactive practice</p>
        <h2 id="home-sandbox-title">Zoom Training Environment</h2>
        <p>Open the Windows practice environment directly from your Dashboard.</p>
      </div>
      <button type="button" onClick={onOpenDeviceSandbox}>
        Open Zoom Training Environment <span aria-hidden="true">→</span>
      </button>
    </section>

    {selectedHostRoute && <HostSupportDrawer
      callTracker={searchMode === 'answers' ? <CompactCallTracker placement="drawer" index={callStageIndex} onChange={setCallStageIndex} minimized={callTrackerMinimized} onMinimizedChange={setCallTrackerMinimized} /> : null}
      route={selectedHostRoute}
      initialDevice={callContext.device}
      onClose={closeHostSupport}
      onOpenGuidedRoute={routeId => openHostGuidedRoute(HOST_GUIDED_ROUTES.find(item => item.id === routeId), 'guided_redirect')}
      onContextChange={updateCallContext}
      onAddToDocumentation={onAddToDocumentation}
      onTrackEvent={onTrackEvent}
    />}
    {selectedHostRoadblock && <HostSupportDrawer
      callTracker={searchMode === 'answers' ? <CompactCallTracker placement="drawer" index={callStageIndex} onChange={setCallStageIndex} minimized={callTrackerMinimized} onMinimizedChange={setCallTrackerMinimized} /> : null}
      roadblock={selectedHostRoadblock}
      initialDevice={callContext.device}
      onClose={closeHostSupport}
      onContextChange={updateCallContext}
      onAddToDocumentation={onAddToDocumentation}
      onTrackEvent={onTrackEvent}
    />}
    {selected&&<ProcessDrawer
      callTracker={searchMode === 'answers' ? <CompactCallTracker placement="drawer" index={callStageIndex} onChange={setCallStageIndex} minimized={callTrackerMinimized} onMinimizedChange={setCallTrackerMinimized} /> : null}
      process={selected}
      onClose={closeSelectedProcess}
      onOpenTraining={onOpenTraining}
      initialDevice={processLaunchContext?.device ?? null}
      initialRole={processLaunchContext?.role ?? callContext.role ?? null}
      initialSourceRouteId={processLaunchContext?.sourceRouteId ?? null}
      onOpenRoute={(routeId, contextPatch)=>openRoute(routeById(routeId),'guided_process_next',contextPatch)}
      onContextChange={updateCallContext}
      onCallResolved={resolveCurrentCall}
      onAddToDocumentation={onAddToDocumentation}
      onTrackEvent={onTrackEvent}
      isFavorite={isFavorite('process', selected.id)}
      favoriteBusy={isFavoriteBusy('process', selected.id)}
      onToggleFavorite={() => onToggleFavorite('process', selected.id)}
    />}
    {newCallConfirmOpen && <div className="modal-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && setNewCallConfirmOpen(false)}>
      <section
        ref={newCallDialogRef}
        tabIndex={-1}
        className="new-call-confirmation"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-call-confirmation-title"
      >
        <p className="eyebrow">Start fresh</p>
        <h2 id="new-call-confirmation-title">Start a new call?</h2>
        <p>This clears the current device, active troubleshooting path, search, and any unsaved Call Documentation draft. Caller role resets to Host / Arbitrator.</p>
        <p><strong>Saved notes are not deleted.</strong> Favorites, training progress, and workspace settings also stay unchanged.</p>
        <div className="dialog-actions">
          <button type="button" onClick={() => setNewCallConfirmOpen(false)}>Cancel</button>
          <button type="button" className="primary-action" onClick={confirmNewCall}>Start New Call</button>
        </div>
      </section>
    </div>}

    {selectedRoute&&<CommonIssueDrawer
      callTracker={searchMode === 'answers' ? <CompactCallTracker placement="drawer" index={callStageIndex} onChange={setCallStageIndex} minimized={callTrackerMinimized} onMinimizedChange={setCallTrackerMinimized} /> : null}
      route={selectedRoute}
      callContext={callContext}
      onClose={()=>setSelectedRoute(null)}
      onOpenRoute={routeId=>openRoute(routeById(routeId),'redirect')}
      onOpenProcess={(processId, launchContext)=>openProcess(PROCESSES.find(process=>process.id===processId),'common_issue_recommended_process',launchContext)}
      onContextChange={updateCallContext}
      onTabChange={setCommonIssueTab}
      onTrackEvent={onTrackEvent}
      isFavorite={isFavorite('common_issue', selectedRoute.id)}
      favoriteBusy={isFavoriteBusy('common_issue', selectedRoute.id)}
      onToggleFavorite={() => onToggleFavorite('common_issue', selectedRoute.id)}
    />}
    {searchMode === 'answers' && !selected && !selectedRoute && !selectedHostRoute && !selectedHostRoadblock && !newCallConfirmOpen
      && <CompactCallTracker placement="home" index={callStageIndex} onChange={setCallStageIndex} minimized={callTrackerMinimized} onMinimizedChange={setCallTrackerMinimized} />}
  </section>
}
