import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BatteryLow, Check, CheckCircle2, ChevronDown, CircleHelp, Clock3, Flame, Focus, Layers3, Loader2, Play, Search, ShieldAlert, Shuffle, Sparkles, Target, WandSparkles, X, Zap } from 'lucide-react'

const BLOCKERS = [
  { id: 'overwhelm', label: 'Overwhelm', subtitle: 'There is too much at once', icon: Layers3, color: 'violet' },
  { id: 'unclear', label: 'Unclear', subtitle: 'I don’t know what to do next', icon: CircleHelp, color: 'sky' },
  { id: 'perfectionism', label: 'Perfectionism', subtitle: 'It has to be just right', icon: Sparkles, color: 'fuchsia' },
  { id: 'fear', label: 'Fear', subtitle: 'I might fail or get judged', icon: ShieldAlert, color: 'rose' },
  { id: 'boredom', label: 'Boredom', subtitle: 'It does not feel stimulating', icon: Flame, color: 'amber' },
  { id: 'energy', label: 'Low energy', subtitle: 'My capacity is limited', icon: BatteryLow, color: 'emerald' },
  { id: 'distraction', label: 'Distraction', subtitle: 'Other things keep pulling me', icon: Focus, color: 'blue' },
  { id: 'resistance', label: 'Resistance', subtitle: 'I simply don’t want to', icon: Zap, color: 'orange' },
]

const STRATEGIES = {
  overwhelm: [
    { id: 'micro', title: 'Make a five-minute micro-step', description: 'Reduce the task until the first move feels almost too easy.', prompt: t => `Work on one tiny part of “${t}”`, minutes: 5 },
    { id: 'one', title: 'Choose only one outcome', description: 'Ignore the rest temporarily and define one visible win.', prompt: t => `Complete one clearly defined part of “${t}”`, minutes: 10 },
    { id: 'map', title: 'Make a quick task map', description: 'List the pieces, then circle the easiest starting point.', prompt: t => `List the parts of “${t}” and choose the easiest one`, minutes: 5 },
  ],
  unclear: [
    { id: 'action', title: 'Define the next physical action', description: 'Use a verb and something you can see yourself doing.', prompt: t => `Write the next concrete action for “${t}”`, minutes: 5 },
    { id: 'questions', title: 'Write three useful questions', description: 'Turn uncertainty into specific things you can answer.', prompt: t => `Write three questions that would unblock “${t}”`, minutes: 5 },
    { id: 'example', title: 'Find or sketch an example', description: 'A rough reference makes an abstract task concrete.', prompt: t => `Find or sketch one example for “${t}”`, minutes: 10 },
  ],
  perfectionism: [
    { id: 'draft', title: 'Create the deliberately rough version', description: 'Make something editable instead of something perfect.', prompt: t => `Create an intentionally rough first pass of “${t}”`, minutes: 10 },
    { id: 'enough', title: 'Define “good enough”', description: 'Write the minimum conditions that make this useful.', prompt: t => `Write three “good enough” criteria for “${t}”`, minutes: 5 },
    { id: 'private', title: 'Make a private prototype', description: 'Remove the audience and experiment without judgment.', prompt: t => `Make a private prototype of “${t}”`, minutes: 15 },
  ],
  fear: [
    { id: 'experiment', title: 'Run a reversible experiment', description: 'Choose a step that is small, safe, and easy to undo.', prompt: t => `Run one small reversible experiment for “${t}”`, minutes: 10 },
    { id: 'worst', title: 'Reality-check the worst case', description: 'Name the feared outcome and one way you would recover.', prompt: t => `Write the worst likely outcome of “${t}” and a recovery plan`, minutes: 5 },
    { id: 'support', title: 'Borrow support', description: 'Draft the question or message that would get you unstuck.', prompt: t => `Draft a request for help with “${t}”`, minutes: 5 },
  ],
  boredom: [
    { id: 'race', title: 'Turn it into a short race', description: 'Use a tight timer and see how much you can move.', prompt: t => `Race the clock on “${t}”`, minutes: 10 },
    { id: 'reward', title: 'Pair it with a reward', description: 'Decide on a small reward before you begin.', prompt: t => `Finish one useful chunk of “${t}”, then take a reward`, minutes: 10 },
    { id: 'novel', title: 'Change the method or setting', description: 'Add novelty: a new location, format, or tool.', prompt: t => `Try a new way to work on “${t}”`, minutes: 15 },
  ],
  energy: [
    { id: 'light', title: 'Choose the lightest useful step', description: 'Match the work to the energy you actually have.', prompt: t => `Do the easiest useful part of “${t}”`, minutes: 5 },
    { id: 'setup', title: 'Prepare without performing', description: 'Open files, gather inputs, and leave an easy runway.', prompt: t => `Prepare everything needed to resume “${t}”`, minutes: 5 },
    { id: 'reset', title: 'Take a deliberate reset first', description: 'Hydrate, move, and return with a precise restart point.', prompt: t => `Reset briefly, then begin the smallest step of “${t}”`, minutes: 10 },
  ],
  distraction: [
    { id: 'shield', title: 'Build a distraction shield', description: 'Silence notifications and clear unrelated windows.', prompt: t => `Remove distractions, then work only on “${t}”`, minutes: 15 },
    { id: 'capture', title: 'Park distracting thoughts', description: 'Write each interruption down instead of following it.', prompt: t => `Keep a distraction list while working on “${t}”`, minutes: 10 },
    { id: 'ritual', title: 'Use a 60-second focus ritual', description: 'Close tabs, breathe once, state the next action, begin.', prompt: t => `Run a one-minute focus ritual, then start “${t}”`, minutes: 10 },
  ],
  resistance: [
    { id: 'permission', title: 'Commit to only five minutes', description: 'Stopping after the sprint is genuinely allowed.', prompt: t => `Give “${t}” five honest minutes`, minutes: 5 },
    { id: 'why', title: 'Reconnect it to a useful reason', description: 'Name what finishing makes easier for future you.', prompt: t => `Write why “${t}” matters, then take one step`, minutes: 5 },
    { id: 'ugly', title: 'Do the annoying part first', description: 'Remove the piece creating the most emotional friction.', prompt: t => `Start the most resisted part of “${t}”`, minutes: 10 },
  ],
}

