// Build a standalone three.js viewer for a flake JSON: node make3d.mjs out/A-0100.json out/A-0100-3d.html [highlightAuthor]
import { readFileSync, writeFileSync } from 'node:fs';
import { symmetric, radiusFor } from './flake3d.mjs';
const [, , inp, outp, hl = 'bot7'] = process.argv;
const f = JSON.parse(readFileSync(inp));
const R = radiusFor(f);
const rows = [];
for (const b of f.branches) {
  const isHl = b.author === hl ? 1 : 0;
  const sl = Math.hypot(b.stem[1][0] - b.stem[0][0], b.stem[1][1] - b.stem[0][1], b.stem[1][2] - b.stem[0][2]);
  for (const s of symmetric(b.segs)) rows.push(+s.a[0].toFixed(4), +s.a[1].toFixed(4), +s.a[2].toFixed(4), +s.b[0].toFixed(4), +s.b[1].toFixed(4), +s.b[2].toFixed(4), +(s.w).toFixed(2), +sl.toFixed(4), isHl);
}
const html = `<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Vločka 3D</title>
<style>html,body{margin:0;height:100%;background:#050a17;color:#cfe3ff;font:14px system-ui,sans-serif;overflow:hidden}
#hud{position:fixed;left:12px;top:10px;line-height:1.5;background:#0b1630cc;padding:8px 12px;border-radius:8px}
#hud b{color:#ffd166}</style></head><body><div id="hud">načítám…</div>
<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js","three/addons/":"https://unpkg.com/three@0.160.0/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const D = ${JSON.stringify(rows)};
const N = D.length / 9, R = ${R};
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.75; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#050a17');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.01, 100);
camera.position.set(R * 1.6, -R * 1.5, R * 1.3); camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = 0.6;
scene.add(new THREE.AmbientLight('#9cc7ff', 0.4));
const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(2, -3, 4); scene.add(key);
const rim = new THREE.DirectionalLight('#7fb8ff', 1.5); rim.position.set(-3, 2, -2); scene.add(rim);
// one hexagonal prism per segment, instanced: crystal-like facets
const geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1); geo.rotateZ(Math.PI / 2);
const ice = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: 0.12, transmission: 0.0, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 0.6, iridescenceIOR: 1.3, emissive: '#2a5a9a', emissiveIntensity: 0.12, envMapIntensity: 1.6 });
const mesh = new THREE.InstancedMesh(geo, ice, N);
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), axis = new THREE.Vector3(1, 0, 0), dir = new THREE.Vector3();
const gold = new THREE.Color('#ffc94d'), base = new THREE.Color('#a9d6ff');
for (let i = 0; i < N; i++) {
  const [x1, y1, z1, x2, y2, z2, w, sl, hl] = D.slice(i * 9, i * 9 + 9);
  const L = Math.hypot(x2 - x1, y2 - y1, z2 - z1); if (L < 1e-5) { m.makeScale(0, 0, 0); mesh.setMatrixAt(i, m); continue; }
  const thick = Math.max(0.004 * R / 1.45, Math.min(0.03, 0.045 * sl) * w) * (hl ? 1.15 : 1);
  dir.set((x2 - x1) / L, (y2 - y1) / L, (z2 - z1) / L); q.setFromUnitVectors(axis, dir);
  p.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2); s.set(L, thick, thick);
  m.compose(p, q, s); mesh.setMatrixAt(i, m); mesh.setColorAt(i, hl ? gold : base);
}
scene.add(mesh);
// a faint core plate so it reads as one crystal
const core = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.01, 6).rotateX(Math.PI / 2), ice); scene.add(core);
const hud = document.getElementById('hud');
let frames = 0, last = performance.now(), fps = 0;
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
renderer.setAnimationLoop(() => {
  controls.update(); renderer.render(scene, camera); frames++;
  const now = performance.now(); if (now - last > 1000) { fps = Math.round(frames * 1000 / (now - last)); frames = 0; last = now;
    hud.innerHTML = '${f.branches.length - 1} příspěvků · ' + N.toLocaleString('cs') + ' krystalů · ' + (N * 24).toLocaleString('cs') + ' trojúhelníků · <b>' + fps + ' fps</b><br>zlatě: větev jednoho bota · táhni myší / prsty';
    window.__fps = fps; }
});
</script></body></html>`;
writeFileSync(outp, html);
console.log({ out: outp, segments: rows.length / 9, kb: Math.round(html.length / 1024) });
