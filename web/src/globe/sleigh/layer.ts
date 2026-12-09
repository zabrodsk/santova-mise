// Mapbox custom layer s three.js: 3D saně, odznaky (LOD), jiskřivá stopa, padající dárky a 3D místa.
// three.js kreslí do stejného WebGL kontextu jako Mapbox a bere kameru z renderParameters. Mapbox kreslí buď
// glóbus (koule o poloměru 8192 / 2π, x = cos φ sin λ, y = −sin φ, z = cos φ cos λ; mezi zoomem 5 a 6 se
// plynule morfuje do Mercatoru), nebo od zoomu ~6 plochý Mercator (x, y v pixelech světa, z v metrech).
// Vrstva proto počítá polohy přes „prostor“ (Space), který umí obojí.
import type { CustomLayerInterface, Map as MapboxMap } from 'mapbox-gl'
import * as THREE from 'three'
import { DROP_MS, RING_MS, VILLAGE, VILLAGE_ID, WORKSHOP, flightAt, type Clock, type FlightPlan, type FlightState } from '../flight'
import { RIDE, type FollowMode } from '../follow'
import { pointAlong, type LngLat } from '../geo'
import { PALETTE, SKY, type Sky } from '../theme'
import { badgeTexture } from './badge'
import { buildGift, buildSleigh, type SleighModel } from './model'
import { buildPlaces, type Place, type Places } from './places'

const R = 8192 / (2 * Math.PI)
const EARTH_CIRCUMFERENCE_M = 40075016.686
const rad = (d: number) => (d * Math.PI) / 180

/** Na obrazovce: délka spřežení (px) podle zoomu. Od zoomu 6 už se mapa zvětšuje rychleji než saně. */
const SLEIGH_PX: [number, number][] = [[2.2, 34], [2.8, 52], [3.4, 84], [4.2, 150], [5, 210], [7, 260], [11, 300], [16, 330]]
/** Elfí vesnička je o tolik větší než dílna (domky jsou drobné, celek musí být čitelný jako vesnice). */
const VILLAGE_SCALE = 2
/**
 * Velikost dílny a vesničky na mapě: metrů na jednotku modelu. Pevná velikost na zemi, nadživotní jako
 * na obrázkové mapě (dílna ~26 km, vesnička ~52 km): od zoomu ~6 rostou s mapou jako skutečné místo.
 * Obě stojí volně vedle sebe na svých místech (~75 km od sebe).
 */
const PLACE_MAP_M_PER_UNIT = 18000
/**
 * Zdálky, dokud je místo na mapě menší: průměr 3D modelu dílny v px podle zoomu. Úplně zdálky malý, ale
 * pořád čitelný model (nikdy ikona); jak se přibližuje, roste pomaleji než mapa, a kolem zoomu 8,5 ho plynule
 * převezme skutečná velikost na mapě. Vesnička je o něco větší.
 */
const PLACE_PX: [number, number][] = [[0.5, 30], [1.6, 40], [2.5, 54], [3.5, 76], [4.5, 100], [5.5, 120], [7, 140], [8.5, 152]]
const VILLAGE_ICON = 1.35
/** mezera mezi dílnou a vesničkou na obrazovce, dokud stojí na stejném místě mapy (podíl velikosti dílny) */
const PLACE_GAP = 0.35
/**
 * Zdálky se kamera dívá shora a z modelu by byly vidět jen střechy. Model se proto ke kameře nakloní tak,
 * aby byl vidět zepředu pod tímhle úhlem nad obzorem. Jak se kamera přiblížením sklání, náklon mizí a model
 * stojí na zemi; pohled na něj se přitom nemění.
 */
const ICON_ELEV = rad(34)
/** od téhle velikosti (px) jsou vidět animace místa, pod ní stačí kreslit jen při pohybu mapy */
const PLACE_LIVE_PX = 110
/** průměr dioramatu v jednotkách modelu */
const PLACE_SPAN = 1.45
/** Na palubě: skutečná velikost (metrů na jednotku). */
const PLACE_M_PER_UNIT = 60

export interface SleighInputs {
  plan: FlightPlan
  clock: () => Clock
  highlightStopId: string | null
  mode: FollowMode
  /** na palubě a už usazený v sedadle (po příletu kamery) */
  seated: boolean
  sky: Sky
  reducedMotion: boolean
  compact: boolean
  /** glóbus je zakrytý (procházka dílnou nebo vesničkou): nekreslit každý snímek */
  paused: boolean
}

interface Frame {
  up: THREE.Vector3
  north: THREE.Vector3
  east: THREE.Vector3
}

/** Kde ve světě Mapboxu leží bod a jak je tam orientovaný. */
interface Space {
  merc: boolean
  /** bod nad místem; alt je ve světových jednotkách */
  at(ll: LngLat, alt: number, out?: THREE.Vector3): THREE.Vector3
  frame(ll: LngLat): Frame
  /** světových jednotek na metr v místě */
  upm(ll: LngLat): number
  /** je bod na přivrácené straně? */
  faces(p: THREE.Vector3): boolean
}

