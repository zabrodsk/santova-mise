// Stuha: jediný vánoční prvek home page. Procedurální saténová stuha vedená přes kotvy rozmístěné v CSS
// (`<i data-rb="pramen.pořadí" data-twist>`), s přetočením a stínováním podle natočení.
// Odvíjí se podle scrollu na hodinách GSAP (žádný vlastní scroll listener ani rAF).
import { gsap } from 'gsap'

interface Pt {
  x: number
  y: number
  twist: number
}

interface Sample {
  x: number
  y: number
  nx: number
  ny: number
  s: number
}

const NS = 'http://www.w3.org/2000/svg'
const STEP = 4 // px mezi vzorky křivky
const RUN = 2 // vzorků na jeden dílek (≈ 8 px): po dílcích se stuha odvíjí

/** Catmull-Rom přes body, vzorkovaný po STEP px. Vrací i délku oblouku u každého vstupního bodu. */
function sample(pts: Pt[]): { samples: Sample[]; at: number[] } {
  const p = [pts[0], ...pts, pts[pts.length - 1]]
  const out: { x: number; y: number }[] = []
  const atIndex: number[] = []
  for (let i = 1; i < p.length - 2; i++) {
    const [a, b, c, d] = [p[i - 1], p[i], p[i + 1], p[i + 2]]
    const n = Math.max(2, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / STEP))
    atIndex.push(out.length)
    for (let k = 0; k < n; k++) {
      const u = k / n
      const u2 = u * u
      const u3 = u2 * u
      out.push({
        x: 0.5 * (2 * b.x + (c.x - a.x) * u + (2 * a.x - 5 * b.x + 4 * c.x - d.x) * u2 + (3 * b.x - a.x - 3 * c.x + d.x) * u3),
        y: 0.5 * (2 * b.y + (c.y - a.y) * u + (2 * a.y - 5 * b.y + 4 * c.y - d.y) * u2 + (3 * b.y - a.y - 3 * c.y + d.y) * u3),
      })
    }
  }
  atIndex.push(out.length)
  out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y })

  const samples: Sample[] = []
  let s = 0
  for (let i = 0; i < out.length; i++) {
    const prev = out[Math.max(0, i - 1)]
    const next = out[Math.min(out.length - 1, i + 1)]
    if (i > 0) s += Math.hypot(out[i].x - prev.x, out[i].y - prev.y)
    const tx = next.x - prev.x
    const ty = next.y - prev.y
    const len = Math.hypot(tx, ty) || 1
    samples.push({ x: out[i].x, y: out[i].y, nx: -ty / len, ny: tx / len, s })
  }
  return { samples, at: atIndex.map((i) => samples[i].s) }
}

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

