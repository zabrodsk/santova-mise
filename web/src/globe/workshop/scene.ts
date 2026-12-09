// Santova dílna: samostatná three.js scéna, do které se z glóbu „vletí“ a dá se v ní rozhlížet.
// Elfové balí dárky u pásu, kovou, nosí, skládají do regálů a míchají kakao; uprostřed roste vločka.
// Stylizovaný realismus: fyzikální materiály, teplé světlo, baculaté tvary.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Seg } from '../../types'
import { buildSleigh } from '../sleigh/model'
import { PALETTE, SKY, SLEIGH, type Sky } from '../theme'

type V3 = [number, number, number]
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

export interface WorkshopOptions {
  /** segmenty vločky, která se na podstavci „staví“ (kanonické rameno); bez nich procedurální */
  flakeSegs?: Seg[] | null
  /** Santa je na cestě: saně v dílně chybí */
  santaAway: boolean
  sky: Sky
  reducedMotion: boolean
  compact: boolean
}

export interface WorkshopHandle {
  /** průlet dveřmi dovnitř */
  enter(): Promise<void>
  /** průlet ven */
  exit(): Promise<void>
  dispose(): void
}

function plankTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  for (let i = 0; i < 8; i++) {
    const l = 26 + ((i * 37) % 9)
    g.fillStyle = `hsl(24, 38%, ${l}%)`
    g.fillRect(0, i * 32, 256, 32)
    g.fillStyle = 'rgba(0,0,0,0.35)'
    g.fillRect(0, i * 32, 256, 2)
    for (let k = 0; k < 6; k++) {
      g.strokeStyle = `rgba(30,15,5,${0.08 + (k % 3) * 0.04})`
      g.beginPath()
      g.moveTo(0, i * 32 + 6 + k * 4)
      g.bezierCurveTo(80, i * 32 + 4 + k * 5, 170, i * 32 + 10 + k * 3, 256, i * 32 + 6 + k * 4)
      g.stroke()
    }
    g.fillStyle = 'rgba(0,0,0,0.3)'
    g.fillRect(((i * 97) % 200) + 20, i * 32, 2, 32)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

function glowTexture(color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, color)
  grad.addColorStop(0.3, color + '66')
  grad.addColorStop(1, color + '00')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Procedurální rameno vločky, když nejsou data. */
function defaultSegs(): Seg[] {
  const s: Seg[] = [[0.06, 0, 1, 0, 1, 0]]
  for (const [t, len, ang] of [[0.3, 0.32, 55], [0.55, 0.26, 50], [0.78, 0.16, 45]] as const) {
    const a = (ang * Math.PI) / 180
    s.push([t, 0, t + Math.cos(a) * len, Math.sin(a) * len, 0.6, 1])
  }
  s.push([0.9, 0, 1, 0.06, 0.5, 2])
  return s
}

interface Elf {
  root: THREE.Group
  armL: THREE.Group
  armR: THREE.Group
  legL: THREE.Group
  legR: THREE.Group
  head: THREE.Group
}

export function createWorkshop(canvas: HTMLCanvasElement, opts: WorkshopOptions): WorkshopHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !opts.compact || window.devicePixelRatio < 2, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.compact ? 1.5 : 1.75))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const W0 = SKY[opts.sky].workshop
  renderer.toneMappingExposure = W0.exposure

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(W0.bg)
  scene.fog = new THREE.Fog(W0.fog, 22, 70)
  const camera = new THREE.PerspectiveCamera(opts.compact ? 62 : 50, 1, 0.1, 200)

  const disposables: { dispose(): void }[] = []
  const track = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x)
  const std = (color: string, roughness = 0.7, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
    track(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }))
  const M = {
    planks: track(new THREE.MeshStandardMaterial({ map: track(plankTexture()), roughness: 0.75 })),
    log: std('#4a3122', 0.85),
    logDark: std('#2e1f17', 0.9),
    beam: std('#3a271c', 0.8),
    stone: std('#4A4F57', 0.95),
    snow: std('#F3F4F6', 0.9, 0, { emissive: '#DCE0E5', emissiveIntensity: opts.sky === 'day' ? 0.25 : 0.06 }),
    windowIn: std(W0.window, 0.15, 0, { emissive: W0.windowGlow, emissiveIntensity: 0.9 }),
    windowOut: std(PALETTE.warm, 0.3, 0, { emissive: PALETTE.warm, emissiveIntensity: 1.4 }),
    gold: std(SLEIGH.gold, 0.3, 1),
    navy: std(PALETTE.charcoal, 0.5, 0.1),
    belt: std('#1D1F23', 0.6, 0.2),
    pine: std('#173a33', 0.85),
    fire: std('#ffb347', 0.5, 0, { emissive: '#ff9a2e', emissiveIntensity: 3 }),
    fireCore: std('#fff1c2', 0.5, 0, { emissive: '#ffe08a', emissiveIntensity: 4 }),
    lantern: std(PALETTE.warm, 0.3, 0, { emissive: PALETTE.warm, emissiveIntensity: 3 }),
    // vločka Elfí vesničky: bílý led s jemným červeným odleskem
    ice: track(new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', roughness: 0.08, metalness: 0, emissive: PALETTE.red, emissiveIntensity: 0.35, clearcoat: 1 })),
    skin: std(SLEIGH.skin, 0.6),
    cheek: std(SLEIGH.cheek, 0.6),
    eye: std('#120d0c', 0.15, 0.2),
    glint: std('#ffffff', 0.3, 0, { emissive: '#ffffff', emissiveIntensity: 0.8 }),
    boot: std('#2a1d16', 0.5),
    hammer: std('#6b6f7a', 0.35, 0.8),
    cocoa: std('#5a3320', 0.3),
    paper: std('#efe6d2', 0.9),
  }
  const tunics = [std(PALETTE.red, 0.8), std(PALETTE.charcoal, 0.8), std('#F3F4F6', 0.85), std('#8E1428', 0.8), std('#4A4F57', 0.8)]
  const giftMats = SLEIGH.gifts.map((c) => std(c, 0.45, 0.05))
  const ribbonMats = SLEIGH.ribbons.map((c) => std(c, 0.3, 0.35))

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, pos: V3, rot?: V3, parent: THREE.Object3D = scene) => {
    track(geo)
    const m = new THREE.Mesh(geo, mat)
    m.position.set(...pos)
    if (rot) m.rotation.set(...rot)
    parent.add(m)
    return m
  }

  // ------------------------------------------------------------ hala (vnitřek 16 × 12 m)
  const W = 8, D = 6, H = 4.2
  add(new THREE.PlaneGeometry(2 * W, 2 * D).rotateX(-Math.PI / 2), M.planks, [0, 0, 0])
  ;(M.planks.map as THREE.Texture).repeat.set(4, 3)
  const wall = (w: number, h: number, pos: V3, rotY = 0) => add(new THREE.BoxGeometry(w, h, 0.35), M.log, pos, [0, rotY, 0])
  // zadní a boční stěny
  wall(2 * W + 0.7, H, [0, H / 2, -D - 0.17])
  wall(2 * D, H, [-W - 0.17, H / 2, 0], Math.PI / 2)
  wall(2 * D, H, [W + 0.17, H / 2, 0], Math.PI / 2)
  // čelní stěna s velkými vraty
  const door = 1.9
  wall(W - door, H, [-(W + door) / 2, H / 2, D + 0.17])
  wall(W - door, H, [(W + door) / 2, H / 2, D + 0.17])
  wall(2 * door, H - 3.2, [0, 3.2 + (H - 3.2) / 2, D + 0.17])
  // vodorovné trámy na stěnách (dojem roubení)
  for (let y = 0.5; y < H; y += 0.7) {
    add(new THREE.CylinderGeometry(0.09, 0.09, 2 * W + 0.6, 8), M.logDark, [0, y, -D + 0.02], [0, 0, Math.PI / 2])
  }
  // sedlová střecha a vazníky
  const roofW = Math.hypot(W + 0.6, 2.6)
  const roofAng = Math.atan2(2.6, W + 0.6)
  for (const s of [1, -1]) {
    add(new THREE.BoxGeometry(roofW, 0.3, 2 * D + 1.6), M.logDark, [(s * (W + 0.6)) / 2, H + 1.3, 0], [0, 0, -s * roofAng])
  }
  for (const s of [1, -1]) {
    const gable = new THREE.Shape([new THREE.Vector2(-W - 0.35, 0), new THREE.Vector2(W + 0.35, 0), new THREE.Vector2(0, 2.6)])
    add(new THREE.ExtrudeGeometry(gable, { depth: 0.35, bevelEnabled: false }), M.log, [0, H, s * (D + 0.17) - 0.17])
  }
  for (let z = -D + 1; z <= D - 1; z += 2.5) {
    add(new THREE.BoxGeometry(2 * W, 0.25, 0.25), M.beam, [0, H - 0.1, z])
    add(new THREE.BoxGeometry(0.2, 2.5, 0.2), M.beam, [0, H + 1.1, z])
  }
  // okna: zevnitř noc, zvenku teplé světlo
  const windowAt = (x: number, z: number, rotY: number) => {
    const grp = new THREE.Group()
    grp.position.set(x, 2.1, z)
    grp.rotation.y = rotY
    add(new THREE.PlaneGeometry(1.5, 1.7), M.windowIn, [0, 0, 0.19], undefined, grp)
    add(new THREE.PlaneGeometry(1.5, 1.7), M.windowOut, [0, 0, -0.19], [0, Math.PI, 0], grp)
    for (const sz of [0.2, -0.2]) {
      add(new THREE.BoxGeometry(1.66, 0.08, 0.06), M.gold, [0, 0, sz], undefined, grp)
      add(new THREE.BoxGeometry(0.08, 1.86, 0.06), M.gold, [0, 0, sz], undefined, grp)
      add(new THREE.TorusGeometry(0.75, 0.04, 6, 24, Math.PI), M.gold, [0, 0.85, sz], undefined, grp)
    }
    scene.add(grp)
  }
  for (const z of [-3.2, 0, 3.2]) {
    windowAt(-W - 0.17, z, Math.PI / 2)
    windowAt(W + 0.17, z, -Math.PI / 2)
  }
  for (const x of [-5, 5]) windowAt(x, -D - 0.17, 0)

  // ------------------------------------------------------------ venku: sníh, jedle, hvězdy, sněžení
  add(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), M.snow, [0, -0.02, 0])
  const pine = (x: number, z: number, s: number) => {
    const grp = new THREE.Group()
    add(new THREE.CylinderGeometry(0.15, 0.2, 0.8, 8), M.logDark, [0, 0.4, 0], undefined, grp)
    for (let i = 0; i < 4; i++) {
      add(new THREE.ConeGeometry(1.4 - i * 0.28, 1.4, 10), M.pine, [0, 1.1 + i * 0.75, 0], undefined, grp)
      add(new THREE.ConeGeometry(1.0 - i * 0.22, 0.5, 10), M.snow, [0, 1.55 + i * 0.75, 0], undefined, grp)
    }
    grp.position.set(x, 0, z)
    grp.scale.setScalar(s)
    scene.add(grp)
  }
  for (const [x, z, s] of [[-13, 9, 1.3], [12, 11, 1.1], [-16, -4, 1.6], [16, -2, 1.4], [-9, 16, 0.9], [8, 19, 1.2], [3, -14, 1.7], [-6, -15, 1.2]] as const) pine(x, z, s)
  // komín
  add(new THREE.BoxGeometry(0.9, 2.2, 0.9), M.stone, [-W + 1.3, H + 2.1, -2])

  const sky = new THREE.BufferGeometry()
  const starPos: number[] = []
  for (let i = 0; i < 900; i++) {
    const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * 0.45
    starPos.push(Math.cos(th) * Math.sin(ph) * 90, Math.cos(ph) * 90, Math.sin(th) * Math.sin(ph) * 90)
  }
  sky.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3))
  scene.add(new THREE.Points(track(sky), track(new THREE.PointsMaterial({ color: '#FFFFFF', size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: W0.stars, visible: W0.stars > 0 }))))

  const flakesN = opts.compact ? 500 : 1200
  const snowGeo = new THREE.BufferGeometry()
  const snowPos = new Float32Array(flakesN * 3)
  for (let i = 0; i < flakesN; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 60
    snowPos[i * 3 + 1] = Math.random() * 20
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 60
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3).setUsage(THREE.DynamicDrawUsage))
  const snowTex = track(glowTexture(SKY[opts.sky].snow))
  const snowPts = new THREE.Points(track(snowGeo), track(new THREE.PointsMaterial({ map: snowTex, size: 0.16, transparent: true, depthWrite: false, opacity: 0.9 })))
  snowPts.frustumCulled = false
  scene.add(snowPts)

  // ------------------------------------------------------------ světla
  scene.add(new THREE.HemisphereLight(W0.hemiSky, W0.hemiGround, W0.hemi))
  const moon = new THREE.DirectionalLight(W0.sun, W0.sunI)
  moon.position.set(-10, 18, 14)
  scene.add(moon)
  const fireLight = new THREE.PointLight('#ff9d3c', 26, 14, 1.6)
  fireLight.position.set(-W + 1.2, 1.1, -2)
  scene.add(fireLight)
  const lampA = new THREE.PointLight(PALETTE.warm, 18, 11, 1.4)
  const lampB = lampA.clone()
  lampA.position.set(-3, 3.1, 0)
  lampB.position.set(3, 3.1, 0)
  scene.add(lampA, lampB)
  const doorLight = new THREE.PointLight(PALETTE.warm, 14, 10, 1.6)
  doorLight.position.set(0, 2.8, D + 1.5)
  scene.add(doorLight)

  // ------------------------------------------------------------ krb
  const fp = new THREE.Group()
  fp.position.set(-W + 0.55, 0, -2)
  add(new THREE.BoxGeometry(1.1, 2.4, 2.4), M.stone, [0, 1.2, 0], undefined, fp)
  add(new THREE.BoxGeometry(1.0, 1.1, 1.3), M.logDark, [0.12, 0.6, 0], undefined, fp)
  add(new THREE.BoxGeometry(1.3, 0.18, 2.6), M.log, [0.1, 2.45, 0], undefined, fp)
  const flames: THREE.Mesh[] = []
  for (let i = 0; i < 5; i++) {
    const f = add(new THREE.ConeGeometry(0.16 + (i % 2) * 0.05, 0.6, 8), i % 2 ? M.fire : M.fireCore, [0.35, 0.4, -0.4 + i * 0.2], undefined, fp)
    flames.push(f)
  }
  for (const z of [-0.3, 0.3]) add(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 8), M.logDark, [0.4, 0.15, z * 0.8], [Math.PI / 2, 0.4, 0], fp)
  scene.add(fp)

  // ------------------------------------------------------------ dopravní pás s dárky (stadion kolem podstavce)
  const beltPath = new THREE.CurvePath<THREE.Vector3>()
  const R = 1.3, L = 2.2
  beltPath.add(new THREE.LineCurve3(v(-L, 0, R), v(L, 0, R)))
  class Arc extends THREE.Curve<THREE.Vector3> {
    cx: number
    from: number
    to: number
    constructor(cx: number, from: number, to: number) {
      super()
      this.cx = cx
      this.from = from
      this.to = to
    }
    getPoint(t: number, out = new THREE.Vector3()) {
      const a = this.from + (this.to - this.from) * t
      return out.set(this.cx + Math.cos(a) * R, 0, Math.sin(a) * R)
    }
  }
  const arc = (cx: number, from: number, to: number) => new Arc(cx, from, to)
  beltPath.add(arc(L, Math.PI / 2, -Math.PI / 2))
  beltPath.add(new THREE.LineCurve3(v(L, 0, -R), v(-L, 0, -R)))
  beltPath.add(arc(-L, -Math.PI / 2, -Math.PI * 1.5))
  const beltY = 0.85
  const beltShape = new THREE.Shape()
  const ro = R + 0.35, ri = R - 0.35
  beltShape.moveTo(-L, ro)
  beltShape.lineTo(L, ro)
  beltShape.absarc(L, 0, ro, Math.PI / 2, -Math.PI / 2, true)
  beltShape.lineTo(-L, -ro)
  beltShape.absarc(-L, 0, ro, -Math.PI / 2, -Math.PI * 1.5, true)
  const hole = new THREE.Path()
  hole.moveTo(-L, ri)
  hole.absarc(-L, 0, ri, Math.PI / 2, Math.PI * 1.5, false)
  hole.lineTo(L, -ri)
  hole.absarc(L, 0, ri, -Math.PI / 2, Math.PI / 2, false)
  hole.lineTo(-L, ri)
  beltShape.holes.push(hole)
  const beltGeo = new THREE.ExtrudeGeometry(beltShape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 32 })
  beltGeo.rotateX(Math.PI / 2)
  add(beltGeo, M.belt, [0, beltY, 0])
  for (const s of [1, -1]) {
    const rim = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beltPath.getSpacedPoints(80).map((p) => p.clone().multiplyScalar((R + s * 0.36) / R).setY(0)), true), 160, 0.025, 6, true)
    add(rim, M.gold, [0, beltY + 0.02, 0])
  }
  for (const [x, z] of [[-L, ro - 0.1], [L, ro - 0.1], [-L, -ro + 0.1], [L, -ro + 0.1], [0, ro - 0.1], [0, -ro + 0.1]]) {
    add(new THREE.CylinderGeometry(0.06, 0.08, beltY - 0.1, 8), M.navy, [x, (beltY - 0.1) / 2, z])
  }
  const giftN = 14
  const giftGeo = track(new RoundedBoxGeometry(0.3, 0.26, 0.3, 2, 0.03))
  const ribGeo = track(new THREE.BoxGeometry(0.31, 0.27, 0.06))
  const gifts = new THREE.InstancedMesh(giftGeo, track(new THREE.MeshStandardMaterial({ roughness: 0.45 })), giftN)
  const ribbons = new THREE.InstancedMesh(ribGeo, track(new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.4 })), giftN * 2)
  for (let i = 0; i < giftN; i++) {
    gifts.setColorAt(i, new THREE.Color(SLEIGH.gifts[i % SLEIGH.gifts.length]))
    for (let k = 0; k < 2; k++) ribbons.setColorAt(i * 2 + k, new THREE.Color(SLEIGH.ribbons[(i + 1) % SLEIGH.ribbons.length]))
  }
  scene.add(gifts, ribbons)

  // ------------------------------------------------------------ podstavec s rostoucí vločkou
  add(new THREE.CylinderGeometry(0.55, 0.7, 0.9, 24), M.navy, [0, 0.45, 0])
  add(new THREE.TorusGeometry(0.56, 0.035, 8, 32), M.gold, [0, 0.9, 0], [Math.PI / 2, 0, 0])
  const flake = new THREE.Group()
  flake.position.set(0, 2.05, 0)
  scene.add(flake)
  const segs = opts.flakeSegs?.length ? opts.flakeSegs : defaultSegs()
  const scale = 0.95 / Math.max(1, ...segs.map(([x1, y1, x2, y2]) => Math.max(Math.hypot(x1, y1), Math.hypot(x2, y2))))
  const segGeo = track(new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0))
  const flakeMesh = new THREE.InstancedMesh(segGeo, M.ice, segs.length * 12)
  const segOrder: { m: THREE.Matrix4; at: number }[] = []
  const up = v(0, 1, 0)
  segs.forEach(([x1, y1, x2, y2, w], si) => {
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3
      for (const mir of [1, -1]) {
        const p1 = v(x1, y1 * mir, 0).applyAxisAngle(v(0, 0, 1), a).multiplyScalar(scale)
        const p2 = v(x2, y2 * mir, 0).applyAxisAngle(v(0, 0, 1), a).multiplyScalar(scale)
        const dir = p2.clone().sub(p1)
        const len = dir.length()
        const q = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize())
        const r = 0.012 + 0.018 * w
        segOrder.push({ m: new THREE.Matrix4().compose(p1, q, v(r, len, r)), at: si / segs.length })
      }
    }
  })
  flakeMesh.count = 0
  flake.add(flakeMesh)
  const flakeGlow = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: track(glowTexture('#FF4D63')), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 })))
  flakeGlow.scale.setScalar(2.8)
  flake.add(flakeGlow)

  // ------------------------------------------------------------ regály s dárky, stůl, vánoční stromek
  const shelfGrp = new THREE.Group()
  shelfGrp.position.set(3.2, 0, -D + 0.45)
  for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(3.6, 0.08, 0.6), M.log, [0, 0.4 + i * 0.75, 0], undefined, shelfGrp)
  for (const x of [-1.8, 1.8]) add(new THREE.BoxGeometry(0.1, 3.0, 0.6), M.logDark, [x, 1.5, 0], undefined, shelfGrp)
  const shelfGifts = new THREE.InstancedMesh(giftGeo, track(new THREE.MeshStandardMaterial({ roughness: 0.45 })), 40)
  let si = 0
  const tmpM = new THREE.Matrix4()
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 10; col++) {
      const s = 0.7 + ((row * 7 + col * 3) % 5) * 0.12
      tmpM.compose(v(-1.6 + col * 0.36, 0.44 + row * 0.75 + 0.13 * s, ((col % 2) - 0.5) * 0.12), new THREE.Quaternion().setFromAxisAngle(up, (col * 0.7) % 1), v(s, s, s))
      shelfGifts.setMatrixAt(si, tmpM)
      shelfGifts.setColorAt(si, new THREE.Color(SLEIGH.gifts[(row * 3 + col) % SLEIGH.gifts.length]))
      si++
    }
  }
  shelfGrp.add(shelfGifts)
  scene.add(shelfGrp)
  // žebřík
  const ladder = new THREE.Group()
  ladder.position.set(1.2, 0, -D + 1.1)
  ladder.rotation.x = -0.25
  for (const x of [-0.25, 0.25]) add(new THREE.BoxGeometry(0.06, 3.2, 0.06), M.log, [x, 1.6, 0], undefined, ladder)
  for (let i = 0; i < 8; i++) add(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), M.log, [0, 0.3 + i * 0.38, 0], [0, 0, Math.PI / 2], ladder)
  scene.add(ladder)
  // ponk s kovadlinou
  const bench = new THREE.Group()
  bench.position.set(5.2, 0, 2.4)
  add(new RoundedBoxGeometry(2.2, 0.12, 1.0, 2, 0.03), M.log, [0, 0.9, 0], undefined, bench)
  for (const [x, z] of [[-1, -0.4], [1, -0.4], [-1, 0.4], [1, 0.4]]) add(new THREE.BoxGeometry(0.1, 0.9, 0.1), M.logDark, [x, 0.45, z], undefined, bench)
  add(new THREE.BoxGeometry(0.5, 0.25, 0.3), M.hammer, [0.3, 1.08, 0], undefined, bench)
  add(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 16), M.gold, [-0.6, 1.0, 0.1], undefined, bench)
  scene.add(bench)
  // stromek se světýlky
  const tree = new THREE.Group()
  tree.position.set(-5.6, 0, 3.8)
  add(new THREE.CylinderGeometry(0.15, 0.2, 0.5, 8), M.logDark, [0, 0.25, 0], undefined, tree)
  for (let i = 0; i < 5; i++) add(new THREE.ConeGeometry(1.3 - i * 0.22, 1.1, 14), M.pine, [0, 0.9 + i * 0.6, 0], undefined, tree)
  const star = add(new THREE.OctahedronGeometry(0.22), M.lantern, [0, 4.0, 0], undefined, tree)
  const bulbN = 46
  const bulbs = new THREE.InstancedMesh(track(new THREE.SphereGeometry(0.05, 8, 6)), track(new THREE.MeshBasicMaterial({ color: '#ffffff' })), bulbN)
  const bulbPhase: number[] = []
  for (let i = 0; i < bulbN; i++) {
    const h = 0.6 + (i / bulbN) * 3.0
    const r = 1.25 * (1 - (h - 0.4) / 3.5) + 0.05
    const a = i * 2.4
    tmpM.makeTranslation(Math.cos(a) * r, h, Math.sin(a) * r)
    bulbs.setMatrixAt(i, tmpM)
    bulbPhase.push(Math.random() * Math.PI * 2)
  }
  tree.add(bulbs)
  scene.add(tree)

  // lucerny na trámech
  const lanterns: THREE.Group[] = []
  const lanternGlowTex = track(glowTexture(PALETTE.warm))
  for (const [x, z] of [[-3, 0], [3, 0], [0, -3.5], [0, 3.5]]) {
    const pivot = new THREE.Group()
    pivot.position.set(x, H - 0.1, z)
    add(new THREE.CylinderGeometry(0.01, 0.01, 0.8, 4), M.gold, [0, -0.4, 0], undefined, pivot)
    add(new THREE.ConeGeometry(0.16, 0.14, 12), M.gold, [0, -0.85, 0], undefined, pivot)
    add(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 12), M.lantern, [0, -1.05, 0], undefined, pivot)
    add(new THREE.CylinderGeometry(0.14, 0.12, 0.05, 12), M.gold, [0, -1.2, 0], undefined, pivot)
    const glow = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: lanternGlowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 })))
    glow.position.set(0, -1.05, 0)
    glow.scale.setScalar(1.3)
    pivot.add(glow)
    scene.add(pivot)
    lanterns.push(pivot)
  }

  // zaparkované saně (jen když Santa ještě nevyjel)
  const sleigh = buildSleigh(0)
  sleigh.root.position.set(-3.6, 0, 3.6)
  sleigh.root.rotation.y = Math.PI * 0.18
  sleigh.root.visible = !opts.santaAway
  scene.add(sleigh.root)

  // ------------------------------------------------------------ elfové
  const elfGeo = {
    body: track(new THREE.CapsuleGeometry(0.17, 0.22, 4, 14)),
    belt: track(new THREE.TorusGeometry(0.175, 0.025, 6, 20)),
    head: track(new THREE.SphereGeometry(0.16, 18, 14)),
    ear: track(new THREE.ConeGeometry(0.04, 0.16, 8)),
    eye: track(new THREE.SphereGeometry(0.025, 8, 6)),
    glint: track(new THREE.SphereGeometry(0.008, 6, 4)),
    nose: track(new THREE.SphereGeometry(0.03, 8, 6)),
    hat: track(new THREE.ConeGeometry(0.15, 0.42, 14).translate(0, 0.21, 0)),
    pom: track(new THREE.SphereGeometry(0.04, 8, 6)),
    arm: track(new THREE.CapsuleGeometry(0.045, 0.2, 4, 8).translate(0, -0.13, 0)),
    hand: track(new THREE.SphereGeometry(0.05, 8, 6)),
    leg: track(new THREE.CapsuleGeometry(0.05, 0.16, 4, 8).translate(0, -0.1, 0)),
    shoe: track(new THREE.SphereGeometry(0.07, 10, 8)),
  }
  const elf = (tunic: THREE.Material, hat: THREE.Material): Elf => {
    const root = new THREE.Group()
    const body = new THREE.Mesh(elfGeo.body, tunic)
    body.position.y = 0.48
    root.add(body)
    const belt = new THREE.Mesh(elfGeo.belt, M.boot)
    belt.position.y = 0.42
    belt.rotation.x = Math.PI / 2
    root.add(belt)
    const head = new THREE.Group()
    head.position.y = 0.84
    head.add(new THREE.Mesh(elfGeo.head, M.skin))
    for (const s of [1, -1]) {
      const ear = new THREE.Mesh(elfGeo.ear, M.skin)
      ear.position.set(0, 0.02, s * 0.15)
      ear.rotation.set(s * 1.3, 0, 0.2)
      head.add(ear)
      const eye = new THREE.Mesh(elfGeo.eye, M.eye)
      eye.position.set(0.13, 0.03, s * 0.06)
      head.add(eye)
      const g = new THREE.Mesh(elfGeo.glint, M.glint)
      g.position.set(0.152, 0.04, s * 0.055)
      head.add(g)
      const ch = new THREE.Mesh(elfGeo.pom, M.cheek)
      ch.position.set(0.11, -0.04, s * 0.09)
      ch.scale.setScalar(0.8)
      head.add(ch)
    }
    const nose = new THREE.Mesh(elfGeo.nose, M.cheek)
    nose.position.set(0.16, -0.01, 0)
    head.add(nose)
    const h = new THREE.Mesh(elfGeo.hat, hat)
    h.position.set(-0.02, 0.09, 0)
    h.rotation.z = 0.35
    head.add(h)
    const pom = new THREE.Mesh(elfGeo.pom, M.lantern)
    pom.position.set(-0.17, 0.48, 0)
    head.add(pom)
    root.add(head)
    const limb = (geo: THREE.BufferGeometry, mat: THREE.Material, end: THREE.BufferGeometry, endMat: THREE.Material, pos: V3, endY: number) => {
      const g = new THREE.Group()
      g.position.set(...pos)
      g.add(new THREE.Mesh(geo, mat))
      const e = new THREE.Mesh(end, endMat)
      e.position.y = endY
      g.add(e)
      root.add(g)
      return g
    }
    const armL = limb(elfGeo.arm, tunic, elfGeo.hand, M.skin, [0, 0.62, 0.2], -0.27)
    const armR = limb(elfGeo.arm, tunic, elfGeo.hand, M.skin, [0, 0.62, -0.2], -0.27)
    const legL = limb(elfGeo.leg, M.navy, elfGeo.shoe, M.boot, [0, 0.3, 0.08], -0.22)
    const legR = limb(elfGeo.leg, M.navy, elfGeo.shoe, M.boot, [0, 0.3, -0.08], -0.22)
    for (const l of [legL, legR]) (l.children[1] as THREE.Mesh).scale.set(1.4, 0.7, 1)
    scene.add(root)
    return { root, armL, armR, legL, legR, head }
  }
  const elves = Array.from({ length: 7 }, (_, i) => elf(tunics[i % tunics.length], tunics[(i + 3) % tunics.length]))
  // role a místa
  const place = (e: Elf, x: number, z: number, faceX: number, faceZ: number) => {
    e.root.position.set(x, 0, z)
    e.root.rotation.y = Math.atan2(-(faceZ - z), faceX - x)
  }
  place(elves[0], 0.6, R + 0.75, 0.6, 0)
  place(elves[1], -1.2, -R - 0.75, -1.2, 0)
  place(elves[2], 5.2, 1.6, 5.2, 2.4)
  place(elves[4], 6.8, -D + 1.4, 7, -D)
  place(elves[5], -W + 2.0, -2, -W, -2)
  place(elves[6], -2.0, R + 0.75, -2.0, 0)
  const hammer = new THREE.Group()
  add(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 6), M.log, [0, -0.15, 0], undefined, hammer)
  add(new THREE.BoxGeometry(0.12, 0.06, 0.06), M.hammer, [0, -0.3, 0], [0, 0, Math.PI / 2], hammer)
  hammer.position.y = -0.27
  elves[2].armR.add(hammer)
  const carried = add(new RoundedBoxGeometry(0.28, 0.24, 0.28, 2, 0.03), giftMats[1], [0.26, 0.6, 0], undefined, elves[3].root)
  add(new THREE.BoxGeometry(0.29, 0.25, 0.05), ribbonMats[1], [0, 0, 0], undefined, carried)
  const ladderGift = add(new RoundedBoxGeometry(0.26, 0.22, 0.26, 2, 0.03), giftMats[0], [0.25, 0.65, 0], undefined, elves[4].root)
  const mug = add(new THREE.CylinderGeometry(0.22, 0.18, 0.3, 16), M.hammer, [-W + 1.45, 0.15, -2])
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 16), M.cocoa, [0, 0.13, 0], undefined, mug)
  const scroll = add(new THREE.CylinderGeometry(0.04, 0.04, 0.36, 8), M.paper, [0.25, 0.55, 0], [Math.PI / 2, 0, 0], elves[6].root)

  // ------------------------------------------------------------ kamera a ovládání
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.enablePan = false
  controls.minDistance = 2.5
  controls.maxDistance = 8.5
  controls.minPolarAngle = 0.35
  controls.maxPolarAngle = Math.PI * 0.49
  controls.rotateSpeed = 0.6
  controls.autoRotateSpeed = 0.35
  controls.enabled = false
  const target = v(0, 1.4, 0)
  controls.target.copy(target)
  let interacted = false
  controls.addEventListener('start', () => {
    interacted = true
    controls.autoRotate = false
  })

  // průlet: zvenku k vratům a dovnitř
  const outside = { pos: v(0, 7.5, 30), look: v(0, 2.2, D) }
  const inside = { pos: v(0.4, 2.9, 5.4), look: target.clone() }
  camera.position.copy(outside.pos)
  camera.lookAt(outside.look)

  const resize = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  const ro2 = new ResizeObserver(resize)
  ro2.observe(canvas)

  let flight: { from: typeof outside; to: typeof outside; t0: number; dur: number; done: () => void } | null = null
  const fly = (from: typeof outside, to: typeof outside, dur: number) =>
    new Promise<void>((done) => {
      controls.enabled = false
      flight = { from, to, t0: performance.now(), dur: opts.reducedMotion ? 1 : dur, done }
    })

  // ------------------------------------------------------------ animace
  const dummy = new THREE.Object3D()
  let raf = 0
  const t0 = performance.now()
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const t = opts.reducedMotion ? 0 : (now - t0) / 1000

    if (flight) {
      const k = Math.min(1, (now - flight.t0) / flight.dur)
      const e = ease(k)
      // oblouk: nejdřív klesá k vratům, pak vjede dovnitř
      camera.position.lerpVectors(flight.from.pos, flight.to.pos, e)
      camera.position.y += Math.sin(e * Math.PI) * 0.6
      const look = flight.from.look.clone().lerp(flight.to.look, ease(Math.min(1, k * 1.3)))
      camera.lookAt(look)
      if (k >= 1) {
        const f = flight
        flight = null
        f.done()
      }
    } else if (controls.enabled) {
      controls.autoRotate = !interacted && !opts.reducedMotion
      controls.update()
    }

    // dárky na pásu
    for (let i = 0; i < giftN; i++) {
      const u = (i / giftN + t * 0.035) % 1
      const p = beltPath.getPointAt(u)
      const tan = beltPath.getTangentAt(u)
      dummy.position.set(p.x, beltY + 0.17 + 0.13, p.z)
      dummy.rotation.set(0, Math.atan2(-tan.z, tan.x), 0)
      dummy.updateMatrix()
      gifts.setMatrixAt(i, dummy.matrix)
      for (let k = 0; k < 2; k++) {
        dummy.rotation.y = Math.atan2(-tan.z, tan.x) + (k * Math.PI) / 2
        dummy.updateMatrix()
        ribbons.setMatrixAt(i * 2 + k, dummy.matrix)
      }
    }
    gifts.instanceMatrix.needsUpdate = true
    ribbons.instanceMatrix.needsUpdate = true

    // vločka roste po ramenech, chvíli zůstane, pak znovu
    const cycle = (t % 12) / 9
    const grown = Math.min(segOrder.length, Math.floor(Math.min(1, cycle) * segOrder.length) + 1)
    if (flakeMesh.count !== grown || opts.reducedMotion) {
      const n = opts.reducedMotion ? segOrder.length : grown
      for (let i = 0; i < n; i++) flakeMesh.setMatrixAt(i, segOrder[i].m)
      flakeMesh.count = n
      flakeMesh.instanceMatrix.needsUpdate = true
    }
    flake.rotation.y = t * 0.25
    flake.position.y = 2.05 + Math.sin(t * 1.2) * 0.05
    ;(flakeGlow.material as THREE.SpriteMaterial).opacity = 0.55 + 0.2 * Math.sin(t * 2)

    // elfové
    const [wrap1, wrap2, smith, walker, climber, cook, clerk] = elves
    for (const [e, ph] of [[wrap1, 0], [wrap2, 1.7]] as const) {
      e.armL.rotation.z = -1.1 + Math.sin(t * 5 + ph) * 0.35
      e.armR.rotation.z = -1.1 + Math.sin(t * 5 + ph + Math.PI) * 0.35
      e.head.rotation.z = -0.15 + Math.sin(t * 2.5 + ph) * 0.06
      e.root.position.y = Math.abs(Math.sin(t * 5 + ph)) * 0.015
    }
    const strike = Math.pow(Math.max(0, Math.sin(t * 4)), 3)
    smith.armR.rotation.z = -2.4 + strike * 1.6
    smith.armL.rotation.z = -0.9
    smith.head.rotation.z = -0.2
    // nosič chodí po oválu kolem pásu
    const wa = t * 0.32
    const wx = Math.cos(wa) * 4.4, wz = Math.sin(wa) * 3.2
    walker.root.position.set(wx, Math.abs(Math.sin(t * 7)) * 0.04, wz)
    walker.root.rotation.y = Math.atan2(-(Math.cos(wa) * 3.2), -Math.sin(wa) * 4.4)
    walker.legL.rotation.z = Math.sin(t * 7) * 0.6
    walker.legR.rotation.z = -Math.sin(t * 7) * 0.6
    walker.armL.rotation.z = walker.armR.rotation.z = -1.3
    carried.position.y = 0.62 + Math.sin(t * 7) * 0.015
    // na žebříku: nahoru, uložit dárek, dolů
    const lc = (t % 8) / 8
    const climb = lc < 0.4 ? ease(lc / 0.4) : lc < 0.6 ? 1 : 1 - ease((lc - 0.6) / 0.4)
    climber.root.position.set(1.2, climb * 1.9, -D + 1.25 - climb * 0.45)
    climber.root.rotation.y = Math.PI / 2
    climber.legL.rotation.z = Math.sin(t * 6) * 0.4 * (lc < 0.4 || lc > 0.6 ? 1 : 0)
    climber.legR.rotation.z = -climber.legL.rotation.z
    climber.armL.rotation.z = climber.armR.rotation.z = -1.6 - Math.sin(t * 6) * 0.2
    ladderGift.visible = lc < 0.5
    // u krbu míchá kakao
    cook.armR.rotation.z = -1.2 + Math.sin(t * 3) * 0.2
    cook.armR.rotation.x = Math.cos(t * 3) * 0.3
    cook.head.rotation.x = Math.sin(t * 0.8) * 0.15
    // písař kontroluje seznam
    clerk.head.rotation.z = -0.3 + Math.sin(t * 1.4) * 0.1
    clerk.head.rotation.y = Math.sin(t * 0.7) * 0.4
    clerk.armL.rotation.z = clerk.armR.rotation.z = -1.0
    scroll.rotation.y = Math.sin(t * 0.7) * 0.2

    // oheň, lucerny, stromek
    flames.forEach((f, i) => {
      const s = 0.8 + 0.35 * Math.sin(t * (9 + i) + i * 2) + 0.15 * Math.sin(t * 23 + i)
      f.scale.set(1, s, 1)
      f.position.y = 0.3 + s * 0.15
    })
    fireLight.intensity = 22 + Math.sin(t * 11) * 4 + Math.sin(t * 27) * 2
    lanterns.forEach((l, i) => {
      l.rotation.z = Math.sin(t * 0.9 + i) * 0.06
      l.rotation.x = Math.cos(t * 0.7 + i * 1.3) * 0.05
    })
    const c = new THREE.Color()
    for (let i = 0; i < bulbN; i++) {
      const k = 0.55 + 0.45 * Math.sin(t * 2.2 + bulbPhase[i])
      c.set(i % 3 === 0 ? '#FF4D63' : PALETTE.warm).multiplyScalar(0.4 + k * 1.1)
      bulbs.setColorAt(i, c)
    }
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true
    star.rotation.y = t * 0.8

    // sněžení venku
    const P = snowGeo.attributes.position.array as Float32Array
    for (let i = 0; i < flakesN; i++) {
      P[i * 3 + 1] -= 0.016 * (0.6 + (i % 7) * 0.08)
      P[i * 3] += Math.sin(t + i) * 0.003
      if (P[i * 3 + 1] < 0) P[i * 3 + 1] = 20
    }
    snowGeo.attributes.position.needsUpdate = true

    renderer.render(scene, camera)
  }
  const onVis = () => {
    cancelAnimationFrame(raf)
    if (!document.hidden) raf = requestAnimationFrame(frame)
  }
  document.addEventListener('visibilitychange', onVis)
  raf = requestAnimationFrame(frame)

  return {
    async enter() {
      await fly(outside, inside, 3200)
      controls.target.copy(target)
      controls.enabled = true
    },
    async exit() {
      await fly({ pos: camera.position.clone(), look: controls.target.clone() }, outside, 1600)
    },
    dispose() {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onVis)
      ro2.disconnect()
      controls.dispose()
      sleigh.dispose()
      for (const d of disposables) d.dispose()
      gifts.dispose()
      ribbons.dispose()
      shelfGifts.dispose()
      bulbs.dispose()
      flakeMesh.dispose()
      renderer.dispose()
    },
  }
}
