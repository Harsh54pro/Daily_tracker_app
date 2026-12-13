import {Activity, AlertTriangle, ArrowRight, ArrowUpRight, BookOpen, CalendarClock, CalendarDays, Check, ClipboardList, Clock3, Flame, Focus, Leaf, Play, Plus, Target, Timer, TrendingDown, TrendingUp} from 'lucide-react'
import {daily, hours, shift, week} from '../../lib/engine'
import {lowImprovement, lowPatterns, lowProductivitySummary} from '../../lib/insights'
import {planProgress, upcomingDeadlines} from '../../lib/planning'
import {QuickStart} from '../../components/QuickStart'
import {useApp} from '../../app/context'
import {Empty, Panel, Progress} from '../../components/ui'
import {StudyChart} from '../../components/charts'
import {SessionRows} from '../../components/SessionRows'
import {AnimatedNumber} from '../../components/motion'

/** Shown on Today when too many recent sessions fell below the productivity threshold. */
function LowProductivityWarning() {
  const {all, today, store, askReason, go, filters} = useApp()
  const rules = store.preferences.lowProductivity
  const summary = lowProductivitySummary(all, today, rules)
  if (!summary.active) return null
  const severe = summary.count >= rules.count * 2
  return <section className={`low-warning${severe ? ' severe' : ''}`} role="alert">
    <AlertTriangle size={20}/>
    <div>
      <strong>{severe ? 'Significantly below target: ' : 'Attention: '}{summary.count} sessions below {rules.threshold}% productivity in the last {rules.windowDays} days</strong>
      <p>
        {summary.topReasons.length ? <>Most common reasons: {summary.topReasons.map(r => `${r.reason} (${r.count})`).join(', ')}. </> : null}
        {summary.missingReasons.length ? <>{summary.missingReasons.length} {summary.missingReasons.length === 1 ? 'session still needs' : 'sessions still need'} a reason.</> : 'Every low session has a reason recorded.'}
      </p>
      <div className="low-warning-actions">
        {summary.missingReasons.length > 0 && <button className="button" onClick={() => askReason(summary.missingReasons[0].id)}>Add a reason</button>}
        <button className="text-button" onClick={() => { filters.setLowOnly(true); filters.setDate(''); filters.setSubject('All subjects'); filters.setSearch(''); go('History') }}>Review low sessions<ArrowRight size={14}/></button>
      </div>
    </div>
  </section>
}

/** A gentle prompt for individual low sessions still missing a reason (below the warning count). */
function MissingReasons() {
  const {all, today, store, askReason} = useApp()
  const summary = lowProductivitySummary(all, today, store.preferences.lowProductivity)
  if (summary.active || !summary.missingReasons.length) return null
  const s = summary.missingReasons[0]
  return <button className="active-banner reason-banner" onClick={() => askReason(s.id)}>
    <AlertTriangle size={18}/>
    <strong>{summary.missingReasons.length === 1 ? 'A session' : `${summary.missingReasons.length} sessions`} below {store.preferences.lowProductivity.threshold}% productivity {summary.missingReasons.length === 1 ? 'needs' : 'need'} a reason</strong>
    <span>{s.subject} · {s.date}</span>
    <ArrowRight size={18}/>
  </button>
}

/** Today's subject plan with planned-versus-actual progress. */
function TodayPlan() {
  const {store, all, today, now, setModal} = useApp()
  const plan = store.plans[today], tomorrow = shift(today, 1)
  const progress = planProgress(all, plan, today, now)
  return <Panel title="Today’s plan" meta={<button className="text-button" onClick={() => setModal(`plan:${today}`)}>{plan?.items.length ? 'Edit' : 'Plan'}</button>}>
    {progress.rows.length ? <>
      {progress.rows.map(r => <div className="allocation" key={r.subject}>
        <div><span>{r.actualSeconds >= r.plannedMinutes * 60 ? <Check size={13}/> : null}{r.subject}</span><strong>{hours(r.actualSeconds)} / {hours(r.plannedMinutes * 60)}h</strong></div>
        <Progress value={r.actualSeconds / (r.plannedMinutes * 60) * 100}/>
      </div>)}
      <p className="subtle">{Math.round((progress.ratio ?? 0) * 100)}% of the plan done (each subject counted up to its plan).</p>
    </> : <p className="subtle">No plan yet. Decide which subjects get your focused hours, then compare as you go.</p>}
    <button className="text-button" onClick={() => setModal(`plan:${tomorrow}`)}><ClipboardList size={14}/>{store.plans[tomorrow]?.items.length ? 'Edit tomorrow’s plan' : 'Plan tomorrow'}</button>
  </Panel>
}

