import {useEffect, useRef, useState} from 'react'

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const ease = (t: number) => 1 - Math.pow(1 - t, 4)

/** A number that glides to its new value instead of jumping. Starts from 0 on first render. */
export function AnimatedNumber({value, decimals = 0, duration = 900}: {value: number; decimals?: number; duration?: number}) {
  const [shown, setShown] = useState(() => reduced() ? value : 0)
  const from = useRef(shown)
  useEffect(() => {
    if (!Number.isFinite(value)) return
    if (reduced()) { setShown(value); from.current = value; return }
    const start = performance.now(), a = from.current
    let frame = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration), v = a + (value - a) * ease(k)
      setShown(v); from.current = v
      if (k < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, duration])
  return <>{shown.toFixed(decimals)}</>
}

const colors = ['#32624b', '#87a56f', '#c28f3d', '#739bbb', '#b5d39a', '#e8c27a']

/** A short confetti burst. Remount (change its key) to play it again. */
export function Celebration({big = false}: {big?: boolean}) {
  const [pieces] = useState(() => Array.from({length: big ? 90 : 42}, (_, i) => ({
    left: big ? Math.random() * 100 : 35 + Math.random() * 30,
    x: (Math.random() - .5) * (big ? 260 : 420),
    y: -(big ? 120 : 180) - Math.random() * 260,
    r: Math.random() * 720 - 360,
    delay: Math.random() * (big ? 350 : 120),
    size: 6 + Math.random() * 6,
    color: colors[i % colors.length],
    round: Math.random() < .35,
  })))
  const [done, setDone] = useState(reduced())
  useEffect(() => { const t = setTimeout(() => setDone(true), 2600); return () => clearTimeout(t) }, [])
  if (done) return null
  return <div className={`confetti${big ? ' big' : ''}`} aria-hidden="true">
    {pieces.map((p, i) => <i key={i} style={{
      left: `${p.left}%`, width: p.size, height: p.round ? p.size : p.size * .45, background: p.color, borderRadius: p.round ? '50%' : 2,
      animationDelay: `${p.delay}ms`, ['--x' as string]: `${p.x}px`, ['--y' as string]: `${p.y}px`, ['--r' as string]: `${p.r}deg`,
    }}/>)}
  </div>
}
