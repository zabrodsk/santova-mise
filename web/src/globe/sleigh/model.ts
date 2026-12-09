// Procedurálně modelované saně: lakovaná korba se zlatým lemem a ližinami, Santa s pytlem dárků,
// spřežení sobů v postroji s cvalem, otěže, lucerny. Stylizovaný realismus: fyzikální materiály,
// ale měkčí a trochu baculaté tvary. Jednotky jsou metry, +X dopředu, +Y nahoru.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SLEIGH as C } from '../theme'

type V3 = [number, number, number]
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Sdílené materiály, aby se daly naráz uvolnit. */
function makeMaterials() {
  const std = (color: string, roughness: number, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
  const phys = (color: string, extra: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ color, ...extra })
  return {
    lacquer: phys(C.lacquer, { roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.12 }),
    lacquerDeep: phys(C.lacquerDeep, { roughness: 0.5, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
    gold: std(C.gold, 0.26, 1),
    goldBright: std(C.goldBright, 0.2, 1, { emissive: C.goldBright, emissiveIntensity: 0.08 }),
    velvet: phys(C.velvet, { roughness: 0.85, sheen: 1, sheenColor: new THREE.Color('#9cc2ff'), sheenRoughness: 0.5 }),
    wood: std(C.wood, 0.7),
    coat: phys(C.coat, { roughness: 0.75, sheen: 1, sheenColor: new THREE.Color('#ff9a9a'), sheenRoughness: 0.45 }),
    fur: std(C.fur, 0.95),
    skin: std(C.skin, 0.6),
    cheek: std(C.cheek, 0.6),
    boot: std(C.boot, 0.38, 0.1),
    mitten: phys(C.mitten, { roughness: 0.9, sheen: 1, sheenColor: new THREE.Color('#a9d6ff') }),
    sack: phys(C.sack, { roughness: 0.9, sheen: 1, sheenColor: new THREE.Color('#c6b6ff'), sheenRoughness: 0.6 }),
    rope: std(C.rope, 0.8),
    deer: std(C.reindeer, 0.85),
    deerLight: std(C.reindeerLight, 0.9),
    hoof: std(C.hoof, 0.4),
    antler: std(C.antler, 0.55),
    harness: std(C.harness, 0.45, 0.2),
    eye: std(C.eye, 0.1, 0.2),
    glint: std('#ffffff', 0.3, 0, { emissive: '#ffffff', emissiveIntensity: 0.6 }),
    lantern: std(C.lantern, 0.3, 0, { emissive: C.lantern, emissiveIntensity: 3.2 }),
    gifts: C.gifts.map((c) => std(c, 0.45, 0.05)),
    ribbons: C.ribbons.map((c) => std(c, 0.28, 0.35)),
    line: new THREE.LineBasicMaterial({ color: C.rope, transparent: true, opacity: 0.85 }),
  }
}
export type Materials = ReturnType<typeof makeMaterials>

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, pos?: V3, rot?: V3, scale?: V3): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat)
  if (pos) m.position.set(...pos)
  if (rot) m.rotation.set(...rot)
  if (scale) m.scale.set(...scale)
  return m
}

/** Kapsle mezi dvěma body. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, seg = 12): THREE.Mesh {
  const len = a.distanceTo(b)
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, seg), mat)
  m.position.copy(a).add(b).multiplyScalar(0.5)
  m.quaternion.setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize())
  return m
}

function tube(points: THREE.Vector3[], r: number, mat: THREE.Material, seg = 48, radial = 8): THREE.Mesh {
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), seg, r, radial, false), mat)
}

/** Všechny statické díly se sloučí podle materiálu, aby bylo málo draw callů. */
export function mergeStatic(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true)
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const sources: THREE.BufferGeometry[] = []
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    sources.push(m.geometry)
    let g = m.geometry.clone().applyMatrix4(m.matrixWorld)
    if (g.index) g = g.toNonIndexed()
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
    const mat = m.material as THREE.Material
    const list = byMat.get(mat) ?? []
    list.push(g)
    byMat.set(mat, list)
  })
  const out = new THREE.Group()
  for (const [mat, list] of byMat) {
    const merged = mergeGeometries(list, false)
    list.forEach((g) => g.dispose())
    if (merged) out.add(new THREE.Mesh(merged, mat))
  }
  new Set(sources).forEach((g) => g.dispose())
  return out
}

