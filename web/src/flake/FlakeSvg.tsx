import { forwardRef, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type Ref } from 'react'
import type { Flake, FlakeBranch } from '../types'
import { groupByWidth, hitTest, symmetricPath } from './geometry'

// Tloušťka a měřítko podle docs/plan/vlocka.md, sekce 11. Barvy z designu „Červená stuha":
// tahy var(--c-flake) (stříbrná), tvoje/zvýrazněná větev var(--c-flake-mine) (červená stuha). Viz components.css.

/** Tloušťka čáry v jednotkách vločky: max(0,35 px; 0,9 × w × px_na_jednotku / 48,5). */
export function strokeUnits(w: number, pxPerUnit: number): number {
  return Math.max(0.35 / pxPerUnit, (0.9 * w) / 48.5)
}

/** Poloměr, na který se vločka roztáhne: skutečný poloměr × 1,05 (vlocka.md, sekce 11). */
export function fitRadius(flake: Flake): number {
  return Math.max(flake.maxRadius, 0.5) * 1.05
}

interface Props {
  flake: Flake
  /** id zvýrazněné větve (zlatá) */
  highlightId?: string | null
  /** id větve, která se právě „vyroste“ (F4) */
  growId?: string | null
  /** vypnout hover/tap (např. malý náhled) */
  interactive?: boolean
  /** společné měřítko pro srovnání více vloček; jinak se vločka roztáhne na svůj poloměr × 1,05 */
  scaleRadius?: number
  onSelect?: (branch: FlakeBranch | null) => void
  className?: string
  title?: string
}

interface Tip {
  branch: FlakeBranch
  x: number
  y: number
}

function BranchPaths({ branch, mine, ppu, grow }: { branch: FlakeBranch; mine?: boolean; ppu: number; grow?: boolean }) {
  const groups = useMemo(() => [...groupByWidth([branch], 0.05)], [branch])
  const cls = [mine ? 'is-mine' : '', grow ? 'flake-grow' : ''].filter(Boolean).join(' ') || undefined
  return (
    <g className={cls}>
      {groups.map(([w, segs]) => (
        <path key={w} d={symmetricPath(segs)} strokeWidth={strokeUnits(w, ppu)} pathLength={grow ? 1 : undefined} />
      ))}
    </g>
  )
}

function useMergedRef<T>(outer: Ref<T>, inner: { current: T | null }) {
  return useCallback(
    (el: T | null) => {
      inner.current = el
      if (typeof outer === 'function') outer(el)
      else if (outer) (outer as { current: T | null }).current = el
    },
    [outer, inner],
  )
}

const FlakeSvg = forwardRef<SVGSVGElement, Props>(function FlakeSvg(
  { flake, highlightId, growId, interactive = true, scaleRadius, onSelect, className, title },
  ref,
) {
  const [tip, setTip] = useState<Tip | null>(null)
  const R = scaleRadius ?? fitRadius(flake)

  // skutečná velikost na obrazovce: potřebujeme px na jednotku pro minimální tloušťku a záři
  const inner = useRef<SVGSVGElement | null>(null)
  const setRef = useMergedRef(ref, inner)
  const [sizePx, setSizePx] = useState(600)
  useEffect(() => {
    const el = inner.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSizePx(Math.max(1, e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const ppu = sizePx / 2 / R

  const special = (id: string) => id === highlightId || id === growId
  const groups = useMemo(
    () => [...groupByWidth(flake.branches.filter((b) => !special(b.id)), 0.05)].map(([w, segs]) => ({ w, d: symmetricPath(segs) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [flake, highlightId, growId],
  )
  const highlighted = flake.branches.find((b) => b.id === highlightId)
  const growing = flake.branches.find((b) => b.id === growId && b.id !== highlightId)

  function locate(e: PointerEvent<SVGSVGElement>) {
    const svg = e.currentTarget
    const ctm = svg.getScreenCTM()
    if (!ctm) return null
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    // tolerance ~ 14 px v souřadnicích vločky
    const tol = 14 / ctm.a
    const branch = hitTest(flake, p.x, p.y, tol)
    const rect = svg.getBoundingClientRect()
    return branch ? { branch, x: e.clientX - rect.left, y: e.clientY - rect.top } : null
  }

  return (
    <div className={`flake ${className ?? ''}`}>
      <svg
        ref={setRef}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`}
        role="img"
        aria-label={title ?? 'Snowflake'}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        onPointerMove={interactive ? (e) => e.pointerType === 'mouse' && setTip(locate(e)) : undefined}
        onPointerLeave={interactive ? () => setTip(null) : undefined}
        onPointerDown={
          interactive
            ? (e) => {
                const t = locate(e)
                setTip(t)
                onSelect?.(t?.branch ?? null)
              }
            : undefined
        }
      >
        <g>
          {groups.map(({ w, d }) => (
            <path key={w} d={d} strokeWidth={strokeUnits(w, ppu)} />
          ))}
          {growing && <BranchPaths key={growing.id} branch={growing} ppu={ppu} grow />}
          {highlighted && <BranchPaths key={highlighted.id} branch={highlighted} mine ppu={ppu} grow={highlighted.id === growId} />}
        </g>
      </svg>
      {tip && (
        <div className="tip" style={{ left: tip.x, top: tip.y }}>
          {tip.branch.author?.name}
          {tip.branch.author?.xHandle && <span className="muted"> @{tip.branch.author.xHandle}</span>}
        </div>
      )}
    </div>
  )
})

export default FlakeSvg
