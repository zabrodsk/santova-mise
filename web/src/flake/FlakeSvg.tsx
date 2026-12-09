import { forwardRef, useMemo, useState, type PointerEvent } from 'react'
import type { Flake, FlakeBranch } from '../types'
import { groupByWidth, hitTest, symmetricPath } from './geometry'

export const ICE = '#a9d6ff'
export const GOLD = '#ffcf5a'
/** Tloušťka čáry pro w = 1 v jednotkách vločky. */
const BASE_STROKE = 0.028

interface Props {
  flake: Flake
  /** id zvýrazněné větve (zlatá) */
  highlightId?: string | null
  /** id větve, která se právě „vyroste“ (F4) */
  growId?: string | null
  /** vypnout hover/tap (např. malý náhled) */
  interactive?: boolean
  onSelect?: (branch: FlakeBranch | null) => void
  className?: string
  title?: string
}

interface Tip {
  branch: FlakeBranch
  x: number
  y: number
}

function BranchPaths({ branch, color, scale, grow }: { branch: FlakeBranch; color: string; scale: number; grow?: boolean }) {
  const groups = useMemo(() => [...groupByWidth([branch])], [branch])
  return (
    <g className={grow ? 'flake-grow' : undefined}>
      {groups.map(([w, segs]) => (
        <path
          key={w}
          d={symmetricPath(segs)}
          stroke={color}
          strokeWidth={BASE_STROKE * w * scale}
          pathLength={grow ? 1 : undefined}
        />
      ))}
    </g>
  )
}

const FlakeSvg = forwardRef<SVGSVGElement, Props>(function FlakeSvg(
  { flake, highlightId, growId, interactive = true, onSelect, className, title },
  ref,
) {
  const [tip, setTip] = useState<Tip | null>(null)
  const R = Math.max(flake.maxRadius, 0.5) * 1.06

  const special = (id: string) => id === highlightId || id === growId
  const base = useMemo(
    () => [...groupByWidth(flake.branches.filter((b) => !special(b.id)))].map(([w, segs]) => ({ w, d: symmetricPath(segs) })),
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
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`}
        role="img"
        aria-label={title ?? 'Vločka'}
        fill="none"
        strokeLinecap="round"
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
          {base.map(({ w, d }) => (
            <path key={w} d={d} stroke={ICE} strokeWidth={BASE_STROKE * w} />
          ))}
        </g>
        {growing && <BranchPaths key={growing.id} branch={growing} color={ICE} scale={1} grow />}
        {highlighted && (
          <g className="flake-highlight">
            <BranchPaths key={highlighted.id} branch={highlighted} color={GOLD} scale={1.5} grow={highlighted.id === growId} />
          </g>
        )}
      </svg>
      {tip && (
        <div className="flake-tip" style={{ left: tip.x, top: tip.y }}>
          {tip.branch.author?.name}
          {tip.branch.author?.xHandle && <span className="muted"> @{tip.branch.author.xHandle}</span>}
        </div>
      )}
    </div>
  )
})

export default FlakeSvg