// ---------------------------------------------------------------- korba saní

/** Horní obrys boční stěny jako kubické Béziérovy křivky [p0, c1, c2, p3] v rovině X-Y. */
const TOP: [number, number][][] = [
  [[1.0, 0.3], [1.3, 0.3], [1.5, 0.5], [1.52, 0.8]],
  [[1.52, 0.8], [1.54, 1.05], [1.4, 1.18], [1.25, 1.12]],
  [[1.25, 1.12], [1.05, 1.02], [0.75, 0.76], [0.2, 0.74]],
  [[0.2, 0.74], [-0.4, 0.74], [-0.8, 0.82], [-0.98, 1.05]],
  [[-0.98, 1.05], [-1.12, 1.25], [-1.28, 1.36], [-1.4, 1.28]],
  [[-1.4, 1.28], [-1.5, 1.2], [-1.44, 0.65], [-1.3, 0.3]],
]

function sidePanel(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  s.moveTo(-1.3, 0.3)
  s.lineTo(1.0, 0.3)
  for (const [, c1, c2, p] of TOP) s.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p[0], p[1])
  return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.022, bevelSegments: 3, curveSegments: 28 })
}

function topTrim(z: number, mat: THREE.Material): THREE.Mesh {
  const path = new THREE.CurvePath<THREE.Vector3>()
  for (const [p0, c1, c2, p3] of TOP.slice(0, 5)) {
    path.add(new THREE.CubicBezierCurve3(v(p0[0], p0[1], z), v(c1[0], c1[1], z), v(c2[0], c2[1], z), v(p3[0], p3[1], z)))
  }
  return new THREE.Mesh(new THREE.TubeGeometry(path, 160, 0.024, 8, false), mat)
}

/** Zlatá spirála (filigrán) na boku. */
function scroll(cx: number, cy: number, z: number, r0: number, turns: number, flip: number, mat: THREE.Material): THREE.Mesh {
  const pts: THREE.Vector3[] = []
  const n = 48
  for (let i = 0; i <= n; i++) {
    const th = (i / n) * turns * Math.PI * 2
    const r = r0 * (0.15 + 0.85 * (1 - i / n))
    pts.push(v(cx + Math.cos(th) * r * flip, cy + Math.sin(th) * r, z))
  }
  return tube(pts, 0.012, mat, 64, 6)
}

/** Zaoblený štít (záda nebo čelo) v rovině Z-Y, vysunutý podél X. */
function archPanel(x: number, y0: number, y1: number, peak: number, halfW: number, mat: THREE.Material, trimMat: THREE.Material): THREE.Object3D[] {
  const s = new THREE.Shape()
  s.moveTo(-halfW, y0)
  s.lineTo(halfW, y0)
  s.lineTo(halfW, y1)
  s.quadraticCurveTo(0, peak, -halfW, y1)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 20 })
  g.rotateY(Math.PI / 2)
  g.translate(x - 0.03, 0, 0)
  const curve = new THREE.QuadraticBezierCurve3(v(x, y1 + 0.01, halfW), v(x, peak + 0.01, 0), v(x, y1 + 0.01, -halfW))
  return [new THREE.Mesh(g, mat), new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.024, 8, false), trimMat)]
}

function gift(size: number, boxMat: THREE.Material, ribbonMat: THREE.Material, pos: V3, rotY: number, tilt = 0): THREE.Group {
  const g = new THREE.Group()
  const h = size * 0.85
  g.add(mesh(new RoundedBoxGeometry(size, h, size, 2, size * 0.08), boxMat))
  g.add(mesh(new THREE.BoxGeometry(size * 1.02, h * 1.02, size * 0.18), ribbonMat))
  g.add(mesh(new THREE.BoxGeometry(size * 0.18, h * 1.02, size * 1.02), ribbonMat))
  const bow = new THREE.TorusGeometry(size * 0.16, size * 0.045, 6, 16)
  g.add(mesh(bow, ribbonMat, [size * 0.12, h * 0.55, 0], [0, 0, 0.6]))
  g.add(mesh(bow, ribbonMat, [-size * 0.12, h * 0.55, 0], [0, 0, -0.6]))
  g.position.set(...pos)
  g.rotation.set(tilt, rotY, tilt * 0.5)
  return g
}

