// stages side by side at the SAME scale, drawn on canvas
import { readFileSync, writeFileSync } from 'node:fs';
import { symmetric } from './flake.mjs';
const ns = process.argv.slice(2);
const data = ns.map((n) => { const f = JSON.parse(readFileSync(`out/A2-${n}.json`)); const segs = [];
  for (const b of f.branches) { const sl = Math.hypot(b.stem[1][0] - b.stem[0][0], b.stem[1][1] - b.stem[0][1]); for (const s of symmetric(b.segs)) segs.push(+s.a[0].toFixed(3), +s.a[1].toFixed(3), +s.b[0].toFixed(3), +s.b[1].toFixed(3), +(Math.min(3, 6 * sl) * s.w).toFixed(2)); }
  return { n: +n, segs }; });
writeFileSync('out/A2-sheet.html', `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#070d1c;color:#9fb6d9;font:15px sans-serif}div{display:flex;flex-wrap:wrap}figure{margin:6px;text-align:center}</style><div id=w></div><script>
const D=${JSON.stringify(data)};const S=330,FIT=3.4;
for(const st of D){const fig=document.createElement('figure');const c=document.createElement('canvas');c.width=c.height=S;fig.append(c);fig.append(Object.assign(document.createElement('figcaption'),{textContent:st.n+' příspěvků'}));w.append(fig);
const x=c.getContext('2d');const g=x.createRadialGradient(S/2,S/2,0,S/2,S/2,S/2);g.addColorStop(0,'#16294d');g.addColorStop(1,'#070d1c');x.fillStyle=g;x.fillRect(0,0,S,S);
x.strokeStyle='#cfeaff';x.lineCap='round';x.shadowColor='#7fc4ff';x.shadowBlur=3;const k=S/2/FIT;
for(let i=0;i<st.segs.length;i+=5){x.lineWidth=Math.max(0.35,st.segs[i+4]*0.9);x.beginPath();x.moveTo(S/2+st.segs[i]*k,S/2-st.segs[i+1]*k);x.lineTo(S/2+st.segs[i+2]*k,S/2-st.segs[i+3]*k);x.stroke();}}
</script>`);