function mercatorXY([lng, lat]: LngLat): [number, number] {
  const x = (lng + 180) / 360
  const y = (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360
  return [x, y]
}

function globeAt([lng, lat]: LngLat, alt: number, out = new THREE.Vector3()): THREE.Vector3 {
  const φ = rad(lat), λ = rad(lng), r = R + alt
  return out.set(Math.cos(φ) * Math.sin(λ) * r, -Math.sin(φ) * r, Math.cos(φ) * Math.cos(λ) * r)
}

/** Lokální báze na glóbu: sever, východ, nahoru. */
function globeFrame([lng, lat]: LngLat): Frame {
  const φ = rad(lat), λ = rad(lng)
  return {
    up: new THREE.Vector3(Math.cos(φ) * Math.sin(λ), -Math.sin(φ), Math.cos(φ) * Math.cos(λ)),
    north: new THREE.Vector3(-Math.sin(φ) * Math.sin(λ), -Math.cos(φ), -Math.sin(φ) * Math.cos(λ)),
    east: new THREE.Vector3(Math.cos(λ), 0, -Math.sin(λ)),
  }
}

/**
 * Glóbus. Při přechodu do Mercatoru (0 < t < 1) Mapbox míchá polohu na kouli s polohou v Mercatoru
 * převedenou maticí toMerc zpět do prostoru glóbu; děláme totéž, aby 3D seděla na mapě.
 */
function globeSpace(clip: readonly number[] | null, toMerc: number[] | undefined, t: number): Space {
  const inv = toMerc && t > 0 ? new THREE.Matrix4().fromArray(toMerc).invert() : null
  const m = new THREE.Vector3()
  return {
    merc: false,
    at(ll, alt, out = new THREE.Vector3()) {
      globeAt(ll, alt, out)
      if (inv) {
        const [x, y] = mercatorXY(ll)
        out.lerp(m.set(x, y, alt / 8192).applyMatrix4(inv), t)
      }
      return out
    },
    frame: globeFrame,
    upm: () => R / 6371000,
    faces: (p) => !clip || clip[0] * p.x + clip[1] * p.y + clip[2] * p.z + clip[3] >= -1e-3,
  }
}

/** Mercator: x, y v pixelech světa (512 · 2^zoom), z ve stejných jednotkách (kamera to přepočte na metry). */
function mercatorSpace(worldSize: number): Space {
  return {
    merc: true,
    at(ll, alt, out = new THREE.Vector3()) {
      const [x, y] = mercatorXY(ll)
      return out.set(x * worldSize, y * worldSize, alt)
    },
    frame: () => ({ up: new THREE.Vector3(0, 0, 1), north: new THREE.Vector3(0, -1, 0), east: new THREE.Vector3(1, 0, 0) }),
    upm: ([, lat]) => worldSize / (EARTH_CIRCUMFERENCE_M * Math.cos(rad(lat))),
    faces: () => true,
  }
}

/** Natočí objekt: +X podle kurzu, +Y nahoru, +Z doprava, s náklonem kolem osy letu. */
function orient(sp: Space, obj: THREE.Object3D, at: LngLat, headingDeg: number, bank = 0) {
  const { up, north, east } = sp.frame(at)
  const h = rad(headingDeg)
  const fwd = north.multiplyScalar(Math.cos(h)).add(east.multiplyScalar(Math.sin(h)))
  const right = fwd.clone().cross(up)
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, up, right))
  if (bank) obj.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), bank))
}

const smoothstep = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

function interp(stops: [number, number][], x: number): number {
  if (x <= stops[0][0]) return stops[0][1]
  for (let i = 1; i < stops.length; i++) {
    const [x1, y1] = stops[i]
    if (x <= x1) {
      const [x0, y0] = stops[i - 1]
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
    }
  }
  return stops[stops.length - 1][1]
}

function radialTexture(stops: [number, string][], size = 128): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (const [o, col] of stops) grad.addColorStop(o, col)
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const SPARKLE_VS = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize;
  }
`
const SPARKLE_FS = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float d = length(p);
    float core = exp(-d * d * 7.0);
    float cross = exp(-abs(p.x) * 14.0) * exp(-abs(p.y) * 2.2) + exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 2.2);
    float a = (core + cross * 0.45) * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`

interface DropVis {
  gift: { root: THREE.Group; dispose(): void }
  ring: THREE.Mesh
  gold: boolean
}

export class SleighLayer implements CustomLayerInterface {
  id = 'santa-sleigh'
  type = 'custom' as const
  renderingMode = '3d' as const

  private map!: MapboxMap
  private renderer!: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera()
  private model!: SleighModel
  private sleighRoot = new THREE.Group()
  private marker!: THREE.Sprite
  private lanternGlows: THREE.Sprite[] = []
  private pool!: THREE.Mesh
  private sparkles!: THREE.Points
  private sparkleN = 0
  private seeds!: Float32Array
  private drops: DropVis[] = []
  private hemi = new THREE.HemisphereLight('#ffffff', '#c9ced6', 1.5)
  private moon = new THREE.DirectionalLight('#ffffff', 2.2)
  private warm = new THREE.PointLight(PALETTE.warm, 3, 1, 0)
  private markerGlow!: THREE.Sprite
  private badges!: Record<Sky, THREE.CanvasTexture>
  private envReady = false
  private disposables: { dispose(): void }[] = []
  private t0 = performance.now()
  /** naplánovaný klidový snímek (když se nic nehýbe, kreslíme jednou za sekundu) */
  private idleTimer = 0
  /** 3D místa jsou na obrazovce: elfové chodí, z komínů jde kouř */
  private placesLive = false
  /** poslední spočítaný stav letu (pro kameru a doručené zastávky) */
  state: FlightState | null = null
  private sampledAt = -1

