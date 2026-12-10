import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map(v => parseInt(v,16)/255)
  return channels.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)
}
function ratio(a,b) { const x=luminance(a),y=luminance(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05) }
it('keeps invitation foreground/background pairs above 7:1 in Day and Night',()=>{
  const css=readFileSync('src/features/admin/inviteReadability.css','utf8')
  for (const theme of ['day','night']) {
    const block=css.split('html[data-theme="'+theme+'"] .team-invite-dialog {')[1].split('}')[0]
    const value=name=>block.match(new RegExp('--invite-'+name+':(#[0-9a-f]{6})'))[1]
    expect(ratio(value('code-ink'),value('code-bg'))).toBeGreaterThan(7)
    expect(ratio(value('ink'),value('bg'))).toBeGreaterThan(7)
    expect(ratio(value('on-button'),value('button'))).toBeGreaterThan(4.5)
  }
  expect(css).toContain('-webkit-text-fill-color:var(--invite-code-ink)!important')
  expect(css).toContain('user-select:all')
  expect(readFileSync('src/main.jsx','utf8')).toContain("import './features/admin/inviteReadability.css'")
})
