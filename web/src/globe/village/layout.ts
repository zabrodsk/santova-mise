// Půdorys Elfí vesničky, společný pro 3D ikonu na glóbu (sleigh/places.ts) a pro procházku vesničkou
// (village/scene.ts), aby obojí bylo totéž místo. Jednotky: metry, střed návsi v počátku, +Z je jih
// (vchod do vesničky), domy stojí čelem k ulici.
//
// Vesnička není kruh: hlavní ulice vede od vchodu na jihu přes čtvercovou náves k Elfí síni na severu,
// příčná ulice ji kříží od západu k východu. Domy stojí volně podél ulic s mezerami a drobnými odchylkami,
// jedle rostou v hájcích kolem.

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

/** Dosah vesničky (m): vchod na jihu a konce příčné ulice. */
export const VILLAGE_R = 34
/** Náves: poloviční strana dlážděného čtverce se stromem uprostřed. */
export const SQUARE_R = 8
/** Ulice: poloviční šířka; příčná ulice vede na z = CROSS_Z. */
export const STREET_HW = 1.7
export const CROSS_Z = -2
/** Velký vánoční strom uprostřed návsi. */
export const BIG_TREE = { x: 0, z: 0, h: 11 }
/** Vločka prvního dárce na stříbrném podstavci, před stromem směrem ke vchodu. */
export const FLAKE = { x: 0, z: 5.2, h: 3.4 }
/** Elfí síň: velká budova se zvonicí na severní straně návsi, průčelím k jihu. */
export const HALL = { x: 0, z: -17, w: 12, d: 8, h: 5.2, tower: 11 }
/** Zamrzlý rybník na jihovýchodě. */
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

/** průčelí k ulici: rot pro směr, kam se dům dívá */
const FACE = { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 } as const

