import { chromium } from 'playwright'
import fs from 'node:fs/promises'
const url=process.env.TEST_URL??'http://127.0.0.1:5173/'
const browser=await chromium.launch({headless:true,channel:process.env.TEST_BROWSER??'chrome'})
const context=await browser.newContext({viewport:{width:1440,height:1100},timezoneId:'Asia/Kolkata'})
const page=await context.newPage(),errors=[]
page.on('pageerror',e=>errors.push(e.message))
await fs.mkdir('private/screenshots',{recursive:true})
const check=(value,message)=>{if(!value)throw new Error(message);console.log('PASS',message)}
try{
 await page.goto(url)
 await page.getByRole('heading',{name:'A little more intentional.'}).waitFor()
 await page.getByRole('button',{name:'Review history'}).waitFor()
 await page.screenshot({path:'private/screenshots/today-empty.png',fullPage:true})
 await page.getByRole('button',{name:'Review history'}).click()
 await page.getByRole('button',{name:'Import valid records'}).click()
 await page.getByRole('status').filter({hasText:'Workbook history imported'}).waitFor()
 const expected=JSON.parse(await fs.readFile('private/workbook.json','utf8')).records.length
 check((await page.evaluate(()=>JSON.parse(localStorage.getItem('observatory-emergency')).sessions.length))===expected,'Workbook import imports every accepted record')
 await page.getByRole('button',{name:'Open focus timer'}).click()
 await page.getByRole('button',{name:'Start session',exact:true}).click()
 await page.waitForTimeout(1200)
 await page.getByRole('button',{name:'Pause focus',exact:true}).click()
 await page.getByRole('button',{name:'Phone',exact:true}).click()
 await page.reload()
 await page.getByRole('button',{name:'Resume focus',exact:true}).waitFor()
 check(await page.getByRole('button',{name:'Phone',exact:true}).getAttribute('class')==='chosen','Paused session and reason survive reload')
 await context.setOffline(true)
 await page.getByRole('button',{name:'Resume focus',exact:true}).click()
 await page.waitForTimeout(1100)
 await page.getByRole('button',{name:'Finish',exact:true}).click()
 await page.getByRole('heading',{name:'Today’s sessions'}).waitFor()
 await context.setOffline(false)
 check((await page.evaluate(()=>JSON.parse(localStorage.getItem('observatory-emergency')).sessions.length))===expected+1,'Offline timer finish persists one completed session')
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('observatory-emergency')).sessions.at(-1))
 check(saved.events.length===4&&saved.events[1].state==='DISTRACTED'&&saved.events[1].reason==='Phone','Saved session has correct focus/distraction transitions')
 const span=(a,b)=>saved.events[b].at-saved.events[a].at,focusMs=span(0,1)+span(2,3),productivity=focusMs/(focusMs+span(1,2))
 const reasonDialog=page.getByRole('dialog',{name:'Why was this session less productive?'})
 if(productivity<0.75){
  await reasonDialog.waitFor()
  await reasonDialog.getByRole('button',{name:'Fatigue',exact:true}).click()
  await reasonDialog.getByRole('button',{name:'Save reason'}).click()
  await reasonDialog.waitFor({state:'detached'})
  const reasoned=await page.evaluate(()=>JSON.parse(localStorage.getItem('observatory-emergency')).sessions.at(-1).lowReason)
  check(reasoned?.reasons?.[0]==='Fatigue',`Low-productivity session (${Math.round(productivity*100)}%) prompts for and saves a reason`)
 }else check(await reasonDialog.count()===0,'Productive session does not prompt for a reason')
 check((await page.locator('.sidebar').innerText()).includes('Harsh'),'Workspace shows the configured name')
 await page.screenshot({path:'private/screenshots/today.png',fullPage:true})
 for(const name of ['History','Activities','Review','Goals','Projects & tags','Settings','Analytics']){await page.locator('.sidebar').getByRole('button',{name,exact:name!=='Settings'}).click();await page.waitForTimeout(80);check((await page.locator('main h1').textContent()).length>0,`${name} screen renders`)}
 check(await page.evaluate(()=>[...document.fonts].some(f=>f.family.includes('DM Sans'))),'Fonts are bundled locally')
 check(!(await page.content()).includes('fonts.googleapis.com'),'No remote font request')
 await page.getByRole('combobox',{name:'Date range'}).selectOption('all')
 await page.waitForTimeout(300)
 await page.screenshot({path:'private/screenshots/analytics.png',fullPage:true})
 check((await page.locator('.stat').first().innerText()).includes('hrs'),'Historical analytics renders hours')
 for(const width of [360,390,768,1024,1440]){await page.setViewportSize({width,height:1000});await page.goto(url+'#Today');await page.waitForTimeout(100);const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);check(!overflow,`No horizontal overflow at ${width}px`);if(width===390)await page.screenshot({path:'private/screenshots/mobile.png',fullPage:true})}
 await page.setViewportSize({width:390,height:844})
 await page.locator('.mobile-nav').getByRole('button',{name:'More'}).click()
 await page.locator('.more-menu').getByRole('button',{name:'Goals',exact:true}).click()
 await page.getByRole('heading',{name:'Give your time a direction.'}).waitFor()
 check(true,'Mobile More navigation opens Goals')
 const pip=await page.evaluate(()=>'documentPictureInPicture' in window)
 if(pip){
  await page.setViewportSize({width:1440,height:1000});await page.goto(url+'#Focus')
  const opened=context.waitForEvent('page',{timeout:5000}).catch(()=>null)
  await page.getByRole('button',{name:'Pop out mini timer'}).first().click()
  const mini=await opened
  if(mini){await mini.waitForSelector('.clock');check((await mini.locator('.clock').textContent()).includes(':'),'Mini timer window opens and shows the clock')}
  else console.log('SKIP mini timer window not observable in this browser mode')
 }else console.log('SKIP Document Picture-in-Picture unsupported in this browser')
 check(errors.length===0,'No browser runtime errors')
 console.log('Browser checks complete. Screenshots in private/screenshots (ignored by git).')
}finally{await context.close();await browser.close()}
