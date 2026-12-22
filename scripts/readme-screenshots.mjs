// Regenerates the README screenshots from made-up demo data (never real records).
// Start a dev server on a spare port first:  npx vite --host localhost --port 5175
// Then:  node scripts/readme-screenshots.mjs   (TEST_URL overrides the address)
import {chromium} from 'playwright'
import fs from 'node:fs/promises'

const url = process.env.TEST_URL ?? 'http://localhost:5175/'
const out = 'docs/screenshots'
await fs.mkdir(out, {recursive: true})
const browser = await chromium.launch({headless: true, channel: process.env.TEST_BROWSER ?? 'chrome'})
const context = await browser.newContext({viewport: {width: 1440, height: 900}, deviceScaleFactor: 1.5, timezoneId: 'Asia/Kolkata', reducedMotion: 'reduce'})
const page = await context.newPage()
const errors = []
page.on('pageerror', e => errors.push(e.message))
const wait = ms => page.waitForTimeout(ms)
const shot = async (name, opts = {}) => { await wait(700); await page.screenshot({path: `${out}/${name}.png`, ...opts}); console.log('saved', name) }
const open = async hash => { await page.evaluate(h => { location.hash = h }, hash); await wait(900); await page.evaluate(() => scrollTo(0, 0)) }

await page.goto(url)
await wait(1500)