function build() {
  const rand = rng(24)
  const houses: House[] = []
  let k = 0
  /** Dům u ulice: (x, z) je střed průčelní čáry odsazené od ulice, dům se posune dozadu o půl hloubky. */
  const add = (x: number, z: number, face: keyof typeof FACE, big = 0) => {
    const w = 3.8 + rand() * 1.8 + big
    const d = 3.3 + rand() * 0.9 + big * 0.5
    const h = 2.4 + rand() * 1.0 + big * 0.3
    const rot = FACE[face] + (rand() - 0.5) * 0.16
    // dozadu od ulice (opačně, než se dům dívá) a drobně podél ní
    const back = d / 2 + 0.6 + rand() * 1.4
    const along = (rand() - 0.5) * 1.2
    const fx = Math.sin(FACE[face]), fz = Math.cos(FACE[face])
    houses.push({ x: x - fx * back + fz * along, z: z - fz * back - fx * along, w, d, h, rot, walls: WALLS[k++ % WALLS.length], chimney: rand() > 0.4 })
  }
  const edge = STREET_HW + 0.8

  // první dům: u vchodu na východní straně hlavní ulice (elf na žebříku věší světýlka)
  add(edge, 31.6, 'west')
  // hlavní ulice na jih od návsi; na západě mezi z 15 a 27 je zahrada se sněhulákem
  add(edge, 25.4, 'west')
  add(edge, 18.9, 'west')
  add(edge, 12.2, 'west', 0.4)
  add(-edge, 12.5, 'east', 0.4)
  add(-edge, 31.5, 'east')
  // příčná ulice na západ
  for (const [x, big] of [[-12, 0.5], [-18.8, 0], [-25.3, 0.3], [-32.4, 0]] as const) add(x + (rand() - 0.5), CROSS_Z - edge, 'south', big)
  for (const x of [-12.5, -19.5, -27]) add(x + (rand() - 0.5), CROSS_Z + edge, 'north')
  // příčná ulice na východ (jižní strana jen mimo rybník)
  for (const [x, big] of [[12, 0.4], [18.5, 0], [25, 0.5], [31.5, 0]] as const) add(x + (rand() - 0.5), CROSS_Z - edge, 'south', big)
  for (const x of [11.8, 31]) add(x, CROSS_Z + edge, 'north')
  // zadní řada za ulicí a pár domů v zahradách, natočených volněji
  const loose = (x: number, z: number, rot: number) => {
    const w = 3.6 + rand() * 1.4, d = 3.2 + rand() * 0.8
    houses.push({ x, z, w, d, h: 2.3 + rand() * 0.9, rot, walls: WALLS[k++ % WALLS.length], chimney: rand() > 0.45 })
  }
  loose(-21.5, -16.5, 0.28)
  loose(-12.5, -21, -0.18)
  loose(14, -20, 0.12)
  loose(23, -15.5, -0.3)
  loose(-16, 12.5, 0.22)
  loose(-25, 16, -0.14)
  loose(13.5, 17, -0.2)

  // jedle v hájcích kolem vesničky a pár samotných stromů; ne na ulicích, u domů ani v rybníce
  const clear = (x: number, z: number) => {
    if (Math.abs(x) < SQUARE_R + 1.5 && Math.abs(z) < SQUARE_R + 1.5) return false
    if (Math.abs(x) < STREET_HW + 2 && z > -14) return false
    if (Math.abs(z - CROSS_Z) < STREET_HW + 2 && Math.abs(x) < VILLAGE_R) return false
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 2) return false
    if (Math.abs(x - HALL.x) < HALL.w / 2 + 3 && Math.abs(z - HALL.z) < HALL.d / 2 + 3) return false
    if (Math.hypot(x + 6.3, z - 21.5) < 4.5) return false
    return houses.every((hs) => Math.hypot(x - hs.x, z - hs.z) > Math.max(hs.w, hs.d) / 2 + 2.4)
  }
  const trees: Tree[] = []
  const groves: [number, number, number, number][] = [
    [-27, -26, 6, 7], [-3, -29, 5, 6], [19, -28, 6, 6], [33, -10, 4, 4], [-35, 5, 4, 4],
    [-30, 27, 5, 5], [-11, 34, 3, 3], [12, 33, 4, 4], [29, 22, 4, 4], [35, 10, 3, 3],
  ]
  for (const [gx, gz, r, n] of groves) {
    for (let i = 0, tries = 0; i < n && tries < 60; tries++) {
      const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * r
      const x = gx + Math.sin(a) * rr, z = gz + Math.cos(a) * rr
      if (!clear(x, z) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.4)) continue
      trees.push({ x, z, h: 4.5 + rand() * 3.5 })
      i++
    }
  }
  for (const [x, z, h] of [[-9, -23, 6], [9, -23.5, 6.4], [-6.5, 18.8, 4.6], [6.5, 37, 4.2], [-17, 6.5, 4.4], [8.5, 22, 4]] as const) {
    if (clear(x, z)) trees.push({ x, z, h })
  }

  // lucerny: rohy návsi, ústí ulic a dál podél ulic střídavě po stranách
  const lanterns: { x: number; z: number }[] = []
  const L = SQUARE_R + 1.2, S = STREET_HW + 0.9
  for (const sx of [1, -1]) for (const sz of [1, -1]) lanterns.push({ x: sx * L, z: sz * L })
  for (const [i, z] of [17, 24, 31].entries()) lanterns.push({ x: i % 2 ? -S : S, z })
  for (const [i, x] of [13, 20, 27].entries()) {
    lanterns.push({ x, z: CROSS_Z + (i % 2 ? -S : S) })
    lanterns.push({ x: -x, z: CROSS_Z + (i % 2 ? S : -S) })
  }

  // hromádky dárků před domy
  const gifts: { x: number; z: number; s: number }[] = []
  for (const hs of houses.filter((_, i) => i % 3 === 0)) {
    const ox = Math.sin(hs.rot) * (hs.d / 2 + 1.1), oz = Math.cos(hs.rot) * (hs.d / 2 + 1.1)
    const px = Math.cos(hs.rot) * (hs.w / 2 - 0.4), pz = -Math.sin(hs.rot) * (hs.w / 2 - 0.4)
    gifts.push({ x: hs.x + ox + px, z: hs.z + oz + pz, s: 0.5 + rand() * 0.3 })
  }
  return { houses, trees, lanterns, gifts }
}

export const VILLAGE_LAYOUT = build()