function buildSleighBody(M: Materials): THREE.Group {
  const g = new THREE.Group()
  // boční stěny se zlatým lemem a filigránem
  const panel = sidePanel()
  for (const side of [1, -1]) {
    const z = side * 0.5
    g.add(mesh(panel, M.lacquer, [0, 0, z - 0.03]))
    g.add(topTrim(z + side * 0.035, M.gold))
    g.add(scroll(1.18, 0.66, z + side * 0.06, 0.16, 2.2, 1, M.gold))
    g.add(scroll(-1.08, 0.86, z + side * 0.06, 0.14, 2, -1, M.gold))
    g.add(tube([v(-1.25, 0.36, z + side * 0.06), v(0, 0.35, z + side * 0.06), v(1.0, 0.36, z + side * 0.06)], 0.014, M.gold, 16, 6))
  }
  g.add(...archPanel(-1.38, 0.3, 1.18, 1.46, 0.53, M.lacquer, M.gold))
  g.add(...archPanel(1.12, 0.3, 0.78, 0.98, 0.5, M.lacquerDeep, M.gold))
  g.add(mesh(new THREE.BoxGeometry(2.4, 0.06, 1.0), M.wood, [-0.18, 0.33, 0]))

  // sedadlo s prošitým opěradlem
  g.add(mesh(new RoundedBoxGeometry(0.8, 0.17, 0.94, 3, 0.06), M.velvet, [-0.55, 0.45, 0]))
  g.add(mesh(new RoundedBoxGeometry(0.14, 0.62, 0.94, 3, 0.06), M.velvet, [-1.24, 0.82, 0], [0, 0, -0.18]))
  const button = new THREE.SphereGeometry(0.018, 8, 6)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) g.add(mesh(button, M.gold, [-1.16 - j * 0.05, 0.7 + j * 0.22, -0.3 + i * 0.2]))
  // přední lavice na nohy
  g.add(mesh(new RoundedBoxGeometry(0.5, 0.1, 0.9, 2, 0.04), M.lacquerDeep, [0.75, 0.4, 0]))

  // ližiny se stočenou špičkou a vzpěry
  for (const side of [1, -1]) {
    const z = side * 0.56
    const pts: V3[] = [
      [-1.68, 0.26, z], [-1.55, 0.08, z], [-1.25, 0.0, z], [0.6, 0.0, z], [1.38, 0.06, z], [1.78, 0.34, z],
      [1.88, 0.66, z], [1.74, 0.86, z], [1.56, 0.82, z], [1.53, 0.66, z], [1.64, 0.61, z],
    ]
    g.add(tube(pts.map((p) => v(...p)), 0.036, M.gold, 160, 10))
    for (const x of [-1.0, -0.2, 0.6]) {
      g.add(limb(v(x, 0.02, z), v(x + 0.04, 0.32, z * 0.93), 0.022, M.gold, 6))
    }
    g.add(limb(v(1.2, 0.05, z), v(1.05, 0.34, z * 0.93), 0.02, M.gold, 6))
  }

  // lucerny na zahnutých tyčích
  for (const side of [1, -1]) {
    const z = side * 0.56
    g.add(tube([v(1.08, 0.72, z), v(1.12, 1.3, z + side * 0.04), v(1.2, 1.6, z + side * 0.08), v(1.33, 1.6, z + side * 0.08)], 0.02, M.gold, 32, 6))
    const lx = 1.34, lz = z + side * 0.08
    g.add(mesh(new THREE.ConeGeometry(0.075, 0.08, 12), M.gold, [lx, 1.52, lz]))
    g.add(mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.13, 14), M.lantern, [lx, 1.42, lz]))
    g.add(mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.03, 14), M.gold, [lx, 1.34, lz]))
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4
      g.add(mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.14, 4), M.gold, [lx + Math.cos(a) * 0.058, 1.42, lz + Math.sin(a) * 0.058]))
    }
  }
  return g
}

