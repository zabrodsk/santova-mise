import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import bowUrl from '../design/assets/bow.svg'
import { t } from '../i18n'
import type { Flake } from '../types'
import FlakeSvg, { fitRadius } from './FlakeSvg'

// Dárek je do 24. 12. překvapení: zabalená krabice a lupa. V lupě je skutečná vločka, zvětšená kolem
// bodu pod lupou a oříznutá na malý kruh, takže je vidět vždy jen kousek, nikdy celý tvar.

const ZOOM = 2.4
const INSET = 0.08 // okraj krabice kolem vločky

// Dárek roste s přáteli: milníky 1, 3, 5, 10 a 25 přátel. Každá úroveň je o kousek větší krabice,
// větší lupa (víc je vidět) a jeden detail navíc. Směr odpovídá R(n), ale kroky jsou čitelné.
export const GIFT_MILESTONES = [1, 3, 5, 10, 25]
const SCALE = [0.7, 0.76, 0.82, 0.88, 0.94, 1] // šířka krabice vůči plné velikosti
const LENS = [0.1, 0.12, 0.14, 0.16, 0.19, 0.22] // poloměr lupy jako podíl strany dárku

export const giftLevel = (friends: number) => GIFT_MILESTONES.filter((m) => friends >= m).length
/** Kolik přátel ještě chybí do další velikosti, null na nejvyšší úrovni. */
export const friendsToNext = (friends: number) => {
  const next = GIFT_MILESTONES.find((m) => friends < m)
  return next == null ? null : next - friends
}

interface Props {
  flake: Flake
  /** počet botů přátel, kteří na dárku pracují (úroveň dárku) */
  friends: number
  /** id větve, nad kterou lupa začne (odkaz „můj kousek“) */
  highlightId?: string | null
  growId?: string | null
}

/** Bod větve v px dárku: střed nejvzdálenějšího segmentu (špička větve). */
function branchPoint(flake: Flake, id: string, size: number): [number, number] | null {
  const b = flake.branches.find((x) => x.id === id)
  if (!b || !b.segs.length) return null
  const far = b.segs.reduce((best, s) => (Math.hypot(s[2], s[3]) > Math.hypot(best[2], best[3]) ? s : best))
  const R = fitRadius(flake)
  const inner = size * (1 - 2 * INSET)
  const x = size * INSET + ((far[0] + far[2]) / 2 + R) / (2 * R) * inner
  const y = size * INSET + ((far[1] + far[3]) / 2 + R) / (2 * R) * inner
  return [x, y]
}

export default function GiftPeek({ flake, friends, highlightId, growId }: Props) {
  const level = giftLevel(friends)
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(0)
  const [pos, setPos] = useState<[number, number] | null>(null)
  const [touched, setTouched] = useState(false)
  const dragging = useRef(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const r = size * LENS[level]
  const clamp = (x: number, y: number): [number, number] => {
    const m = r * 0.6
    return [Math.min(size - m, Math.max(m, x)), Math.min(size - m, Math.max(m, y))]
  }

  // výchozí poloha: nad zvýrazněnou větví, jinak vpravo nahoře od středu (mimo stuhu)
  useEffect(() => {
    if (!size) return
    setPos((p) => {
      if (p && touched) return clamp(p[0], p[1])
      const hit = highlightId ? branchPoint(flake, highlightId, size) : null
      return clamp(...(hit ?? [size * 0.72, size * 0.28]))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, highlightId, level])

  function moveTo(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    setPos(clamp(e.clientX - rect.left, e.clientY - rect.top))
    setTouched(true)
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = size * 0.04
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const v = d[e.key]
    if (!v || !pos) return
    e.preventDefault()
    setPos(clamp(pos[0] + v[0], pos[1] + v[1]))
    setTouched(true)
  }

  const [x, y] = pos ?? [0, 0]
  return (
    <div className="gift-peek-wrap">
      <div
        ref={box}
        className={`gift-peek gift-peek--l${level}`}
        style={{ ['--gift-scale' as string]: SCALE[level] }}
        data-level={level}
        role="img"
        aria-label={t.giftAria}
        tabIndex={0}
        onKeyDown={onKey}
        onPointerMove={(e) => {
          // myš: lupa jde za kurzorem; prst a pero: jen při tažení
          if (e.pointerType === 'mouse' || dragging.current) moveTo(e)
        }}
        onPointerDown={(e) => {
          dragging.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          moveTo(e)
        }}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        {level >= 3 && <div className="gift-peek__lid" aria-hidden="true" />}
        <div className="gift-peek__ribbon" aria-hidden="true" />
        {level >= 1 && <img className="gift-peek__bow" src={bowUrl} alt="" />}
        {level >= 5 && <div className="gift-peek__tag" aria-hidden="true" />}
        {pos && size > 0 && (
          <>
            <div className="gift-peek__inside" style={{ clipPath: `circle(${r}px at ${x}px ${y}px)` }} aria-hidden="true">
              <div className="gift-peek__flake" style={{ transformOrigin: `${x}px ${y}px`, transform: `scale(${ZOOM})` }}>
                <div style={{ position: 'absolute', inset: `${INSET * 100}%` }}>
                  <FlakeSvg flake={flake} interactive={false} highlightId={highlightId} growId={growId} />
                </div>
              </div>
            </div>
            <div className="gift-peek__lens" style={{ width: 2 * r, height: 2 * r, left: x - r, top: y - r }} aria-hidden="true" />
          </>
        )}
      </div>
      <p className={`gift-peek__hint${touched ? ' is-gone' : ''}`}>{t.peekHint}</p>
    </div>
  )
}
