// Mapbox custom layer s three.js: 3D saně na glóbu, záře (LOD), jiskřivá stopa, padající dárky a polární záře.
// three.js kreslí do stejného WebGL kontextu jako Mapbox a bere kameru z renderParameters (prostor glóbu:
// koule o poloměru 8192 / 2π, x = cos φ sin λ, y = −sin φ, z = cos φ cos λ).
import type { CustomLayerInterface, Map as MapboxMap } from 'mapbox-gl'
import * as THREE from 'three'
import { DROP_MS, RING_MS, VILLAGE, VILLAGE_ID, WORKSHOP, flightAt, type Clock, type FlightPlan, type FlightState } from '../flight'
import { pointAlong, type LngLat } from '../geo'
import { PALETTE, SKY, type Sky } from '../theme'
import { badgeTexture, type BadgeKind } from './badge'
import { buildGift, buildSleigh, type SleighModel } from './model'
import { buildPlaces, type Place, type Places } from './places'

const R = 8192 / (2 * Math.PI)
const KM_PER_UNIT = 6371 / R
const rad = (d: number) => (d * Math.PI) / 180

import type { FollowMode } from '../follow'

export interface SleighInputs {
  plan: FlightPlan
  clock: () => Clock
  highlightStopId: string | null
  mode: FollowMode
  sky: Sky
  reducedMotion: boolean
  compact: boolean
}

function worldAt([lng, lat]: LngLat, alt: number, out = new THREE.Vector3()): THREE.Vector3 {
  const φ = rad(lat), λ = rad(lng), r = R + alt
  return out.set(Math.cos(φ) * Math.sin(λ) * r, -Math.sin(φ) * r, Math.cos(φ) * Math.cos(λ) * r)
}

/** Lokální báze: sever, východ, nahoru (v prostoru glóbu). */
function frameAt([lng, lat]: LngLat) {
  const φ = rad(lat), λ = rad(lng)
  const up = new THREE.Vector3(Math.cos(φ) * Math.sin(λ), -Math.sin(φ), Math.cos(φ) * Math.cos(λ))
  const north = new THREE.Vector3(-Math.sin(φ) * Math.sin(λ), -Math.cos(φ), -Math.sin(φ) * Math.cos(λ))
  const east = new THREE.Vector3(Math.cos(λ), 0, -Math.sin(λ))
  return { up, north, east }
}