/** Dated goals finishing soon, with the pace they still need. */
function Deadlines() {
  const {store, all, today, now, go} = useApp()
  const list = upcomingDeadlines(store.goals, all, today, now).slice(0, 3)
  if (!list.length) return null
  return <Panel title="Coming up" meta={<CalendarClock size={17} className="subtle"/>}>
    {list.map(({goal, progress}) => <button key={goal.id} className="deadline" onClick={() => go('Goals')}>
      <span><strong>{goal.name}</strong><small>{progress.daysLeft === 1 ? 'Ends today' : `${progress.daysLeft} days left`} · {progress.actual.toFixed(1)} / {goal.target}h</small></span>
      <em className={progress.expected > progress.actual ? 'attention' : ''}>{progress.perDay === null ? '—' : `${progress.perDay.toFixed(1)}h/day`}</em>
    </button>)}
  </Panel>
}

export function TodayPage() {
  const {all, now, today, store, go, setModal, setDraft, importData, setImportPreview} = useApp()
  const p = store.preferences
  const todayStats = daily(all, today, now)
  const weekStart = week(today), weekDates = Array.from({length: 7}, (_, i) => shift(weekStart, i))
  const weekFocus = weekDates.reduce((a, d) => a + daily(all, d, now).focus, 0)
  const recentDays = Array.from({length: 7}, (_, i) => shift(today, i - 6))
  const ma7 = recentDays.reduce((a, d) => a + daily(all, d, now).focus, 0) / 7
  let streak = 0
  for (let i = todayStats.focus > 0 ? 0 : 1; i < 2000; i++) { if (daily(all, shift(today, -i), now).focus <= 0) break; streak++ }
  const todaySessions = store.sessions.filter(s => s.date === today && !s.secondary).sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''))
  const todayActivities = store.sessions.filter(s => s.date === today && s.secondary)
  const weekRemaining = Math.max(0, p.weekly - weekFocus / 3600)
  const improvement = lowImprovement(all, today, p.lowProductivity)
  const patterns = lowPatterns(all, shift(today, -29), today, p.lowProductivity.threshold).slice(0, 2)
  const lastWeek = shift(weekStart, -7)
  const reviewDue = weekDates.indexOf(today) <= 1 && !store.reviews[lastWeek] && all.some(s => s.date >= lastWeek && s.date < weekStart)

  return <>
    <LowProductivityWarning/>
    <MissingReasons/>
    <div className="stats-grid">
      <div className="stat"><div><span>Focused today</span><Focus size={18}/></div><strong><AnimatedNumber value={todayStats.focus / 3600} decimals={1}/><small>hrs</small></strong><p>{hours(todayStats.gross)}h gross study time</p><div className="tiny-bar"><i style={{width: `${Math.min(100, todayStats.focus / (p.daily * 36))}%`}}/></div></div>
      <div className="stat"><div><span>Focus productivity</span><Activity size={18}/></div><strong>{todayStats.productivity === null ? '—' : <AnimatedNumber value={Math.round(todayStats.productivity * 100)}/>}<small>%</small></strong><p>{Math.round(todayStats.distraction / 60)}m distracted · breaks excluded</p></div>
      <div className="stat"><div><span>This week</span><CalendarDays size={18}/></div><strong><AnimatedNumber value={weekFocus / 3600} decimals={1}/><small>/ {p.weekly} hrs</small></strong><p>{weekRemaining.toFixed(1)}h remaining this week</p></div>
      <div className="stat"><div><span>Current streak</span><Flame size={18}/></div><strong><AnimatedNumber value={streak}/><small>{streak === 1 ? 'day' : 'days'}</small></strong><p>{hours(ma7)}h daily average · last 7 days</p></div>
    </div>
    <div className="dashboard-grid">
      <div className="wide-column">
        <section className="focus-invitation">
          <div className="eyebrow"><span className="live-dot"/>YOUR NEXT GOOD HOUR</div>
          <h2>A clear mind.<br/>One focused session.</h2>
          <p>Choose what matters. We’ll take care of the time.</p>
          <div className="invitation-actions">
            <button className="button primary" onClick={() => { setDraft({mode: 'open'}); go('Focus') }}><Play size={15} fill="currentColor"/>Open focus timer</button>
            <button className="button transparent" onClick={() => { setDraft({mode: 'pomodoro'}); go('Focus') }}><Timer size={16}/>Pomodoro<ArrowUpRight size={14}/></button>
          </div>
          <div className="orbit-art" aria-hidden="true"><div/><div/><div/><span><Focus size={35}/></span></div>
        </section>
        <QuickStart compact/>
        <Panel title="Your study rhythm" meta={<span className="subtle">Last 7 days</span>}>
          <StudyChart data={recentDays.map(date => { const d = daily(all, date, now); return {date, focus: d.focus, gross: d.gross, ma: Array.from({length: 7}, (_, i) => daily(all, shift(date, -i), now).focus).reduce((a, b) => a + b, 0) / 7} })}/>
        </Panel>
        <Panel title="Today’s sessions" meta={<button className="text-button" onClick={() => setModal('manual')}><Plus size={14}/>Log manually</button>}>
          {todaySessions.length ? <SessionRows records={todaySessions}/> : <Empty title="A fresh page for today" body="Your completed focus sessions will appear here."/>}
        </Panel>
      </div>
      <div className="narrow-column">
        <TodayPlan/>
        <Deadlines/>
        <Panel title="Today’s intention" meta={<Target size={17} className="subtle"/>}>
          <div className="daily-goal">
            <div className={`goal-circle${todayStats.focus >= p.daily * 3600 ? ' reached' : ''}`} style={{['--pct' as string]: `${Math.min(100, todayStats.focus / (p.daily * 36))}%`}}><div><strong><AnimatedNumber value={Math.round(todayStats.focus / (p.daily * 36))}/>%</strong><span>of daily goal</span></div></div>
            <h3>{hours(todayStats.focus)} <span>/ {p.daily} focused hours</span></h3>
            <p>{Math.max(0, p.daily - todayStats.focus / 3600).toFixed(1)} hours left to reach your goal</p>
            <button className="text-button" onClick={() => go('Goals')}>Adjust your goals<ArrowRight size={14}/></button>
          </div>
        </Panel>
        <Panel title="Worth a moment" meta={<TrendingUp size={17} className="subtle"/>}>
          <div className="insight"><span><Target size={18}/></span><div><strong>{weekFocus / 3600 >= p.weekly ? 'Weekly target reached' : 'Your weekly pace'}</strong><p>{weekRemaining.toFixed(1)}h remaining. Aim for {(weekRemaining / Math.max(1, 7 - weekDates.indexOf(today))).toFixed(1)}h per remaining day.</p></div></div>
          {improvement && <div className="insight"><span className="good-tint"><TrendingUp size={18}/></span><div><strong>Steadier focus</strong><p>{improvement}</p></div></div>}
          {patterns.map(pt => <div className="insight" key={pt.text}><span className="amber-tint"><TrendingDown size={18}/></span><div><strong>Low-productivity pattern · last 30 days</strong><p>{pt.text}</p></div></div>)}
          {reviewDue && <div className="insight"><span className="blue-tint"><ClipboardList size={18}/></span><div><strong>Last week’s review</strong><p>Your week of {shift(weekStart, -7)} is complete. <button className="text-button" onClick={() => go('Review')}>Review it<ArrowRight size={12}/></button></p></div></div>}
          <div className="insight"><span className="blue-tint"><Clock3 size={18}/></span><div><strong>Breaks have their place</strong><p>{Math.round(todayStats.breaks / 60)} minutes of planned rest today. Scheduled breaks don’t reduce focus productivity.</p></div></div>
        </Panel>
        <Panel title="Beyond the desk" meta={<button className="icon-btn" aria-label="Log secondary activity" onClick={() => setModal('activity')}><Plus size={17}/></button>}>
          {todayActivities.length ? <SessionRows records={todayActivities} limit={3}/> : <div className="secondary-empty"><Leaf size={22}/><p>Reading, movement, a moment of quiet.<br/>Track the other things that matter.</p><button className="text-button" onClick={() => setModal('activity')}>Log an activity<Plus size={14}/></button></div>}
        </Panel>
      </div>
    </div>
    {importData && !store.importedAt && <div className="import-banner">
      <div><BookOpen size={21}/><span><strong>Your story already has a beginning.</strong><small>{importData.summary.studyRecords.toLocaleString()} study sessions found in your workbook. Review them before importing.</small></span></div>
      <button className="button" onClick={() => setImportPreview(true)}>Review history<ArrowRight size={15}/></button>
    </div>}
  </>
}
