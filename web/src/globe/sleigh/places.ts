// 3D ikony důležitých míst na glóbu: Santova dílna, Elfí vesnička a tvoje zastávka.
// Malé procedurální dioráma (zhruba 1 × 1 jednotka), vrstva je škáluje na stálou velikost v pixelech
// a natáčí čelem ke kameře, takže se čtou jako ikony, ale jsou plastické a živé.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { PALETTE } from '../theme'
import { BIG_TREE, CROSS_Z, FLAKE, HALL, POND, SQUARE_R, STREET_HW, VILLAGE_LAYOUT, VILLAGE_R } from '../village/layout'
import { mergeStatic } from './model'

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
    pond: std('#CFE3EE', 0.08, { metalness: 0.2 }),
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


  /** Sněhem zapadlá jedle (výška h), kmen schovaný ve sněhu. */
  const pineGeo = {
    low: track(new THREE.ConeGeometry(0.32, 0.62, 10)),
    mid: track(new THREE.ConeGeometry(0.26, 0.5, 10)),
    cap: track(new THREE.ConeGeometry(0.2, 0.3, 10)),
  }
  const pine = (h: number) => {
    const g = new THREE.Group()
    g.add(mesh(pineGeo.low, M.pine, 0, 0.42, 0))
    g.add(mesh(pineGeo.mid, M.pine, 0, 0.68, 0))
    g.add(mesh(pineGeo.cap, M.snow, 0, 0.86, 0))
    g.scale.setScalar(h)
    return g
  }
  /** Lucerna na sloupku (výška ~1). */
  const lanternGeo = { post: track(new THREE.CylinderGeometry(0.04, 0.05, 1, 6)), lamp: rbox(0.16, 0.2, 0.16) }
  const lantern = () => {
    const g = new THREE.Group()
    g.add(mesh(lanternGeo.post, M.charcoal, 0, 0.5, 0))
    g.add(mesh(lanternGeo.lamp, M.window, 0, 1.05, 0))
    return g
  }
  /** Komín (výška h) se sněhovou čepicí. */
  const chimneyAt = (x: number, y: number, z: number, w: number, h: number) => {
    const g = new THREE.Group()
    g.add(mesh(rbox(w, h, w), M.charcoal, 0, h / 2, 0))
    g.add(mesh(rbox(w * 1.25, w * 0.3, w * 1.25), M.snow, 0, h, 0))
    g.position.set(x, y, z)
    return g
  }
  /** Kouř z komínů: obláčky stoupají a rozplývají se. */
  const puffTex = track(puffTexture())
  const smoke = (parent: THREE.Object3D, from: THREE.Vector3, n: number, size: number) => {
    const sprites: THREE.Sprite[] = []
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, color: '#E9EBEE' })))
      parent.add(sp)
      sprites.push(sp)
    }
    return (t: number, phase = 0) =>
      sprites.forEach((sp, i) => {
        const k = (t * 0.35 + phase + i / n) % 1
        sp.position.set(from.x + Math.sin(t + i) * size * 0.2 + k * size * 0.5, from.y + k * size * 3, from.z)
        sp.scale.setScalar(size * (0.5 + k * 1.2))
        sp.material.opacity = 0.75 * Math.sin(Math.PI * k)
      })
  }

  // ---------------------------------------------------------------- chodící elfové
  // Elf vysoký 1 jednotku (místa ho zmenší); tunika, hlava, špičatá čepice s bambulí, nohy na kmitání.
  const elfMat = { skin: std('#F2C9A8', 0.6), green: std('#2E6B4F', 0.75), boot: std('#2A1D16', 0.6) }
  const tunics = [M.red, elfMat.green, M.cream, M.red, elfMat.green]
  const elfGeo = {
    body: rbox(0.38, 0.44, 0.3),
    head: track(new THREE.SphereGeometry(0.17, 12, 10)),
    hat: track(new THREE.ConeGeometry(0.16, 0.38, 10)),
    pom: track(new THREE.SphereGeometry(0.06, 8, 6)),
    leg: rbox(0.11, 0.26, 0.11),
    gift: rbox(0.26, 0.22, 0.22),
  }
  interface Elf {
    g: THREE.Group
    legs: THREE.Mesh[]
  }
  const elf = (i: number, carry: boolean): Elf => {
    const g = new THREE.Group()
    const legs = [-0.09, 0.09].map((x) => {
      const l = mesh(elfGeo.leg, elfMat.boot, x, 0.13, 0)
      g.add(l)
      return l
    })
    g.add(mesh(elfGeo.body, tunics[i % tunics.length], 0, 0.46, 0))
    g.add(mesh(elfGeo.head, elfMat.skin, 0, 0.82, 0))
    const hat = mesh(elfGeo.hat, i % 3 === 2 ? elfMat.green : M.red, 0, 1.06, -0.03)
    hat.rotation.x = -0.25
    g.add(hat)
    g.add(mesh(elfGeo.pom, M.snow, 0, 1.24, -0.09))
    if (carry) g.add(mesh(elfGeo.gift, M.gift, 0, 0.62, 0.24))
    return { g, legs }
  }
  /** Krok elfa: poskakování a kmitání nohou podle uražené dráhy. */
  const stride = (e: Elf, phase: number) => {
    e.g.children[2].position.y = 0.46 + Math.abs(Math.sin(phase)) * 0.05
    e.legs[0].rotation.x = Math.sin(phase) * 0.6
    e.legs[1].rotation.x = -Math.sin(phase) * 0.6
  }
  /** Elfové, kteří chodí po kružnici (střed, poloměr, rychlost rad/s; záporná = opačně). */
  const circleWalkers = (parent: THREE.Object3D, n: number, cx: number, cz: number, r: number, w: number, size: number, y: number, seed: number) => {
    const list = Array.from({ length: n }, (_, i) => {
      const e = elf(seed + i, (seed + i) % 4 === 1)
      e.g.scale.setScalar(size)
      parent.add(e.g)
      return e
    })
    return (t: number) =>
      list.forEach((e, i) => {
        const a = t * w + (i / n) * Math.PI * 2 + seed
        e.g.position.set(cx + Math.sin(a) * r, y, cz + Math.cos(a) * r)
        e.g.rotation.y = a + (w > 0 ? Math.PI / 2 : -Math.PI / 2)
        stride(e, t * 9 + i)
      })
  }
  /** Elfové, kteří chodí tam a zpět mezi dvěma body (nosí dárky). */
  const shuttleWalkers = (parent: THREE.Object3D, n: number, a: [number, number], b: [number, number], period: number, size: number, y: number, seed: number) => {
    const list = Array.from({ length: n }, (_, i) => {
      const e = elf(seed + i, true)
      e.g.scale.setScalar(size)
      parent.add(e.g)
      return e
    })
    const dir = Math.atan2(b[0] - a[0], b[1] - a[1])
    return (t: number) =>
      list.forEach((e, i) => {
        const u = ((t / period + i / n) % 1) * 2
        const k = u < 1 ? u : 2 - u
        const s = k * k * (3 - 2 * k)
        e.g.position.set(a[0] + (b[0] - a[0]) * s, y, a[1] + (b[1] - a[1]) * s)
        e.g.rotation.y = u < 1 ? dir : dir + Math.PI
        stride(e, t * 9 + i * 2)
      })
  }

  // ---------------------------------------------------------------- Santova dílna
  // Areál: velká hala s hodinovou věží, vlevo továrna na hračky se dvěma komíny, vpravo sklad dárků,
  // vzadu stáj se soby v ohradě, vpředu rozjezdová dráha lemovaná lampami jako cukrové hole.
  const workshop = new THREE.Group()
  const shopStatic = new THREE.Group()
  // dráha ke vratům haly
  shopStatic.add(mesh(rbox(0.2, 0.012, 0.5), M.cream, 0, 0.056, 0.42))
  const hall = house(0.6, 0.4, 0.26, M.wood, M.red)
  hall.position.set(0, 0.05, -0.1)
  shopStatic.add(hall)
  // hodinová věž nad vraty
  const tower = new THREE.Group()
  tower.add(mesh(rbox(0.13, 0.5, 0.13), M.cream, 0, 0.25, 0))
  const spire = track(new THREE.ConeGeometry(0.11, 0.2, 4))
  const sp = mesh(spire, M.red, 0, 0.6, 0)
  sp.rotation.y = Math.PI / 4
  tower.add(sp)
  tower.add(mesh(track(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20)).rotateX(Math.PI / 2), M.window, 0, 0.42, 0.067))
  tower.position.set(0, 0.05, -0.1)
  shopStatic.add(tower)
  shopStatic.add(chimneyAt(0.2, 0.05 + 0.3, -0.2, 0.07, 0.22))
  // továrna na hračky
  const factory = house(0.34, 0.28, 0.2, M.cream, M.red)
  factory.position.set(-0.44, 0.05, -0.02)
  factory.rotation.y = 0.35
  shopStatic.add(factory)
  for (const dx of [-0.07, 0.07]) {
    const c = chimneyAt(dx, 0.2, -0.06, 0.05, 0.2)
    factory.add(c)
  }
  // sklad dárků s velkými vraty
  const store = house(0.38, 0.26, 0.17, M.red, M.charcoal)
  store.position.set(0.45, 0.05, -0.04)
  store.rotation.y = -0.35
  shopStatic.add(store)
  // stáj a ohrada
  const barn = house(0.26, 0.2, 0.14, M.wood, M.cream)
  barn.position.set(-0.2, 0.05, -0.5)
  barn.rotation.y = 0.2
  shopStatic.add(barn)
  const fence = new THREE.Group()
  const rail = rbox(0.34, 0.012, 0.012)
  const postG = rbox(0.016, 0.06, 0.016)
  for (const z of [-0.12, 0.12]) for (const y of [0.025, 0.05]) fence.add(mesh(rail, M.wood, 0, y, z))
  for (const x of [-0.17, 0.17]) for (const y of [0.025, 0.05]) {
    const r = mesh(rail, M.wood, x, y, 0)
    r.rotation.y = Math.PI / 2
    r.scale.x = 0.7
    fence.add(r)
  }
  for (const x of [-0.17, 0, 0.17]) for (const z of [-0.12, 0.12]) fence.add(mesh(postG, M.woodDark, x, 0.03, z))
  fence.position.set(0.16, 0.05, -0.48)
  shopStatic.add(fence)
  // vánoční strom u dráhy, lampy jako cukrové hole, hromady dárků u skladu, jedle kolem
  const xmas = pine(0.3)
  xmas.position.set(-0.2, 0.05, 0.3)
  shopStatic.add(xmas)
  const caneSeg = rbox(0.022, 0.03, 0.022)
  for (const z of [0.26, 0.44, 0.62]) {
    for (const x of [-0.14, 0.14]) {
      const g = new THREE.Group()
      for (let i = 0; i < 5; i++) g.add(mesh(caneSeg, i % 2 ? M.red : M.snow, 0, 0.015 + i * 0.03, 0))
      const lamp = mesh(lanternGeo.lamp, M.window, 0, 0.17, 0)
      lamp.scale.setScalar(0.18)
      g.add(lamp)
      g.position.set(x, 0.05, z)
      shopStatic.add(g)
    }
  }
  for (const [x, z, s] of [[0.36, 0.2, 0.07], [0.44, 0.16, 0.055], [0.4, 0.27, 0.05], [0.5, 0.24, 0.045]] as const) {
    const gb = giftBox(s, false)
    gb.position.set(x, 0.05, z)
    gb.rotation.y = x * 7
    shopStatic.add(gb)
  }
  for (const [x, z, h] of [[-0.6, -0.3, 0.36], [0.6, -0.32, 0.4], [-0.62, 0.22, 0.26], [0.52, -0.55, 0.3], [-0.5, -0.55, 0.32], [0.62, 0.3, 0.24], [0.02, -0.64, 0.28]] as const) {
    const p = pine(h)
    p.position.set(x, 0.05, z)
    shopStatic.add(p)
  }
  workshop.add(mergeStatic(shopStatic))
  // sobi v ohradě (živí: pomalu se pasou)
  const deer: THREE.Group[] = []
  const deerBody = rbox(0.07, 0.04, 0.035)
  const deerLeg = rbox(0.008, 0.035, 0.008)
  const deerHead = rbox(0.026, 0.024, 0.022)
  const antler = rbox(0.004, 0.03, 0.004)
  for (const [x, z, r] of [[0.1, -0.5, 0.4], [0.24, -0.44, -2.2]] as const) {
    const d = new THREE.Group()
    d.add(mesh(deerBody, M.wood, 0, 0.055, 0))
    for (const [lx, lz] of [[-0.025, -0.012], [-0.025, 0.012], [0.025, -0.012], [0.025, 0.012]]) d.add(mesh(deerLeg, M.woodDark, lx, 0.018, lz))
    const head = new THREE.Group()
    head.add(mesh(deerHead, M.wood, 0, 0, 0))
    for (const s of [1, -1]) {
      const a = mesh(antler, M.cream, -0.004, 0.022, s * 0.007)
      a.rotation.x = s * 0.5
      head.add(a)
    }
    head.position.set(0.045, 0.085, 0)
    d.add(head)
    d.position.set(x, 0.05, z)
    d.rotation.y = r
    workshop.add(d)
    deer.push(d)
  }
  const hallSmoke = smoke(workshop, new THREE.Vector3(0.2, 0.62, -0.2), 4, 0.1)
  const factorySmoke = smoke(workshop, new THREE.Vector3(-0.42, 0.5, -0.1), 3, 0.07)
  // elfové nosí dárky z továrny do skladu a chodí po dráze
  const shopElves = [
    shuttleWalkers(workshop, 3, [-0.3, 0.14], [0.3, 0.16], 9, 0.05, 0.05, 0),
    shuttleWalkers(workshop, 2, [0.06, 0.18], [0.06, 0.62], 7, 0.05, 0.05, 3),
    circleWalkers(workshop, 2, -0.2, 0.3, 0.1, -0.5, 0.045, 0.05, 5),
  ]
  const workshopPlace: Place = {
    root: workshop,
    update(t) {
      hallSmoke(t)
      factorySmoke(t, 0.4)
      for (const walk of shopElves) walk(t)
      deer.forEach((d, i) => {
        const head = d.children[d.children.length - 1]
        head.position.y = 0.085 - (0.5 + 0.5 * Math.sin(t * 0.9 + i * 2)) * 0.035
      })
    },
  }

  // ---------------------------------------------------------------- Elfí vesnička
  // Půdorys sdílí s procházkou vesničkou (village/layout.ts): čtvercová náves se stromem a vločkou, domy volně
  // podél dvou ulic, Elfí síň se zvonicí, zamrzlý rybník, lucerny a jedle v hájcích. Bez podstavce: stojí přímo na mapě.
  const village = new THREE.Group()
  const vStatic = new THREE.Group()
  /** metry půdorysu → jednotky ikony; výšky o čtvrtinu vyšší, ať se domy čtou i z nadhledu */
  const S = 0.7 / VILLAGE_R
  const town = new THREE.Group()
  town.scale.set(S, S * 1.25, S)
  town.position.y = 0.05
  vStatic.add(town)
  // náves (čtverec) a ulice: hlavní od vchodu k Elfí síni, příčná od západu k východu
  town.add(mesh(rbox(SQUARE_R * 2, 0.25, SQUARE_R * 2), M.cream, 0, 0.12, 0))
  town.add(mesh(rbox(STREET_HW * 2, 0.2, VILLAGE_R - SQUARE_R), M.cream, 0, 0.1, (VILLAGE_R + SQUARE_R) / 2))
  town.add(mesh(rbox(STREET_HW * 2, 0.2, -SQUARE_R - (HALL.z + HALL.d / 2)), M.cream, 0, 0.1, (HALL.z + HALL.d / 2 - SQUARE_R) / 2))
  for (const sx of [1, -1]) town.add(mesh(rbox(VILLAGE_R - SQUARE_R, 0.2, STREET_HW * 2), M.cream, (sx * (VILLAGE_R + SQUARE_R)) / 2, 0.1, CROSS_Z))
  const pond = mesh(track(new THREE.CylinderGeometry(POND.r, POND.r, 0.2, 40)), M.pond, POND.x, 0.12, POND.z)
  town.add(pond)
  const wallsMat = { cream: M.cream, wood: M.wood, red: M.red, charcoal: M.charcoal } as const
  for (const h of VILLAGE_LAYOUT.houses) {
    const walls = wallsMat[h.walls]
    const hs = house(h.w, h.d, h.h, walls, h.walls === 'red' ? M.charcoal : M.red)
    hs.position.set(h.x, 0, h.z)
    hs.rotation.y = h.rot
    if (h.chimney) hs.add(chimneyAt(h.w * 0.25, h.h, -h.d * 0.15, 0.6, h.d * 0.55))
    town.add(hs)
  }
  // Elfí síň se zvonicí
  const vhall = house(HALL.w, HALL.d, HALL.h, M.wood, M.red)
  vhall.position.set(HALL.x, 0, HALL.z)
  town.add(vhall)
  const belfry = new THREE.Group()
  belfry.add(mesh(rbox(2.4, HALL.tower, 2.4), M.cream, 0, HALL.tower / 2, 0))
  const bSpire = mesh(track(new THREE.ConeGeometry(2.1, 3.6, 4)), M.red, 0, HALL.tower + 1.8, 0)
  bSpire.rotation.y = Math.PI / 4
  belfry.add(bSpire)
  belfry.add(mesh(rbox(1.2, 1.4, 2.5), M.window, 0, HALL.tower - 1.4, 0))
  belfry.position.set(HALL.x, 0, HALL.z + HALL.d / 2 - 1.2)
  town.add(belfry)
  for (const tr of VILLAGE_LAYOUT.trees) {
    const p = pine(tr.h)
    p.position.set(tr.x, 0, tr.z)
    town.add(p)
  }
  for (const l of VILLAGE_LAYOUT.lanterns) {
    const ln = lantern()
    ln.scale.setScalar(2.2)
    ln.position.set(l.x, 0, l.z)
    town.add(ln)
  }
  for (const gp of VILLAGE_LAYOUT.gifts) {
    const gb = giftBox(gp.s * 1.6, false)
    gb.position.set(gp.x, 0, gp.z)
    gb.rotation.y = gp.x
    town.add(gb)
  }
  // velký strom uprostřed návsi
  const big = pine(BIG_TREE.h)
  big.position.set(BIG_TREE.x, 0, BIG_TREE.z)
  town.add(big)
  // vločka prvního dárce na stříbrném podstavci
  town.add(mesh(track(new THREE.CylinderGeometry(0.7, 0.95, 1.6, 16)), M.silver, FLAKE.x, 0.8, FLAKE.z))
  village.add(mergeStatic(vStatic))
  // hvězda na stromě (živá: třpytí se)
  const star = mesh(track(new THREE.OctahedronGeometry(0.03, 0)), M.window, BIG_TREE.x * S, 0.05 + BIG_TREE.h * S * 1.25 * 1.04, BIG_TREE.z * S)
  village.add(star)
  const flake = new THREE.Group()
  const arm = rbox(0.012, 0.15, 0.012)
  const twig = rbox(0.008, 0.045, 0.008)
  for (let k = 0; k < 6; k++) {
    const a = new THREE.Group()
    a.rotation.z = (k * Math.PI) / 3
    a.add(mesh(arm, M.ice, 0, 0.075, 0))
    for (const s of [1, -1]) {
      const tw = mesh(twig, M.ice, s * 0.014, 0.105, 0)
      tw.rotation.z = -s * 0.8
      a.add(tw)
    }
    flake.add(a)
  }
  const flakeY = 0.05 + FLAKE.h * S * 1.25 + 0.12
  flake.position.set(FLAKE.x * S, flakeY, FLAKE.z * S)
  village.add(flake)
  const villageGift = giftBox(0.09)
  villageGift.position.set(BIG_TREE.x * S + 0.06, 0.05, BIG_TREE.z * S + 0.07)
  villageGift.visible = false
  village.add(villageGift)
  // elfové ve vesničce (živí, v metrech půdorysu jako domy): kolem stromu na návsi, po ulicích a kolem rybníka
  const walkers = new THREE.Group()
  walkers.scale.set(S, S, S)
  walkers.position.y = 0.05
  village.add(walkers)
  const ELF_M = 2.4
  const villageElves = [
    circleWalkers(walkers, 6, 0, 0, SQUARE_R - 1.4, 0.12, ELF_M, 0.25, 0),
    circleWalkers(walkers, 2, POND.x, POND.z, POND.r - 1.6, 0.35, ELF_M, 0.2, 13),
    shuttleWalkers(walkers, 3, [0.9, SQUARE_R + 1], [0.9, VILLAGE_R - 2], 16, ELF_M, 0.2, 2),
    shuttleWalkers(walkers, 2, [SQUARE_R + 1, CROSS_Z + 0.6], [VILLAGE_R - 3, CROSS_Z + 0.6], 14, ELF_M, 0.2, 5),
    shuttleWalkers(walkers, 2, [-SQUARE_R - 1, CROSS_Z - 0.6], [-VILLAGE_R + 3, CROSS_Z - 0.6], 15, ELF_M, 0.2, 9),
  ]
  const chimneys = VILLAGE_LAYOUT.houses.filter((h) => h.chimney).slice(0, 4)
  const vSmoke = chimneys.map((h) => smoke(village, new THREE.Vector3(h.x * S, 0.05 + (h.h + h.d * 0.6) * S * 1.25 + 0.04, h.z * S), 2, 0.05))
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
      flake.position.y = flakeY + Math.sin(t * 1.6) * 0.012
      star.rotation.y = t * 1.5
      star.scale.setScalar(1 + 0.15 * Math.sin(t * 3))
      vSmoke.forEach((f, i) => f(t, i * 0.27))
      for (const walk of villageElves) walk(t)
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
