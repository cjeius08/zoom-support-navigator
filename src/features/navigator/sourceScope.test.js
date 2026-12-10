import { describe, expect, it } from 'vitest'
import { PROCESSES } from '../../data/processes'
import { tier1Source } from './sourceScope'
import { buildGuidedDocumentationPreview } from './guidedDocumentation'

const get = id => PROCESSES.find(item => item.id === id)

describe('current supplied process boundary', () => {
  it('keeps the current referral document as a redacted original source, not obsolete page images', () => {
    const p = get('zoom-basic-support-boundaries-decision-path-referral-process')
    expect(p.images).toEqual([])
    expect(p.sourceText).toMatch(/Alaga escalation/i)
    expect(p.sourceText).not.toMatch(/odflexmassarbs\s*@/i)
    expect(p.sourceDisclosure).toMatch(/13 pages/)
  })

  it.each([
    ['zoom-audio-troubleshooting', '6. Check Security Software'],
    ['zoom-error-unable-to-establish-secure-connection-to-zoom', 'Step 5 — Check for Calendar and Contact Integration'],
    ['using-participant-controls-in-a-zoom-meeting', 'D. Android / iOS - Use Zoom AI Features'],
    ['using-bluetooth-headphones-with-zoom-on-android-ios', 'C. Windows - Use a Zoom-Certified Native Bluetooth Headset'],
    ['uninstalling-and-reinstalling-the-zoom-application', 'Optional Advanced Method — CleanZoom'],
    ['transferring-meetings-and-webinars-between-devices', 'Enable Meeting and Webinar Transfer - Account Administrators'],
    ['troubleshooting-when-you-cant-join-a-zoom-meeting', 'CleanZoom'],
  ])('preserves original source while withholding mixed-scope actions: %s', (id, restricted) => {
    const p = get(id)
    expect(p.text).toContain(restricted)
    const guided = tier1Source(p)
    expect(guided.scopeGap).not.toBe(true)
    expect(guided.text).not.toContain(restricted)
    expect(guided.text).toMatch(/Process \/ Step-by-Step Guide/i)
    expect(p.text).toContain(restricted)
  })

  it('fails closed when a known section cannot be matched', () => {
    expect(tier1Source({ id: 'zoom-audio-troubleshooting', text: 'Changed source' })).toMatchObject({ text: '', scopeGap: true })
  })

  it('does not record the current or later uncompleted steps when stopped at a boundary', () => {
    const result = buildGuidedDocumentationPreview({
      process: { id: 'fixture', title: 'Fixture' },
      steps: [{ title: 'First check' }, { title: 'Blocked action' }, { title: 'Later action' }],
      currentStepIndex: 1, outcome: 'stopped',
    })
    expect(result.stepsResult).toContain('First check')
    expect(result.stepsResult).not.toContain('Blocked action')
    expect(result.stepsResult).not.toContain('Later action')
    expect(result.outcome).toBe('')
    expect(result.meta.attemptedStepCount).toBe(1)
  })
})
