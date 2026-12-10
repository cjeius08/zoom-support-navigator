export const FEEDBACK_PAGE_LABELS = {
  navigator: 'Navigator',
  favorites: 'Favorites',
  training: 'Training & Resources',
  updates: 'What’s New / Updates',
  feedback: 'Feedback',
  admin: 'Admin Home',
  team: 'Team Management',
  usage: 'Usage Analytics',
  feedback_queue: 'Feedback Queue',
  process_documents: 'Process Documents',
  flex_hub: 'Flex Hub',
  team_updates: 'Team Updates',
  notifications: 'Notifications',
  my_saved_notes: 'My Saved Notes',
  saved_notes: 'Saved Notes',
  lead_workspace: 'Lead Workspace',
  avatar_library: 'Avatar Library',
  weekly_pulse: 'Weekly Pulse',
  agent_pilot: 'Agent Experience Lab',
}

export function buildGlobalFeedbackContext(currentView, reportContext = {}) {
  const safeWindow = typeof window === 'undefined' ? null : window
  const safeNavigator = typeof navigator === 'undefined' ? null : navigator
  // Explicit metadata from the active guide only. Never scrape caller inputs,
  // call notes, page text, or form values.
  const drawer = currentView === 'navigator' && typeof document !== 'undefined'
    ? Array.from(document.querySelectorAll('.process-drawer[data-feedback-section]')).at(-1)?.dataset
    : null

  return {
    route_id: currentView || 'unknown',
    page_label: FEEDBACK_PAGE_LABELS[currentView] || currentView || 'Unknown page',
    process_id: reportContext.process_id || null,
    category_id: reportContext.category_id || null,
    selected_tab: drawer?.feedbackTab || reportContext.selected_tab || null,
    current_section: drawer?.feedbackSection || reportContext.current_section || null,
    active_device: drawer ? drawer.feedbackDevice || null : reportContext.active_device || null,
    active_caller_role: reportContext.active_caller_role || null,
    active_common_issue: reportContext.active_common_issue || null,
    page_path: safeWindow?.location?.pathname || null,
    page_hash: safeWindow?.location?.hash || null,
    viewport_width: Number.isFinite(safeWindow?.innerWidth) ? safeWindow.innerWidth : null,
    viewport_height: Number.isFinite(safeWindow?.innerHeight) ? safeWindow.innerHeight : null,
    browser_user_agent: safeNavigator?.userAgent ? String(safeNavigator.userAgent).slice(0, 1000) : null,
    client_reported_at: new Date().toISOString(),
  }
}
