// Odznak Santy pro oddálený pohled podle web/design/cervena-stuha/assets/map-*.svg: saně s dárkem na kotouči
// (den bílý, noc tmavý s teplou září). Při přiblížení ho vystřídá 3D. Dílna a vesnička odznak nemají, jsou vždy 3D.
import * as THREE from 'three'
import { PALETTE, type Sky } from '../theme'

export type BadgeKind = 'santa'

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