/** Natočí objekt: +X podle kurzu, +Y nahoru, +Z doprava, s náklonem kolem osy letu. */
function orient(obj: THREE.Object3D, at: LngLat, headingDeg: number, bank = 0) {
  const { up, north, east } = frameAt(at)
  const h = rad(headingDeg)
  const fwd = north.clone().multiplyScalar(Math.cos(h)).add(east.clone().multiplyScalar(Math.sin(h)))
  const right = fwd.clone().cross(up)
  const m = new THREE.Matrix4().makeBasis(fwd, up, right)
  obj.quaternion.setFromRotationMatrix(m)
  if (bank) obj.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), bank))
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
  private lastFrame = 0
  /** poslední spočítaný stav letu (pro kameru a doručené zastávky) */
  state: FlightState | null = null
  /** pixely na jednotku glóbu v místě saní (pro kameru) */
  pxPerUnit = 1
  /** ikony vesničky a dílny: posun dílny doprava od jejího místa (px, vesnička opačně) a šířka ikony (px), podle toho se kladou popisky */
  placeShiftPx = 0
  placeSizePx = 0
  /** o kolik px pod místem začíná popisek, když je pod ikonou (mobil) */
  placeBelowPx = 0
  private places!: Places
  private placeBadges!: Record<'workshop' | 'village', { sprite: THREE.Sprite; tex: Record<Sky, THREE.CanvasTexture> }>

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
    // odznaky dílny a vesničky pro oddálený pohled, stejně jako u Santy
    const placeBadge = (kind: BadgeKind & ('workshop' | 'village')) => {
      const tex = { day: badgeTexture('day', kind), night: badgeTexture('night', kind) }
      const mat = new THREE.SpriteMaterial({ map: tex.day, depthWrite: false, depthTest: false, transparent: true })
      const sprite = new THREE.Sprite(mat)
      sprite.renderOrder = 8
      this.scene.add(sprite)
      this.disposables.push(tex.day, tex.night, mat)
      return { sprite, tex }
    }
    this.placeBadges = { workshop: placeBadge('workshop'), village: placeBadge('village') }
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
    _toMercator?: unknown,
    _transition?: unknown,
    _center?: unknown,
    _ppm?: unknown,
    params?: { projectionMatrix: Float64Array; viewMatrix: Float64Array; globeClippingPlane: readonly number[] | null },
  ) {
    if (!params || !this.map || this.map.getProjection().name !== 'globe') return
    const inp = this.inputs()
    const now = performance.now()
    const time = (now - this.t0) / 1000

    if (!this.envReady) {
      this.renderer.resetState()
      this.makeEnvironment()
      this.envReady = true
    }

    const cam = this.camera
    cam.projectionMatrix.fromArray(params.projectionMatrix)
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    cam.matrixWorldInverse.fromArray(params.viewMatrix)
    cam.matrixWorld.copy(cam.matrixWorldInverse).invert()
    const clip = params.globeClippingPlane
    const faces = (p: THREE.Vector3) => !clip || clip[0] * p.x + clip[1] * p.y + clip[2] * p.z + clip[3] >= -1e-3

    const canvas = this.map.getCanvas()
    const cssH = canvas.clientHeight || 1
    const dpr = gl.drawingBufferHeight / cssH
    const pxAt = (p: THREE.Vector3) => {
      const depth = -(cam.matrixWorldInverse.elements[2] * p.x + cam.matrixWorldInverse.elements[6] * p.y + cam.matrixWorldInverse.elements[10] * p.z + cam.matrixWorldInverse.elements[14])
      return (cssH / 2) * (cam.projectionMatrix.elements[5] / Math.max(1e-6, depth))
    }

    const L = SKY[inp.sky].light
    this.hemi.color.set(L.hemiSky)
    this.hemi.groundColor.set(L.hemiGround)
    this.hemi.intensity = L.hemi
    this.moon.intensity = L.moon
    this.renderer.toneMappingExposure = L.exposure

    const state = flightAt(inp.plan, inp.clock())
    this.state = state
    const zoom = this.map.getZoom()
    const ride = inp.mode === 'ride'
    const modelPx = interp([[2.2, 44], [2.8, 72], [3.4, 110], [4.2, 190], [5, 300]], zoom) * (inp.compact ? 0.72 : 1) * (ride ? 1.35 : 1)

    // saně
    const ground = worldAt(state.pos, 0)
    const ppu = pxAt(ground)
    this.pxPerUnit = ppu
    const S = modelPx / ppu / this.model.length
    // nízko nad zemí: model se jen škáluje, výška je zlomek jeho délky
    const alt = (state.departed ? state.airborne : 0) * this.model.length * S * 0.12
    const pos = worldAt(state.pos, alt + 0.5 * S)
    const visible = faces(ground)
    this.sleighRoot.visible = visible && zoom > 2.2
    this.sleighRoot.position.copy(pos)
    this.sleighRoot.scale.setScalar(S)
    orient(this.sleighRoot, state.pos, state.heading, state.turn * 0.32 * state.airborne)
    const flying = state.departed && state.airborne > 0
    this.model.update(inp.reducedMotion ? 0 : time, flying && !inp.reducedMotion)
    const lanternA = interp([[2.4, 0], [3.2, 1]], zoom)
    for (const s of this.lanternGlows) s.material.opacity = lanternA * L.lanternGlow
    this.warm.distance = this.model.length * 0.8 * S
    this.warm.intensity = 2.5

    // měsíční světlo z kamery shora zleva, polokoule podle místní svislice
    const camPos = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld)
    const { up } = frameAt(state.pos)
    const toCam = camPos.clone().sub(pos).normalize()
    const camUp = new THREE.Vector3(cam.matrixWorld.elements[4], cam.matrixWorld.elements[5], cam.matrixWorld.elements[6])
    const camRight = new THREE.Vector3(cam.matrixWorld.elements[0], cam.matrixWorld.elements[1], cam.matrixWorld.elements[2])
    this.moon.position.copy(pos).addScaledVector(toCam, 1).addScaledVector(camUp, 1.2).addScaledVector(camRight, -0.8)
    this.moon.target.position.copy(pos)
    this.moon.target.updateMatrixWorld()
    this.hemi.position.copy(up)

    // velký odznak Santy v oddáleném pohledu; při přiblížení ho vystřídá 3D model
    const markerPx = interp([[0, 68], [2.4, 64], [3.1, 52]], zoom) * (inp.compact ? 0.85 : 1)
    const markerA = interp([[2.4, 1], [3.1, 0]], zoom)
    this.marker.visible = visible && markerA > 0
    this.marker.position.copy(pos)
    this.marker.scale.setScalar(markerPx / ppu)
    const mm = this.marker.material
    if (mm.map !== this.badges[inp.sky]) {
      mm.map = this.badges[inp.sky]
      mm.needsUpdate = true
    }
    mm.opacity = markerA
    this.markerGlow.visible = this.marker.visible && inp.sky === 'night'
    this.markerGlow.position.copy(pos)
    this.markerGlow.scale.setScalar((markerPx * 1.9) / ppu)
    this.markerGlow.material.opacity = markerA
    const { north, east } = frameAt(state.pos)
    const h = rad(state.heading)
    const ahead = pos.clone().addScaledVector(north.multiplyScalar(Math.cos(h)).add(east.multiplyScalar(Math.sin(h))), 10 / ppu)
    const a = pos.clone().project(cam), b = ahead.project(cam)
    // odznak se netočí, jen se zrcadlí podle toho, jestli Santa letí na obrazovce doleva
    if (flying && b.x < a.x) this.marker.scale.x = -this.marker.scale.x

    // světelná skvrna pod saněmi
    this.pool.visible = visible && zoom > 2.2
    this.pool.position.copy(worldAt(state.pos, 0.02 * S))
    orient(this.pool, state.pos, state.heading)
    this.pool.scale.setScalar(this.model.length * S * 1.1)
    ;(this.pool.material as THREE.MeshBasicMaterial).opacity = interp([[2.2, 0], [3, 0.6], [4, 0.9]], zoom) * (0.5 + 0.5 * (1 - state.airborne * 0.5))

    this.updatePlaces(inp, state, zoom, time, cam, camRight, faces, pxAt)
    this.updateSparkles(inp, state, pos, ppu, modelPx, time, dpr, visible)
    this.updateDrops(inp, state, alt, S, zoom, time, faces, pxAt)

    const w = gl.drawingBufferWidth, hgt = gl.drawingBufferHeight
    this.renderer.resetState()
    this.renderer.setViewport(0, 0, w, hgt)
    // Hloubka glóbu v Mapboxu nesedí s naší projekcí (vše by bylo „za“ glóbem). Proto vlastní hloubkový
    // průchod: vyčistit hloubku a zakrytí glóbem řešit rovinou obzoru (faces / uClip).
    this.renderer.clearDepth()
    this.renderer.render(this.scene, cam)

    this.onFrame?.(state)
    // animace: každý snímek; při omezeném pohybu jen jednou za sekundu
    if (inp.reducedMotion) {
      if (now - this.lastFrame > 900) {
        this.lastFrame = now
        window.setTimeout(() => this.map?.triggerRepaint(), 1000)
      }
    } else {
      this.map.triggerRepaint()
    }
  }

  /**
   * Místa: oddáleně odznak na kotouči (stálá velikost v px), přiblíženě 3D diorama natočené podle mapy
   * (vchod k jihu, takže při mapě severem nahoru se díváme do dveří). Vesnička a dílna se rozestoupí.
   */
  private updatePlaces(
    inp: SleighInputs,
    state: FlightState,
    zoom: number,
    time: number,
    cam: THREE.Camera,
    camRight: THREE.Vector3,
    faces: (p: THREE.Vector3) => boolean,
    pxAt: (p: THREE.Vector3) => number,
  ) {
    const compact = inp.compact ? 0.8 : 1
    const px = interp([[2.4, 64], [3.5, 96], [5, 140]], zoom) * compact
    const badgePx = interp([[0, 56], [2.4, 54], [3.1, 46]], zoom) * compact
    const badgeA = interp([[2.4, 1], [3.1, 0]], zoom)
    const show3d = zoom > 2.4
    const t = inp.reducedMotion ? 0 : time
    // Pohledová matice Mapboxu nese měřítko podle zoomu. Sprity ho ignorují (pxAt sedí), sítě a polohy ne:
    // skutečné px na jednotku u sítí = pxAt × měřítko pohledu.
    const ve = cam.matrixWorldInverse.elements
    const viewScale = Math.hypot(ve[0], ve[1], ve[2])
    const pxMesh = (p: THREE.Vector3) => pxAt(p) * viewScale
    const vg = worldAt(VILLAGE, 0), wg = worldAt(WORKSHOP, 0)
    // rozestup do stran: polovina chybějící vodorovné vzdálenosti na obrazovce. Odznaky nechají mezi sebou
    // místo pro Santu, 3D diorama (sněhová podstava má průměr 1,5 jednotky) jen malou mezeru.
    const size = badgeA * badgePx + (1 - badgeA) * px * 1.5
    const cv = this.map.getCanvas()
    const dx = ((wg.clone().project(cam).x - vg.clone().project(cam).x) * cv.clientWidth) / 2
    const sepPx = Math.abs(dx)
    const dir = dx >= 0 ? 1 : -1 // vesnička jde na svou stranu, i když je mapa natočená
    // na mobilu jsou popisky pod ikonami, takže potřebují aspoň 128 px mezi středy
    const k = Math.max(inp.compact ? 64 : 0, 0.5 * (size * (badgeA * 2.1 + (1 - badgeA) * 1.1) - sepPx))
    this.placeShiftPx = k * dir
    this.placeSizePx = size
    // 3D podstava je při náklonu zploštělá, popisek stačí kousek pod její střed
    this.placeBelowPx = badgeA * (badgePx / 2 + 2) + (1 - badgeA) * px * 0.45
    const side = camRight.clone().normalize()
    const m = new THREE.Matrix4()
    const vi = this.places.village
    const vIdx = inp.plan.passes.findIndex((p) => p.id === VILLAGE_ID)
    vi.setDelivered(vIdx >= 0 && vIdx < state.deliveredCount)
    const put = (place: Place, at: LngLat, offsetPx: number, show: boolean, badge?: 'workshop' | 'village') => {
      const g = worldAt(at, 0)
      const onSide = show && faces(g)
      const shifted = g.clone().addScaledVector(side, offsetPx / pxMesh(g))
      const root = place.root
      root.visible = onSide && (show3d || !badge)
      if (root.visible) {
        root.position.copy(shifted)
        root.scale.setScalar(px / pxMesh(g))
        // pevně k mapě: +Z (vchod) k jihu; na pólu podle poledníku dílny
        const { up, north } = frameAt([at[1] > 89.9 ? WORKSHOP[0] : at[0], at[1]])
        const front = north.negate()
        root.quaternion.setFromRotationMatrix(m.makeBasis(up.clone().cross(front), up, front))
        place.update(t)
      }
      if (!badge) return
      const b = this.placeBadges[badge]
      b.sprite.visible = onSide && badgeA > 0
      if (!b.sprite.visible) return
      b.sprite.position.copy(shifted)
      b.sprite.scale.setScalar(badgePx / pxAt(g))
      const bm = b.sprite.material
      if (bm.map !== b.tex[inp.sky]) {
        bm.map = b.tex[inp.sky]
        bm.needsUpdate = true
      }
      bm.opacity = badgeA
    }
    put(vi, VILLAGE, -k * dir, true, 'village')
    put(this.places.workshop, WORKSHOP, k * dir, true, 'workshop')
    const mine = inp.highlightStopId ? inp.plan.route.stops.find(([id]) => id === inp.highlightStopId) : undefined
    const stopPx = interp([[0, 40], [2.4, 56], [5, 110]], zoom) * compact
    const sg = mine ? worldAt([mine[2], mine[1]], 0) : null
    put(this.places.stop, mine ? [mine[2], mine[1]] : [0, 0], 0, !!mine)
    if (sg && this.places.stop.root.visible) this.places.stop.root.scale.setScalar(stopPx / pxMesh(sg))
  }

  private updateSparkles(inp: SleighInputs, state: FlightState, pos: THREE.Vector3, ppu: number, modelPx: number, time: number, dpr: number, visible: boolean) {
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
    const trailPx = Math.max(90, modelPx * 2.4)
    const trailKm = (trailPx / ppu) * KM_PER_UNIT
    const altUnits = pos.length() - R
    // stopa sleduje trasu za saněmi: vzorky dráhy a mezi nimi lineárně
    const K = 24
    const path: THREE.Vector3[] = []
    for (let k = 0; k <= K; k++) {
      const f = Math.max(0, state.f - ((k / K) * trailKm) / plan.totalKm)
      path.push(worldAt(pointAlong(plan.route.stops, f, plan.acc), altUnits * (1 - 0.35 * (k / K))))
    }
    const { up, north, east } = frameAt(state.pos)
    const h = rad(state.heading)
    const side = north.multiplyScalar(-Math.sin(h)).add(east.multiplyScalar(Math.cos(h)))
    const spread = (modelPx * 0.16) / ppu
    const tmp = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      const s0 = this.seeds[i * 4], s1 = this.seeds[i * 4 + 1], s2 = this.seeds[i * 4 + 2], s3 = this.seeds[i * 4 + 3]
      const age = inp.reducedMotion ? (i / n) : (i / n + time * (0.22 + 0.1 * s3)) % 1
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
    inp: SleighInputs,
    state: FlightState,
    alt: number,
    S: number,
    zoom: number,
    time: number,
    faces: (p: THREE.Vector3) => boolean,
    pxAt: (p: THREE.Vector3) => number,
  ) {
    for (const d of this.drops) {
      d.gift.root.visible = false
      d.ring.visible = false
    }
    const ringK = RING_MS / DROP_MS
    let others = 1
    for (const drop of state.drops) {
      // zlatý dárek: zastávka příjemce (/d/:key) a Elfí vesnička
      const mine = drop.pass.id === inp.highlightStopId || drop.pass.id === VILLAGE_ID
      const vis = mine ? this.drops[0] : this.drops[others++]
      if (!vis) continue
      const at: LngLat = [drop.pass.lon, drop.pass.lat]
      const ground = worldAt(at, 0)
      if (!faces(ground)) continue
      const ppu = pxAt(ground)
      if (drop.k < 1) {
        const k = inp.reducedMotion ? 1 : drop.k
        const height = Math.max(alt, (60 / ppu)) * (1 - k * k) + 0.3 * S
        const giftPx = Math.max(10, interp([[2, 10], [3, 18], [4, 30], [5, 44]], zoom)) * (mine ? 1.7 : 1)
        const g = vis.gift.root
        g.visible = true
        g.position.copy(worldAt(at, height))
        orient(g, at, (time * 140 + drop.pass.f * 1000) % 360, Math.sin(time * 3) * 0.3)
        g.scale.setScalar(giftPx / ppu)
      } else {
        const r = (drop.k - 1) / ringK
        const ringPx = (mine ? 26 : 10) + r * (mine ? 120 : 46)
        vis.ring.visible = true
        vis.ring.position.copy(worldAt(at, 0.5 / ppu))
        orient(vis.ring, at, 0)
        vis.ring.scale.setScalar(ringPx / ppu)
        ;(vis.ring.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - Math.min(1, r), 2) * (mine ? 1 : 0.8)
      }
    }
  }

  onRemove() {
    this.model?.dispose()
    this.places?.dispose()
    for (const d of this.disposables) d.dispose()
    this.disposables = []
    this.scene.environment = null
    this.renderer?.dispose()
  }
}
