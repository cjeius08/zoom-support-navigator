import { useEffect, useState } from 'react'
import { assetUrl } from '../../lib/assetUrl'
import { FLEX_HUB_REFERENCE } from '../../data/flexHubReference'
import { PILOT_QUESTIONS, newPilotState, restorePilot, savePilot, searchPilotGuides, pilotScore } from './pilotQuestions'
import './weeklyPulse.css'

const CONFIDENCE = [['confident','Confident'],['somewhat','Somewhat sure'],['unsure','Not sure']]
const answerText = (q,id) => q.kind === 'explore' ? FLEX_HUB_REFERENCE.topics.find(t=>t.id===id)?.label : q.options.find(o=>o.id===id)?.text

export function WeeklyPulse({userId,onExplore=()=>{},onOpenGuide=()=>{}}) {
  const [state,setState] = useState(()=>restorePilot(userId))
  const [query,setQuery] = useState('')
  const [storageFailed,setStorageFailed] = useState(false)
  const q = PILOT_QUESTIONS[state.index]
  const count = Object.keys(state.answers).length
  const score = pilotScore(state.answers)
  const chosen = state.answers[q.id]
  const matches = searchPilotGuides(query)
  useEffect(()=>{setStorageFailed(!savePilot(userId,state))},[userId,state])
  function move(index) {setQuery('');setState(s=>({...s,index}))}
  function choose(id){setState(s=>({...s,answers:{...s.answers,[q.id]:id}}))}
  function setConfidence(id){setState(s=>({...s,confidence:{...s.confidence,[q.id]:s.confidence[q.id]===id?null:id}}))}
  function restart(){setQuery('');setState({...newPilotState(),stage:'quiz'})}
  return <section className="console-view weekly-pulse" aria-label="Weekly Pulse admin pilot">
    <header className="pulse-top"><div><p className="eyebrow">Admin preview · Practice only</p><h1>Ozzie Weekly Pulse</h1><p>Find it. Know it. Use it.</p></div><span className="pulse-pill">Pilot edition</span></header>
    {storageFailed&&<p role="status">Tab recovery is unavailable. Keep this page open during your practice.</p>}
    {state.stage==='intro' ? <div className="pulse-card pulse-intro">
      <div className="pulse-hero"><div><p className="pulse-kicker">Mission 01 / Flex essentials</p><h2>Ready for a quick brain boost?</h2><p>Five questions. Two real guide-finding challenges. No timer and no pressure.</p></div><img src={assetUrl('assets/ozzie-feedback-idea.webp')} alt="" /></div>
      <div className="pulse-stats"><div><strong>5</strong><small>Questions</small></div><div><strong>3–5 min</strong><small>Estimated time</small></div><div><strong>4/5</strong><small>Learning target</small></div></div>
      <div className="pulse-missions"><div><strong>01 · Know the process</strong><p>Two approved process questions.</p></div><div><strong>02 · Handle a scenario</strong><p>Make a call-handling decision.</p></div><div><strong>03 · Explore Ozzie</strong><p>Search real guide titles and choose the relevant source.</p></div></div>
      <button className="pulse-primary" type="button" onClick={()=>setState(s=>({...s,stage:'quiz'}))}>Start pilot challenge →</button>
      <p className="pulse-muted">Admin-only pilot. Results stay in this browser tab; no member assignment, deadline or notifications.</p>
    </div> : state.stage==='quiz' ? <div className="pulse-card pulse-question" key={q.id}>
      <div className="pulse-progress-head"><strong>Question {state.index+1} of 5</strong><span>{count}/5 answered</span></div>
      <div className="pulse-progress" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={5} aria-valuenow={count}><span style={{width:count*20+'%'}}/></div>
      <nav className="pulse-steps" aria-label="Quiz questions">{PILOT_QUESTIONS.map((item,i)=><button type="button" key={item.id} aria-label={'Question '+(i+1)} aria-current={i===state.index?'step':undefined} data-answered={!!state.answers[item.id]} onClick={()=>move(i)}>{i+1}</button>)}</nav>
      <p className="pulse-kicker">{q.label}</p><h2>{q.prompt}</h2>
      {q.kind==='explore' ? <div className="pulse-explore"><p>Search the approved Flex Hub guide catalog, then select the resource that answers the caller’s question.</p><label>Search Ozzie guides<input type="search" value={query} placeholder="Try your own keywords…" onChange={e=>setQuery(e.target.value)}/></label>
        <button className="pulse-secondary" type="button" onClick={onExplore}>Explore the full Ozzie workspace ↗</button>
        {chosen&&<p className="pulse-selected">Selected guide: {answerText(q,chosen)}</p>}
        <div className="pulse-options">{matches.map(item=><button type="button" key={item.id} aria-pressed={chosen===item.id} onClick={()=>choose(item.id)}><span className="pulse-letter">↗</span><span>{item.label}<small>{item.group}</small></span></button>)}</div>
        {query.trim()&&!matches.length&&<p>No matches. Try a shorter keyword.</p>}
      </div> : <div className="pulse-options">{q.options.map((option,i)=><button type="button" key={option.id} aria-pressed={chosen===option.id} onClick={()=>choose(option.id)}><span className="pulse-letter">{String.fromCharCode(65+i)}</span><span>{option.text}</span></button>)}</div>}
      <div className="pulse-confidence"><strong>How sure are you?</strong><small>Optional · not graded</small><div>{CONFIDENCE.map(([id,label])=><button type="button" key={id} aria-pressed={state.confidence[q.id]===id} onClick={()=>setConfidence(id)}>{label}</button>)}</div></div>
      <footer className="pulse-actions"><button type="button" className="pulse-secondary" disabled={!state.index} onClick={()=>move(state.index-1)}>← Previous</button>{state.index<4?<button type="button" className="pulse-primary" disabled={!chosen} onClick={()=>move(state.index+1)}>Next question →</button>:<button type="button" className="pulse-primary" disabled={count!==5} onClick={()=>setState(s=>({...s,stage:'results'}))}>Finish challenge</button>}</footer>
      <p className="pulse-muted">Your progress is saved in this tab. Return via Weekly Pulse after exploring. Answers are reviewed at the end.</p>
    </div> : <div className="pulse-card pulse-result"><div className="pulse-result-head"><div className="pulse-ring" style={{'--pulse-score':score*20+'%'}}><div><strong>{score*20}%</strong><small>{score}/5 correct</small></div></div><div><p className="pulse-kicker">Mission complete</p><h2>{score>=4?'Target achieved!':'Every answer is a chance to learn.'}</h2><p>Review your answers and open the approved guides to reinforce your knowledge.</p></div></div>
      <div className="pulse-breakdown">{[['knowledge','Process knowledge'],['scenario','Call scenario'],['explore','Ozzie familiarity']].map(([kind,label])=>{const qs=PILOT_QUESTIONS.filter(q=>q.kind===kind);return <div key={kind}><strong>{qs.filter(q=>state.answers[q.id]===q.correct).length}/{qs.length}</strong><small>{label}</small></div>})}</div>
      <h3>Answer review</h3><div className="pulse-review">{PILOT_QUESTIONS.map((item,i)=>{const correct=state.answers[item.id]===item.correct;return <details key={item.id} open={!correct||undefined}><summary><span>{correct?'✓':'↻'} Question {i+1} · {item.label}</span><span>{correct?'Correct':'Review'}</span></summary><p>{item.prompt}</p><p><strong>Your answer:</strong> {answerText(item,state.answers[item.id])}</p><p><strong>Approved answer:</strong> {answerText(item,item.correct)}</p><p>{item.explanation}</p>{state.confidence[item.id]&&<small>Confidence: {CONFIDENCE.find(([id])=>id===state.confidence[item.id])?.[1]}</small>}<p className="pulse-muted">Source: {item.source}</p><button type="button" className="pulse-secondary" onClick={()=>onOpenGuide(item.topicId)}>Open related guide ↗</button></details>})}</div>
      <footer className="pulse-actions"><button type="button" className="pulse-primary" onClick={restart}>Practice again ↻</button></footer>
      <p className="pulse-muted">Pilot results are illustrative practice results, not a formal member assessment.</p>
    </div>}
  </section>
}
