// 3D ikony důležitých míst na glóbu: Santova dílna, Elfí vesnička a tvoje zastávka.
// Malé procedurální dioráma (zhruba 1 × 1 jednotka), vrstva je škáluje na stálou velikost v pixelech
// a natáčí čelem ke kameře, takže se čtou jako ikony, ale jsou plastické a živé.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { PALETTE } from '../theme'

export interface Place {
  root: THREE.Group
  update(t: number): void
}

export interface Places {
  workshop: Place
  village: Place & { setDelivered(on: boolean): void }
  stop: Place
  dispose(): void
}

function puffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,0.9)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0.35)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function buildPlaces(): Places {
  const disposables: { dispose(): void }[] = []
  const track = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x)
  const std = (color: string, roughness = 0.7, extra: THREE.MeshStandardMaterialParameters = {}) =>
    track(new THREE.MeshStandardMaterial({ color, roughness, ...extra }))
  const M = {
    snow: std('#FFFFFF', 0.85, { emissive: '#DCE0E5', emissiveIntensity: 0.2 }),
    wood: std('#7A4E36', 0.8),
    woodDark: std('#4A2F22', 0.85),
    cream: std('#EFEAE1', 0.8),
    red: std(PALETTE.red, 0.45),
    charcoal: std(PALETTE.charcoal, 0.6),
    window: std(PALETTE.warm, 0.4, { emissive: PALETTE.warm, emissiveIntensity: 1.8 }),
    pine: std('#34483F', 0.9),
    silver: std('#C9CED6', 0.3, { metalness: 0.8 }),
    ice: std('#FFFFFF', 0.15, { metalness: 0.1, emissive: '#FFFFFF', emissiveIntensity: 0.55 }),
    gift: std('#FFFFFF', 0.45, { emissive: '#FFFFFF', emissiveIntensity: 0.12 }),
  }
  const rbox = (w: number, h: number, d: number) => track(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.14))
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    return m
  }

  /** Chaloupka čelem k +Z: stěny, sněhová sedlová střecha se štíty, dveře a teplá okna. */
  const house = (w: number, d: number, h: number, walls: THREE.Material, door: THREE.Material) => {
    const g = new THREE.Group()
    g.add(mesh(rbox(w, h, d), walls, 0, h / 2, 0))
    const θ = 0.62
    const rise = (d / 2) * Math.tan(θ)
    const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)])
    const gable = track(new THREE.ExtrudeGeometry(shape, { depth: w * 0.98, bevelEnabled: false }))
    gable.translate(0, 0, -w * 0.49)
    gable.rotateY(Math.PI / 2)
    g.add(mesh(gable, walls, 0, h, 0))
    const slabLen = d / 2 / Math.cos(θ) + d * 0.16
    const slab = rbox(w * 1.16, d * 0.12, slabLen)
    for (const s of [1, -1]) {
      const r = mesh(slab, M.snow, 0, h + rise / 2 + d * 0.05, (s * d) / 4 + s * d * 0.04)
      r.rotation.x = s * θ
      g.add(r)
    }
    g.add(mesh(rbox(w * 0.2, h * 0.58, d * 0.06), door, 0, h * 0.29, d / 2))
    const win = rbox(w * 0.16, h * 0.28, d * 0.05)
    for (const s of [1, -1]) g.add(mesh(win, M.window, s * w * 0.3, h * 0.56, d / 2))
    return g
  }

  const pine = (h: number) => {
    const g = new THREE.Group()
    const cone = track(new THREE.ConeGeometry(h * 0.32, h * 0.62, 10))
    const cap = track(new THREE.ConeGeometry(h * 0.2, h * 0.3, 10))
    g.add(mesh(cone, M.pine, 0, h * 0.42, 0))
    g.add(mesh(track(new THREE.ConeGeometry(h * 0.26, h * 0.5, 10)), M.pine, 0, h * 0.68, 0))
    g.add(mesh(cap, M.snow, 0, h * 0.86, 0))
    return g
  }

  const giftBox = (s: number, bow = true) => {
    const g = new THREE.Group()
    g.add(mesh(rbox(s, s, s), M.gift, 0, s / 2, 0))
    g.add(mesh(rbox(s * 1.02, s * 1.02, s * 0.18), M.red, 0, s / 2, 0))
    g.add(mesh(rbox(s * 0.18, s * 1.02, s * 1.02), M.red, 0, s / 2, 0))
    if (bow) {
      const loop = track(new THREE.TorusGeometry(s * 0.2, s * 0.06, 8, 18))
      for (const k of [1, -1]) {
        const l = mesh(loop, M.red, k * s * 0.17, s * 1.08, 0)
        l.rotation.set(0, Math.PI / 2, k * 0.5)
        g.add(l)
      }
      g.add(mesh(track(new THREE.SphereGeometry(s * 0.08, 10, 8)), M.red, 0, s * 1.03, 0))
    }
    return g
  }

  const snowBase = (r: number) => mesh(track(new THREE.CylinderGeometry(r, r * 1.04, 0.05, 40)), M.snow, 0, 0.025, 0)

  // ---------------------------------------------------------------- Santova dílna
  const workshop = new THREE.Group()
  workshop.add(snowBase(0.72))
  const hall = house(0.9, 0.56, 0.36, M.wood, M.red)
  hall.position.set(0, 0.05, -0.06)
  workshop.add(hall)
  const chimney = mesh(rbox(0.1, 0.3, 0.1), M.charcoal, 0.22, 0.05 + 0.5, -0.16)
  workshop.add(chimney)
  for (const [x, z, h] of [[-0.58, -0.12, 0.5], [0.6, -0.2, 0.42], [-0.5, 0.3, 0.32]] as const) {
    const p = pine(h)
    p.position.set(x, 0.05, z)
    workshop.add(p)
  }
  for (const [x, z, s] of [[0.3, 0.36, 0.1], [0.4, 0.3, 0.08], [0.34, 0.44, 0.07]] as const) {
    const gb = giftBox(s, false)
    gb.position.set(x, 0.05, z)
    gb.rotation.y = x * 3
    workshop.add(gb)
  }
  const puffTex = track(puffTexture())
  const puffs: THREE.Sprite[] = []
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, color: '#E9EBEE' })))
    workshop.add(s)
    puffs.push(s)
  }
  const workshopPlace: Place = {
    root: workshop,
    update(t) {
      puffs.forEach((s, i) => {
        const k = (t * 0.35 + i / puffs.length) % 1
        s.position.set(0.22 + Math.sin(t + i) * 0.03 + k * 0.08, 0.72 + k * 0.45, -0.16)
        s.scale.setScalar(0.08 + k * 0.18)
        s.material.opacity = 0.75 * Math.sin(Math.PI * k)
      })
    },
  }

  // ---------------------------------------------------------------- Elfí vesnička
  const village = new THREE.Group()
  village.add(snowBase(0.74))
  const ring = mesh(track(new THREE.TorusGeometry(0.66, 0.035, 8, 64)), M.red, 0, 0.055, 0)
  ring.rotation.x = -Math.PI / 2
  village.add(ring)
  for (const [x, z, walls, ry] of [[-0.36, 0.02, M.cream, 0.35], [0.36, 0.02, M.wood, -0.35], [0, -0.36, M.red, 0]] as const) {
    const hut = house(0.3, 0.26, 0.2, walls, walls === M.red ? M.charcoal : M.red)
    hut.position.set(x, 0.05, z)
    hut.rotation.y = ry
    village.add(hut)
  }
  const tree = pine(0.36)
  tree.position.set(-0.12, 0.05, -0.12)
  village.add(tree)
  // vločka prvního dárce na stříbrném podstavci
  village.add(mesh(track(new THREE.CylinderGeometry(0.05, 0.07, 0.16, 16)), M.silver, 0.08, 0.13, 0.2))
  const flake = new THREE.Group()
  const arm = rbox(0.02, 0.26, 0.02)
  const twig = rbox(0.014, 0.08, 0.014)
  for (let k = 0; k < 6; k++) {
    const a = new THREE.Group()
    a.rotation.z = (k * Math.PI) / 3
    a.add(mesh(arm, M.ice, 0, 0.13, 0))
    for (const s of [1, -1]) {
      const tw = mesh(twig, M.ice, s * 0.025, 0.18, 0)
      tw.rotation.z = -s * 0.8
      a.add(tw)
    }
    flake.add(a)
  }
  flake.position.set(0.08, 0.5, 0.2)
  village.add(flake)
  const villageGift = giftBox(0.16)
  villageGift.position.set(-0.12, 0.05, 0.3)
  villageGift.visible = false
  village.add(villageGift)
  let deliveredAt = 0
  let delivered = false
  let lastT = 0
  const villagePlace = {
    root: village,
    setDelivered(on: boolean) {
      if (on && !delivered) deliveredAt = lastT
      delivered = on
      villageGift.visible = on
    },
    update(t: number) {
      lastT = t
      flake.rotation.y = t * 0.8
      flake.position.y = 0.5 + Math.sin(t * 1.6) * 0.02
      if (delivered) {
        const k = Math.min(1, (t - deliveredAt) / 0.6)
        // dárek „vyskočí“: z nuly přes lehký přešvih na plnou velikost
        villageGift.scale.setScalar(k < 1 ? Math.sin((k * Math.PI) / 2) * (1 + 0.3 * Math.sin(k * Math.PI)) : 1)
      }
    },
  }

  // ---------------------------------------------------------------- tvoje zastávka
  const stop = new THREE.Group()
  const stopRing = mesh(track(new THREE.TorusGeometry(0.42, 0.04, 8, 48)), M.red, 0, 0.02, 0)
  stopRing.rotation.x = -Math.PI / 2
  stop.add(stopRing)
  const pulseMat = track(new THREE.MeshBasicMaterial({ color: PALETTE.red, transparent: true, depthWrite: false, side: THREE.DoubleSide }))
  const pulse = mesh(track(new THREE.RingGeometry(0.4, 0.46, 48)), pulseMat, 0, 0.015, 0)
  pulse.rotation.x = -Math.PI / 2
  stop.add(pulse)
  const stopGift = giftBox(0.42)
  stop.add(stopGift)
  const stopPlace: Place = {
    root: stop,
    update(t) {
      stopGift.position.y = 0.08 + (0.5 + 0.5 * Math.sin(t * 2.2)) * 0.12
      stopGift.rotation.y = t * 0.7
      const k = (t * 0.6) % 1
      pulse.scale.setScalar(1 + k * 0.9)
      pulseMat.opacity = 0.55 * (1 - k)
    },
  }

  return {
    workshop: workshopPlace,
    village: villagePlace,
    stop: stopPlace,
    dispose() {
      for (const d of disposables) d.dispose()
    },
  }
}