// ---------------------------------------------------------------- Santa

function bentCone(r: number, h: number, bend: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, 24, 12, true)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const k = (p.getY(i) + h / 2) / h
    p.setX(i, p.getX(i) - bend * k * k)
  }
  g.computeVertexNormals()
  return g
}

function buildSanta(M: Materials): THREE.Group {
  const g = new THREE.Group()
  const bx = -0.62
  // nohy a boty
  for (const s of [1, -1]) {
    g.add(limb(v(-0.6, 0.62, s * 0.14), v(-0.18, 0.64, s * 0.15), 0.11, M.coat))
    g.add(limb(v(-0.14, 0.62, s * 0.15), v(0.08, 0.42, s * 0.16), 0.085, M.coat))
    g.add(mesh(new RoundedBoxGeometry(0.24, 0.12, 0.13, 2, 0.05), M.boot, [0.14, 0.4, s * 0.16]))
    g.add(mesh(new THREE.TorusGeometry(0.09, 0.035, 8, 16), M.fur, [0.06, 0.48, s * 0.16], [Math.PI / 2, 0.5, 0]))
  }
  // kabát: soustružený trup a bříško
  const coat = new THREE.LatheGeometry(
    [[0.0, 0.0], [0.28, 0.02], [0.32, 0.14], [0.33, 0.28], [0.3, 0.42], [0.25, 0.53], [0.15, 0.6], [0.0, 0.62]].map(([x, y]) => new THREE.Vector2(x, y)),
    28,
  )
  g.add(mesh(coat, M.coat, [bx, 0.58, 0], undefined, [1, 1, 0.92]))
  g.add(mesh(new THREE.SphereGeometry(0.27, 24, 16), M.coat, [bx + 0.1, 0.8, 0], undefined, [1, 0.95, 1.05]))
  g.add(mesh(new THREE.TorusGeometry(0.3, 0.05, 10, 32), M.fur, [bx, 0.62, 0], [Math.PI / 2, 0, 0], [1, 0.95, 1]))
  g.add(limb(v(bx + 0.36, 0.64, 0), v(bx + 0.27, 1.12, 0), 0.045, M.fur))
  g.add(mesh(new THREE.TorusGeometry(0.315, 0.032, 8, 32), M.boot, [bx + 0.04, 0.82, 0], [Math.PI / 2, 0, 0], [1.03, 1.02, 1]))
  g.add(mesh(new RoundedBoxGeometry(0.03, 0.1, 0.12, 2, 0.012), M.goldBright, [bx + 0.39, 0.82, 0]))
  g.add(mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 24), M.fur, [bx, 1.18, 0], [Math.PI / 2, 0, 0]))
  // ruce drží otěže
  for (const s of [1, -1]) {
    const sh = v(bx, 1.08, s * 0.28), el = v(bx + 0.24, 0.86, s * 0.33), ha = v(-0.1, 0.9, s * 0.2)
    g.add(limb(sh, el, 0.085, M.coat))
    g.add(limb(el, ha, 0.07, M.coat))
    g.add(mesh(new THREE.TorusGeometry(0.07, 0.03, 8, 16), M.fur, [ha.x - 0.06, ha.y, ha.z], [0, Math.PI / 2, 0.2]))
    g.add(mesh(new THREE.SphereGeometry(0.075, 14, 10), M.mitten, [ha.x + 0.02, ha.y, ha.z], undefined, [1.1, 0.9, 1]))
  }
  // hlava, tváře, nos, oči, vousy
  const hx = bx + 0.03, hy = 1.36
  g.add(mesh(new THREE.SphereGeometry(0.17, 24, 18), M.skin, [hx, hy, 0]))
  for (const s of [1, -1]) {
    g.add(mesh(new THREE.SphereGeometry(0.05, 12, 10), M.cheek, [hx + 0.13, hy - 0.02, s * 0.08]))
    g.add(mesh(new THREE.SphereGeometry(0.02, 10, 8), M.eye, [hx + 0.15, hy + 0.045, s * 0.062]))
    g.add(mesh(new THREE.SphereGeometry(0.006, 6, 4), M.glint, [hx + 0.168, hy + 0.052, s * 0.058]))
    g.add(limb(v(hx + 0.14, hy + 0.09, s * 0.03), v(hx + 0.13, hy + 0.1, s * 0.1), 0.014, M.fur, 6))
    g.add(limb(v(hx + 0.17, hy - 0.04, s * 0.01), v(hx + 0.14, hy - 0.07, s * 0.11), 0.03, M.fur, 8))
  }
  g.add(mesh(new THREE.SphereGeometry(0.042, 12, 10), M.cheek, [hx + 0.18, hy - 0.005, 0]))
  g.add(mesh(new THREE.SphereGeometry(0.19, 20, 16), M.fur, [hx + 0.06, hy - 0.16, 0], undefined, [0.75, 1.05, 1]))
  g.add(mesh(new THREE.ConeGeometry(0.15, 0.24, 18), M.fur, [hx + 0.1, hy - 0.33, 0], [0, 0, Math.PI - 0.25], [0.8, 1, 1]))
  // čepice s ohnutou špičkou a bambulí
  g.add(mesh(bentCone(0.165, 0.42, 0.26), M.coat, [hx - 0.02, hy + 0.3, 0]))
  g.add(mesh(new THREE.TorusGeometry(0.165, 0.05, 10, 28), M.fur, [hx - 0.01, hy + 0.1, 0], [Math.PI / 2, 0.15, 0]))
  g.add(mesh(new THREE.SphereGeometry(0.065, 14, 10), M.fur, [hx - 0.29, hy + 0.5, 0]))

  // pytel s dárky
  const sack = new THREE.LatheGeometry(
    [[0, 0], [0.24, 0.03], [0.34, 0.18], [0.34, 0.4], [0.25, 0.56], [0.13, 0.62], [0.15, 0.68], [0.17, 0.72]].map(([x, y]) => new THREE.Vector2(x, y)),
    24,
  )
  g.add(mesh(sack, M.sack, [-0.98, 0.5, 0.3], [0, 0, 0.12], [1, 1, 0.9]))
  g.add(mesh(new THREE.TorusGeometry(0.135, 0.022, 8, 20), M.rope, [-1.06, 1.12, 0.3], [Math.PI / 2 - 0.12, 0, 0]))
  g.add(gift(0.2, M.gifts[0], M.ribbons[0], [-1.08, 1.25, 0.33], 0.4, 0.2))
  g.add(gift(0.16, M.gifts[1], M.ribbons[1], [-0.98, 1.2, 0.18], 1.1, -0.3))
  g.add(gift(0.14, M.gifts[4], M.ribbons[4], [-1.15, 1.18, 0.45], 0.2, 0.35))
  g.add(gift(0.24, M.gifts[2], M.ribbons[2], [-1.0, 0.5, -0.3], 0.3))
  g.add(gift(0.18, M.gifts[3], M.ribbons[3], [-0.98, 0.72, -0.28], 0.9, 0.1))
  g.add(gift(0.16, M.gifts[1], M.ribbons[1], [0.75, 0.53, -0.25], 0.6))
  return g
}

