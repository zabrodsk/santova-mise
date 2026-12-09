// HTML značky pro mapu: Santa a Elfí vesnička. Provizorní SVG, do F3 je nahradí grafika z Claude Design.

export const SANTA_SVG = `<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
  <defs><radialGradient id="sg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffcf5a" stop-opacity=".55"/><stop offset="1" stop-color="#ffcf5a" stop-opacity="0"/></radialGradient></defs>
  <circle cx="20" cy="20" r="19" fill="url(#sg)"/>
  <path d="M9 25 Q20 30 31 25 L29 28 Q20 32 11 28 Z" fill="#ffcf5a"/>
  <path d="M13 24 Q14 14 22 12 Q27 11 28 15 L26 24 Z" fill="#e8f1ff"/>
  <path d="M15 21 Q16 15 22 14 Q25 14 26 16 L25 21 Z" fill="#c8453b"/>
  <circle cx="28" cy="15" r="2" fill="#e8f1ff"/>
</svg>`

export function elvesSvg(): string {
  // malá vločka nad chaloupkou
  let arms = ''
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3
    const x = (20 + Math.cos(a) * 9).toFixed(2), y = (13 + Math.sin(a) * 9).toFixed(2)
    arms += `<line x1="20" y1="13" x2="${x}" y2="${y}"/>`
  }
  return `<svg viewBox="0 0 40 40" width="44" height="44" aria-hidden="true">
  <defs><radialGradient id="eg" cx="50%" cy="40%" r="55%"><stop offset="0" stop-color="#ffcf5a" stop-opacity=".6"/><stop offset="1" stop-color="#ffcf5a" stop-opacity="0"/></radialGradient></defs>
  <circle cx="20" cy="18" r="19" fill="url(#eg)"/>
  <g stroke="#a9d6ff" stroke-width="1.8" stroke-linecap="round">${arms}</g>
  <path d="M10 33 V26 L20 19 L30 26 V33 Z" fill="#0d1630" stroke="#ffcf5a" stroke-width="1.4" stroke-linejoin="round"/>
  <rect x="17.5" y="27" width="5" height="6" fill="#ffcf5a"/>
</svg>`
}
