// Symetrie a hit-test nad kanonickými segmenty ze serveru. Žádná geometrie z receptu.
import type { Flake, FlakeBranch, Seg } from '../types'

const COS = Array.from({ length: 6 }, (_, k) => Math.cos((k * Math.PI) / 3))
const SIN = Array.from({ length: 6 }, (_, k) => Math.sin((k * Math.PI) / 3))

const f = (n: number) => (Math.round(n * 1000) / 1000).toString()

/** Path data se všemi 12 kopiemi segmentů (6 otočení × zrcadlení y → −y). */
export function symmetricPath(segs: Seg[]): string {
  let d = ''
  for (const [x1, y1, x2, y2] of segs) {
    for (let k = 0; k < 6; k++) {
      const c = COS[k], s = SIN[k]
      for (const m of [1, -1]) {
        const ay = y1 * m, by = y2 * m
        d += `M${f(x1 * c - ay * s)} ${f(x1 * s + ay * c)}L${f(x2 * c - by * s)} ${f(x2 * s + by * c)}`
      }
    }
  }
  return d
}

/** Délka segmentů jednoho ramena (pro animaci růstu). */
export function armLength(segs: Seg[]): number {
  return segs.reduce((sum, [x1, y1, x2, y2]) => sum + Math.hypot(x2 - x1, y2 - y1), 0)
}

/** Seskupí segmenty podle zaokrouhlené tloušťky, aby stačilo pár <path>. */
export function groupByWidth(branches: FlakeBranch[], step = 0.1): Map<number, Seg[]> {
  const groups = new Map<number, Seg[]>()
  for (const b of branches) {
    for (const seg of b.segs) {
      const w = Math.max(step, Math.round(seg[4] / step) * step)
      const key = Math.round(w * 100) / 100
      let g = groups.get(key)
      if (!g) groups.set(key, (g = []))
      g.push(seg)
    }
  }
  return groups
}

/** Převede bod do kanonického výseku kopie 0 (úhel 0…30°). */
export function toCanonical(x: number, y: number): [number, number] {
  const r = Math.hypot(x, y)
  let a = Math.atan2(y, x)
  const sector = Math.PI / 3
  a = ((a % sector) + sector) % sector // 0…60°
  if (a > sector / 2) a = sector - a // zrcadlení
  return [r * Math.cos(a), r * Math.sin(a)]
}

function distToSeg(px: number, py: number, [x1, y1, x2, y2]: Seg): number {
  const dx = x2 - x1, dy = y2 - y1
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

/** Najde větev s autorem nejblíž bodu (souřadnice vločky), nebo null. */
export function hitTest(flake: Flake, x: number, y: number, tolerance: number): FlakeBranch | null {
  const [cx, cy] = toCanonical(x, y)
  let best: FlakeBranch | null = null
  let bestD = tolerance
  for (const b of flake.branches) {
    if (!b.author) continue
    for (const seg of b.segs) {
      // kanonický výsek je jen y ≥ 0; segment může ležet i pod osou, tak zkusíme i zrcadlo
      const d = Math.min(distToSeg(cx, cy, seg), distToSeg(cx, -cy, seg))
      if (d < bestD) {
        bestD = d
        best = b
      }
    }
  }
  return best
}

/** Všech 12 kopií segmentů jako [x1, y1, x2, y2, w, kind, kopie] (pro 3D náhled). */
export function symmetricSegments(segs: Seg[]): [number, number, number, number, number, number, number][] {
  const out: [number, number, number, number, number, number, number][] = []
  for (const [x1, y1, x2, y2, w, kind] of segs) {
    for (let k = 0; k < 6; k++) {
      const c = COS[k], s = SIN[k]
      for (const m of [1, -1]) {
        const ay = y1 * m, by = y2 * m
        out.push([x1 * c - ay * s, x1 * s + ay * c, x2 * c - by * s, x2 * s + by * c, w, kind, k * 2 + (m === 1 ? 0 : 1)])
      }
    }
  }
  return out
}
