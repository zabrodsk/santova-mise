// Půdorys Elfí vesničky, společný pro 3D ikonu na glóbu (sleigh/places.ts) a pro procházku vesničkou
// (village/scene.ts), aby obojí bylo totéž místo. Jednotky: metry, střed návsi v počátku, +Z je jih
// (vchod do vesničky), domy stojí čelem k návsi.

export type Walls = 'cream' | 'wood' | 'red' | 'charcoal'

export interface House {
  x: number
  z: number
  /** šířka (podél průčelí), hloubka, výška stěn (m) */
  w: number
  d: number
  h: number
  /** natočení kolem svislé osy (rad); 0 = průčelí k +Z */
  rot: number
  walls: Walls
  chimney: boolean
}

export interface Tree {
  x: number
  z: number
  h: number
}

/** Poloměr vesničky (m): okraj sněhové pláně s červenou stuhou. */
export const VILLAGE_R = 34
/** Náves: poloměr dlážděného kruhu se stromem uprostřed. */
export const SQUARE_R = 8
/** Velký vánoční strom uprostřed návsi. */
export const BIG_TREE = { x: 0, z: 0, h: 11 }
/** Vločka prvního dárce na stříbrném podstavci, před stromem směrem ke vchodu. */
export const FLAKE = { x: 0, z: 5.2, h: 3.4 }
/** Elfí síň: velká budova se zvonicí na severní straně návsi, průčelím k jihu. */
export const HALL = { x: 0, z: -17, w: 12, d: 8, h: 5.2, tower: 11 }
/** Zamrzlý rybník na východě. */
export const POND = { x: 20.5, z: 6.5, r: 5.2 }

const WALLS: Walls[] = ['cream', 'wood', 'red', 'cream', 'charcoal', 'wood']

/** Stálý pseudonáhodný generátor, aby ikona i scéna vypadaly pokaždé stejně. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

/** Dům na kružnici o poloměru r a úhlu a (0 = jih), čelem do středu. */
function ringHouse(r: number, a: number, w: number, d: number, h: number, walls: Walls, chimney: boolean): House {
  const x = Math.sin(a) * r
  const z = Math.cos(a) * r
  return { x, z, w, d, h, rot: a + Math.PI, walls, chimney }
}

function build() {
  const rand = rng(24)
  const houses: House[] = []
  // vnitřní kruh kolem návsi; sever nechává místo Elfí síni, jih je vchod
  const inner = 9
  for (let i = 0; i < inner; i++) {
    const a = ((i + 0.5) / inner) * Math.PI * 2
    if (Math.abs(Math.cos(a) + 1) < 0.25) continue
    const w = 4.2 + rand() * 1.6
    houses.push(ringHouse(13.5, a, w, 3.6 + rand() * 0.8, 2.6 + rand() * 0.9, WALLS[i % WALLS.length], rand() > 0.35))
  }
  // vnější kruh, natočený o půl kroku, s mezerou na jihu pro cestu a na východě pro rybník
  const outer = 15
  for (let i = 0; i < outer; i++) {
    const a = ((i + 0.25) / outer) * Math.PI * 2
    const sx = Math.sin(a), cz = Math.cos(a)
    if (cz > 0.93) continue
    if (Math.hypot(sx * 24 - POND.x, cz * 24 - POND.z) < POND.r + 4) continue
    if (Math.abs(sx) < 0.42 && cz < -0.6) continue
    const w = 3.6 + rand() * 1.8
    houses.push(ringHouse(24 + rand() * 1.5, a, w, 3.2 + rand() * 0.8, 2.3 + rand() * 0.9, WALLS[(i + 3) % WALLS.length], rand() > 0.45))
  }

  // jedle po obvodu, hustší na severu
  const trees: Tree[] = []
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + rand() * 0.12
    if (Math.cos(a) > 0.95) continue
    const r = 29.5 + rand() * 3
    trees.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, h: 4.5 + rand() * 3.5 })
  }
  for (const [x, z, h] of [[-9, -23, 6], [9, -23.5, 6.4], [-17.5, 2.5, 4.6], [6.5, 18.5, 4.2], [-6.5, 18.8, 4.6]] as const) trees.push({ x, z, h })

  // lucerny kolem návsi a podél cesty ke vchodu
  const lanterns: { x: number; z: number }[] = []
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2
    lanterns.push({ x: Math.sin(a) * (SQUARE_R + 1.2), z: Math.cos(a) * (SQUARE_R + 1.2) })
  }
  for (const z of [17, 24, 31]) for (const x of [-2.4, 2.4]) lanterns.push({ x, z })

  // hromádky dárků u domů
  const gifts: { x: number; z: number; s: number }[] = []
  for (const hs of houses.filter((_, i) => i % 3 === 0)) {
    const ox = Math.sin(hs.rot) * (hs.d / 2 + 1.1), oz = Math.cos(hs.rot) * (hs.d / 2 + 1.1)
    const px = Math.cos(hs.rot) * (hs.w / 2 - 0.4), pz = -Math.sin(hs.rot) * (hs.w / 2 - 0.4)
    gifts.push({ x: hs.x + ox + px, z: hs.z + oz + pz, s: 0.5 + rand() * 0.3 })
  }
  return { houses, trees, lanterns, gifts }
}

export const VILLAGE_LAYOUT = build()
