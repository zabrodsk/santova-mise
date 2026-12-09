import { useEffect, useRef, useState } from 'react'
import { t } from '../../i18n'
import type { Seg } from '../../types'
import type { Sky } from '../theme'
import { createWorkshop, type WorkshopHandle } from './scene'

export interface WorkshopProps {
  flakeSegs?: Seg[] | null
  santaAway: boolean
  sky: Sky
  onExit: () => void
}

/** Celoobrazovková dílna nad glóbem: průlet dovnitř, rozhlížení, průlet ven. */
export default function Workshop({ flakeSegs, santaAway, sky, onExit }: WorkshopProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const handle = useRef<WorkshopHandle | null>(null)
  const [stage, setStage] = useState<'entering' | 'inside' | 'leaving'>('entering')
  const exitRef = useRef(onExit)
  useEffect(() => {
    exitRef.current = onExit
  })

  useEffect(() => {
    if (!canvas.current) return
    const h = createWorkshop(canvas.current, {
      flakeSegs,
      santaAway,
      sky,
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      compact: window.innerWidth < 600,
    })
    handle.current = h
    let alive = true
    void h.enter().then(() => alive && setStage('inside'))
    return () => {
      alive = false
      h.dispose()
      handle.current = null
    }
    // dílna se staví jednou při otevření
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const leave = async () => {
    if (stage === 'leaving') return
    setStage('leaving')
    await handle.current?.exit()
    exitRef.current()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void leave()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className={`workshop is-${stage}`} data-sky={sky} role="dialog" aria-modal="true" aria-label={t.workshop}>
      <canvas ref={canvas} className="workshop-canvas" />
      <div className="workshop-head">
        <h2>{t.workshop}</h2>
        <p className="muted">{stage === 'inside' ? t.workshopHint : t.workshopEntering}</p>
      </div>
      <button type="button" className="globe-btn workshop-exit" onClick={() => void leave()} autoFocus>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M12 4l-6 6 6 6" fill="none" />
        </svg>
        {t.backToGlobe}
      </button>
    </div>
  )
}
