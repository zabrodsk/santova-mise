// 3D náhled vločky (F6). Kreslí jen segmenty ze serveru jako tyčinky; mírný reliéf bodlinek je čistě vizuální.
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Flake } from '../types'
import { token, usePhase } from '../phase'
import { symmetricSegments } from './geometry'


function buildMesh(segs: ReturnType<typeof symmetricSegments>, color: string, radiusScale: number, emissive: number): THREE.InstancedMesh {
  const geom = new THREE.CylinderGeometry(1, 1, 1, 6, 1)
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.25,
    metalness: 0.15,
    emissive: new THREE.Color(color),
    emissiveIntensity: emissive,
  })
  const mesh = new THREE.InstancedMesh(geom, mat, Math.max(1, segs.length))
  mesh.count = segs.length
  const a = new THREE.Vector3(), b = new THREE.Vector3(), mid = new THREE.Vector3(), dir = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), scale = new THREE.Vector3(), m = new THREE.Matrix4()
  segs.forEach(([x1, y1, x2, y2, w, kind, copy], i) => {
    // reliéf: bodlinky a zakončení střídavě vystoupí z roviny, kmen zůstane v ní
    const lift = kind === 0 ? 0 : (copy % 2 === 0 ? 1 : -1) * 0.05 * Math.hypot(x2 - x1, y2 - y1)
    a.set(x1, y1, 0)
    b.set(x2, y2, lift)
    mid.addVectors(a, b).multiplyScalar(0.5)
    dir.subVectors(b, a)
    const len = dir.length() || 1e-6
    q.setFromUnitVectors(up, dir.normalize())
    // poloměr = polovina tloušťky čáry z 2D (0,9 × w / 48,5), s minimem, aby vlasové větve nezmizely
    const r = Math.max(0.0025, (0.9 * w) / 48.5 / 2) * radiusScale
    scale.set(r, len + r, r)
    m.compose(mid, q, scale)
    mesh.setMatrixAt(i, m)
  })
  mesh.instanceMatrix.needsUpdate = true
  return mesh
}

export default function Flake3D({ flake, highlightId }: { flake: Flake; highlightId?: string | null }) {
  const box = useRef<HTMLDivElement>(null)
  const phase = usePhase()

  useEffect(() => {
    const el = box.current
    if (!el) return
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const R = Math.max(flake.maxRadius, 0.5)
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100)
    camera.position.set(0, -R * 1.2, R * 3.4)

    scene.add(new THREE.AmbientLight(0xffffff, 0.9))
    const key = new THREE.DirectionalLight(0xffffff, 1.6)
    key.position.set(2, 3, 4)
    scene.add(key)
    const warm = new THREE.PointLight(0xfff1d6, 0.8, 0, 0)
    warm.position.set(-2, -1, 2)
    scene.add(warm)

    const ice = flake.branches.filter((b) => b.id !== highlightId).flatMap((b) => b.segs)
    const gold = flake.branches.find((b) => b.id === highlightId)?.segs ?? []
    const group = new THREE.Group()
    group.add(buildMesh(symmetricSegments(ice), token('--c-flake') || '#8d939d', 1, phase === 'night' ? 0.15 : 0))
    if (gold.length) group.add(buildMesh(symmetricSegments(gold), token('--c-flake-mine') || '#bd1834', 1.15, 0.1))
    scene.add(group)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.enablePan = false
    controls.minDistance = R * 1.5
    controls.maxDistance = R * 6
    controls.autoRotate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    controls.autoRotateSpeed = 1.2

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight
      renderer.setSize(w, h, false)
      camera.aspect = w / Math.max(1, h)
      camera.updateProjectionMatrix()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()

    let raf = 0
    const loop = () => {
      controls.update()
      renderer.render(scene, camera)
      raf = requestAnimationFrame(loop)
    }
    loop()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) {
          o.geometry.dispose()
          ;(o.material as THREE.Material).dispose()
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [flake, highlightId, phase])

  return <div ref={box} className="flake flake-3d" />
}