// ---- Demo data, built inside the page with the app's own modules ----
await page.evaluate(async () => {
  const {write, initial} = await import('/src/lib/db.ts')
  const {resolveSnapshot, indexNodes} = await import('/src/lib/graph.ts')
  const {day, shift, week} = await import('/src/lib/engine.ts')
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = a => a[Math.floor(rnd() * a.length)]
  const now = Date.now(), t0 = now - 90 * 86400000
  const nodes = []
  const add = (id, name, kind, parentId, extra = {}) => { nodes.push({id, name, kind, ...(parentId ? {parentId} : {}), status: 'active', createdAt: t0, updatedAt: t0, ...extra}); return id }

  add('ai', 'Artificial Intelligence', 'field')
  add('ml', 'Machine Learning', 'subject', 'ai')
  add('poly', 'Polynomial Regression', 'topic', 'ml')
  add('gb', 'Gradient Boosting', 'topic', 'ml')
  add('eval', 'Model Evaluation', 'topic', 'ml')
  add('dl', 'Deep Learning', 'subject', 'ai')
  add('tf', 'Transformers', 'topic', 'dl')
  add('bp', 'Backpropagation', 'topic', 'dl')
  add('math', 'Mathematics', 'field')
  add('stats', 'Statistics', 'subject', 'math')
  add('hyp', 'Hypothesis Testing', 'topic', 'stats')
  add('bayes', 'Bayesian Inference', 'topic', 'stats')
  add('la', 'Linear Algebra', 'subject', 'math')
  add('eig', 'Eigenvalues and SVD', 'topic', 'la')
  add('fin', 'Finance', 'field')
  add('cf', 'Corporate Finance', 'subject', 'fin')
  add('dcf', 'Discounted Cash Flow', 'topic', 'cf')
  add('fi', 'Fixed Income', 'subject', 'fin')
  add('dur', 'Bond Duration', 'topic', 'fi')
  add('loan', 'Loan Default Prediction', 'project', 'ml', {alsoIn: ['stats', 'cf']})
  add('vllm', 'Mini vLLM', 'project', 'dl')
  add('cfa', 'CFA Level 1', 'aim')
  add('mle', 'ML Engineer Interviews', 'aim')
  add('sem', 'Semester Exams', 'aim')
  add('rev', 'revision', 'tag')
  add('prac', 'practice problems', 'tag')
  add('lec', 'lecture', 'tag')
  const index = indexNodes(nodes)

  const work = [
    ['poly', 'mle', 3], ['gb', 'mle', 2], ['eval', 'mle', 2], ['tf', 'mle', 3], ['bp', 'sem', 1], ['vllm', 'mle', 2], ['loan', 'mle', 3],
    ['hyp', 'sem', 2], ['bayes', 'sem', 2], ['eig', 'sem', 2], ['dcf', 'cfa', 3], ['dur', 'cfa', 2],
  ].flatMap(([n, a, w]) => Array(w).fill([n, a]))
  const reasons = ['Phone', 'Social media', 'Fatigue', 'Interruptions', 'Difficult material']
  const notes = {
    poly: 'Fitted degrees 1 to 9 on the housing data; degree 3 wins on validation error.',
    tf: 'Self-attention by hand on a 4-token example. Multi-head next.',
    dcf: 'Worked three CFA practice cases on terminal value.',
    loan: 'Cleaned the Lending Club columns and built the first logistic baseline.',
  }
  const today = day(now)
  const ist = (date, h, m) => Date.parse(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+05:30`)
  const sessions = []
  const make = (date, startAt, nodeId, aimId, minutes, distractions, pomodoro) => {
    const events = [{at: startAt, state: 'FOCUSING', type: 'SESSION_STARTED'}]
    let t = startAt, left = minutes * 60000
    const chunk = left / (distractions + 1)
    for (let i = 0; i < distractions; i++) {
      t += chunk * (0.7 + rnd() * 0.6) * (i === 0 ? 0.8 : 1); left -= 0
      const reason = pick(reasons)
      events.push({at: t, state: 'DISTRACTED', type: 'DISTRACTION_STARTED', reason})
      t += (2 + rnd() * 7) * 60000
      events.push({at: t, state: 'FOCUSING', type: 'FOCUS_RESUMED'})
      if (pomodoro && i === 0) { const b = t + 20 * 60000; events.push({at: b, state: 'SCHEDULED_BREAK', type: 'BREAK_STARTED'}); t = b + 5 * 60000; events.push({at: t, state: 'FOCUSING', type: 'FOCUS_STARTED'}) }
    }
    t = Math.max(t + 10 * 60000, startAt + minutes * 60000)
    events.push({at: t, state: 'COMPLETED', type: 'SESSION_COMPLETED'})
    const tagIds = rnd() < .5 ? [pick(['rev', 'prac', 'lec'])] : []
    const snap = resolveSnapshot(nodeId, aimId, tagIds, index)
    const s = {id: crypto.randomUUID(), date, subject: snap.subject || 'General', project: snap.project, aim: snap.aim, method: pomodoro ? 'Pomodoro' : 'Open-ended focus', tags: snap.tags, notes: notes[nodeId] && rnd() < .4 ? notes[nodeId] : '', source: 'timer', nodeId, aimId, ...(tagIds.length ? {tagIds} : {}), events, cycle: 1, modifiedAt: t}
    sessions.push(s)
    return t
  }
  for (let d = 41; d >= 0; d--) {
    const date = shift(today, -d)
    const weekday = new Date(date + 'T12:00:00Z').getUTCDay()
    const count = d === 0 ? 3 : weekday === 0 ? (rnd() < .5 ? 1 : 2) : 2 + Math.floor(rnd() * 3)
    let t = ist(date, 7 + Math.floor(rnd() * 3), Math.floor(rnd() * 50))
    for (let i = 0; i < count; i++) {
      const [nodeId, aimId] = pick(work)
      const minutes = 35 + Math.floor(rnd() * 70)
      const low = rnd() < .1
      const end = make(date, t, nodeId, aimId, minutes, low ? 3 + Math.floor(rnd() * 2) : Math.floor(rnd() * 3), rnd() < .3)
      if (d === 0 && end > now - 70 * 60000) { sessions.pop(); break }
      t = end + (25 + rnd() * 120) * 60000
    }
  }
  // A few low-productivity sessions, most with a reason recorded
  sessions.filter(s => s.events.filter(e => e.state === 'DISTRACTED').length >= 3).forEach((s, i) => {
    if (i % 4 !== 3) s.lowReason = {reasons: [s.events.find(e => e.reason)?.reason ?? 'Fatigue'], note: '', at: s.modifiedAt}
  })
  // The session running right now: on the Loan Default project, 38 minutes in
  const start = now - 38 * 60000
  const snap = resolveSnapshot('loan', 'mle', ['prac'], index)
  const active = {id: crypto.randomUUID(), date: today, subject: snap.subject, project: snap.project, aim: snap.aim, method: 'Open-ended focus', tags: snap.tags, notes: '', source: 'timer', nodeId: 'loan', aimId: 'mle', tagIds: ['prac'], intention: 'Tune the gradient boosting baseline', cycle: 1,
    events: [{at: start, state: 'FOCUSING', type: 'SESSION_STARTED'}, {at: start + 14 * 60000, state: 'DISTRACTED', type: 'DISTRACTION_STARTED', reason: 'Phone'}, {at: start + 18 * 60000, state: 'FOCUSING', type: 'FOCUS_RESUMED'}]}

  const monday = week(today)
  const store = {...initial, nodes, sessions, active,
    preferences: {...initial.preferences, daily: 5, weekly: 30, subjects: ['Machine Learning', 'Deep Learning', 'Statistics', 'Linear Algebra', 'Corporate Finance', 'Fixed Income'], projects: ['Loan Default Prediction', 'Mini vLLM'], aims: ['CFA Level 1', 'ML Engineer Interviews', 'Semester Exams']},
    goals: [
      {id: 'g1', name: 'CFA Level 1 preparation', target: 120, start: shift(today, -41), end: shift(today, 60), subject: '', aim: 'CFA Level 1', secondary: false, createdAt: t0},
      {id: 'g2', name: 'Machine Learning foundations', target: 70, start: shift(today, -41), end: shift(today, 20), subject: 'Machine Learning', secondary: false, createdAt: t0},
      {id: 'g3', name: 'Statistics this week', target: 6, start: monday, end: shift(monday, 6), subject: 'Statistics', secondary: false, createdAt: t0},
    ],
    plans: {[today]: {items: [{subject: 'Machine Learning', minutes: 120}, {subject: 'Statistics', minutes: 60}, {subject: 'Corporate Finance', minutes: 60}], updatedAt: now}},
    reviews: {[shift(monday, -7)]: {note: 'Strong week on transformers. Phone was the main distraction in evening sessions, so evenings are now phone-free. Next: finish the loan default baseline.', updatedAt: now - 3 * 86400000}},
    lastBackupAt: now - 3600000, importedAt: t0,
  }
  await write(store)
  localStorage.removeItem('observatory-emergency')
})
await page.reload()
await wait(2000)

try {
  // Today (hero)
  await open('Today'); await shot('today')
  // Focus: a live session, then the moment a distraction starts
  await open('Focus'); await wait(700)
  await page.locator('.timer-panel').screenshot({path: `${out}/timer-focusing.png`})
  await page.getByRole('button', {name: 'Pause focus', exact: true}).click()
  await wait(400)
  await page.getByRole('button', {name: 'Phone', exact: true}).click()
  await wait(2500)
  await page.locator('.timer-panel').screenshot({path: `${out}/timer-distracted.png`})
  await page.getByRole('button', {name: 'Resume focus', exact: true}).click()
  // Library: open the Machine Learning branch
  const expand = async () => { for (const name of ['Artificial Intelligence', 'Machine Learning']) {
    const b = page.getByRole('button', {name: `Expand ${name}`, exact: true}); if (await b.count()) { await b.first().click(); await wait(300) }
  } }
  await open('Library'); await expand(); await shot('library')
  // History with a session's timeline open
  await open('History')
  await page.locator('.session-row').first().click(); await wait(600); await shot('session-detail'); await page.keyboard.press('Escape')
  // Analytics and Goals
  await open('Analytics'); await page.getByRole('combobox', {name: 'Date range'}).selectOption({index: 1}).catch(() => {}); await shot('analytics')
  await open('Goals'); await shot('goals')
  // Phone, light and dark (dark is the last step)
  await page.setViewportSize({width: 390, height: 844})
  await open('Today'); await shot('mobile-today')
  await open('Focus'); await shot('mobile-focus')
  await open('Settings'); await page.getByRole('button', {name: 'Dark theme'}).click(); await wait(800)
  await open('Library'); await expand(); await shot('mobile-library-dark')
} finally {
  console.log(errors.length ? 'PAGE ERRORS: ' + errors.join(' | ') : 'no page errors')
  await browser.close()
}
