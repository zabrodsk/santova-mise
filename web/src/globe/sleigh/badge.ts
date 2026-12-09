// Odznaky pro oddálený pohled podle web/design/cervena-stuha/assets/map-*.svg: Santa (saně s dárkem),
// Santova dílna a Elfí vesnička na kotouči (den bílý, noc tmavý s teplou září). Při přiblížení je vystřídá 3D.
import * as THREE from 'three'
import { PALETTE, type Sky } from '../theme'

export type BadgeKind = 'santa' | 'workshop' | 'village'

const INK: Record<Sky, { ink: string; red: string; tie: string; glow: string }> = {
  day: { ink: PALETTE.charcoal, red: PALETTE.red, tie: PALETTE.white, glow: '#F6C66B' },
  night: { ink: '#F3F4F6', red: '#E8455F', tie: '#111317', glow: '#FFD98A' },
}

const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48">${body}</svg>`

const ART: Record<BadgeKind, (sky: Sky) => string> = {
  santa: (sky) => {
    const c = INK[sky]
    return svg(`<path d="M5 37H35.5C40 37 43 34.5 43 31" stroke="${c.ink}" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M14 33V37M32 33V37" stroke="${c.ink}" stroke-width="2.2" stroke-linecap="round"/><rect x="17" y="12" width="9" height="8" rx="1" fill="${c.red}"/><path d="M21.5 12V20M17 15.5H26" stroke="${c.tie}" stroke-width="1.4"/><path d="M19.8 12C18 9.5 21 8.5 21.5 11.6C22 8.5 25 9.5 23.2 12" stroke="${c.red}" stroke-width="1.3" fill="none" stroke-linecap="round"/><path d="M9 33L10.6 22C11 18.5 13 17 16 17H17V21H29C31 21 32 19 32 17.5V17H36C38.5 17 39.5 19 39 21.5L37.5 30C37 32 35.5 33 33.5 33Z" fill="${c.ink}"/>`)
  },
  // dílna: srub se sedlovou střechou, komínem s kouřem, věncem nad červenými dveřmi a teplými okny
  workshop: (sky) => {
    const c = INK[sky]
    return svg(`<circle cx="33.5" cy="6.6" r="1.7" fill="${c.ink}" opacity=".28"/><circle cx="36.6" cy="3.8" r="1.2" fill="${c.ink}" opacity=".18"/><rect x="30.6" y="10.5" width="4.4" height="9" rx=".6" fill="${c.ink}"/><path d="M12.5 24V37.5H35.5V24L24 14.6Z" fill="${c.ink}"/><path d="M8.5 25.2L24 12.4L39.5 25.2" stroke="${c.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M8.5 25.2L24 12.4L39.5 25.2" stroke="${c.tie}" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".55" transform="translate(0 -1.6)"/><circle cx="24" cy="21.4" r="2.3" stroke="${c.red}" stroke-width="1.5" fill="none"/><path d="M20.8 37.5V31.6A3.2 3.2 0 0 1 27.2 31.6V37.5Z" fill="${c.red}"/><rect x="15.2" y="27" width="4" height="4" rx=".7" fill="${c.glow}"/><rect x="28.8" y="27" width="4" height="4" rx=".7" fill="${c.glow}"/><path d="M6 38.6H42" stroke="${c.ink}" stroke-width="2.2" stroke-linecap="round"/>`)
  },
  // vesnička: dvě elfí chaloupky s červenými dveřmi a nad nimi vločka
  village: (sky) => {
    const c = INK[sky]
    const arms = [0, 60, 120, 180, 240, 300].map((a) => {
      const r = (a * Math.PI) / 180, s = Math.sin(r), k = Math.cos(r)
      const P = (d: number, w = 0) => `${(24 + s * d + k * w).toFixed(2)} ${(12.5 - k * d + s * w).toFixed(2)}`
      return `M${P(1.6)}L${P(7.6)}M${P(4.6, -2.2)}L${P(5.9)}L${P(4.6, 2.2)}`
    })
    return svg(`<path d="${arms.join('')}" stroke="${c.red}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M7.5 38V30.2L14.5 22.6L21.5 30.2V38Z" fill="${c.ink}"/><path d="M26.5 38V29.4L34 21.4L41.5 29.4V38Z" fill="${c.ink}"/><path d="M12.8 38V34.4A1.7 1.7 0 0 1 16.2 34.4V38ZM32.2 38V33.8A1.8 1.8 0 0 1 35.8 33.8V38Z" fill="${c.red}"/><rect x="37" y="30.4" width="2.6" height="2.6" rx=".5" fill="${c.glow}"/><rect x="9.4" y="31" width="2.4" height="2.4" rx=".5" fill="${c.glow}"/><path d="M5.5 38.6H42.5" stroke="${c.ink}" stroke-width="2.2" stroke-linecap="round"/>`)
  },
}

/** Textura odznaku; silueta se dokreslí asynchronně, jakmile prohlížeč načte SVG. */
export function badgeTexture(sky: Sky, kind: BadgeKind = 'santa'): THREE.CanvasTexture {
  const s = 256
  const c = document.createElement('canvas')
  c.width = c.height = s
  const g = c.getContext('2d')!
  const r = s * 0.4
  if (sky === 'night') {
    const glow = g.createRadialGradient(s / 2, s / 2, r * 0.8, s / 2, s / 2, s / 2)
    glow.addColorStop(0, 'rgba(255, 241, 214, 0.35)')
    glow.addColorStop(1, 'rgba(255, 241, 214, 0)')
    g.fillStyle = glow
    g.fillRect(0, 0, s, s)
  } else {
    g.shadowColor = 'rgba(35, 38, 43, 0.22)'
    g.shadowBlur = 18
    g.shadowOffsetY = 5
  }
  g.fillStyle = sky === 'night' ? '#181B21' : PALETTE.white
  g.beginPath()
  g.arc(s / 2, s / 2, r, 0, Math.PI * 2)
  g.fill()
  g.shadowColor = 'transparent'
  g.lineWidth = 4
  g.strokeStyle = sky === 'night' ? 'rgba(255, 241, 214, 0.45)' : PALETTE.rule
  g.stroke()

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  const img = new Image()
  img.onload = () => {
    const w = r * (kind === 'santa' ? 1.55 : 1.42)
    g.drawImage(img, s / 2 - w / 2, s / 2 - w / 2 - 2, w, w)
    tex.needsUpdate = true
  }
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ART[kind](sky))}`
  return tex
}
