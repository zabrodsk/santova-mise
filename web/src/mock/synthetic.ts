// Syntetická velká vločka jen pro test výkonu v mocku (f_big500 apod.).
// Náhodné segmenty, nejde o geometrii z receptu.
import type { Flake, FlakeBranch, Mission, RouteStop, Seg } from '../types'

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}

export function syntheticFlake(id: string, n: number): Flake {
  const rand = rng(n)
  const maxRadius = 1.35 + Math.log2(1 + n / 4) * 0.12
  const branches: FlakeBranch[] = [
    { id: 'arm', author: null, acceptedAt: null, segs: [[0.06, 0, maxRadius * 0.8, 0, 3, 0]] },
  ]
  for (let i = 0; i < n; i++) {
    const t = 0.1 + rand() * 0.9 * maxRadius * 0.8
    const a = (rand() * 60 * Math.PI) / 180
    const len = 0.05 + rand() * 0.25
    const x2 = t + Math.cos(a) * len, y2 = Math.sin(a) * len
    const trunkW = Math.min(3, 6 * len) // finální w jako na serveru (min(3; 6 × délka kmene) × w segmentu)
    const segs: Seg[] = [[t, 0, x2, y2, trunkW * 0.8, 0]]
    for (let j = 1; j <= 3; j++) {
      const u = j / 4
      const px = t + (x2 - t) * u, py = y2 * u
      segs.push([px, py, px + Math.cos(a + 0.9) * len * 0.25, py + Math.sin(a + 0.9) * len * 0.25, trunkW * 0.3, 1])
    }
    segs.push([x2, y2, x2 + Math.cos(a) * 0.03, y2 + Math.sin(a) * 0.03, trunkW * 0.35, 2])
    branches.push({ id: `b_syn${String(i).padStart(7, '0')}`, author: { name: `Bot ${i + 1}` }, acceptedAt: null, segs })
  }
  return { flakeId: id, owner: { name: 'Syntetická' }, version: n, maxRadius, branches }
}

// Syntetická světová trasa (?stops=N v mocku): body po celém světě, pořadí podle délky.
export function syntheticMission(base: Mission, n: number): Mission {
  const rand = rng(n + 7)
  const pts: RouteStop[] = Array.from({ length: n }, (_, i) => [
    `s_syn${String(i).padStart(7, '0')}`,
    Math.round((-45 + rand() * 115) * 1e4) / 1e4,
    Math.round((-180 + rand() * 360) * 1e4) / 1e4,
  ])
  pts.sort((a, b) => a[2] - b[2])
  const stops: RouteStop[] = [['pole', 90, 0], ...pts, ['pole', 90, 0]]
  return { ...base, counts: { participants: n, branches: n, stops: n }, route: { version: n, lengthKm: n * 900, stops } }
}
