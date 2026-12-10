import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({headless:true})
const common=[['Open Team Updates','team_updates'],['Open personal saved notes','my_saved_notes'],['Open notifications','notifications'],['Open Flex Hub workspace','flex_hub'],['Open learning workspace','training'],['Favorites','favorites'],['Process Documents','process_documents'],['What’s New / Updates','updates'],['Feedback','feedback'],['Dashboard','navigator']]
const admin=[['Open Lead Workspace','lead_workspace'],['Weekly Pulse admin pilot','weekly_pulse'],['Agent Experience Lab','agent_pilot'],['Admin Home','admin'],['Team Management','team'],['Avatar Library','avatar_library'],['Saved Notes','saved_notes'],['Usage Analytics','usage'],['Feedback Queue','feedback_queue']]
const sizes=[{width:1440,height:900},{width:1084,height:440},{width:800,height:450},{width:390,height:844}]
const origin='http://127.0.0.1:4179'
async function contrast(locator,foregroundSelector=null){
 return locator.evaluate((el,selector)=>{
  const css=getComputedStyle(el),nums=s=>s.match(/[\d.]+/g).slice(0,3).map(Number)
  const lum=s=>nums(s).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0)
  const a=lum(selector?getComputedStyle(el.querySelector(selector)).color:css.color),b=lum(css.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
 },foregroundSelector)
}
try{
 for(const theme of ['day','night'])for(const viewport of sizes){
  const page=await browser.newPage({viewport,reducedMotion:'reduce'})
  // The fixture uses no production secrets; block every non-local request.
  await page.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort())
  await page.addInitScript(t=>localStorage.setItem('ozzie-workspace-theme',t),theme)
  await page.goto(origin+'/?role=creator_admin')
  await page.locator('.ozzie-dual-nav').waitFor()
  for(const [label,id] of [...common,...admin]){
   const nav=page.locator('nav[aria-label="Primary navigation"]')
   if(await nav.getAttribute('aria-hidden')==='true')await page.locator('.menu-toggle').click()
   const button=nav.locator('button[aria-label="'+label+'"]')
   // Open the menu through the same user interaction as production; directly
   // assigning details.open can race with the pending hover-close timer.
   const dropdown=button.locator('xpath=ancestor::details[1]')
   if(await dropdown.count()){
    const summary=dropdown.locator('summary')
    // Exercise native keyboard activation; no forced DOM state or hover timer race.
    await summary.focus()
    if(await dropdown.getAttribute('open')===null)await summary.press('Enter')
    await button.waitFor({state:'visible'})
    await button.focus()
    await button.press('Enter')
   }else{
    await button.click()
   }
   await page.locator('.ozzie-dual-nav[data-view="'+id+'"]').waitFor()
   const main=page.locator('#workspace-content')
   assert(await main.isVisible(),theme+' '+id+' main not visible')
   assert((await main.innerText()).length>10,theme+' '+id+' empty page')
   const bounds=await main.evaluate(el=>({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,width:innerWidth}))
   assert(bounds.left>=-2&&bounds.right<=bounds.width+2,JSON.stringify({theme,viewport,id,bounds}))
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
   assert(overflow<=2,JSON.stringify({theme,viewport,id,horizontalOverflow:overflow}))
   if(id==='updates')assert(await contrast(page.locator('.update-audience-badge').first())>=7,'Admin badge contrast below 7:1')
  }
  await page.goto(origin+'/tests/viewport/drawers.html?theme='+theme)
  for(const type of ['process','common issue','host']){
   await page.getByRole('button',{name:'Test '+type+' drawer',exact:true}).click()
   const drawer=page.locator('.process-drawer')
   await drawer.waitFor()
   const title=drawer.locator('.drawer-header h2')
   await title.scrollIntoViewIfNeeded()
   assert(await title.isVisible(),'Missing drawer title '+type)
   const box=await title.boundingBox()
   assert(box.y>=-1&&box.y+box.height<=viewport.height+1,'Title clipped: '+JSON.stringify({theme,viewport,type,box}))
   assert(await title.evaluate(el=>{const r=el.getBoundingClientRect();const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return hit===el||el.contains(hit)}),'Drawer title covered by another layer')
   const tracker=drawer.locator('.compact-call-tracker')
   await tracker.getByRole('button',{name:'View script'}).click()
   assert(await tracker.locator('.compact-call-tracker-current strong').isVisible(),'Missing stage label')
   assert(await contrast(tracker,'.compact-call-tracker-current strong')>=7,'Tracker surface contrast')
   await tracker.getByRole('button',{name:'Minimize Live Call Flow'}).click()
   await tracker.getByRole('button',{name:'Restore Live Call Flow'}).click()
   await tracker.getByRole('button',{name:'Next Call Stage in guide'}).click()
   assert(await tracker.getByText('Stage 2 / 11').isVisible()||await tracker.getByText('Stage 3 / 11').isVisible()||await tracker.getByText('Stage 4 / 11').isVisible(),'Stage did not advance')
   const bottom=drawer.locator('.drawer-content')
   await drawer.evaluate(el=>{el.scrollTop=el.scrollHeight})
   const scroll=await drawer.evaluate(el=>({remaining:el.scrollHeight-el.scrollTop-el.clientHeight,contentBottom:el.querySelector('.drawer-content').getBoundingClientRect().bottom,bottom:el.getBoundingClientRect().bottom}))
   assert(scroll.remaining<=2&&scroll.contentBottom<=scroll.bottom+2,JSON.stringify({theme,viewport,type,scroll}))
   assert(await bottom.isVisible(),'Drawer body missing')
   await drawer.getByRole('button',{name:/^Close (process|common issue route|host support)$/}).click()
   await drawer.waitFor({state:'detached'})
  }
  console.log('Passed route and drawer checks:',theme,viewport)
  await page.close()
 }
}finally{await browser.close()}
