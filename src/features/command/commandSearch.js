import { FAQ_ROLE_COVERAGE } from '../../data/supportRoleCoverage'
import { approvedQuickAnswer } from '../navigator/answerFirst'
import { findFlexHubTopic, matchesFlexHubReference } from '../../data/flexHubReference'
import { PROCESSES } from '../../data/processes'
import { FAQ_ITEMS } from '../../data/supportReference'
import { hostFaqItems, hostProcesses, hostFastestTopics, searchHostTopics, searchHostRoadblocks } from '../../data/hostExperience'
import { searchParticipantProcesses, searchProcesses, normalizeSearchText } from '../navigator/smartSearch'
import { searchCommonIssueRoutes } from '../navigator/commonIssueRoutes'
import { searchOzzieContent } from './ozzieContentSearch'
import { normalizeSupportQuery } from './supportSearchLanguage'

const PAGES = [
  { id: 'navigator', title: 'Dashboard & Smart Search', description: 'Search approved Zoom support and start a call', keywords: 'home smart search find help' },
  { id: 'favorites', title: 'Favorites', description: 'Your saved support references', keywords: 'saved guides bookmark star' },
  { id: 'my_saved_notes', title: 'My Saved Notes', description: 'Your saved notes and follow-ups', keywords: 'call notes follow up documentation' },
  { id: 'training', title: 'Training & Resources', description: 'Guides, lessons and practice environments', keywords: 'Zoom sandbox device scripts training' },
  { id: 'process_documents', title: 'Process Documents', description: 'Official process source pages', keywords: 'source library process' },
  { id: 'flex_hub', title: 'Flex Arbitration Hub', description: 'Onboarding, scheduling and program references', keywords: 'PMI meeting rules credentials' },
  { id: 'updates', title: 'What’s New / Updates', description: 'Recent Ozzie improvements', keywords: 'changes announcements release' },
  { id: 'notifications', title: 'Notifications', description: 'Unread feedback replies and private messages', keywords: 'notifications bell inbox unread' },
  { id: 'feedback', title: 'Submit Feedback', description: 'Report a problem or suggest an improvement', keywords: 'bug issue report' },
  { id: 'team_updates', title: 'Team Updates', description: 'Published announcements, personal coaching and process suggestions', keywords: 'team announcements coaching follow ups suggestions' },
  { id: 'lead_workspace', title: 'Lead Workspace', description: 'Authorized team oversight', leadOnly: true, keywords: 'team activity lead oversight usage call notes feedback announcements' },
  { id: 'agent_pilot', title: 'Agent Experience Lab', description: 'Admin-only agent workflow pilot', adminOnly: true, keywords: 'assistant practice call search insights process acknowledgment productivity workspace' },
  { id: 'weekly_pulse', title: 'Weekly Pulse', description: 'Five-question admin practice pilot', adminOnly: true, keywords: 'weekly pulse quiz knowledge challenge' },
  { id: 'admin', title: 'Admin Home', description: 'Workspace administration', adminOnly: true, keywords: 'manage admin' },
  { id: 'team', title: 'Team Management', description: 'User roles and account management', adminOnly: true, keywords: 'users leads agents access' },
  { id: 'saved_notes', title: 'All Saved Notes', description: 'Admin-only team notes and follow-ups', adminOnly: true, keywords: 'team call notes' },
  { id: 'usage', title: 'Usage Analytics', description: 'Admin-only usage reporting', adminOnly: true, keywords: 'report traffic activity' },
  { id: 'feedback_queue', title: 'Feedback Queue', description: 'Review feedback reports', adminOnly: true, keywords: 'manage feedback' },
  { id: 'avatar_library', title: 'Avatar Library', description: 'Manage approved profile avatars', adminOnly: true, keywords: 'images admin' },
]

function matchesText(query, text) {
  const words = normalizeSearchText(query).split(' ').filter(Boolean)
  const haystack = normalizeSearchText(text)
  return words.length > 0 && words.every(word => haystack.includes(word))
}

function pageResult(page) {
  return { kind: 'page', id: page.id, title: page.title, description: page.description, category: 'Workspace', role: null }
}

function faqMatches(query, role) {
  const items = role === 'Host' ? hostFaqItems(FAQ_ITEMS) : FAQ_ITEMS
  return items
    .filter(item => role === 'Host' || !FAQ_ROLE_COVERAGE.some(coverage => coverage.label === item.label && coverage.classification === 'host-priority'))
    .filter(item => matchesText(query, [item.label, item.answer, ...(item.points || [])].join(' ')))
    .sort((left,right) => Number(matchesText(query, right.label)) - Number(matchesText(query, left.label)))
    .slice(0, 3)
    .map(item => ({ kind: 'faq', id: item.label, title: item.label, description: item.answer, category: 'Approved FAQ', role }))
}