// ---------------------------------------------------------------- sob

interface Leg {
  hip: THREE.Group
  knee: THREE.Group
  phase: number
  front: boolean
}

interface Reindeer {
  root: THREE.Group
  legs: Leg[]
  /** body postroje v souřadnicích sobu: chomout a podbřišník */
  collar: THREE.Vector3
  girth: THREE.Vector3
  baseY: number
  phase: number
}

interface ReindeerTemplate {
  body: THREE.Group
  upperFront: THREE.BufferGeometry
  upperHind: THREE.BufferGeometry
  lower: THREE.BufferGeometry
  hoof: THREE.BufferGeometry
}

function reindeerTemplate(M: Materials): ReindeerTemplate {
  const g = new THREE.Group()
  const capX = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 16).rotateZ(Math.PI / 2)
  g.add(mesh(capX(0.25, 0.56), M.deer, [0, 0, 0], undefined, [1, 1, 0.84]))
  g.add(mesh(new THREE.SphereGeometry(0.27, 20, 14), M.deer, [0.3, 0.04, 0], undefined, [1, 1.04, 0.84]))
  g.add(mesh(new THREE.SphereGeometry(0.27, 20, 14), M.deer, [-0.32, 0.03, 0], undefined, [1, 1, 0.86]))
  g.add(mesh(capX(0.19, 0.5), M.deerLight, [0.02, -0.1, 0], undefined, [1, 1, 0.76]))
  // krk, hruď a hlava
  g.add(limb(v(0.36, 0.08, 0), v(0.58, 0.42, 0), 0.13, M.deer))
  g.add(limb(v(0.46, 0.0, 0), v(0.62, 0.32, 0), 0.09, M.deerLight))
  const hx = 0.66, hy = 0.5
  g.add(mesh(new THREE.SphereGeometry(0.15, 20, 14), M.deer, [hx, hy, 0], undefined, [1.1, 1, 0.92]))
  g.add(limb(v(hx + 0.08, hy - 0.03, 0), v(hx + 0.2, hy - 0.08, 0), 0.085, M.deerLight))
  g.add(mesh(new THREE.SphereGeometry(0.048, 12, 10), M.eye, [hx + 0.29, hy - 0.08, 0]))
  for (const s of [1, -1]) {
    // velké lesklé oči s odleskem, uši
    g.add(mesh(new THREE.SphereGeometry(0.036, 12, 10), M.eye, [hx + 0.09, hy + 0.04, s * 0.1]))
    g.add(mesh(new THREE.SphereGeometry(0.01, 6, 4), M.glint, [hx + 0.115, hy + 0.055, s * 0.122]))
    g.add(mesh(new THREE.ConeGeometry(0.05, 0.15, 10), M.deer, [hx - 0.05, hy + 0.12, s * 0.13], [s * 0.9, 0, 0.3]))
    // parohy: hlavní kmen a tři výsady
    const az = s
    g.add(tube([v(hx - 0.02, hy + 0.12, az * 0.06), v(hx - 0.05, hy + 0.3, az * 0.15), v(hx - 0.14, hy + 0.46, az * 0.21), v(hx - 0.1, hy + 0.6, az * 0.2)], 0.022, M.antler, 24, 6))
    g.add(tube([v(hx - 0.05, hy + 0.3, az * 0.15), v(hx + 0.06, hy + 0.4, az * 0.17), v(hx + 0.1, hy + 0.47, az * 0.16)], 0.016, M.antler, 12, 6))
    g.add(tube([v(hx - 0.13, hy + 0.44, az * 0.21), v(hx - 0.04, hy + 0.53, az * 0.27), v(hx - 0.01, hy + 0.58, az * 0.29)], 0.015, M.antler, 12, 6))
    g.add(tube([v(hx - 0.14, hy + 0.47, az * 0.21), v(hx - 0.24, hy + 0.58, az * 0.17), v(hx - 0.27, hy + 0.62, az * 0.15)], 0.014, M.antler, 12, 6))
  }
  g.add(mesh(new THREE.ConeGeometry(0.06, 0.13, 10), M.deerLight, [-0.6, 0.12, 0], [0, 0, 1.1]))
  // postroj: chomout se zvonky, podbřišník, sedélko
  g.add(mesh(new THREE.TorusGeometry(0.16, 0.032, 8, 24), M.harness, [0.42, 0.13, 0], [0, Math.PI / 2, 0.95]))
  for (const k of [-1, 0, 1]) g.add(mesh(new THREE.SphereGeometry(0.032, 10, 8), M.goldBright, [0.52, 0.0 + Math.abs(k) * 0.05, k * 0.1]))
  g.add(mesh(new THREE.TorusGeometry(0.265, 0.03, 8, 28), M.harness, [0.02, 0, 0], [0, Math.PI / 2, 0], [1, 1.02, 0.86]))
  g.add(mesh(new RoundedBoxGeometry(0.24, 0.05, 0.2, 2, 0.02), M.harness, [0.02, 0.25, 0]))
  g.add(mesh(new THREE.SphereGeometry(0.025, 8, 6), M.goldBright, [0.02, 0.29, 0]))
  return {
    body: mergeStatic(g),
    upperFront: new THREE.CapsuleGeometry(0.068, 0.2, 4, 10).translate(0, -0.12, 0),
    upperHind: new THREE.CapsuleGeometry(0.085, 0.2, 4, 10).translate(0, -0.12, 0),
    lower: new THREE.CapsuleGeometry(0.045, 0.22, 4, 8).translate(0, -0.13, 0),
    hoof: new THREE.CylinderGeometry(0.048, 0.056, 0.06, 10).translate(0, -0.29, 0),
  }
}

