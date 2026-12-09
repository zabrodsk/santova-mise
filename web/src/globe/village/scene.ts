// Elfí vesnička: samostatná three.js scéna, do které se z glóbu „slétne“ a dá se v ní rozhlížet.
// Půdorys je společný s 3D ikonou na glóbu (layout.ts). Elfové nosí dárky, staví sněhuláka,
// věší světýlka a bruslí na rybníku; uprostřed návsi stojí strom a vločka elfů.
// Stylizovaný realismus jako v dílně: fyzikální materiály, teplé světlo, baculaté tvary.
// Statické tvary se slévají do jedné geometrie na materiál, aby scéna měla málo volání kreslení.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Seg } from '../../types'
import { PALETTE, SKY, SLEIGH, type Sky } from '../theme'
import { BIG_TREE, CROSS_Z, FLAKE, HALL, POND, SQUARE_R, STREET_HW, VILLAGE_LAYOUT, VILLAGE_R, type Walls } from './layout'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

export interface VillageOptions {
  /** segmenty vločky elfů (kanonické rameno); bez nich procedurální */
  flakeSegs?: Seg[] | null
  /** dárek pro tento domov je doručený: velký dárek pod stromem */
  delivered: boolean
  sky: Sky
  reducedMotion: boolean
  compact: boolean
}

export interface VillageHandle {
  /** přílet shora nad vchodem až do výšky očí */
  enter(): Promise<void>
  /** odlet nahoru a pryč */
  exit(): Promise<void>
  dispose(): void
}

/** Stálý pseudonáhodný generátor (les i dlažba vypadají pokaždé stejně). */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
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

/** Dlažba návsi: oblé šedé kameny, ve spárách sníh. */
function cobbleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#EEF0F3'
  g.fillRect(0, 0, 256, 256)
  const rand = rng(7)
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 9; col++) {
      const x = col * 32 + (row % 2) * 16 + (rand() - 0.5) * 4
      const y = row * 32 + 16 + (rand() - 0.5) * 4
      g.fillStyle = `hsl(215, 5%, ${64 + rand() * 12}%)`
      const rx = 12.5 + rand() * 2, ry = 11.5 + rand() * 2, rot = rand() * Math.PI
      for (const ox of [0, -256]) {
        g.beginPath()
        g.ellipse(x + ox, y, rx, ry, rot, 0, Math.PI * 2)
        g.fill()
      }
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(7, 7)
  t.anisotropy = 4
  return t
}

/** Procedurální rameno vločky, když nejsou data (stejné jako v dílně). */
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