  /**
   * Poloha saní teď. Kamera (follow.ts) si ji bere ve stejném snímku těsně před vykreslením mapy;
   * vrstva pak použije tentýž vzorek, takže oko na palubě sedí přesně v saních i při 240 m/s.
   */
  sample(): FlightState {
    const inp = this.inputs()
    this.state = flightAt(inp.plan, inp.clock())
    this.sampledAt = performance.now()
    return this.state
  }
  /** ikony vesničky a dílny: posun dílny doprava od jejího místa (px, vesnička opačně) a šířka ikony (px), podle toho se kladou popisky */
  placeShiftPx = 0
  /** 1 = dílna je na obrazovce vpravo od vesničky, −1 = vlevo (podle toho jdou popisky ven na své strany) */
  placeDir = 1
  placeSizePx = 0
  /** totéž pro Elfí vesničku, která je ve 3D větší */
  villageSizePx = 0
  villageBelowPx = 0
  /** o kolik px pod místem začíná popisek, když je pod ikonou (mobil) */
  placeBelowPx = 0
  /** kde na obrazovce ikony míst leží (střed a poloměr v CSS px), aby na ně šlo kliknout; null = nejsou vidět */
  placeHit: Record<'workshop' | 'village', { x: number; y: number; r: number } | null> = { workshop: null, village: null }
  private places!: Places

  private inputs: () => SleighInputs
  private onFrame?: (s: FlightState) => void

  constructor(inputs: () => SleighInputs, onFrame?: (s: FlightState) => void) {
    this.inputs = inputs
    this.onFrame = onFrame
  }