/** Rotační cval: zadní levá, zadní pravá, přední pravá, přední levá. */
const LEGS: { x: number; y: number; z: number; front: boolean; phase: number }[] = [
  { x: -0.32, y: -0.1, z: 0.13, front: false, phase: 0 },
  { x: -0.32, y: -0.1, z: -0.13, front: false, phase: 0.1 },
  { x: 0.3, y: -0.12, z: -0.13, front: true, phase: 0.45 },
  { x: 0.3, y: -0.12, z: 0.13, front: true, phase: 0.55 },
]

function makeReindeer(T: ReindeerTemplate, M: Materials, phase: number): Reindeer {
  const root = new THREE.Group()
  root.add(T.body.clone())
  const legs: Leg[] = LEGS.map((l) => {
    const hip = new THREE.Group()
    hip.position.set(l.x, l.y, l.z)
    hip.add(new THREE.Mesh(l.front ? T.upperFront : T.upperHind, M.deer))
    const knee = new THREE.Group()
    knee.position.set(0, -0.26, 0)
    knee.add(new THREE.Mesh(T.lower, M.deerLight))
    knee.add(new THREE.Mesh(T.hoof, M.hoof))
    hip.add(knee)
    root.add(hip)
    return { hip, knee, phase: l.phase, front: l.front }
  })
  return { root, legs, collar: v(0.5, 0.08, 0), girth: v(0.02, -0.12, 0), baseY: 0, phase }
}

