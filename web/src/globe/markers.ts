// HTML značky pro mapu: Elfí vesnička a Santova dílna. Provizorní SVG, do F3 je nahradí grafika z Claude Design. Santu kreslí 3D vrstva (sleigh/).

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

/** Santova dílna: roubená hala se zlatými okny a kouřem z komína. */
export function workshopSvg(): string {
  return `<svg viewBox="0 0 44 40" width="48" height="44" aria-hidden="true">
  <defs><radialGradient id="wg" cx="50%" cy="60%" r="55%"><stop offset="0" stop-color="#ffcf5a" stop-opacity=".55"/><stop offset="1" stop-color="#ffcf5a" stop-opacity="0"/></radialGradient></defs>
  <circle cx="22" cy="24" r="19" fill="url(#wg)"/>
  <path d="M31 9c-2-2 1-4-1-6M33.5 10c-1.5-2 1-3.5-.5-5" fill="none" stroke="#a9d6ff" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>
  <rect x="29" y="10" width="4" height="8" fill="#0d1630" stroke="#a9d6ff" stroke-width="1.1"/>
  <path d="M6 22 L22 11 L38 22 V35 H6 Z" fill="#0d1630" stroke="#ffcf5a" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M4 23 L22 10.5 L40 23" fill="none" stroke="#e8f1ff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="10" y="24" width="5" height="5" rx="1" fill="#ffcf5a"/>
  <rect x="29" y="24" width="5" height="5" rx="1" fill="#ffcf5a"/>
  <path d="M18.5 35 V27.5 a3.5 3.5 0 0 1 7 0 V35 Z" fill="#ffcf5a"/>
</svg>`
}
