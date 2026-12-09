import { useEffect, useRef, type RefObject } from 'react'
import { usePhase } from '../phase'
import { mountRibbon, type RibbonHandle } from './ribbonEngine'

/** Stuha přes celý kořen stránky. `layoutKey` se změní, když se změní rozložení (načtená data, fáze). */
export default function Ribbon({ root, layoutKey }: { root: RefObject<HTMLElement | null>; layoutKey: string }) {
  const svg = useRef<SVGSVGElement>(null)
  const handle = useRef<RibbonHandle | null>(null)
  const phase = usePhase()

  useEffect(() => {
    if (!svg.current || !root.current) return
    const h = mountRibbon(svg.current, root.current)
    handle.current = h
    return () => {
      h.destroy()
      handle.current = null
    }
  }, [root])

  // nové barvy (den/noc) a nové kotvy
  useEffect(() => {
    handle.current?.refresh()
  }, [phase, layoutKey])

  return <svg ref={svg} className="rb" aria-hidden="true" focusable="false" />
}