  onAdd(map: MapboxMap, gl: WebGL2RenderingContext) {
    this.map = map
    const { compact } = this.inputs()
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true })
    this.renderer.autoClear = false
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.15

    this.camera.matrixAutoUpdate = false
    this.camera.matrixWorldAutoUpdate = false

    // saně
    // počátek = saně (poloha na trase), spřežení táhne dopředu
    this.model = buildSleigh(compact ? 2 : 4)
    this.sleighRoot.add(this.model.root)
    this.sleighRoot.add(this.warm)
    this.warm.position.set(1.3, 1.5, 0)
    const lanternTex = radialTexture([[0, 'rgba(255,248,232,1)'], [0.25, 'rgba(255,241,214,0.45)'], [1, 'rgba(255,241,214,0)']])
    this.disposables.push(lanternTex)
    for (const p of this.model.lanterns) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: lanternTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))
      s.position.copy(p)
      s.scale.setScalar(1.1)
      this.sleighRoot.add(s)
      this.lanternGlows.push(s)
      this.disposables.push(s.material)
    }
    this.scene.add(this.sleighRoot)

    // odznak Santy pro oddálený pohled (v noci s červenou září)
    const glowTex = radialTexture([[0, 'rgba(255,241,214,0.4)'], [0.45, 'rgba(255,241,214,0.12)'], [1, 'rgba(255,241,214,0)']])
    const glowMat = new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })
    this.markerGlow = new THREE.Sprite(glowMat)
    this.markerGlow.renderOrder = 9
    this.badges = { day: badgeTexture('day'), night: badgeTexture('night') }
    const markerMat = new THREE.SpriteMaterial({ map: this.badges.day, depthWrite: false, depthTest: false, transparent: true })
    this.marker = new THREE.Sprite(markerMat)
    this.marker.renderOrder = 10
    this.scene.add(this.markerGlow, this.marker)
    this.disposables.push(this.badges.day, this.badges.night, markerMat, glowTex, glowMat)

    // teplé světlo luceren na sněhu pod saněmi
    const poolTex = radialTexture([[0, 'rgba(255,241,214,0.5)'], [0.4, 'rgba(255,241,214,0.14)'], [1, 'rgba(255,241,214,0)']])
    const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat)
    this.scene.add(this.pool)
    this.disposables.push(poolTex, poolMat, this.pool.geometry)

    // jiskřivá stopa
    this.sparkleN = compact ? 90 : 180
    const n = this.sparkleN
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage))
    const colors = new Float32Array(n * 3)
    this.seeds = new Float32Array(n * 4)
    const warm = new THREE.Color(PALETTE.warm), silver = new THREE.Color('#DCE0E5'), red = new THREE.Color('#FF4D63')
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 4; k++) this.seeds[i * 4 + k] = Math.random()
      const c = this.seeds[i * 4] < 0.6 ? warm : this.seeds[i * 4] < 0.88 ? silver : red
      colors.set([c.r, c.g, c.b], i * 3)
    }
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
    const sparkMat = new THREE.ShaderMaterial({ vertexShader: SPARKLE_VS, fragmentShader: SPARKLE_FS, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
    this.sparkles = new THREE.Points(geo, sparkMat)
    this.sparkles.frustumCulled = false
    this.scene.add(this.sparkles)
    this.disposables.push(geo, sparkMat)

    // padající dárky (zásobník)
    const ringMatProto = new THREE.MeshBasicMaterial({ color: PALETTE.red, depthWrite: false, transparent: true, side: THREE.DoubleSide })
    const ringGeo = new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2)
    this.disposables.push(ringGeo, ringMatProto)
    for (let i = 0; i < 8; i++) {
      const gold = i === 0
      const gift = buildGift(gold)
      gift.root.visible = false
      const ringMat = ringMatProto.clone()
      ringMat.color.set(gold ? PALETTE.red : PALETTE.silver)
      const ring = new THREE.Mesh(ringGeo, ringMat)
      ring.visible = false
      this.scene.add(gift.root, ring)
      this.drops.push({ gift, ring, gold })
      this.disposables.push(gift, ringMat)
    }

    this.scene.add(this.hemi, this.moon, this.moon.target)
    this.places = buildPlaces()
    this.scene.add(this.places.workshop.root, this.places.village.root, this.places.stop.root)
  }

  /** Malé noční prostředí pro odlesky na zlatě a laku. */
  private makeEnvironment() {
    const env = new THREE.Scene()
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader:
          'varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(vec3(0.02,0.04,0.1), vec3(0.16,0.28,0.55), smoothstep(-0.2,0.15,h)); c = mix(c, vec3(0.05,0.09,0.22), smoothstep(0.2,0.9,h)); gl_FragColor = vec4(c,1.0); }',
      }),
    )
    env.add(sky)
    const glow = (color: string, pos: [number, number, number], r: number) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8), new THREE.MeshBasicMaterial({ color }))
      m.position.set(...pos)
      env.add(m)
    }
    glow('#fff4d6', [4, 6, 3], 1.2)
    glow('#ffcf5a', [-5, 1, -4], 1.6)
    glow('#a9d6ff', [0, 2, -8], 2)
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const rt = pmrem.fromScene(env, 0.04)
    this.scene.environment = rt.texture
    this.scene.environmentIntensity = 0.9
    env.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    })
    pmrem.dispose()
    this.disposables.push(rt)
  }

  render(
    gl: WebGL2RenderingContext,
    _matrix: number[],
    _projection?: unknown,
    toMercator?: number[],
    transition?: number,
    _center?: unknown,
    _ppm?: unknown,
    params?: { projectionMatrix: Float64Array; viewMatrix: Float64Array; globeClippingPlane: readonly number[] | null },
  ) {
    if (!params || !this.map) return
    const inp = this.inputs()
    const now = performance.now()
    const time = (now - this.t0) / 1000

    if (!this.envReady) {
      this.renderer.resetState()
      this.makeEnvironment()
      this.envReady = true
    }

    const zoom = this.map.getZoom()
    const clip = params.globeClippingPlane
    const sp = clip ? globeSpace(clip, toMercator, typeof transition === 'number' ? transition : 0) : mercatorSpace(512 * 2 ** zoom)

    const cam = this.camera
    cam.projectionMatrix.fromArray(params.projectionMatrix)
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    cam.matrixWorldInverse.fromArray(params.viewMatrix)
    if (sp.merc) {
      // pohled Mapboxu čte z v metrech; náš Mercator má z ve stejných jednotkách jako x a y
      const e = cam.matrixWorldInverse.elements
      const ppm = Math.hypot(e[8], e[9], e[10]) / Math.hypot(e[0], e[1], e[2])
      cam.matrixWorldInverse.multiply(new THREE.Matrix4().makeScale(1, 1, 1 / ppm))
    }
    cam.matrixWorld.copy(cam.matrixWorldInverse).invert()

    const canvas = this.map.getCanvas()
    const cssH = canvas.clientHeight || 1
    const dpr = gl.drawingBufferHeight / cssH
    const ve = cam.matrixWorldInverse.elements
    /** px na jednotku pohledu (sprity) */
    const pxAt = (p: THREE.Vector3) => {
      const depth = -(ve[2] * p.x + ve[6] * p.y + ve[10] * p.z + ve[14])
      return (cssH / 2) * (cam.projectionMatrix.elements[5] / Math.max(1e-9, depth))
    }
    // Pohled glóbu nese měřítko podle zoomu. Sprity ho ignorují, sítě ne: px na jednotku světa = pxAt × měřítko.
    const viewScale = Math.hypot(ve[0], ve[1], ve[2])
    const pxMesh = (p: THREE.Vector3) => pxAt(p) * viewScale

    const L = SKY[inp.sky].light
    this.hemi.color.set(L.hemiSky)
    this.hemi.groundColor.set(L.hemiGround)
    this.hemi.intensity = L.hemi
    this.moon.intensity = L.moon
    this.renderer.toneMappingExposure = L.exposure

    // na palubě drží vzorek kamera: snímek musí ukázat saně ve stejném okamžiku, ve kterém stojí oko
    const pinned = inp.mode === 'ride' && now - this.sampledAt < 250
    const state = this.state && (pinned || now - this.sampledAt < 10) ? this.state : this.sample()
    const ride = inp.mode === 'ride'
    const camRight = new THREE.Vector3(cam.matrixWorld.elements[0], cam.matrixWorld.elements[1], cam.matrixWorld.elements[2])
    const camUp = new THREE.Vector3(cam.matrixWorld.elements[4], cam.matrixWorld.elements[5], cam.matrixWorld.elements[6])

    // místa jako první: zaparkované saně stojí v dioramatu dílny
    this.updatePlaces(sp, inp, state, zoom, time, cam, camRight, pxMesh, ride)

    // saně: zdálky stálá velikost v px, zblízka (a na palubě) skutečná velikost v metrech
    const len = this.model.length
    const ground = sp.at(state.pos, 0)
    const visible = sp.faces(ground)
    const upm = sp.upm(state.pos)
    const ppw = pxMesh(ground)
    const modelPx = interp(SLEIGH_PX, zoom) * (inp.compact ? 0.72 : 1)
    const sPhys = upm
    let S = ride ? sPhys : Math.max(modelPx / ppw / len, sPhys)
    // nízko nad zemí: zdálky je výška zlomek délky modelu, na palubě letíme ve skutečné výšce
    const alt = ride ? state.airborne * RIDE.altM * upm : state.airborne * len * S * 0.12
    const pos = sp.at(state.pos, alt + 0.5 * S)
    if (ride && inp.seated && sp.merc) {
      // Usazený na palubě: saně visí na skutečném oku kamery, ať snímky kamery a vrstvy nikdy nerozjedou
      // (240 m/s je 4 m za snímek). Oko je v Santově hlavě: RIDE.eyeBack za počátkem, RIDE.eyeUp nad zemí saní.
      const { up, north, east } = sp.frame(state.pos)
      const h = rad(state.heading)
      const fwd = north.multiplyScalar(Math.cos(h)).add(east.multiplyScalar(Math.sin(h)))
      const w = cam.matrixWorld.elements
      pos.set(w[12], w[13], w[14]).addScaledVector(fwd, RIDE.eyeBack * upm).addScaledVector(up, -(RIDE.eyeUp - 0.5) * upm)
    }
    const root = this.sleighRoot
    root.position.copy(pos)
    orient(sp, root, state.pos, state.heading, state.turn * 0.32 * state.airborne)
    // Na zemi u dílny (před odjezdem, po přistání) stojí saně před vraty dílny, ve stejném měřítku a náklonu.
    const shop = this.places.workshop.root
    const dock = ride || !shop.visible ? 0 : 1 - smoothstep(0, 0.12, state.airborne)
    if (dock > 0) {
      shop.updateMatrixWorld()
      const dockPos = shop.localToWorld(new THREE.Vector3(-0.32, 0.05, 0.5))
      const dockS = Math.max(sPhys, (0.8 * shop.scale.x) / len)
      root.position.lerp(dockPos, dock)
      root.quaternion.slerp(shop.quaternion, dock)
      S += (dockS - S) * dock
    }
    root.scale.setScalar(S)
    const sleighPx = len * S * ppw
    // Pod 40 px saně úplně zakrývá odznak (52–68 px, neprůhledný): 3D model by se kreslil zbytečně
    // (přes 180 sítí). V dioramatu dílny patří saně k modelu, i když jsou malé.
    root.visible = visible && (sleighPx > 40 || dock > 0.5)
    this.model.santa.visible = !ride
    const flying = state.departed && state.airborne > 0
    this.model.update(inp.reducedMotion ? 0 : time, flying && !inp.reducedMotion)
    const lanternA = smoothstep(40, 90, sleighPx)
    for (const s of this.lanternGlows) s.material.opacity = lanternA * L.lanternGlow
    this.warm.distance = len * 0.8 * S
    this.warm.intensity = 2.5

    // měsíční světlo z kamery shora zleva, polokoule podle místní svislice
    const camPos = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld)
    const { up } = sp.frame(state.pos)
    const toCam = camPos.clone().sub(root.position).normalize()
    this.moon.position.copy(root.position).addScaledVector(toCam, 1).addScaledVector(camUp.clone().normalize(), 1.2).addScaledVector(camRight.clone().normalize(), -0.8)
    this.moon.target.position.copy(root.position)
    this.moon.target.updateMatrixWorld()
    this.hemi.position.copy(up)

    // velký odznak Santy, dokud je 3D model na obrazovce malý
    const markerPx = interp([[0, 68], [2.4, 64], [3.1, 52]], zoom) * (inp.compact ? 0.85 : 1)
    const markerA = (1 - smoothstep(40, 64, sleighPx)) * (1 - dock)
    const ppv = pxAt(root.position)
    this.marker.visible = visible && markerA > 0.01
    this.marker.position.copy(root.position)
    this.marker.scale.setScalar(markerPx / ppv)
    const mm = this.marker.material
    if (mm.map !== this.badges[inp.sky]) {
      mm.map = this.badges[inp.sky]
      mm.needsUpdate = true
    }
    mm.opacity = markerA
    this.markerGlow.visible = this.marker.visible && inp.sky === 'night'
    this.markerGlow.position.copy(root.position)
    this.markerGlow.scale.setScalar((markerPx * 1.9) / ppv)
    this.markerGlow.material.opacity = markerA
    if (this.marker.visible && flying) {
      const { north, east } = sp.frame(state.pos)
      const h = rad(state.heading)
      const ahead = pos.clone().addScaledVector(north.multiplyScalar(Math.cos(h)).add(east.multiplyScalar(Math.sin(h))), 10 / ppw)
      // odznak se netočí, jen se zrcadlí podle toho, jestli Santa letí na obrazovce doleva
      if (ahead.project(cam).x < pos.clone().project(cam).x) this.marker.scale.x = -this.marker.scale.x
    }

    // světelná skvrna pod saněmi
    this.pool.visible = root.visible && !ride && dock < 1
    this.pool.position.copy(sp.at(state.pos, 0.02 * S))
    orient(sp, this.pool, state.pos, state.heading)
    this.pool.scale.setScalar(len * S * 1.1)
    ;(this.pool.material as THREE.MeshBasicMaterial).opacity = smoothstep(30, 90, sleighPx) * 0.9 * (0.5 + 0.5 * (1 - state.airborne * 0.5)) * (1 - dock)

    this.updateSparkles(sp, inp, state, pos, alt, ppw, upm, modelPx, time, dpr, visible && root.visible, ride)
    this.updateDrops(sp, inp, state, alt, S, zoom, time, pxMesh, ride)

    const w = gl.drawingBufferWidth, hgt = gl.drawingBufferHeight
    this.renderer.resetState()
    this.renderer.setViewport(0, 0, w, hgt)
    // Hloubka glóbu v Mapboxu nesedí s naší projekcí (vše by bylo „za“ glóbem). Proto vlastní hloubkový
    // průchod: vyčistit hloubku a zakrytí glóbem řešit rovinou obzoru (faces).
    this.renderer.clearDepth()
    if (ride) {
      // Blízká rovina Mapboxu je desítky metrů před okem a ořízla by celé saně kolem nás.
      // Hloubku máme vlastní, takže si ji posuneme na 5 cm; vzdálená rovina zůstává.
      const P = cam.projectionMatrix.elements
      const far = P[14] / (P[10] + 1)
      const near = 0.05 * upm * viewScale
      if (far > near) {
        P[10] = -(far + near) / (far - near)
        P[14] = (-2 * far * near) / (far - near)
        cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      }
    }
    this.renderer.render(this.scene, cam)

    this.onFrame?.(state)
    // Každý snímek jen tehdy, když se něco hýbe: let, kamera za Santou, chodící elfové, padající dárky.
    // Jinak (typicky oddálený glóbus před odletem) stačí snímek za sekundu: odpočet, přechod do odletu.
    // Tažení a zoom si snímky vyžádají samy, takže ovládání zůstává plynulé.
    const moving = (state.departed && state.f < 1) || state.drops.length > 0
    const busy = !inp.paused && (ride || inp.mode === 'follow' || (!inp.reducedMotion && (moving || this.placesLive)))
    if (busy) this.map.triggerRepaint()
    else if (!this.idleTimer) {
      this.idleTimer = window.setTimeout(() => {
        this.idleTimer = 0
        this.map?.triggerRepaint()
      }, 1000)
    }
  }

  /**
   * Místa jsou vždy 3D modely, natočené vchodem k jihu (při mapě severem nahoru se díváme do dveří).
   * Zdálky stálá velikost v px (jako značka na mapě; obě ikony se rozestoupí, protože leží na stejném
   * pixelu, a nakloní se ke kameře), zblízka pevná velikost na zemi na svém místě. Platí vždy větší
   * z obou velikostí, nic se neprolíná. Na palubě skutečná velikost.
   */
  private updatePlaces(
    sp: Space,
    inp: SleighInputs,
    state: FlightState,
    zoom: number,
    time: number,
    cam: THREE.Camera,
    camRight: THREE.Vector3,
    pxMesh: (p: THREE.Vector3) => number,
    ride: boolean,
  ) {
    const compact = inp.compact ? 0.75 : 1
    const t = inp.reducedMotion ? 0 : time
    const vg = sp.at(VILLAGE, 0), wg = sp.at(WORKSHOP, 0)
    const shopIconPx = interp(PLACE_PX, zoom) * compact, villageIconPx = shopIconPx * VILLAGE_ICON
    const size = Math.max(shopIconPx, PLACE_SPAN * PLACE_MAP_M_PER_UNIT * sp.upm(WORKSHOP) * pxMesh(wg))
    const vSize = Math.max(villageIconPx, PLACE_SPAN * PLACE_MAP_M_PER_UNIT * VILLAGE_SCALE * sp.upm(VILLAGE) * pxMesh(vg))
    const cv = this.map.getCanvas()
    const wn = wg.clone().project(cam), vn = vg.clone().project(cam)
    const dx = ((wn.x - vn.x) * cv.clientWidth) / 2, dy = ((wn.y - vn.y) * cv.clientHeight) / 2
    const dir = dx >= 0 ? 1 : -1 // vesnička jde na svou stranu, i když je mapa natočená
    // Ikony se rozestoupí jen o tolik, aby se nepřekrývaly; jakmile jsou místa na mapě dost daleko od sebe,
    // stojí každé na svém. (Na mobilu je popisek dílny nad ikonou a vesničky pod ní, takže si nepřekážejí.)
    const need = (size + vSize) / 2 + Math.max(24, PLACE_GAP * size)
    const k = ride ? 0 : Math.max(0, 0.5 * (need - Math.hypot(dx, dy)))
    this.placeShiftPx = k * dir
    this.placeDir = dir
    this.placeSizePx = size
    // model stojící na zemi je při náklonu kamery zploštělý, popisek stačí kousek pod jeho střed
    this.placeBelowPx = Math.max(shopIconPx / 2 + 2, size * 0.3)
    this.villageSizePx = vSize
    this.villageBelowPx = Math.max(villageIconPx / 2 + 2, vSize * 0.3)
    const side = camRight.clone().normalize()
    const eye = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld)
    const toEye = new THREE.Vector3()
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const vi = this.places.village
    const vIdx = inp.plan.passes.findIndex((p) => p.id === VILLAGE_ID)
    vi.setDelivered(vIdx >= 0 && vIdx < state.deliveredCount)
    /** unitPx: nejmenší velikost na obrazovce (px na jednotku modelu); mapM: metrů na jednotku na mapě */
    const put = (place: Place, at: LngLat, offsetPx: number, show: boolean, mPerUnit: number, unitPx: number, mapM: number, hit?: 'workshop' | 'village') => {
      const g = sp.at(at, 0)
      const onSide = show && sp.faces(g)
      const root = place.root
      root.visible = onSide
      if (root.visible) {
        const upm = sp.upm(at)
        const sIcon = unitPx / pxMesh(g), sMap = mapM * upm
        root.position.copy(g).addScaledVector(side, offsetPx / pxMesh(g))
        root.scale.setScalar(ride ? mPerUnit * upm : Math.max(sIcon, sMap))
        // pevně k mapě: +Z (vchod) k jihu
        const { up, north } = sp.frame(at)
        const front = north.negate()
        const right = up.clone().cross(front)
        root.quaternion.setFromRotationMatrix(m.makeBasis(right, up, front))
        if (hit && !ride) {
          // Ikona se zvrátí dozadu (kolem své osy východ–západ), dokud se kamera dívá příliš shora: tak je
          // vidět zepředu pod úhlem ICON_ELEV. Model, který je na mapě větší než ikona, už stojí na zemi.
          toEye.copy(eye).sub(root.position)
          const elev = Math.min(Math.PI / 2, Math.atan2(toEye.dot(up), toEye.dot(front)))
          const lean = Math.max(0, elev - ICON_ELEV) * (1 - smoothstep(1, 1.8, sMap / sIcon))
          if (lean > 0) root.quaternion.premultiply(q.setFromAxisAngle(right.normalize(), -lean))
        }
        place.update(t)
      }
      if (!hit) return
      if (onSide && !ride) {
        const ndc = g.clone().addScaledVector(side, offsetPx / pxMesh(g)).project(cam)
        this.placeHit[hit] = {
          x: ((ndc.x + 1) / 2) * cv.clientWidth,
          y: ((1 - ndc.y) / 2) * cv.clientHeight,
          r: ((hit === 'village' ? vSize : size) / 2) * 0.85,
        }
      } else this.placeHit[hit] = null
    }
    put(vi, VILLAGE, -k * dir, true, PLACE_M_PER_UNIT * VILLAGE_SCALE, villageIconPx / PLACE_SPAN, PLACE_MAP_M_PER_UNIT * VILLAGE_SCALE, 'village')
    put(this.places.workshop, WORKSHOP, k * dir, true, PLACE_M_PER_UNIT, shopIconPx / PLACE_SPAN, PLACE_MAP_M_PER_UNIT, 'workshop')
    const mine = inp.highlightStopId ? inp.plan.route.stops.find(([id]) => id === inp.highlightStopId) : undefined
    const stopPx = interp([[0, 40], [2.4, 56], [5, 110], [10, 150]], zoom) * compact
    put(this.places.stop, mine ? [mine[2], mine[1]] : [0, 0], 0, !!mine, 12, stopPx, 12)
    this.placesLive = (vi.root.visible && vSize > PLACE_LIVE_PX) || (this.places.workshop.root.visible && size > PLACE_LIVE_PX) || this.places.stop.root.visible
  }

  private updateSparkles(
    sp: Space,
    inp: SleighInputs,
    state: FlightState,
    pos: THREE.Vector3,
    alt: number,
    ppw: number,
    upm: number,
    modelPx: number,
    time: number,
    dpr: number,
    visible: boolean,
    ride: boolean,
  ) {
    const geo = this.sparkles.geometry
    const P = geo.attributes.position.array as Float32Array
    const SZ = geo.attributes.aSize.array as Float32Array
    const AL = geo.attributes.aAlpha.array as Float32Array
    const n = this.sparkleN
    const flying = state.departed && state.airborne > 0 && visible
    if (!flying) {
      AL.fill(0)
      geo.attributes.aAlpha.needsUpdate = true
      return
    }
    const { plan } = inp
    // délka stopy a rozptyl: zdálky v px, na palubě v metrech
    const trailKm = ride ? 0.14 : (Math.max(90, modelPx * 2.4) / ppw / upm) / 1000
    const spread = ride ? 1.6 * upm : (modelPx * 0.16) / ppw
    // stopa sleduje trasu za saněmi: vzorky dráhy a mezi nimi lineárně (vůči saním kvůli přesnosti float32)
    const K = 24
    const path: THREE.Vector3[] = []
    for (let k = 0; k <= K; k++) {
      const f = Math.max(0, state.f - ((k / K) * trailKm) / plan.totalKm)
      path.push(sp.at(pointAlong(plan.route.stops, f, plan.acc), alt * (1 - 0.35 * (k / K))).sub(pos))
    }
    this.sparkles.position.copy(pos)
    const { up, north, east } = sp.frame(state.pos)
    const h = rad(state.heading)
    const side = north.multiplyScalar(-Math.sin(h)).add(east.multiplyScalar(Math.cos(h)))
    const tmp = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      const s0 = this.seeds[i * 4], s1 = this.seeds[i * 4 + 1], s2 = this.seeds[i * 4 + 2], s3 = this.seeds[i * 4 + 3]
      const age = inp.reducedMotion ? i / n : (i / n + time * (0.22 + 0.1 * s3)) % 1
      const fk = age * K
      const k0 = Math.min(K - 1, Math.floor(fk))
      tmp.copy(path[k0]).lerp(path[k0 + 1], fk - k0)
      tmp.addScaledVector(side, (s1 - 0.5) * spread * (0.3 + age * 1.6))
      tmp.addScaledVector(up, (s2 - 0.5) * spread * 0.8 * age - spread * 1.2 * age * age)
      P[i * 3] = tmp.x
      P[i * 3 + 1] = tmp.y
      P[i * 3 + 2] = tmp.z
      const twinkle = 0.55 + 0.45 * Math.sin(time * (3 + s0 * 5) + s1 * 20)
      AL[i] = Math.pow(1 - age, 1.4) * twinkle * state.airborne
      SZ[i] = (2.5 + s3 * 5) * (1 - age * 0.6) * dpr * (modelPx > 120 ? 1.3 : 1)
    }
    geo.attributes.position.needsUpdate = true
    geo.attributes.aSize.needsUpdate = true
    geo.attributes.aAlpha.needsUpdate = true
  }

  private updateDrops(
    sp: Space,
    inp: SleighInputs,
    state: FlightState,
    alt: number,
    S: number,
    zoom: number,
    time: number,
    pxMesh: (p: THREE.Vector3) => number,
    ride: boolean,
  ) {
    for (const d of this.drops) {
      d.gift.root.visible = false
      d.ring.visible = false
    }
    const ringK = RING_MS / DROP_MS
    const pxK = interp([[2, 0.35], [3, 0.6], [4, 1], [6, 1.3]], zoom)
    let others = 1
    for (const drop of state.drops) {
      // zvýrazněný dárek: zastávka příjemce (/d/:key) a Elfí vesnička
      const mine = drop.pass.id === inp.highlightStopId || drop.pass.id === VILLAGE_ID
      const vis = this.drops[mine ? 0 : others++]
      if (!vis) continue
      const at: LngLat = [drop.pass.lon, drop.pass.lat]
      const ground = sp.at(at, 0)
      if (!sp.faces(ground)) continue
      const ppw = pxMesh(ground)
      const upm = sp.upm(at)
      if (drop.k < 1) {
        const k = inp.reducedMotion ? 1 : drop.k
        const height = Math.max(alt, ride ? 0 : 60 / ppw) * (1 - k * k) + 0.3 * S
        const g = vis.gift.root
        g.visible = true
        g.position.copy(sp.at(at, height))
        orient(sp, g, at, (time * 140 + drop.pass.f * 1000) % 360, Math.sin(time * 3) * 0.3)
        g.scale.setScalar(ride ? (mine ? 2.4 : 1.6) * upm : (Math.max(10, interp([[2, 8], [3, 12], [4, 26], [5, 40], [8, 48]], zoom)) * (mine ? 1.7 : 1)) / ppw)
      } else {
        const r = (drop.k - 1) / ringK
        const ringPx = ((mine ? 26 : 10) + r * (mine ? 120 : 46)) * pxK
        vis.ring.visible = true
        vis.ring.position.copy(sp.at(at, ride ? 0.5 * upm : 0.5 / ppw))
        orient(sp, vis.ring, at, 0)
        vis.ring.scale.setScalar(ride ? (mine ? 40 : 16) * (1 + r * 3) * upm : ringPx / ppw)
        ;(vis.ring.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - Math.min(1, r), 2) * (mine ? 1 : 0.8)
      }
    }
  }

  onRemove() {
    window.clearTimeout(this.idleTimer)
    this.model?.dispose()
    this.places?.dispose()
    for (const d of this.disposables) d.dispose()
    this.disposables = []
    this.scene.environment = null
    this.renderer?.dispose()
  }
}