// ---------------------------------------------------------------- celé spřežení

export interface SleighModel {
  root: THREE.Group
  /** délka modelu od zádi saní po nos prvního soba (m) */
  length: number
  /** pozice luceren v souřadnicích modelu (pro záři) */
  lanterns: THREE.Vector3[]
  /** Santa zvlášť, aby se dal schovat, když na jeho místě sedí kamera („Na palubě“) */
  santa: THREE.Object3D
  /** krok animace; t v sekundách, gallop = jestli soby animovat */
  update(t: number, gallop: boolean): void
  dispose(): void
}

/** pairs = počet párů sobů; 0 = jen saně (zaparkované v dílně). */
export function buildSleigh(pairs = 4): SleighModel {
  const M = makeMaterials()
  const root = new THREE.Group()
  const sleigh = new THREE.Group()
  sleigh.add(buildSleighBody(M))
  root.add(mergeStatic(sleigh))
  const santa = mergeStatic(buildSanta(M))
  root.add(santa)

  const T = reindeerTemplate(M)
  const deer: Reindeer[] = []
  const PAIR_DX = 1.55
  for (let i = 0; i < pairs; i++) {
    for (const s of [1, -1]) {
      const r = makeReindeer(T, M, (i * 0.17 + (s > 0 ? 0 : 0.08)) % 1)
      r.baseY = 0.78 + i * 0.13
      r.root.position.set(2.55 + i * PAIR_DX, r.baseY, s * 0.42)
      root.add(r.root)
      deer.push(r)
    }
  }

  // otěže a tažné šňůry: úsečky, které se každý snímek přepočítají podle pohybu sobů
  const hands = [v(-0.08, 0.9, 0.2), v(-0.08, 0.9, -0.2)]
  const segCount = (pairs > 0 ? 2 * 3 : 0) + pairs * 2 * 2 + pairs
  const linePos = new Float32Array(segCount * 2 * 3)
  const lineGeo = new THREE.BufferGeometry()
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3).setUsage(THREE.DynamicDrawUsage))
  const lines = new THREE.LineSegments(lineGeo, M.line)
  lines.frustumCulled = false
  root.add(lines)

  const tmp = v(0, 0, 0)
  const anchor = (r: Reindeer, local: THREE.Vector3) => tmp.copy(local).applyMatrix4(r.root.matrix).clone()

  const length = 2.55 + (pairs - 1) * PAIR_DX + 0.95 + 1.7

  function update(t: number, gallop: boolean) {
    const freq = 1.7
    for (const r of deer) {
      const p = gallop ? (t * freq + r.phase) % 1 : 0.3 + r.phase * 0.2
      const w = p * Math.PI * 2
      r.root.position.y = r.baseY + (gallop ? Math.sin(w * 2) * 0.045 : 0)
      r.root.rotation.z = gallop ? Math.sin(w + 1) * 0.06 + 0.04 : 0.04
      for (const l of r.legs) {
        const a = (p + l.phase) * Math.PI * 2
        if (l.front) {
          l.hip.rotation.z = 0.35 + Math.sin(a) * 0.75
          l.knee.rotation.z = -0.9 * Math.max(0, Math.sin(a + 1.4)) - 0.1
        } else {
          l.hip.rotation.z = -0.35 + Math.sin(a) * 0.65
          l.knee.rotation.z = 0.8 * Math.max(0, Math.sin(a - 1.2)) + 0.1
        }
      }
      r.root.updateMatrix()
    }
    // naplnit úsečky
    let k = 0
    const seg = (a: THREE.Vector3, b: THREE.Vector3) => {
      linePos[k++] = a.x; linePos[k++] = a.y; linePos[k++] = a.z
      linePos[k++] = b.x; linePos[k++] = b.y; linePos[k++] = b.z
    }
    const lead = [deer[0], deer[1]]
    for (let s = 0; s < (pairs > 0 ? 2 : 0); s++) {
      const a = hands[s]
      const b = anchor(lead[s], v(0.62, 0.42, -Math.sign(lead[s].root.position.z) * 0.08))
      const m1 = a.clone().lerp(b, 0.33).add(v(0, -0.16, 0))
      const m2 = a.clone().lerp(b, 0.66).add(v(0, -0.12, 0))
      seg(a, m1); seg(m1, m2); seg(m2, b)
    }
    let prev = v(1.62, 0.55, 0)
    for (let i = 0; i < pairs; i++) {
      const [l, r] = [deer[i * 2], deer[i * 2 + 1]]
      const gx = l.root.position.x + 0.15
      const gy = (l.root.position.y + r.root.position.y) / 2 - 0.02
      const gp = v(gx, gy, 0)
      seg(prev, gp)
      for (const d of [l, r]) {
        seg(anchor(d, d.collar), gp)
        seg(anchor(d, d.girth), v(gx - 0.55, gy - 0.05, 0))
      }
      prev = gp
    }
    lineGeo.attributes.position.needsUpdate = true
  }
  update(0, false)

  const lanterns = [v(1.34, 1.42, 0.64), v(1.34, 1.42, -0.64)]

  function dispose() {
    const geos = new Set<THREE.BufferGeometry>()
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.geometry) geos.add(m.geometry)
    })
    geos.forEach((g) => g.dispose())
    for (const m of Object.values(M)) {
      if (Array.isArray(m)) m.forEach((x) => x.dispose())
      else m.dispose()
    }
  }

  return { root, length, lanterns, santa, update, dispose }
}

/** Dárek, který padá ze saní: bílá krabice s červenou mašlí (vlastní je větší a jemně svítí). */
export function buildGift(mine: boolean): { root: THREE.Group; dispose(): void } {
  const box = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, emissive: '#ffffff', emissiveIntensity: mine ? 0.35 : 0.15 })
  const ribbon = new THREE.MeshStandardMaterial({ color: '#BD1834', roughness: 0.35, metalness: 0.2, emissive: '#BD1834', emissiveIntensity: mine ? 0.4 : 0.15 })
  const root = gift(1, box, ribbon, [0, 0, 0], 0)
  return {
    root,
    dispose() {
      root.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
      box.dispose()
      ribbon.dispose()
    },
  }
}
