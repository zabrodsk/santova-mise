// Barvy a vzhled glóbu na jednom místě, aby šly vyměnit podle zvoleného vizuálu (web/design/generated/).
// Pevná paleta podle zadání: noc, led, zlatá (jen Santa, „tvoje“, CTA), text, tlumený text a jedna pomocná (polární záře).

export const PALETTE = {
  night: '#060b1a',
  night2: '#0d1630',
  ice: '#a9d6ff',
  gold: '#ffcf5a',
  text: '#e8f1ff',
  muted: '#8ea3c4',
  /** jediná pomocná barva: jemná polární záře */
  aurora: '#6fe3b4',
} as const

/** Atmosféra a vesmír (Mapbox fog). */
export const FOG = {
  color: 'rgb(20, 36, 78)',
  'high-color': 'rgb(38, 88, 168)',
  'horizon-blend': 0.07,
  'space-color': 'rgb(3, 6, 17)',
  'star-intensity': 0.55,
} as const

/** Přebarvení vrstev dark-v11 (id vrstvy → paint). Neznámé vrstvy se přeskočí. */
export const BASEMAP: Record<string, Record<string, unknown>> = {
  land: { 'background-color': '#0f1c42' },
  water: { 'fill-color': ['interpolate', ['linear'], ['zoom'], 0, '#060d24', 5, '#081430'] },
  waterway: { 'line-color': '#081430' },
  'national-park': { 'fill-color': '#12224c' },
  landuse: { 'fill-color': '#12224c' },
  'admin-0-boundary': { 'line-color': 'rgba(169, 214, 255, 0.32)' },
  'admin-0-boundary-disputed': { 'line-color': 'rgba(169, 214, 255, 0.22)' },
  'admin-0-boundary-bg': { 'line-color': '#0a1533' },
  'admin-1-boundary': { 'line-color': 'rgba(169, 214, 255, 0.14)' },
  'admin-1-boundary-bg': { 'line-color': '#0a1533' },
  'road-simple': { 'line-color': 'rgba(142, 163, 196, 0.22)' },
  'country-label': { 'text-color': 'rgba(232, 241, 255, 0.82)', 'text-halo-color': 'rgba(6, 11, 26, 0.9)' },
  'continent-label': { 'text-color': 'rgba(142, 163, 196, 0.7)', 'text-halo-color': 'rgba(6, 11, 26, 0.9)' },
  'state-label': { 'text-color': 'rgba(142, 163, 196, 0.75)', 'text-halo-color': 'rgba(6, 11, 26, 0.9)' },
  'settlement-major-label': { 'text-color': '#e8f1ff', 'text-halo-color': 'rgba(6, 11, 26, 0.9)' },
  'settlement-minor-label': { 'text-color': '#c9d8f0', 'text-halo-color': 'rgba(6, 11, 26, 0.9)' },
  'settlement-subdivision-label': { 'text-color': '#8ea3c4' },
  'water-point-label': { 'text-color': 'rgba(120, 160, 220, 0.6)', 'text-halo-color': 'rgba(6, 11, 26, 0.6)' },
  'water-line-label': { 'text-color': 'rgba(120, 160, 220, 0.6)', 'text-halo-color': 'rgba(6, 11, 26, 0.6)' },
  'natural-point-label': { 'text-color': 'rgba(142, 163, 196, 0.7)' },
  'natural-line-label': { 'text-color': 'rgba(142, 163, 196, 0.7)' },
}

/** Trasa a zastávky. */
export const ROUTE = {
  line: PALETTE.ice,
  lineOpacity: 0.7,
  glowOpacity: 0.16,
  /** ujetá část trasy */
  done: PALETTE.text,
  doneOpacity: 0.9,
  stop: PALETTE.text,
  stopHalo: PALETTE.ice,
  mine: PALETTE.gold,
} as const

/** Barvy 3D saní. Stylizovaný realismus: lakované dřevo, zlato, kožešina. */
export const SLEIGH = {
  lacquer: '#1a2f66',
  lacquerDeep: '#0f1d44',
  gold: '#e7b850',
  goldBright: '#ffcf5a',
  velvet: '#3d63a8',
  wood: '#3b2a22',
  coat: '#9a2a36',
  fur: '#f3efe6',
  skin: '#f0c6a8',
  cheek: '#e88d86',
  boot: '#1d1a22',
  mitten: '#24365f',
  sack: '#4a3b6b',
  rope: '#d9b36a',
  reindeer: '#8a6547',
  reindeerLight: '#d9c2a0',
  hoof: '#2a211c',
  antler: '#e6d6b8',
  harness: '#1c2c55',
  eye: '#120d0c',
  lantern: '#ffcf5a',
  gifts: ['#a9d6ff', '#ffcf5a', '#e8f1ff', '#2f4f9a', '#6fe3b4'],
  ribbons: ['#ffcf5a', '#1a2f66', '#a9d6ff', '#ffcf5a', '#e8f1ff'],
} as const
