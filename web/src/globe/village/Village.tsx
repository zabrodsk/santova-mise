import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { t } from '../../i18n'
import type { Seg } from '../../types'
import type { Sky } from '../theme'
import { createVillage, type VillageHandle } from './scene'

export interface VillageProps {
  flakeSegs?: Seg[] | null
  delivered: boolean
  sky: Sky
  onExit: () => void
  onFlake?: () => void
}

// tlačítka dole uprostřed vedle sebe (místo samostatně umístěného .workshop-exit)
const BAR: CSSProperties = {
  position: 'absolute',
  left: 16,
  right: 16,
  bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))',
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: 10,
}

/** Celoobrazovková Elfí vesnička nad glóbem: přílet, rozhlížení, odlet. */
export default function Village({ flakeSegs, delivered, sky, onExit, onFlake }: VillageProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const handle = useRef<VillageHandle | null>(null)
  const [stage, setStage] = useState<'entering' | 'inside' | 'leaving'>('entering')
  const exitRef = useRef(onExit)
  useEffect(() => {
    exitRef.current = onExit
  })

  useEffect(() => {
    if (!canvas.current) return
    const h = createVillage(canvas.current, {
      flakeSegs,
      delivered,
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
    // vesnička se staví jednou při otevření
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
    <div className={`workshop is-${stage}`} data-sky={sky} role="dialog" aria-modal="true" aria-label={t.elvesVillage}>
      <canvas ref={canvas} className="workshop-canvas" />
      <div className="workshop-head">
        <h2>{t.elvesVillage}</h2>
        <p className="muted">{stage === 'inside' ? t.villageHint : t.villageEntering}</p>
      </div>
      <div style={BAR}>
        <button type="button" className="globe-btn" onClick={() => void leave()} autoFocus>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M12 4l-6 6 6 6" fill="none" />
          </svg>
          {t.backToGlobe}
        </button>
        {onFlake && (
          <button type="button" className="globe-btn" onClick={onFlake}>
            {t.seeElvesFlake}
          </button>
        )}
      </div>
    </div>
  )
}