type Rgb = [number, number, number]
function parseColor(v: string, fallback: Rgb): Rgb {
  const m = /^#([0-9a-f]{6})$/i.exec(v.trim())
  if (!m) return fallback
  const n = parseInt(m[1], 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const css = (c: Rgb) => `rgb(${c.map((v) => Math.round(v)).join(' ')})`

interface Piece {
  el: SVGPathElement
  /** nejnižší bod stuhy až po tento dílek: podle něj se stuha odvíjí se scrollem */
  reach: number
}

export interface RibbonHandle {
  refresh: () => void
  destroy: () => void
}

export function mountRibbon(svg: SVGSVGElement, root: HTMLElement): RibbonHandle {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let pieces: Piece[] = []
  let shown = 0 // kolik dílků je vidět (plynulá hodnota)
  let applied = 0

  function build() {
    const style = getComputedStyle(root)
    const width = parseFloat(style.getPropertyValue('--rb-w')) || 28
    const front = parseColor(style.getPropertyValue('--c-ribbon'), [189, 24, 52])
    const back = parseColor(style.getPropertyValue('--c-ribbon-back'), [142, 16, 38])
    const dark: Rgb = [0, 0, 0]
    const light: Rgb = [255, 255, 255]
    const box = root.getBoundingClientRect()

    // kotvy: jen viditelné (mobil a desktop mají vlastní sady), seřazené podle pramene a pořadí
    const strands = new Map<number, (Pt & { order: number })[]>()
    for (const el of root.querySelectorAll<HTMLElement>('[data-rb]')) {
      if (el.offsetParent === null) continue
      const [strand, order] = (el.dataset.rb ?? '').split('.').map(Number)
      const r = el.getBoundingClientRect()
      const list = strands.get(strand) ?? []
      list.push({ x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top, twist: Number(el.dataset.twist ?? 0), order })
      strands.set(strand, list)
    }

    const frag = document.createDocumentFragment()
    const next: Piece[] = []
    let reach = -Infinity
    for (const key of [...strands.keys()].sort((a, b) => a - b)) {
      const pts = strands.get(key)!.sort((a, b) => a.order - b.order)
      if (pts.length < 2) continue
      const { samples, at } = sample(pts)
      const span = width * 5 // délka, na které se stuha přetočí
      const theta = (s: number) => {
        let a = 0.42 * Math.sin(s / 170 + key) + 0.18 // lehké vlnění, ať satén není plochý
        pts.forEach((p, i) => {
          if (p.twist) a += p.twist * Math.PI * smooth((s - at[i]) / span + 0.5)
        })
        return a
      }
      for (let i = 0; i < samples.length - 1; i += RUN) {
        const end = Math.min(samples.length - 1, i + RUN)
        const left: string[] = []
        const right: string[] = []
        for (let k = i; k <= end; k++) {
          const p = samples[k]
          const h = Math.max(0.7, (width / 2) * Math.abs(Math.cos(theta(p.s))))
          left.push(`${(p.x + p.nx * h).toFixed(1)} ${(p.y + p.ny * h).toFixed(1)}`)
          right.push(`${(p.x - p.nx * h).toFixed(1)} ${(p.y - p.ny * h).toFixed(1)}`)
          if (p.y > reach) reach = p.y
        }
        const a = theta(samples[Math.floor((i + end) / 2)].s)
        const c = Math.cos(a)
        const facing = Math.abs(c)
        // líc a rub, tmavší při natočení hranou, úzký lesk při pohledu zpříma
        let col = mix(c >= 0 ? front : back, dark, 0.34 * (1 - facing) ** 1.4)
        col = mix(col, light, 0.16 * Math.max(0, Math.cos(a - 0.5)) ** 10)
        const fill = css(col)
        const el = document.createElementNS(NS, 'path')
        el.setAttribute('d', `M${left.join('L')}L${right.reverse().join('L')}Z`)
        el.setAttribute('fill', fill)
        el.setAttribute('stroke', fill)
        frag.appendChild(el)
        next.push({ el, reach })
      }
    }
    svg.replaceChildren(frag)
    pieces = next
    applied = pieces.length // nově vložené dílky jsou vidět, apply() je srovná
  }

  function target(): number {
    if (reduced) return pieces.length
    const top = root.getBoundingClientRect().top
    const vh = window.innerHeight
    const max = document.documentElement.scrollHeight - vh
    // krátká stránka (404) se odvine celá; jinak čelo stuhy drží 86 % výšky okna a u konce stránky dojede až dolů
    if (max < vh * 0.25) return pieces.length
    const progress = Math.min(1, Math.max(0, window.scrollY / max))
    const line = -top + vh * (0.86 + 0.16 * progress ** 4)
    let lo = 0
    let hi = pieces.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (pieces[mid].reach <= line) lo = mid + 1
      else hi = mid
    }
    return lo
  }

  function apply(n: number) {
    const to = Math.max(0, Math.min(pieces.length, Math.round(n)))
    if (to === applied) return
    for (let i = Math.min(to, applied); i < Math.max(to, applied); i++) pieces[i].el.style.display = i < to ? '' : 'none'
    applied = to
    root.classList.toggle('is-tied', to >= pieces.length && pieces.length > 0)
  }

  function tick() {
    if (!pieces.length) return
    const goal = target()
    const d = goal - shown
    if (Math.abs(d) < 0.5) shown = goal
    else shown += d * 0.085 + Math.sign(d) * 0.4
    apply(shown)
  }

  function refresh() {
    build()
    // po přepočtu (resize, načtená data, fonty) zůstane stuha odvinutá tam, kde byla; první se odvine od nuly
    shown = reduced ? target() : Math.min(shown, pieces.length)
    apply(shown)
  }

  let pending: gsap.core.Tween | null = null
  const ro = new ResizeObserver(() => {
    pending?.kill()
    pending = gsap.delayedCall(0.12, refresh)
  })
  ro.observe(root)
  gsap.ticker.add(tick)
  void document.fonts?.ready.then(() => refresh())

  return {
    refresh,
    destroy() {
      pending?.kill()
      ro.disconnect()
      gsap.ticker.remove(tick)
      svg.replaceChildren()
    },
  }
}
