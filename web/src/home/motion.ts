// Pohyb home page: úvod (řádky nadpisu, zhoupnutí visačky), odhalení při scrollu a lišta, která uhne.
// Všechno běží na hodinách GSAP a vrací se přes gsap.context. Při omezeném pohybu zůstane obsah rovnou vidět.
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'

gsap.registerPlugin(ScrollTrigger, SplitText)

const EASE = 'expo.out'

export interface HomeMotion {
  /** po změně rozložení (načtená data, fáze): přidá odhalení novým prvkům a přepočítá spouštěče */
  refresh: () => void
  revert: () => void
}

export function homeMotion(root: HTMLElement): HomeMotion {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const reveals = () => {
    const els = [...root.querySelectorAll<HTMLElement>('[data-reveal]:not([data-seen])')]
    if (!els.length) return
    els.forEach((el) => el.setAttribute('data-seen', ''))
    gsap.set(els, { autoAlpha: 0, y: 28 })
    ScrollTrigger.batch(els, {
      start: 'top 90%',
      once: true,
      onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.9, ease: EASE, stagger: 0.08, overwrite: true }),
    })
  }

  // nadpis se po změně fáze vymění (nový prvek přes key): rozdělí se každý jen jednou
  const title = () => {
    const h1 = root.querySelector<HTMLElement>('.hq-h1:not([data-seen])')
    if (!h1) return
    h1.setAttribute('data-seen', '')
    SplitText.create(h1, {
      type: 'lines',
      mask: 'lines',
      autoSplit: true,
      onSplit: (self) => gsap.from(self.lines, { yPercent: 108, duration: 1.1, ease: EASE, stagger: 0.09, delay: 0.05 }),
    })
  }

  const ctx = gsap.context(() => {
    // lišta: za úvodem nabídne tlačítko, při scrollu dolů uhne a při scrollu nahoru se vrátí
    ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: (self) => {
        const y = self.scroll()
        root.classList.toggle('is-past-hero', y > window.innerHeight * 0.7)
        root.classList.toggle('is-bar-away', self.direction === 1 && y > 240)
      },
    })
    if (reduced) return

    title()
    gsap.from(root.querySelectorAll('[data-intro]'), { autoAlpha: 0, y: 18, duration: 0.9, ease: EASE, stagger: 0.07, delay: 0.35 })
    reveals()
  }, root)

  // visačka přijde s prvním vykreslením (bez dat je fáze „přípravy“): zhoupne se a usadí
  const swing = () => {
    const tag = root.querySelector<HTMLElement>('.tag:not([data-seen])')
    if (!tag) return
    tag.setAttribute('data-seen', '')
    if (reduced) return
    gsap
      .timeline({ delay: 0.45 })
      .from(tag, { autoAlpha: 0, duration: 0.3, ease: 'none' }, 0)
      .fromTo(tag, { rotation: 9 }, { rotation: -5.5, duration: 0.55, ease: 'sine.inOut' }, 0)
      .to(tag, { rotation: 0.5, duration: 0.5, ease: 'sine.inOut' })
      .to(tag, { rotation: -2.5, duration: 0.7, ease: 'sine.out' })
  }
  ctx.add(swing)

  return {
    refresh() {
      if (!reduced) {
        ctx.add(title)
        ctx.add(reveals)
      }
      ctx.add(swing)
      ScrollTrigger.refresh()
    },
    revert() {
      ctx.revert()
      root.querySelectorAll('[data-seen]').forEach((el) => el.removeAttribute('data-seen'))
    },
  }
}