const KEEP = new Set(['position', 'normal', 'uv'])
const tmpE = new THREE.Euler()
const tmpQ = new THREE.Quaternion()
/** Matice z polohy, natočení (rad, pořadí XYZ) a měřítka. */
const mat = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(v(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz)), v(sx, sy, sz))
/** Totéž v souřadnicích rámce (domu, podstavce…). */
const at = (frame: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  frame.clone().multiply(mat(x, y, z, rx, ry, rz, sx, sy, sz))
const I4 = new THREE.Matrix4()

export function createVillage(canvas: HTMLCanvasElement, opts: VillageOptions): VillageHandle {
  const shadows = !opts.compact
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !opts.compact || window.devicePixelRatio < 2, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.compact ? 1.5 : 1.75))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = shadows
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const W0 = SKY[opts.sky].workshop
  const night = opts.sky === 'night'
  renderer.toneMappingExposure = W0.exposure

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(W0.bg)
  scene.fog = new THREE.Fog(W0.fog, 45, 150)
  const camera = new THREE.PerspectiveCamera(opts.compact ? 62 : 50, 1, 0.1, 320)

  const disposables: { dispose(): void }[] = []
  const track = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x)
  // odlesky pro kov, led a satén (jen na těch materiálech, zbytek svítí světly scény)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const envRT = track(pmrem.fromScene(room, 0.04))
  room.dispose()
  pmrem.dispose()
  const env = envRT.texture
  const envI = night ? 0.35 : 0.9

  const std = (color: string, roughness = 0.7, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
    track(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }))
  const M = {
    snow: std('#F3F4F6', 0.9, 0, { emissive: '#DCE0E5', emissiveIntensity: night ? 0.06 : 0.25 }),
    path: std('#DCE0E5', 0.95, 0, { emissive: '#C9CED6', emissiveIntensity: night ? 0.03 : 0.12 }),
    cobble: track(new THREE.MeshStandardMaterial({ map: track(cobbleTexture()), roughness: 0.9 })),
    stone: std('#6B7079', 0.95),
    roof: std('#3A302C', 0.85),
    trimWhite: std('#F7F5F0', 0.7),
    trimWood: std('#5A3A28', 0.75),
    red: std(PALETTE.red, 0.45, 0.05, { envMap: env, envMapIntensity: envI * 0.6 }),
    doorDark: std(PALETTE.charcoal, 0.5),
    glow: std(PALETTE.warm, 0.4, 0, { emissive: PALETTE.warm, emissiveIntensity: night ? 1.7 : 0.4 }),
    lantern: std(PALETTE.warm, 0.3, 0, { emissive: PALETTE.warm, emissiveIntensity: night ? 3 : 1.2 }),
    silver: std(SLEIGH.gold, 0.25, 1, { envMap: env, envMapIntensity: envI * 1.4 }),
    iron: std('#2E3137', 0.55, 0.4),
    green: std('#1F4A3A', 0.8),
    pine: std('#173a33', 0.85),
    log: std('#4a3122', 0.85),
    logDark: std('#2e1f17', 0.9),
    coal: std('#1D1F23', 0.6),
    carrot: std('#D9782F', 0.6),
    ice: track(new THREE.MeshPhysicalMaterial({ color: '#D3E6EF', roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05, envMap: env, envMapIntensity: envI })),
    // vločka elfů: bílý led s jemným červeným odleskem, jako v dílně
    flake: track(new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', roughness: 0.08, emissive: PALETTE.red, emissiveIntensity: 0.35, clearcoat: 1, envMap: env, envMapIntensity: envI })),
    smoke: std(night ? '#C9CED6' : '#E6E9ED', 1, 0, { transparent: true, opacity: night ? 0.22 : 0.38, depthWrite: false }),
  }
  const WALL: Record<Walls, THREE.Material> = {
    cream: std('#EFEAE1', 0.85),
    wood: std('#7A4E36', 0.8),
    red: std(PALETTE.red, 0.75),
    charcoal: std(PALETTE.charcoal, 0.8),
  }
  const byColor = (list: readonly string[], roughness: number, metalness: number) => {
    const seen = new Map<string, THREE.MeshStandardMaterial>()
    return list.map((c) => seen.get(c) ?? seen.set(c, std(c, roughness, metalness, { envMap: env, envMapIntensity: envI * 0.5 })).get(c)!)
  }
  const giftMats = byColor(SLEIGH.gifts, 0.45, 0.05)
  const ribbonMats = byColor(SLEIGH.ribbons, 0.3, 0.35)

  // ------------------------------------------------------------ slévání statických tvarů
  const tmp: THREE.BufferGeometry[] = []
  const G = <T extends THREE.BufferGeometry>(g: T) => (tmp.push(g), g)
  const prep = (geo: THREE.BufferGeometry, m: THREE.Matrix4) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    for (const k of Object.keys(g.attributes)) if (!KEEP.has(k)) g.deleteAttribute(k)
    g.clearGroups()
    tmp.push(g)
    return g.applyMatrix4(m)
  }
  const merge = (list: THREE.BufferGeometry[]) => {
    const g = mergeGeometries(list, false)
    if (!g) throw new Error('village: merge failed')
    return track(g)
  }
  const statics = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const put = (geo: THREE.BufferGeometry, m: THREE.Material, mtx: THREE.Matrix4) => {
    let list = statics.get(m)
    if (!list) statics.set(m, (list = []))
    list.push(prep(geo, mtx))
  }
  const unitBox = G(new THREE.BoxGeometry(1, 1, 1))
  const unitCyl = G(new THREE.CylinderGeometry(1, 1, 1, 14))
  const unitSphere = G(new THREE.SphereGeometry(1, 14, 10))
  const box = (F: THREE.Matrix4, m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) =>
    put(unitBox, m, at(F, x, y, z, rx, ry, rz, sx, sy, sz))
  const cyl = (F: THREE.Matrix4, m: THREE.Material, x: number, y: number, z: number, r: number, h: number, rx = 0, ry = 0, rz = 0) =>
    put(unitCyl, m, at(F, x, y, z, rx, ry, rz, r, h, r))
  const rbox = (F: THREE.Matrix4, m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, r = 0.05, segs = 1, rx = 0, ry = 0, rz = 0) =>
    put(G(new RoundedBoxGeometry(sx, sy, sz, segs, r)), m, at(F, x, y, z, rx, ry, rz))

  // ------------------------------------------------------------ země: sníh, náves, ulice
  const ground = new THREE.Mesh(track(new THREE.CircleGeometry(220, 72).rotateX(-Math.PI / 2)), M.snow)
  ground.receiveShadow = true
  scene.add(ground)
  const square = new THREE.Mesh(track(new THREE.PlaneGeometry(SQUARE_R * 2, SQUARE_R * 2).rotateX(-Math.PI / 2)), M.cobble)
  square.position.y = 0.02
  square.receiveShadow = true
  scene.add(square)
  // obrubník návsi: čtyři strany s mezerou, kde do návsi vchází ulice
  for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const gapAt = sx ? CROSS_Z : 0
    for (const side of [1, -1]) {
      const end = side * SQUARE_R, start = gapAt + side * (STREET_HW + 0.2)
      const len = Math.abs(end - start), mid = (start + end) / 2
      if (sx) put(unitBox, M.stone, mat(sx * SQUARE_R, 0.06, mid, 0, 0, 0, 0.3, 0.12, len))
      else put(unitBox, M.stone, mat(mid, 0.06, sz * SQUARE_R, 0, 0, 0, len, 0.12, 0.3))
    }
  }
  /** smyčka mašle (dárek pod stromem) */
  const loopGeo = G(new THREE.TorusGeometry(0.42, 0.1, 10, 28))
  // ušlapané ulice: hlavní ke vchodu na jihu a k Elfí síni na severu, příčná od západu k východu
  const W = STREET_HW * 2
  const pathLen = VILLAGE_R + 3 - SQUARE_R
  put(unitBox, M.path, mat(0, 0.005, SQUARE_R + pathLen / 2, 0, 0, 0, W, 0.02, pathLen))
  const hallFront = HALL.z + HALL.d / 2
  put(unitBox, M.path, mat(0, 0.005, (hallFront - SQUARE_R) / 2, 0, 0, 0, W, 0.02, -SQUARE_R - hallFront))
  for (const sx of [1, -1]) put(unitBox, M.path, mat((sx * (SQUARE_R + VILLAGE_R + 2)) / 2, 0.005, CROSS_Z, 0, 0, 0, VILLAGE_R + 2 - SQUARE_R, 0.02, W))

  // ------------------------------------------------------------ okna, dveře, střechy
  const windowAt = (F: THREE.Matrix4, x: number, y: number, z: number, ry: number, trim: THREE.Material, ww = 0.7, wh = 0.85) => {
    const W = at(F, x, y, z, 0, ry, 0)
    box(W, trim, 0, 0, 0.02, ww + 0.16, wh + 0.16, 0.08)
    box(W, M.glow, 0, 0, 0.05, ww, wh, 0.04)
    box(W, trim, 0, 0, 0.08, 0.05, wh, 0.03)
    box(W, trim, 0, wh * 0.1, 0.08, ww, 0.05, 0.03)
    rbox(W, M.snow, 0, -wh / 2 - 0.1, 0.1, ww + 0.32, 0.1, 0.22, 0.04)
  }
  const ringGeo = G(new THREE.TorusGeometry(1, 0.17, 8, 28))
  const roundWindow = (F: THREE.Matrix4, x: number, y: number, z: number, ry: number, r: number, trim: THREE.Material) => {
    const W = at(F, x, y, z, 0, ry, 0)
    cyl(W, M.glow, 0, 0, 0.03, r, 0.06, Math.PI / 2)
    put(ringGeo, trim, at(W, 0, 0, 0.05, 0, 0, 0, r * 1.05, r * 1.05, 0.4))
    box(W, trim, 0, 0, 0.07, 0.04, 2 * r, 0.03)
    box(W, trim, 0, 0, 0.07, 2 * r, 0.04, 0.03)
  }
  const wreathGeo = G(new THREE.TorusGeometry(0.19, 0.065, 8, 22))
  const wreath = (F: THREE.Matrix4, x: number, y: number, z: number, s = 1) => {
    put(wreathGeo, M.green, at(F, x, y, z, 0, 0, 0, s))
    box(F, M.red, x, y - 0.22 * s, z + 0.05, 0.17 * s, 0.09 * s, 0.05)
  }
  const door = (F: THREE.Matrix4, z: number, dm: THREE.Material, trim: THREE.Material, withWreath: boolean, dw = 0.86, dh = 1.66) => {
    box(F, trim, 0, (dh + 0.1) / 2, z + 0.02, dw + 0.2, dh + 0.1, 0.08)
    rbox(F, dm, 0, dh / 2, z + 0.06, dw, dh, 0.1, 0.03)
    put(unitSphere, M.silver, at(F, dw / 2 - 0.13, dh * 0.5, z + 0.13, 0, 0, 0, 0.045))
    rbox(F, M.stone, 0, 0.08, z + 0.27, dw + 0.5, 0.16, 0.55, 0.05)
    if (withWreath) wreath(F, 0, dh - 0.42, z + 0.15)
  }

  /** Sedlová střecha nad stěnou výšky h: hřeben podél Z rámce, sněhové desky, štíty. Vrací vrchol komína. */
  const T1 = 0.16, T2 = 0.17
  const roof = (F: THREE.Matrix4, span: number, len: number, h: number, rh: number, wall: THREE.Material, chimney: [number, number] | null) => {
    const shape = new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(0, rh)])
    put(G(new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2)), wall, at(F, 0, h, 0))
    const th = Math.atan2(rh, span / 2)
    const run = span / 2 + 0.35
    const L = run / Math.cos(th)
    for (const s of [1, -1]) {
      const cx = (s * run) / 2, cy = h + rh - (run / 2) * Math.tan(th)
      const nx = s * Math.sin(th), ny = Math.cos(th)
      box(F, M.roof, cx + (nx * T1) / 2, cy + (ny * T1) / 2, 0, L + 0.04, T1, len + 0.6, 0, 0, -s * th)
      const o = T1 + T2 / 2 - 0.02
      rbox(F, M.snow, cx + nx * o, cy + ny * o, 0, L - 0.12, T2, len + 0.45, 0.07, 2, 0, 0, -s * th)
    }
    cyl(F, M.snow, 0, h + rh + (T1 + T2 * 0.5) / Math.cos(th), 0, 0.15, len + 0.45, Math.PI / 2)
    if (!chimney) return null
    const [chx, chz] = chimney
    const surf = h + rh * (1 - Math.abs(chx) / (span / 2)) + (T1 + T2) / Math.cos(th)
    const top = h + rh + 0.75
    box(F, M.stone, chx, (top + surf - 0.5) / 2, chz, 0.5, top - surf + 0.5, 0.5)
    rbox(F, M.snow, chx, top + 0.05, chz, 0.66, 0.14, 0.66, 0.05)
    return v(chx, top + 0.2, chz).applyMatrix4(F)
  }

  // ------------------------------------------------------------ domky
  const L0 = VILLAGE_LAYOUT
  const chimneys: THREE.Vector3[] = []
  /** překážky pro kameru: rámec domu (inverzní), poloviční rozměry a výška, nad kterou musí kamera zůstat */
  const obstacles: { inv: THREE.Matrix4; hw: number; hd: number; top: number }[] = []
  const lightString: THREE.Vector3[] = []
  let ladderAt: { F: THREE.Matrix4; base: THREE.Vector3; dir: THREE.Vector3; len: number; rot: number } | null = null
  L0.houses.forEach((hs, i) => {
    const F = mat(hs.x, 0, hs.z, 0, hs.rot, 0)
    const { w, d, h } = hs
    const wall = WALL[hs.walls]
    const trim = hs.walls === 'cream' ? M.trimWood : M.trimWhite
    const rh = w * 0.4
    box(F, M.stone, 0, 0.15, 0, w + 0.14, 0.3, d + 0.14)
    rbox(F, wall, 0, h / 2, 0, w, h, d, 0.06)
    for (const sx of [1, -1]) for (const sz of [1, -1]) box(F, trim, (sx * w) / 2, h / 2, (sz * d) / 2, 0.14, h, 0.14)
    const top = roof(F, w, d, h, rh, wall, hs.chimney ? [(i % 2 ? 1 : -1) * w * 0.22, -d * 0.18] : null)
    if (top) chimneys.push(top)
    door(F, d / 2, hs.walls === 'red' ? M.doorDark : M.red, trim, i % 2 === 0)
    for (const s of [1, -1]) windowAt(F, s * (w / 4 + 0.25), 1.25, d / 2, 0, trim)
    roundWindow(F, 0, h + rh * 0.38, d / 2, 0, 0.26, trim)
    windowAt(F, 0, 1.25, -d / 2, Math.PI, trim)
    const n = d > 3.9 ? 2 : 1
    for (const sx of [1, -1]) for (let k = 0; k < n; k++) windowAt(F, (sx * w) / 2, 1.25, n === 2 ? (k ? -1 : 1) * (d / 4.4) : 0, (sx * Math.PI) / 2, trim)
    obstacles.push({ inv: F.clone().invert(), hw: w / 2 + 1.4, hd: d / 2 + 1.2, top: h + rh + 1.3 })

    // první dům u vchodu: elf na žebříku věší světýlka podél štítu
    if (i === 0) {
      const th = Math.atan2(rh, w / 2), run = w / 2 + 0.35
      for (const s of [1, -1]) {
        for (let j = 0; j < 9; j++) {
          const x = s * run * (1 - (j + 0.5) / 9)
          lightString.push(v(x, h + rh - Math.abs(x) * Math.tan(th) - 0.1, d / 2 + 0.34).applyMatrix4(F))
        }
      }
      // pořadí od levého okapu přes hřeben k pravému
      lightString.splice(9, 9, ...lightString.slice(9).reverse())
      lightString.reverse()
      const lx = -w * 0.28
      const base = v(lx, 0, d / 2 + 0.95), topP = v(lx, h - 0.1, d / 2 + 0.07)
      const dir = topP.clone().sub(base)
      const len = dir.length()
      dir.normalize()
      const tilt = -Math.atan2(base.z - topP.z, h - 0.1)
      const mid = base.clone().lerp(topP, 0.5)
      for (const s of [1, -1]) box(F, M.log, lx + s * 0.22, mid.y, mid.z, 0.06, len, 0.06, tilt)
      for (let y = 0.3; y < len - 0.1; y += 0.32) {
        const p = base.clone().addScaledVector(dir, y)
        box(F, M.log, lx, p.y, p.z, 0.44, 0.045, 0.045, tilt)
      }
      ladderAt = { F, base, dir, len, rot: hs.rot }
    }
  })

  // ------------------------------------------------------------ Elfí síň se zvonicí
  const HF = mat(HALL.x, 0, HALL.z)
  {
    const { w, d, h } = HALL
    const trim = M.trimWhite
    box(HF, M.stone, 0, 0.2, 0, w + 0.2, 0.4, d + 0.2)
    rbox(HF, WALL.wood, 0, h / 2, 0, w, h, d, 0.08)
    // roubení: nárožní sloupy a trámy přes průčelí
    for (const sx of [1, -1]) for (const sz of [1, -1]) box(HF, M.logDark, (sx * w) / 2, h / 2, (sz * d) / 2, 0.32, h, 0.32)
    for (const y of [0.45, 3.25, h - 0.1]) box(HF, M.logDark, 0, y, d / 2 + 0.03, w, 0.16, 0.1)
    roof(at(HF, 0, 0, 0, 0, Math.PI / 2, 0), d, w, h, d * 0.25, WALL.wood, null)
    // velké dvoukřídlé dveře se závětřím
    const z = d / 2
    box(HF, trim, 0, 1.5, z + 0.04, 2.7, 3.0, 0.1)
    for (const s of [1, -1]) {
      rbox(HF, M.red, s * 0.6, 1.42, z + 0.1, 1.16, 2.84, 0.12, 0.04)
      cyl(HF, M.silver, s * 0.14, 1.4, z + 0.2, 0.035, 0.5)
    }
    wreath(HF, 0, 2.25, z + 0.18, 1.5)
    roof(at(HF, 0, 0, z + 0.9), 3.6, 1.8, 3.35, 1.0, WALL.wood, null)
    for (const s of [1, -1]) cyl(HF, M.logDark, s * 1.6, 1.675, z + 1.55, 0.1, 3.35)
    rbox(HF, M.stone, 0, 0.1, z + 0.55, 3.4, 0.2, 1.1, 0.05)
    // řada oken dole a menší nahoře, na bocích po dvou
    for (const x of [-4.6, -2.75, 2.75, 4.6]) {
      windowAt(HF, x, 1.9, z, 0, trim, 0.95, 1.25)
      windowAt(HF, x, 4.2, z, 0, trim, 0.8, 0.6)
    }
    for (const sx of [1, -1]) {
      for (const wz of [-1.8, 1.8]) windowAt(HF, (sx * w) / 2, 1.9, wz, (sx * Math.PI) / 2, trim, 0.95, 1.25)
      roundWindow(HF, (sx * w) / 2, h + d * 0.25 * 0.38, 0, (sx * Math.PI) / 2, 0.38, trim)
    }
    // zvonice na hřebeni
    rbox(HF, WALL.cream, 0, 6.25, 0, 2.4, 3.3, 2.4, 0.05)
    for (const ry of [0, Math.PI]) roundWindow(at(HF, 0, 0, 0, 0, ry, 0), 0, 7.3, 1.2, 0, 0.3, M.trimWood)
    box(HF, M.logDark, 0, 7.97, 0, 2.7, 0.15, 2.7)
    for (const sx of [1, -1]) for (const sz of [1, -1]) box(HF, M.logDark, sx * 1.12, 8.65, sz * 1.12, 0.22, 1.2, 0.22)
    box(HF, M.logDark, 0, 9.32, 0, 2.75, 0.15, 2.75)
    put(G(new THREE.ConeGeometry(2.05, 1.45, 4)), M.roof, at(HF, 0, 9.4 + 0.725, 0, 0, Math.PI / 4, 0))
    put(G(new THREE.ConeGeometry(1.17, 0.83, 4)), M.snow, at(HF, 0, 10.85 - 0.415 + 0.02, 0, 0, Math.PI / 4, 0))
    put(unitSphere, M.silver, at(HF, 0, 10.95, 0, 0, 0, 0, 0.1))
    obstacles.push({ inv: HF.clone().invert(), hw: w / 2 + 1.5, hd: d / 2 + 2.6, top: HALL.tower + 1.2 })
  }
  // zvon: profil otočený kolem osy, se srdcem; houpe se v altánku zvonice
  const bellPts = [[0.001, 0], [0.12, 0], [0.2, -0.08], [0.24, -0.3], [0.3, -0.55], [0.42, -0.74], [0.46, -0.8], [0.4, -0.8], [0.001, -0.6]].map(([x, y]) => new THREE.Vector2(x, y))
  const bellGeo = merge([prep(G(new THREE.LatheGeometry(bellPts, 28)), I4), prep(unitSphere, mat(0, -0.74, 0, 0, 0, 0, 0.09))])
  const bell = new THREE.Mesh(bellGeo, M.silver)
  bell.position.set(HALL.x, 9.22, HALL.z)
  bell.castShadow = shadows
  scene.add(bell)

  // ------------------------------------------------------------ velký strom se světýlky a hvězdou
  const TT = mat(BIG_TREE.x, 0, BIG_TREE.z)
  const tiers = 6, tierH = 2.6, tierStep = (BIG_TREE.h - 1.3 - tierH) / (tiers - 1)
  const tierR = (k: number) => 3.3 - k * 0.5
  const tierY = (k: number) => 1.3 + k * tierStep
  cyl(TT, M.logDark, 0, 0.8, 0, 0.32, 1.6)
  for (let k = 0; k < tiers; k++) {
    const R = tierR(k), yb = tierY(k)
    put(G(new THREE.ConeGeometry(R, tierH, 20)), M.pine, at(TT, 0, yb + tierH / 2, 0, 0, k * 0.4, 0))
    put(G(new THREE.ConeGeometry(R * 0.44, 1.05, 20)), M.snow, at(TT, 0, yb + tierH - 0.5, 0, 0, k * 0.4, 0))
  }
  const starShape = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.24 : 0.58
    if (i) starShape.lineTo(Math.sin(a) * r, Math.cos(a) * r)
    else starShape.moveTo(Math.sin(a) * r, Math.cos(a) * r)
  }
  const starGeo = G(new THREE.ExtrudeGeometry(starShape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }).translate(0, 0, -0.05))
  put(starGeo, M.lantern, at(TT, 0, BIG_TREE.h + 0.45, 0))
  const treeEnv = (y: number) => {
    let r = 0
    for (let k = 0; k < tiers; k++) {
      const yb = tierY(k)
      if (y >= yb && y <= yb + tierH) r = Math.max(r, tierR(k) * (1 - (y - yb) / tierH))
    }
    return r
  }
  obstacles.push({ inv: TT.clone().invert(), hw: 4, hd: 4, top: BIG_TREE.h + 1.5 })

  // světýlka: girlanda na stromě a řetěz na štítu prvního domu (jedna instance pro všechny)
  const bulbTree = 110
  const bulbN = bulbTree + lightString.length
  const bulbs = new THREE.InstancedMesh(track(new THREE.SphereGeometry(1, 8, 6)), track(new THREE.MeshBasicMaterial({ color: '#ffffff' })), bulbN)
  const bulbPhase: number[] = []
  const bulbRed: boolean[] = []
  {
    const m = new THREE.Matrix4()
    for (let i = 0; i < bulbTree; i++) {
      const f = i / bulbTree
      const y = 1.55 + f * (BIG_TREE.h - 2.1)
      const a = f * Math.PI * 2 * 6.5
      const r = treeEnv(y) + 0.1
      m.compose(v(BIG_TREE.x + Math.sin(a) * r, y, BIG_TREE.z + Math.cos(a) * r), tmpQ.identity(), v(0.085, 0.085, 0.085))
      bulbs.setMatrixAt(i, m)
      bulbPhase.push(Math.random() * Math.PI * 2)
      bulbRed.push(i % 4 === 0)
    }
    lightString.forEach((p, j) => {
      m.compose(p, tmpQ.identity(), v(0.06, 0.06, 0.06))
      bulbs.setMatrixAt(bulbTree + j, m)
      bulbPhase.push(j * 0.7)
      bulbRed.push(j % 3 === 1)
    })
  }
  scene.add(bulbs)

  // ------------------------------------------------------------ vločka elfů na stříbrném podstavci
  const FP = mat(FLAKE.x, 0, FLAKE.z)
  cyl(FP, M.stone, 0, 0.14, 0, 0.8, 0.28)
  rbox(FP, M.snow, 0, 0.3, 0, 1.1, 0.06, 1.1, 0.03)
  put(G(new THREE.CylinderGeometry(0.17, 0.26, 1.7, 20)), M.silver, at(FP, 0, 0.28 + 0.85, 0))
  put(G(new THREE.CylinderGeometry(0.36, 0.22, 0.14, 24)), M.silver, at(FP, 0, 2.05, 0))
  put(G(new THREE.TorusGeometry(0.36, 0.03, 8, 32)), M.red, at(FP, 0, 2.12, 0, Math.PI / 2, 0, 0))
  const flake = new THREE.Group()
  flake.position.set(FLAKE.x, FLAKE.h, FLAKE.z)
  scene.add(flake)
  const segs = opts.flakeSegs?.length ? opts.flakeSegs : defaultSegs()
  const fScale = 1.2 / Math.max(1, ...segs.map(([x1, y1, x2, y2]) => Math.max(Math.hypot(x1, y1), Math.hypot(x2, y2))))
  const segGeo = track(new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0))
  const flakeMesh = new THREE.InstancedMesh(segGeo, M.flake, segs.length * 12)
  {
    const up = v(0, 1, 0)
    let n = 0
    for (const [x1, y1, x2, y2, w] of segs) {
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3
        for (const mir of [1, -1]) {
          const p1 = v(x1, y1 * mir, 0).applyAxisAngle(v(0, 0, 1), a).multiplyScalar(fScale)
          const p2 = v(x2, y2 * mir, 0).applyAxisAngle(v(0, 0, 1), a).multiplyScalar(fScale)
          const dir = p2.clone().sub(p1)
          const len = dir.length()
          const r = 0.016 + 0.024 * w
          flakeMesh.setMatrixAt(n++, new THREE.Matrix4().compose(p1, new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()), v(r, len, r)))
        }
      }
    }
  }
  flakeMesh.castShadow = shadows
  flake.add(flakeMesh)
  const flakeGlow = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: track(glowTexture('#FF4D63')), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: night ? 0.6 : 0.3 })))
  flakeGlow.scale.setScalar(3.4)
  flake.add(flakeGlow)

  // velký dárek pod stromem, když už je doručeno
  if (opts.delivered) {
    const GF = mat(-2.25, 0, 2.75, 0, 0.35, 0)
    rbox(GF, giftMats[0], 0, 0.55, 0, 1.3, 1.1, 1.3, 0.06, 2)
    box(GF, M.red, 0, 0.55, 0, 1.32, 1.12, 0.16)
    box(GF, M.red, 0, 0.55, 0, 0.16, 1.12, 1.32)
    for (const s of [1, -1]) put(loopGeo, M.red, at(GF, s * 0.2, 1.22, 0, 0, s * 0.5, s * 0.5, 0.42, 0.35, 0.5))
    rbox(GF, M.red, 0, 1.15, 0, 0.16, 0.12, 0.16, 0.04)
  }

  // ------------------------------------------------------------ rybník, lucerny, dárky, sněhulák
  const PF = mat(POND.x, 0, POND.z)
  put(G(new THREE.CircleGeometry(POND.r, 56)), M.ice, at(PF, 0, 0.03, 0, -Math.PI / 2, 0, 0))
  put(G(new THREE.TorusGeometry(POND.r + 0.05, 0.3, 8, 64)), M.snow, at(PF, 0, 0.04, 0, Math.PI / 2, 0, 0, 1, 1, 0.42))

  const glowPos: number[] = []
  const lanternCap = G(new THREE.ConeGeometry(0.2, 0.18, 12))
  const lanternSnow = G(new THREE.ConeGeometry(0.14, 0.1, 12))
  for (const l of L0.lanterns) {
    const F = mat(l.x, 0, l.z)
    cyl(F, M.iron, 0, 0.15, 0, 0.13, 0.3)
    cyl(F, M.iron, 0, 1.3, 0, 0.045, 2.1)
    cyl(F, M.iron, 0, 2.31, 0, 0.16, 0.05)
    cyl(F, M.lantern, 0, 2.5, 0, 0.12, 0.34)
    put(lanternCap, M.iron, at(F, 0, 2.76, 0))
    put(lanternSnow, M.snow, at(F, 0, 2.88, 0))
    glowPos.push(l.x, 2.5, l.z)
  }
  glowPos.push(BIG_TREE.x, BIG_TREE.h + 0.45, BIG_TREE.z)

  const giftBox = (F: THREE.Matrix4, x: number, y0: number, z: number, sx: number, sy: number, sz: number, k: number, ry = 0) => {
    const B = at(F, x, y0 + sy / 2, z, 0, ry, 0)
    rbox(B, giftMats[k % giftMats.length], 0, 0, 0, sx, sy, sz, Math.min(sx, sy) * 0.08, 2)
    const rm = ribbonMats[(k + 1) % ribbonMats.length]
    box(B, rm, 0, 0, 0, sx + 0.02, sy + 0.02, sx * 0.14)
    box(B, rm, 0, 0, 0, sx * 0.14, sy + 0.02, sz + 0.02)
  }
  L0.gifts.forEach((g, i) => {
    const F = mat(g.x, 0, g.z, 0, i * 1.7, 0)
    const s = g.s
    giftBox(F, 0, 0, 0, s, s * 0.8, s, i)
    giftBox(F, s * 0.78, 0, s * 0.18, s * 0.7, s * 0.6, s * 0.7, i + 1, 0.4)
    giftBox(F, 0.04, s * 0.8, 0.02, s * 0.55, s * 0.45, s * 0.55, i + 2, -0.3)
  })

  // sněhulák u cesty ke vchodu, čelem k cestě (+X)
  const SM = v(-4.4, 0, 20.8)
  const SF = mat(SM.x, 0, SM.z, 0, 0.2, 0)
  for (const [y, r] of [[0.55, 0.62], [1.36, 0.45], [1.98, 0.3]] as const) put(unitSphere, M.snow, at(SF, 0, y, 0, 0, 0, 0, r))
  for (const s of [1, -1]) put(unitSphere, M.coal, at(SF, 0.27, 2.05, s * 0.1, 0, 0, 0, 0.035))
  for (const y of [1.25, 1.45, 1.65]) put(unitSphere, M.coal, at(SF, 0.43 - Math.abs(y - 1.4) * 0.15, y, 0, 0, 0, 0, 0.04))
  put(G(new THREE.ConeGeometry(0.05, 0.28, 10)), M.carrot, at(SF, 0.4, 1.97, 0, 0, 0, -Math.PI / 2))
  put(G(new THREE.TorusGeometry(0.29, 0.07, 8, 24)), M.red, at(SF, 0, 1.7, 0, Math.PI / 2, 0, 0))
  box(SF, M.red, 0.12, 1.5, 0.22, 0.12, 0.38, 0.05, 0, 0, 0.2)
  obstacles.push({ inv: SF.clone().invert(), hw: 1, hd: 1, top: 3.2 })

  // ------------------------------------------------------------ jedle: vesnice i les za stuhou (jedna instance)
  const elfMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }))
  const tint = (geo: THREE.BufferGeometry, color: string, m: THREE.Matrix4 = I4) => {
    const g = prep(geo, m)
    const c = new THREE.Color(color)
    const n = g.attributes.position.count
    const a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      a[i * 3] = c.r
      a[i * 3 + 1] = c.g
      a[i * 3 + 2] = c.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3))
    return g
  }
  const pineParts: THREE.BufferGeometry[] = [tint(G(new THREE.CylinderGeometry(0.035, 0.05, 0.14, 8)), '#3a271c', mat(0, 0.07, 0))]
  for (let i = 0; i < 4; i++) {
    const R = 0.3 - i * 0.062, cy = 0.25 + i * 0.165
    pineParts.push(tint(G(new THREE.ConeGeometry(R, 0.3, 10)), '#173a33', mat(0, cy, 0, 0, i * 0.5, 0)))
    pineParts.push(tint(G(new THREE.ConeGeometry(R * 0.45, 0.12, 10)), '#F3F4F6', mat(0, cy + 0.15 - 0.06 + 0.005, 0, 0, i * 0.5, 0)))
  }
  const pineGeo = merge(pineParts)
  const forest: [number, number, number][] = L0.trees.map((t) => [t.x, t.z, t.h])
  {
    const rand = rng(91)
    for (let i = 0; i < 170; i++) {
      const a = rand() * Math.PI * 2, r = 40 + Math.pow(rand(), 0.8) * 50
      const x = Math.sin(a) * r, z = Math.cos(a) * r
      if (Math.abs(x) < 5 && z > 0) continue
      forest.push([x, z, 6 + rand() * 7])
    }
  }
  const pines = new THREE.InstancedMesh(pineGeo, elfMat, forest.length)
  {
    const rand = rng(5)
    forest.forEach(([x, z, h], i) => {
      const k = 0.9 + rand() * 0.25
      pines.setMatrixAt(i, mat(x, 0, z, 0, rand() * 6, 0, (h / 0.9) * k, h / 0.9, (h / 0.9) * k))
    })
  }
  pines.castShadow = shadows
  pines.receiveShadow = shadows
  scene.add(pines)
  for (const t of L0.trees) obstacles.push({ inv: mat(t.x, 0, t.z).invert(), hw: 1.9, hd: 1.9, top: t.h + 0.8 })

  // ------------------------------------------------------------ sloučení statické geometrie: jedno kreslení na materiál
  const glowMats = new Set<THREE.Material>([M.glow, M.lantern])
  for (const [m, list] of statics) {
    const mesh = new THREE.Mesh(merge(list), m)
    mesh.castShadow = shadows && !glowMats.has(m) && m !== M.path && m !== M.ice
    mesh.receiveShadow = shadows
    scene.add(mesh)
  }
  statics.clear()

  // ------------------------------------------------------------ hvězdy, sněžení, záře luceren, kouř
  const skyGeo = new THREE.BufferGeometry()
  const starPos: number[] = []
  for (let i = 0; i < 1100; i++) {
    const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * 0.42
    starPos.push(Math.cos(th) * Math.sin(ph) * 200, Math.cos(ph) * 200, Math.sin(th) * Math.sin(ph) * 200)
  }
  skyGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3))
  scene.add(new THREE.Points(track(skyGeo), track(new THREE.PointsMaterial({ color: '#FFFFFF', size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: W0.stars, visible: W0.stars > 0 }))))

  const flakesN = opts.compact ? 600 : 1600
  const snowGeo = new THREE.BufferGeometry()
  const snowPos = new Float32Array(flakesN * 3)
  for (let i = 0; i < flakesN; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 80
    snowPos[i * 3 + 1] = Math.random() * 26
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 80
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3).setUsage(THREE.DynamicDrawUsage))
  const snowPts = new THREE.Points(track(snowGeo), track(new THREE.PointsMaterial({ map: track(glowTexture(SKY[opts.sky].snow)), size: 0.2, transparent: true, depthWrite: false, opacity: 0.9 })))
  snowPts.frustumCulled = false
  scene.add(snowPts)

  const glowGeo = new THREE.BufferGeometry()
  glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(glowPos, 3))
  const glowPts = new THREE.Points(track(glowGeo), track(new THREE.PointsMaterial({ map: track(glowTexture(PALETTE.warm)), size: 2.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: night ? 0.85 : 0.22 })))
  scene.add(glowPts)

  const puffsPer = 4
  const smoke = new THREE.InstancedMesh(track(new THREE.IcosahedronGeometry(1, 1)), M.smoke, Math.max(1, chimneys.length * puffsPer))
  smoke.count = chimneys.length * puffsPer
  smoke.frustumCulled = false
  scene.add(smoke)

  // ------------------------------------------------------------ světla (celkem 6: obloha, slunce/měsíc, 4 lucerny u návsi)
  scene.add(new THREE.HemisphereLight(W0.hemiSky, W0.hemiGround, W0.hemi))
  const sun = new THREE.DirectionalLight(W0.sun, W0.sunI)
  sun.position.set(-22, 34, 26)
  if (shadows) {
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const sc = sun.shadow.camera
    sc.left = sc.bottom = -40
    sc.right = sc.top = 40
    sc.near = 1
    sc.far = 110
    sun.shadow.bias = -0.0005
    sun.shadow.normalBias = 0.03
  }
  scene.add(sun, sun.target)
  for (let i = 0; i < 8; i += 2) {
    const l = L0.lanterns[i]
    const p = new THREE.PointLight(PALETTE.warm, night ? 14 : 3, 12, 1.5)
    p.position.set(l.x, 2.45, l.z)
    scene.add(p)
  }

  // ------------------------------------------------------------ elfové (jedno kreslení na část těla, barvy ve vrcholech)
  const EG = {
    body: G(new THREE.CapsuleGeometry(0.17, 0.22, 4, 14)),
    belt: G(new THREE.TorusGeometry(0.175, 0.025, 6, 20)),
    head: G(new THREE.SphereGeometry(0.16, 18, 14)),
    ear: G(new THREE.ConeGeometry(0.04, 0.16, 8)),
    eye: G(new THREE.SphereGeometry(0.025, 8, 6)),
    glint: G(new THREE.SphereGeometry(0.008, 6, 4)),
    nose: G(new THREE.SphereGeometry(0.03, 8, 6)),
    hat: G(new THREE.ConeGeometry(0.15, 0.42, 14).translate(0, 0.21, 0)),
    pom: G(new THREE.SphereGeometry(0.04, 8, 6)),
    arm: G(new THREE.CapsuleGeometry(0.045, 0.2, 4, 8).translate(0, -0.13, 0)),
    hand: G(new THREE.SphereGeometry(0.05, 8, 6)),
    leg: G(new THREE.CapsuleGeometry(0.05, 0.16, 4, 8).translate(0, -0.1, 0)),
    shoe: G(new THREE.SphereGeometry(0.07, 10, 8)),
    gift: G(new RoundedBoxGeometry(0.28, 0.24, 0.28, 2, 0.03)),
  }
  const BOOT = '#2a1d16'
  const TUNICS = [PALETTE.red, PALETTE.charcoal, '#F3F4F6', '#8E1428', '#4A4F57']
  const parts = new Map<string, THREE.BufferGeometry>()
  const part = (key: string, build: () => THREE.BufferGeometry[]) => {
    let g = parts.get(key)
    if (!g) parts.set(key, (g = merge(build())))
    return g
  }
  const torsoGeo = (c: string) =>
    part('torso' + c, () => [tint(EG.body, c, mat(0, 0.48, 0)), tint(EG.belt, BOOT, mat(0, 0.42, 0, Math.PI / 2, 0, 0)), tint(unitBox, SLEIGH.gold, mat(0.17, 0.42, 0, 0, 0, 0, 0.03, 0.07, 0.08))])
  const headGeo = (hat: string) =>
    part('head' + hat, () => [
      tint(EG.head, SLEIGH.skin),
      ...[1, -1].flatMap((s) => [
        tint(EG.ear, SLEIGH.skin, mat(0, 0.02, s * 0.15, s * 1.3, 0, 0.2)),
        tint(EG.eye, '#120d0c', mat(0.13, 0.03, s * 0.06)),
        tint(EG.glint, '#ffffff', mat(0.152, 0.04, s * 0.055)),
        tint(EG.pom, SLEIGH.cheek, mat(0.11, -0.04, s * 0.09, 0, 0, 0, 0.8)),
      ]),
      tint(EG.nose, SLEIGH.cheek, mat(0.16, -0.01, 0)),
      tint(EG.hat, hat, mat(-0.02, 0.09, 0, 0, 0, 0.35)),
      tint(EG.pom, PALETTE.warm, mat(-0.17, 0.48, 0)),
    ])
  const armGeo = (c: string) => part('arm' + c, () => [tint(EG.arm, c), tint(EG.hand, SLEIGH.skin, mat(0, -0.27, 0))])
  const legGeo = (skate: boolean) =>
    part('leg' + skate, () => [
      tint(EG.leg, PALETTE.charcoal),
      tint(EG.shoe, BOOT, mat(0, -0.22, 0, 0, 0, 0, 1.4, 0.7, 1)),
      ...(skate ? [tint(unitBox, SLEIGH.gold, mat(0.02, -0.285, 0, 0, 0, 0, 0.28, 0.03, 0.025))] : []),
    ])
  const carryGeo = (k: number) =>
    part('gift' + k, () => {
      const c = SLEIGH.gifts[k % SLEIGH.gifts.length], r = SLEIGH.ribbons[(k + 1) % SLEIGH.ribbons.length]
      return [tint(EG.gift, c), tint(unitBox, r, mat(0, 0, 0, 0, 0, 0, 0.29, 0.25, 0.05)), tint(unitBox, r, mat(0, 0, 0, 0, 0, 0, 0.05, 0.25, 0.29))]
    })

  const elves: Elf[] = []
  const makeElf = (i: number, skate = false): Elf => {
    const tunic = TUNICS[i % TUNICS.length], hat = TUNICS[(i + 3) % TUNICS.length]
    const root = new THREE.Group()
    const mesh = (g: THREE.BufferGeometry, parent: THREE.Object3D) => {
      const m = new THREE.Mesh(g, elfMat)
      m.castShadow = shadows
      parent.add(m)
      return m
    }
    mesh(torsoGeo(tunic), root)
    const head = new THREE.Group()
    head.position.y = 0.84
    mesh(headGeo(hat), head)
    root.add(head)
    const limb = (g: THREE.BufferGeometry, x: number, y: number, z: number) => {
      const grp = new THREE.Group()
      grp.position.set(x, y, z)
      mesh(g, grp)
      root.add(grp)
      return grp
    }
    const e: Elf = {
      root,
      head,
      armL: limb(armGeo(tunic), 0, 0.62, 0.2),
      armR: limb(armGeo(tunic), 0, 0.62, -0.2),
      legL: limb(legGeo(skate), 0, 0.3, 0.08),
      legR: limb(legGeo(skate), 0, 0.3, -0.08),
    }
    root.scale.setScalar(1.15)
    scene.add(root)
    elves.push(e)
    return e
  }
  const carry = (e: Elf, k: number) => {
    const m = new THREE.Mesh(carryGeo(k), elfMat)
    m.castShadow = shadows
    m.position.set(0.3, 0.6, 0)
    e.root.add(m)
    return m
  }
  /** natočení, aby se elf (čelem k +X) díval směrem (dx, dz) */
  const heading = (dx: number, dz: number) => Math.atan2(-dz, dx)

  // chodci po hladkých okruzích
  const loop = (pts: [number, number][]) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => v(x, 0, z)), true, 'centripetal')
  const circle = (r: number, dir: number) => loop(Array.from({ length: 24 }, (_, i) => {
    const a = (dir * i * Math.PI * 2) / 24
    return [Math.sin(a) * r, Math.cos(a) * r] as [number, number]
  }))
  const walkers = [
    { curve: circle(6.8, 1), speed: 0.95, phase: 0, gift: 2 },
    { curve: circle(6.8, -1), speed: 0.85, phase: 0.5, gift: -1 },
    { curve: loop([[0.8, 9.6], [0.8, 30], [-0.8, 30], [-0.8, 9.6]]), speed: 1, phase: 0.3, gift: 0 },
    { curve: loop([[-0.7, -12.4], [-0.7, -8.9], [0.7, -8.9], [0.7, -12.4]]), speed: 0.8, phase: 0.1, gift: -1 },
    { curve: loop([[-9.6, CROSS_Z + 0.6], [-28, CROSS_Z + 0.6], [-28.7, CROSS_Z], [-28, CROSS_Z - 0.6], [-9.6, CROSS_Z - 0.6], [-8.9, CROSS_Z]]), speed: 0.9, phase: 0.6, gift: 3 },
    { curve: loop([[9.6, CROSS_Z - 0.6], [28, CROSS_Z - 0.6], [28.7, CROSS_Z], [28, CROSS_Z + 0.6], [9.6, CROSS_Z + 0.6], [8.9, CROSS_Z]]), speed: 0.9, phase: 0.2, gift: -1 },
  ].map((w, i) => {
    const e = makeElf(i)
    const len = w.curve.getLength()
    return { ...w, e, len, box: w.gift >= 0 ? carry(e, w.gift) : null }
  })

  // stavitelé sněhuláka: jeden ho uplácává, druhý valí kouli dokola
  const patter = makeElf(6)
  patter.root.position.set(SM.x + 0.35, 0, SM.z + 0.95)
  patter.root.rotation.y = heading(-0.35, -0.95)
  const roller = makeElf(7)
  const rollC = v(-8.2, 0, 22.2), rollR = 1.25
  const snowball = new THREE.Mesh(unitSphere.clone(), M.snow)
  track(snowball.geometry)
  snowball.castShadow = shadows
  scene.add(snowball)

  // elf na žebříku u prvního domu
  const hanger = makeElf(8)
  const ladder = ladderAt as { F: THREE.Matrix4; base: THREE.Vector3; dir: THREE.Vector3; len: number; rot: number } | null
  if (ladder) {
    const q = Math.min(0.85, Math.max(0, (ladder.base.y + ladder.dir.y * ladder.len - 1.65) / (ladder.dir.y * ladder.len)))
    const p = ladder.base.clone().addScaledVector(ladder.dir, q * ladder.len).add(v(0, 0, 0.2)).applyMatrix4(ladder.F)
    hanger.root.position.copy(p)
    hanger.root.rotation.y = ladder.rot + Math.PI / 2
  } else hanger.root.visible = false

  // bruslaři na rybníku
  const skaters = [makeElf(9, true), makeElf(10, true)]
  for (const s of skaters) s.root.rotation.order = 'YXZ'

  // vítající elf u vločky a elf, který rovná dárky na hromádku
  const greeter = makeElf(11)
  greeter.root.position.set(2.6, 0, 9.0)
  greeter.root.rotation.y = heading(0, 1)
  const stacker = makeElf(12)
  {
    const g = L0.gifts[1] ?? L0.gifts[0]
    const toC = v(-g.x, 0, -g.z).normalize()
    stacker.root.position.set(g.x + toC.x * (g.s + 0.75), 0, g.z + toC.z * (g.s + 0.75))
    stacker.root.rotation.y = heading(-toC.x, -toC.z)
  }

  // kulaté stíny pod elfy na mobilu (bez skutečných stínů)
  const blobs = opts.compact
    ? new THREE.InstancedMesh(track(new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2)), track(new THREE.MeshBasicMaterial({ color: '#000000', map: track(glowTexture('#000000')), transparent: true, opacity: night ? 0.35 : 0.22, depthWrite: false })), elves.length + 1)
    : null
  if (blobs) {
    blobs.frustumCulled = false
    scene.add(blobs)
  }

  // ------------------------------------------------------------ kamera a ovládání
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.enablePan = false
  controls.minDistance = 7
  controls.maxDistance = 28
  controls.minPolarAngle = 0.3
  controls.maxPolarAngle = Math.PI * 0.47
  controls.rotateSpeed = 0.6
  controls.zoomSpeed = 0.8
  controls.autoRotateSpeed = 0.3
  controls.enabled = false
  const target = v(0, 2.5, 0)
  controls.target.copy(target)
  let interacted = false
  controls.addEventListener('start', () => {
    interacted = true
    controls.autoRotate = false
  })

  // přílet: z výšky nad jižním vchodem dolů do výšky očí u vchodu
  type Shot = { pos: THREE.Vector3; look: THREE.Vector3 }
  const outside: Shot = { pos: v(0, 72, 70), look: v(0, 0, 6) }
  const inside: Shot = { pos: new THREE.Vector3().setFromSpherical(new THREE.Spherical(22, Math.PI * 0.445, 0)).add(target), look: target.clone() }
  camera.position.copy(outside.pos)
  camera.lookAt(outside.look)

  const resize = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)

  let flight: { from: Shot; ctrl: THREE.Vector3; to: Shot; t0: number; dur: number; done: () => void } | null = null
  const fly = (from: Shot, ctrl: THREE.Vector3, to: Shot, dur: number) =>
    new Promise<void>((done) => {
      controls.enabled = false
      flight = { from, ctrl, to, t0: performance.now(), dur: opts.reducedMotion ? 1 : dur, done }
    })

  // kamera nesmí vjet do domu ani stromu: nad překážkou se zvedne
  const local = new THREE.Vector3()
  const off = new THREE.Vector3()
  const sph = new THREE.Spherical()
  const keepClear = () => {
    let minY = 0
    for (const o of obstacles) {
      local.copy(camera.position).applyMatrix4(o.inv)
      if (Math.abs(local.x) < o.hw && Math.abs(local.z) < o.hd) minY = Math.max(minY, o.top)
    }
    if (camera.position.y >= minY) return
    off.copy(camera.position).sub(controls.target)
    const r = off.length()
    const y = camera.position.y + (minY - camera.position.y) * 0.2
    sph.setFromVector3(off)
    sph.phi = Math.acos(Math.min(1, Math.max(-1, (y - controls.target.y) / r)))
    off.setFromSpherical(sph)
    camera.position.copy(controls.target).add(off)
    camera.lookAt(controls.target)
  }

  // ------------------------------------------------------------ animace
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  const warm = new THREE.Color(PALETTE.warm)
  const redBulb = new THREE.Color('#FF4D63')
  const bez = new THREE.Vector3()
  const look = new THREE.Vector3()
  const walk = (e: Elf, t: number, f: number, carrying: boolean) => {
    const s = Math.sin(t * f)
    e.legL.rotation.z = s * 0.55
    e.legR.rotation.z = -s * 0.55
    if (carrying) e.armL.rotation.z = e.armR.rotation.z = 1.3
    else {
      e.armL.rotation.z = -s * 0.4
      e.armR.rotation.z = s * 0.4
    }
    return Math.abs(s) * 0.04
  }
  let raf = 0
  const t0 = performance.now()
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const t = opts.reducedMotion ? 0 : (now - t0) / 1000

    if (flight) {
      const k = Math.min(1, (now - flight.t0) / flight.dur)
      const e = ease(k)
      // kvadratická Bézierova křivka: střemhlav dolů, na konci skoro vodorovně
      const a = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e
      bez.copy(flight.from.pos).multiplyScalar(a).addScaledVector(flight.ctrl, b).addScaledVector(flight.to.pos, c)
      camera.position.copy(bez)
      look.copy(flight.from.look).lerp(flight.to.look, ease(Math.min(1, k * 1.25)))
      camera.lookAt(look)
      if (k >= 1) {
        const f = flight
        flight = null
        f.done()
      }
    } else if (controls.enabled) {
      controls.autoRotate = !interacted && !opts.reducedMotion
      controls.update()
      keepClear()
    }

    // chodci
    for (const w of walkers) {
      const u = (((w.phase + (t * w.speed) / w.len) % 1) + 1) % 1
      const p = w.curve.getPointAt(u)
      const tan = w.curve.getTangentAt(u)
      const bob = walk(w.e, t, 7 * w.speed, !!w.box)
      w.e.root.position.set(p.x, bob, p.z)
      w.e.root.rotation.y = heading(tan.x, tan.z)
      if (w.box) w.box.position.y = 0.6 + bob * 0.3
    }

    // sněhulák
    patter.armL.rotation.z = 1.2 + Math.sin(t * 4) * 0.3
    patter.armR.rotation.z = 1.2 + Math.sin(t * 4 + Math.PI) * 0.3
    patter.head.rotation.z = -0.1 + Math.sin(t * 1.3) * 0.05
    patter.root.position.y = Math.abs(Math.sin(t * 4)) * 0.012
    const ballR = 0.22 + 0.2 * ((t / 40) % 1)
    const ra = t * 0.3
    snowball.position.set(rollC.x + Math.cos(ra) * rollR, ballR, rollC.z - Math.sin(ra) * rollR)
    snowball.scale.setScalar(ballR)
    const ea = ra - (ballR + 0.38) / rollR
    roller.root.position.set(rollC.x + Math.cos(ea) * rollR, walk(roller, t, 5, true) * 0.5, rollC.z - Math.sin(ea) * rollR)
    roller.root.rotation.y = heading(-Math.sin(ea), -Math.cos(ea))
    roller.armL.rotation.z = roller.armR.rotation.z = 1.05

    // světýlka na štítu: elf je rozsvěcuje jedno po druhém
    const hangCycle = (t % 14) / 10
    const lit = opts.reducedMotion ? lightString.length : Math.floor(Math.min(1, hangCycle) * lightString.length)
    hanger.armR.rotation.z = 2.5 + Math.sin(t * 2.2) * 0.25
    hanger.armL.rotation.z = 2.2 + Math.sin(t * 2.2 + 1.4) * 0.2
    hanger.head.rotation.z = 0.35 + Math.sin(t * 0.9) * 0.08

    // bruslaři: kruh a osmička
    const pc = (i: number, tt: number) => {
      if (i === 0) {
        const a = tt * 0.5
        return [POND.x + Math.cos(a) * 4.1, POND.z + Math.sin(a) * 4.1] as const
      }
      const a = tt * 0.38, d = 1 + Math.sin(a) ** 2
      return [POND.x + (3.1 * Math.cos(a)) / d, POND.z + (3.1 * Math.sin(a) * Math.cos(a)) / d] as const
    }
    skaters.forEach((s, i) => {
      const [x, z] = pc(i, t)
      const [x2, z2] = pc(i, t + 0.05)
      s.root.position.set(x, 0.03, z)
      if (x2 !== x || z2 !== z) s.root.rotation.y = heading(x2 - x, z2 - z)
      s.root.rotation.z = -0.22
      const push = Math.sin(t * 2.6 + i * 1.3)
      s.legL.rotation.x = -Math.max(0, push) * 0.45
      s.legR.rotation.x = Math.max(0, -push) * 0.45
      s.armL.rotation.x = -1.05 + push * 0.12
      s.armR.rotation.x = 1.05 + push * 0.12
      s.head.rotation.z = 0.12
    })

    // vítání a skládání dárků
    greeter.armR.rotation.x = 2.55 + Math.sin(t * 6) * 0.35
    greeter.armL.rotation.z = -0.15
    greeter.head.rotation.y = Math.sin(t * 0.8) * 0.25
    stacker.armL.rotation.z = 1.1 + Math.sin(t * 3.4) * 0.35
    stacker.armR.rotation.z = 1.1 + Math.sin(t * 3.4 + Math.PI) * 0.35
    stacker.head.rotation.z = -0.25
    stacker.root.position.y = Math.abs(Math.sin(t * 3.4)) * 0.015

    if (blobs) {
      elves.forEach((e, i) => {
        const p = e.root.position
        dummy.position.set(p.x, 0.035, p.z)
        dummy.scale.setScalar(e === hanger ? 0 : 1)
        dummy.updateMatrix()
        blobs.setMatrixAt(i, dummy.matrix)
      })
      dummy.position.set(snowball.position.x, 0.035, snowball.position.z)
      dummy.scale.setScalar(ballR * 2.2)
      dummy.updateMatrix()
      blobs.setMatrixAt(elves.length, dummy.matrix)
      blobs.instanceMatrix.needsUpdate = true
    }

    // zvon, vločka, světýlka, kouř
    bell.rotation.z = Math.sin(t * 1.3) * 0.22
    flake.rotation.y = t * 0.3
    flake.position.y = FLAKE.h + Math.sin(t * 1.1) * 0.05
    ;(flakeGlow.material as THREE.SpriteMaterial).opacity = (night ? 0.5 : 0.25) + 0.12 * Math.sin(t * 2)
    for (let i = 0; i < bulbN; i++) {
      const tw = 0.55 + 0.45 * Math.sin(t * 2.2 + bulbPhase[i])
      const on = i < bulbTree || i - bulbTree < lit
      color.copy(bulbRed[i] ? redBulb : warm).multiplyScalar(on ? 0.4 + tw * 1.1 : 0.06)
      bulbs.setColorAt(i, color)
    }
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true
    chimneys.forEach((c, ci) => {
      for (let k = 0; k < puffsPer; k++) {
        const life = (t * 0.16 + k / puffsPer + ci * 0.37) % 1
        const fade = life > 0.75 ? 1 - (life - 0.75) / 0.25 : 1
        dummy.position.set(c.x + life * 1.4, c.y + life * 3.2, c.z + life * 0.35)
        dummy.scale.setScalar((0.12 + life * 0.34) * fade)
        dummy.updateMatrix()
        smoke.setMatrixAt(ci * puffsPer + k, dummy.matrix)
      }
    })
    smoke.instanceMatrix.needsUpdate = true

    // sněžení
    if (!opts.reducedMotion) {
      const P = snowGeo.attributes.position.array as Float32Array
      for (let i = 0; i < flakesN; i++) {
        P[i * 3 + 1] -= 0.018 * (0.6 + (i % 7) * 0.08)
        P[i * 3] += Math.sin(t + i) * 0.004
        if (P[i * 3 + 1] < 0) P[i * 3 + 1] = 26
      }
      snowGeo.attributes.position.needsUpdate = true
    }

    renderer.render(scene, camera)
  }
  const onVis = () => {
    cancelAnimationFrame(raf)
    if (!document.hidden) raf = requestAnimationFrame(frame)
  }
  document.addEventListener('visibilitychange', onVis)
  raf = requestAnimationFrame(frame)

  // dočasné geometrie už nejsou potřeba (vše je slité nebo zkopírované)
  for (const g of tmp) g.dispose()
  tmp.length = 0

  return {
    async enter() {
      await fly(outside, v(0, 9, 38), inside, 2800)
      controls.target.copy(target)
      controls.enabled = true
    },
    async exit() {
      const from = { pos: camera.position.clone(), look: controls.target.clone() }
      await fly(from, from.pos.clone().multiplyScalar(1.15).setY(from.pos.y + 16), outside, 1600)
    },
    dispose() {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onVis)
      ro.disconnect()
      controls.dispose()
      for (const d of disposables) d.dispose()
      bulbs.dispose()
      flakeMesh.dispose()
      pines.dispose()
      smoke.dispose()
      blobs?.dispose()
      renderer.dispose()
    },
  }
}