export function commandQuickLinks(isAdmin = false, role = 'Host', isLead = false) {
  const pages = ['navigator','favorites','my_saved_notes','training','feedback']
  const commands = PAGES.filter(p => pages.includes(p.id) || (isAdmin && p.id === 'team') || ((isAdmin || isLead) && p.id === 'lead_workspace')).map(pageResult)
  if (role === 'Host') {
    const topic = hostFastestTopics()[0]
    if (topic) commands.splice(1, 0, { kind: 'host', id: topic.id, title: topic.title, description: 'Approved Host / Arbitrator route', category: 'Host guided support', role })
  }
  return commands.slice(0, 7)
}

export function commandResults(query, { role = 'Host', isAdmin = false, isLead = false } = {}) {
  const clean = normalizeSupportQuery(query)
  if (!clean) return commandQuickLinks(isAdmin, role, isLead)
  const allowedPages = PAGES.filter(page => (!page.adminOnly || isAdmin) && (!page.leadOnly || isAdmin || isLead))
  const pages = allowedPages
    .filter(page => matchesText(clean, [page.title,page.description,page.keywords].join(' ')))
    .slice(0, 3).map(pageResult)

  const hostMode = role === 'Host'
  const hostRoutes = hostMode ? searchHostTopics(clean).slice(0, 4).map(topic => ({
    kind: 'host', id: topic.id, title: topic.title,
    description: topic.group + ' · Approved Host / Arbitrator guided support',
    category: 'Host guide', role: 'Host',
  })) : []
  const roadblocks = hostMode ? searchHostRoadblocks(clean).slice(0, 2).map(item => ({
    kind: 'roadblock', id: item.id, title: item.title,
    description: item.trigger, category: 'Host Tier 1 boundary', role: 'Host',
  })) : []
  const participantRoutes = !hostMode ? searchCommonIssueRoutes(clean).slice(0, 4).map(item => ({
    kind: 'issue', id: item.id, title: item.title,
    description: item.subtitle, category: 'Participant common issue', role: 'Participant',
  })) : []
  const processes = (hostMode ? searchProcesses(hostProcesses(PROCESSES), clean) : searchParticipantProcesses(PROCESSES, clean)).slice(0, 3).map(item => ({
    kind: 'process', id: item.id, title: item.title.trim(),
    description: item.purpose, category: 'Approved Process Guide', role,
  }))
  // Approved Host routes and Tier-1 stop boundaries take priority over generic
  // process wording. Never mix Participant-only routes into Host results.
  const answer = approvedQuickAnswer(clean, { role })
  const direct = hostMode && answer?.guide?.kind === 'flex_hub' ? [{ ...pageResult(PAGES.find(page => page.id === 'flex_hub')), section: answer.guide.id, title: answer.heading, description: answer.answer }] : []
  const hubTopic = hostMode ? findFlexHubTopic(clean) : null
  const hub = hostMode && matchesFlexHubReference(clean) ? [{
    ...pageResult(PAGES.find(page => page.id === 'flex_hub')),
    section: hubTopic?.id || null,
    title: hubTopic ? 'Flex Hub: ' + hubTopic.label : 'Flex Arbitration Hub',
    description: hubTopic?.summary || 'Hub access, case folders and hearing processes',
  }] : []
  // Preserve validated troubleshooting and role-aware priorities, then surface
  // content from all searchable Ozzie libraries instead of Zoom processes only.
  const core = [...direct,...hub,...pages,...hostRoutes,...roadblocks,...participantRoutes,...faqMatches(clean, role),...processes]
  const supplemental = searchOzzieContent(clean, { isAdmin, role, limit: 7 })
  // Reserve space for reviewed Host/Participant routes and exact approved FAQs
  // before results from other workspace libraries.
  return [...core.slice(0,8),...supplemental.slice(0,4),...core.slice(8),...supplemental.slice(4)]
    .filter((item,index,items) => items.findIndex(other => other.kind === item.kind && other.id === item.id) === index).slice(0, 12)
}

export function findCommandPage(id, isAdmin = false, isLead = false) {
  const page = PAGES.find(item => item.id === id && (!item.adminOnly || isAdmin) && (!item.leadOnly || isAdmin || isLead))
  return page ? pageResult(page) : null
}