const SESSION_KEY = 'procrastinationBuster.sessions'
const colorClasses = {
  violet: 'bg-violet-50 text-violet-700 ring-violet-100 dark:bg-violet-950/50 dark:text-violet-300 dark:ring-violet-900', sky: 'bg-sky-50 text-sky-700 ring-sky-100 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-900',
  fuchsia: 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-100 dark:bg-fuchsia-950/50 dark:text-fuchsia-300 dark:ring-fuchsia-900', rose: 'bg-rose-50 text-rose-700 ring-rose-100 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-900',
  amber: 'bg-amber-50 text-amber-700 ring-amber-100 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-900', emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-900',
  blue: 'bg-blue-50 text-blue-700 ring-blue-100 dark:bg-blue-950/50 dark:text-blue-300 dark:ring-blue-900', orange: 'bg-orange-50 text-orange-700 ring-orange-100 dark:bg-orange-950/50 dark:text-orange-300 dark:ring-orange-900',
}

function TaskPicker({ tasks, projects, value, onChange }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef(null)
  const selected = tasks.find(task => String(task.id) === String(value))
  const projectFor = task => projects.find(item => String(item.id) === String(task?.project_id))
  const filtered = tasks.filter(task => `${task.title} ${projectFor(task)?.title || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  const visibleTasks = filtered.slice(0, 3)

  useEffect(() => {
    if (!open) return undefined
    const close = event => { if (!containerRef.current?.contains(event.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  return <div ref={containerRef} className="mt-5">
    <button type="button" onClick={() => setOpen(current => !current)} aria-haspopup="listbox" aria-expanded={open} className={`flex min-h-16 w-full items-center gap-3 rounded-xl border bg-white px-4 text-left shadow-sm transition dark:bg-slate-900 ${open ? 'border-accent-focus ring-2 ring-accent-focus/30' : 'border-slate-200 hover:border-accent-border hover:shadow-md dark:border-slate-700'}`}>
      <span className={`grid h-10 w-10 flex-none place-items-center rounded-lg ${selected ? 'bg-accent-surface text-accent-text' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'}`}><Target className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">{selected ? <><span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{selected.title}</span><span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">{projectFor(selected)?.title || 'No project'} · {selected.priority || 'medium'} priority</span></> : <><span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Select the task you want to unblock</span><span className="mt-0.5 block text-xs text-slate-400">Search active tasks and projects</span></>}</span>
      <ChevronDown className={`h-5 w-5 flex-none text-slate-400 transition ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <div className="border-b border-slate-100 p-3 dark:border-slate-700"><div className="flex h-10 items-center gap-2 rounded-lg bg-slate-100 px-3 dark:bg-slate-800"><Search className="h-4 w-4 text-slate-400" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search tasks or projects…" className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-200" /></div></div>
      <div className="p-2" role="listbox">{visibleTasks.map(task => { const active = String(task.id) === String(value); return <button key={task.id} type="button" role="option" aria-selected={active} onClick={() => { onChange(String(task.id)); setOpen(false); setQuery('') }} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition ${active ? 'bg-accent-surface' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}><span className={`grid h-8 w-8 flex-none place-items-center rounded-lg ${active ? 'bg-accent-solid text-accent-foreground' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'}`}>{active ? <Check className="h-4 w-4" /> : <Target className="h-4 w-4" />}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-200">{task.title}</span><span className="block truncate text-xs text-slate-400">{projectFor(task)?.title || 'No project'}</span></span><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold capitalize text-slate-500 dark:bg-slate-800 dark:text-slate-300">{task.priority || 'medium'}</span></button> })}{!filtered.length && <div className="px-4 py-7 text-center"><Search className="mx-auto h-5 w-5 text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">No active tasks found</p><p className="mt-1 text-xs text-slate-400">Try a task title or project name.</p></div>}{filtered.length > visibleTasks.length && <p className="border-t border-slate-100 px-3 py-2 text-center text-[11px] text-slate-400 dark:border-slate-700">Refine your search to see {filtered.length - visibleTasks.length} more task{filtered.length - visibleTasks.length === 1 ? '' : 's'}.</p>}</div>
    </div>}
  </div>
}

export default function ProcrastinationBuster({ isOpen, onClose, tasks = [], projects = [], trackedTask, onStart }) {
  const availableTasks = useMemo(() => tasks.filter(task => task.status !== 'completed'), [tasks])
  const [stage, setStage] = useState(0)
  const [taskId, setTaskId] = useState('')
  const [blocker, setBlocker] = useState('')
  const [strategyId, setStrategyId] = useState('')
  const [firstStep, setFirstStep] = useState('')
  const [minutes, setMinutes] = useState(5)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selectedTask = availableTasks.find(task => String(task.id) === String(taskId))
  const selectedBlocker = BLOCKERS.find(item => item.id === blocker)
  const strategies = STRATEGIES[blocker] || []
  const selectedStrategy = strategies.find(item => item.id === strategyId)

  useEffect(() => {
    if (!isOpen) return
    setStage(0); setTaskId(trackedTask?.id != null ? String(trackedTask.id) : ''); setBlocker(''); setStrategyId(''); setFirstStep(''); setMinutes(5); setError('')
  }, [isOpen, trackedTask])
  useEffect(() => {
    if (!isOpen) return undefined
    const key = event => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [isOpen, onClose])

  const selectStrategy = strategy => { setStrategyId(strategy.id); setFirstStep(strategy.prompt(selectedTask.title)); setMinutes(strategy.minutes) }
  const surpriseMe = () => selectStrategy(strategies[Math.floor(Math.random() * strategies.length)])
  const start = async () => {
    if (!selectedTask || !firstStep.trim() || busy) return
    setBusy(true); setError('')
    const response = await onStart(selectedTask)
    if (response?.success === false) { setError(response.error || 'The focus session could not be started.'); setBusy(false); return }
    let history = []
    try { history = JSON.parse(localStorage.getItem(SESSION_KEY) || '[]') } catch { history = [] }
    history.push({ taskId: selectedTask.id, taskTitle: selectedTask.title, blocker, strategy: strategyId, firstStep: firstStep.trim(), minutes, startedAt: new Date().toISOString() })
    localStorage.setItem(SESSION_KEY, JSON.stringify(history.slice(-100)))
    window.dispatchEvent(new CustomEvent('procrastination-buster-started', { detail: { task: selectedTask, firstStep: firstStep.trim(), minutes, blocker, strategy: strategyId } }))
    setBusy(false); setStage(4)
  }
  if (!isOpen) return null

  const headings = ['Choose one task', 'Name the friction', 'Pick a strategy', 'Make a small commitment']
  const subheads = ['Clarity starts with deciding what deserves your attention.', 'No judgment—choose what feels most true right now.', 'Use a practical response matched to the real blocker.', 'Define exactly what “starting” means, then begin.']
  return <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-labelledby="buster-title">
    <button className="absolute inset-0 cursor-default" onClick={onClose} aria-label="Close procrastination buster" />
    <section className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
      <header className="border-b border-slate-200 px-6 py-4 dark:border-slate-700"><div className="flex items-center justify-between"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-accent-surface text-accent-text"><Zap className="h-4 w-4 fill-current" /></span><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">Momentum reset</p><h2 id="buster-title" className="mt-0.5 text-lg font-semibold text-slate-900 dark:text-white">Break the stuck loop</h2></div></div><button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white" aria-label="Close"><X className="h-5 w-5" /></button></div>{stage < 4 && <div className="mt-4 grid grid-cols-4 gap-2">{[0, 1, 2, 3].map(item => <div key={item}><span className={`block h-1 rounded-full transition ${item <= stage ? 'bg-accent-solid' : 'bg-slate-200 dark:bg-slate-700'}`} /><span className={`mt-1.5 hidden text-[10px] font-semibold sm:block ${item === stage ? 'text-accent-text' : 'text-slate-400'}`}>{item + 1}. {['Task', 'Blocker', 'Strategy', 'Start'][item]}</span></div>)}</div>}</header>
      <main className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {stage < 4 && <div><h3 className="text-base font-semibold text-slate-900 dark:text-white">{headings[stage]}</h3><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subheads[stage]}</p></div>}
        {stage === 0 && <><TaskPicker tasks={availableTasks} projects={projects} value={taskId} onChange={setTaskId} />{!availableTasks.length && <p className="mt-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">Create an active task first, then come back here.</p>}<div className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/70"><Clock3 className="mt-0.5 h-4 w-4 flex-none text-slate-400" /><p className="text-xs leading-5 text-slate-500 dark:text-slate-400">You are choosing a direction—not promising to finish. The final commitment can be as short as five minutes.</p></div></>}
        {stage === 1 && <div className="mt-5 grid gap-3 sm:grid-cols-2">{BLOCKERS.map(item => { const Icon = item.icon; const active = blocker === item.id; return <button key={item.id} type="button" onClick={() => { setBlocker(item.id); setStrategyId('') }} className={`group flex min-h-[72px] items-center gap-3 rounded-xl border p-3 text-left transition ${active ? 'border-accent-border bg-accent-surface shadow-sm ring-1 ring-accent-border' : 'border-slate-200 bg-white hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600'}`}><span className={`grid h-9 w-9 flex-none place-items-center rounded-lg ring-1 ${active ? 'bg-accent-solid text-accent-foreground ring-accent-border' : colorClasses[item.color]}`}><Icon className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900 dark:text-white">{item.label}</span><span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{item.subtitle}</span></span>{active && <CheckCircle2 className="h-5 w-5 flex-none text-accent-text" />}</button>})}</div>}
        {stage === 2 && <><div className="mt-5 flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/70"><span className={`grid h-9 w-9 place-items-center rounded-lg ring-1 ${colorClasses[selectedBlocker.color]}`}>{(() => { const Icon = selectedBlocker.icon; return <Icon className="h-4 w-4" /> })()}</span><div><p className="text-sm font-semibold text-slate-900 dark:text-white">{selectedBlocker.label}</p><p className="text-xs text-slate-500 dark:text-slate-400">{selectedBlocker.subtitle}</p></div><button type="button" onClick={surpriseMe} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-accent-border hover:text-accent-text dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"><Shuffle className="h-3.5 w-3.5" />Choose for me</button></div><div className="mt-4 space-y-2.5">{strategies.map((strategy, index) => { const active = strategyId === strategy.id; return <button key={strategy.id} type="button" onClick={() => selectStrategy(strategy)} className={`flex w-full items-center gap-4 rounded-xl border p-4 text-left transition ${active ? 'border-accent-border bg-accent-surface ring-1 ring-accent-border' : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600'}`}><span className={`grid h-9 w-9 flex-none place-items-center rounded-full text-sm font-bold ${active ? 'bg-accent-solid text-accent-foreground' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'}`}>{active ? <Check className="h-4 w-4" /> : index + 1}</span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900 dark:text-white">{strategy.title}</span><span className="mt-1 block text-xs leading-5 text-slate-500 dark:text-slate-400">{strategy.description}</span></span><span className="flex-none rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">{strategy.minutes} min</span></button>})}</div></>}
        {stage === 3 && <><div className="mt-5 rounded-xl border border-accent-border bg-accent-surface p-4"><div className="flex items-center gap-2"><WandSparkles className="h-4 w-4 text-accent-text" /><p className="text-sm font-semibold text-slate-900 dark:text-white">{selectedStrategy.title}</p></div><p className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-300">{selectedStrategy.description}</p></div><label htmlFor="buster-first-step" className="mt-5 block text-sm font-semibold text-slate-900 dark:text-white">Your first visible action</label><input id="buster-first-step" value={firstStep} onChange={event => setFirstStep(event.target.value)} autoFocus className="mt-2 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-accent-focus focus:ring-2 focus:ring-accent-focus/30 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200" placeholder="Open the document and write one sentence" /><div className="mt-5 flex items-center justify-between gap-4"><div><p className="text-sm font-semibold text-slate-900 dark:text-white">Starter sprint</p><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Stopping afterward is allowed.</p></div><div className="flex gap-2">{[5, 10, 15, 25].map(value => <button key={value} type="button" onClick={() => setMinutes(value)} className={`h-9 min-w-11 rounded-lg border px-3 text-sm font-semibold transition ${minutes === value ? 'border-accent-border bg-accent-surface text-accent-text ring-1 ring-accent-border' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{value}</button>)}</div></div>{error && <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{error}</p>}</>}
        {stage === 4 && <div className="flex min-h-[350px] flex-col items-center justify-center py-8 text-center"><span className="relative grid h-16 w-16 place-items-center rounded-full bg-accent-surface text-accent-text ring-1 ring-accent-border"><Play className="relative h-7 w-7 fill-current" /></span><p className="mt-6 text-xs font-bold uppercase tracking-[.18em] text-accent-text">Focus timer started</p><h3 className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">Momentum beats motivation.</h3><p className="mt-3 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">For the next {minutes} minutes, your only job is:</p><p className="mt-3 max-w-lg rounded-xl bg-slate-100 px-5 py-3 text-sm font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">{firstStep}</p><button type="button" onClick={onClose} className="mt-7 h-9 rounded-lg bg-accent-solid px-4 text-sm font-semibold text-accent-foreground hover:bg-accent-solid-hover">Close and focus</button></div>}
      </main>
      {stage < 4 && <footer className="flex items-center justify-between border-t border-slate-200 bg-slate-50/80 px-6 py-4 dark:border-slate-700 dark:bg-slate-950/30"><button type="button" onClick={() => stage === 0 ? onClose() : setStage(stage - 1)} className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-slate-500 hover:bg-white hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-white"><ArrowLeft className="h-4 w-4" />{stage === 0 ? 'Not now' : 'Back'}</button>{stage < 3 ? <button type="button" disabled={stage === 0 ? !selectedTask : stage === 1 ? !blocker : !strategyId} onClick={() => setStage(stage + 1)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent-solid px-4 text-sm font-semibold text-accent-foreground shadow-sm hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:opacity-40">Continue<ArrowRight className="h-4 w-4" /></button> : <button type="button" disabled={!firstStep.trim() || busy} onClick={start} className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent-solid px-4 text-sm font-semibold text-accent-foreground shadow-sm hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />}Start {minutes}-minute sprint</button>}</footer>}
    </section>
  </div>
}
