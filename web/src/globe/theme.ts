// Všechny barvy glóbu na jednom místě. Vizuál „Červená stuha“ (web/design/generated/r3-stuha/):
// den = sněhobílý porcelánový glóbus, noc (od Santova odjezdu 24. 12.) = neutrálně tmavý glóbus s hvězdami.
// Červená je jediný barevný akcent: Santova trasa, vlastní zastávka, hlavní tlačítko a mašle na dárku.
// Přepnutí dne a noci je jedna výměna sady: SKY.day ↔ SKY.night.

export const PALETTE = {
  white: '#FFFFFF',
  grey: '#F3F4F6',
  rule: '#DCE0E5',
  silver: '#8D939D',
  charcoal: '#23262B',
  red: '#BD1834',
  /** teplá bílá: světla měst a luceren v noci */
  warm: '#FFF1D6',
} as const

export type Sky = 'day' | 'night'

interface SkySet {
  fog: { color: string; 'high-color': string; 'horizon-blend': number; 'space-color': string; 'star-intensity': number }
  /** id vrstvy dark-v11 → paint; neznámé vrstvy se přeskočí */
  basemap: Record<string, Record<string, unknown>>
  hillshade: Record<string, unknown>
  route: { line: string; width: number; opacity: number; glow: string; glowOpacity: number; done: string }
  stop: { fill: string; stroke: string; halo: string; haloOpacity: number; mine: string }
  /** doručená zastávka: malá červená vločka; vlastní je větší */
  flake: string
  /** popisky zastávek ležící na mapě */
  label: { color: string; halo: string }
  snow: string
  /** podíl vykreslených vloček sněžení (den řídké, noc hustší) */
  snowDensity: number
  /** teplá světla měst (0 = skrytá) */
  cityLights: number
  /** proměnné CSS pro ovládací prvky a panely nad glóbem */
  ui: Record<string, string>
  /** světla 3D vrstvy */
  light: { hemiSky: string; hemiGround: string; hemi: number; moon: number; exposure: number; lanternGlow: number }
  /** obloha a světlo venku kolem Santovy dílny */
  workshop: { bg: string; fog: string; hemiSky: string; hemiGround: string; hemi: number; sun: string; sunI: number; window: string; windowGlow: string; stars: number; exposure: number }
}

const labels = (text: string, halo: string, alpha = 1) => ({ 'text-color': text, 'text-halo-color': halo, 'text-opacity': alpha })

export const SKY: Record<Sky, SkySet> = {
  day: {
    fog: { color: '#FFFFFF', 'high-color': '#F3F4F6', 'horizon-blend': 0.12, 'space-color': '#FFFFFF', 'star-intensity': 0 },
    basemap: {
      land: { 'background-color': '#E4E7EB' },
      water: { 'fill-color': '#FBFBFC' },
      waterway: { 'line-color': '#FBFBFC' },
      'national-park': { 'fill-color': '#E4E7EB' },
      landuse: { 'fill-color': '#E4E7EB' },
      'admin-0-boundary': { 'line-color': '#CFD4DA' },
      'admin-0-boundary-disputed': { 'line-color': '#CFD4DA' },
      'admin-0-boundary-bg': { 'line-color': 'rgba(255, 255, 255, 0)' },
      'admin-1-boundary': { 'line-color': 'rgba(141, 147, 157, 0.25)' },
      'admin-1-boundary-bg': { 'line-color': 'rgba(255, 255, 255, 0)' },
      'road-simple': { 'line-color': 'rgba(141, 147, 157, 0.35)' },
      'country-label': labels('#23262B', 'rgba(255, 255, 255, 0.9)', 0.75),
      'continent-label': labels('#8D939D', 'rgba(255, 255, 255, 0.9)'),
      'state-label': labels('#8D939D', 'rgba(255, 255, 255, 0.9)'),
      'settlement-major-label': labels('#23262B', 'rgba(255, 255, 255, 0.95)', 0.85),
      'settlement-minor-label': labels('#5E6570', 'rgba(255, 255, 255, 0.95)', 0.8),
      'settlement-subdivision-label': labels('#8D939D', 'rgba(255, 255, 255, 0.9)'),
      'water-point-label': labels('#A3A9B2', 'rgba(255, 255, 255, 0.6)'),
      'water-line-label': labels('#A3A9B2', 'rgba(255, 255, 255, 0.6)'),
      'natural-point-label': labels('#8D939D', 'rgba(255, 255, 255, 0.8)'),
      'natural-line-label': labels('#8D939D', 'rgba(255, 255, 255, 0.8)'),
    },
    hillshade: { 'hillshade-shadow-color': '#8D939D', 'hillshade-highlight-color': '#FFFFFF', 'hillshade-accent-color': '#C4C9D0', 'hillshade-exaggeration': 0.5 },
    route: { line: PALETTE.red, width: 1.6, opacity: 0.95, glow: PALETTE.red, glowOpacity: 0, done: PALETTE.red },
    stop: { fill: PALETTE.charcoal, stroke: PALETTE.white, halo: PALETTE.charcoal, haloOpacity: 0, mine: PALETTE.red },
    flake: PALETTE.red,
    label: { color: PALETTE.charcoal, halo: 'rgba(255, 255, 255, 0.9)' },
    snow: '#C3C8CF',
    snowDensity: 0.5,
    cityLights: 0,
    ui: {
      '--sky-bg': PALETTE.white,
      '--sky-surface': 'rgba(255, 255, 255, 0.9)',
      '--sky-text': PALETTE.charcoal,
      '--sky-muted': '#5E6570',
      '--sky-rule': PALETTE.rule,
      '--sky-accent': PALETTE.red,
      '--sky-on-accent': PALETTE.white,
      '--sky-glow': 'none',
      '--sky-route': PALETTE.red,
      '--sky-route-glow': 'transparent',
    },
    light: { hemiSky: '#FFFFFF', hemiGround: '#C9CED6', hemi: 1.8, moon: 2.4, exposure: 1.05, lanternGlow: 0.35 },
    workshop: { bg: '#EEF0F3', fog: '#E4E7EB', hemiSky: '#FFFFFF', hemiGround: '#C9CED6', hemi: 1.1, sun: '#FFFFFF', sunI: 1.8, window: '#F3F4F6', windowGlow: '#DCE0E5', stars: 0, exposure: 1 },
  },
  night: {
    fog: { color: '#1A1D23', 'high-color': '#2C313A', 'horizon-blend': 0.06, 'space-color': '#07080B', 'star-intensity': 0.55 },
    basemap: {
      land: { 'background-color': '#262A31' },
      water: { 'fill-color': '#0D0F13' },
      waterway: { 'line-color': '#0D0F13' },
      'national-park': { 'fill-color': '#262A31' },
      landuse: { 'fill-color': '#262A31' },
      'admin-0-boundary': { 'line-color': '#3A404A' },
      'admin-0-boundary-disputed': { 'line-color': '#3A404A' },
      'admin-0-boundary-bg': { 'line-color': 'rgba(0, 0, 0, 0)' },
      'admin-1-boundary': { 'line-color': 'rgba(58, 64, 74, 0.5)' },
      'admin-1-boundary-bg': { 'line-color': 'rgba(0, 0, 0, 0)' },
      'road-simple': { 'line-color': 'rgba(255, 241, 214, 0.25)' },
      'country-label': labels('#DCE0E5', 'rgba(11, 12, 15, 0.9)', 0.8),
      'continent-label': labels('#8D939D', 'rgba(11, 12, 15, 0.9)'),
      'state-label': labels('#8D939D', 'rgba(11, 12, 15, 0.9)'),
      // světla měst teple bílá
      'settlement-major-label': labels(PALETTE.warm, 'rgba(11, 12, 15, 0.9)', 0.95),
      'settlement-minor-label': labels('#E9DCC4', 'rgba(11, 12, 15, 0.9)', 0.85),
      'settlement-subdivision-label': labels('#8D939D', 'rgba(11, 12, 15, 0.9)'),
      'water-point-label': labels('#5F6670', 'rgba(11, 12, 15, 0.6)'),
      'water-line-label': labels('#5F6670', 'rgba(11, 12, 15, 0.6)'),
      'natural-point-label': labels('#8D939D', 'rgba(11, 12, 15, 0.8)'),
      'natural-line-label': labels('#8D939D', 'rgba(11, 12, 15, 0.8)'),
    },
    hillshade: { 'hillshade-shadow-color': '#000000', 'hillshade-highlight-color': '#3A3F47', 'hillshade-accent-color': '#1A1C20', 'hillshade-exaggeration': 0.35 },
    route: { line: '#FF5470', width: 1.8, opacity: 1, glow: '#FF5470', glowOpacity: 0.3, done: '#FF5470' },
    stop: { fill: '#F3F4F6', stroke: '#0D0F13', halo: PALETTE.warm, haloOpacity: 0.14, mine: '#E8455F' },
    flake: '#E8455F',
    label: { color: '#FFFFFF', halo: 'rgba(7, 8, 11, 0.85)' },
    snow: '#FFFFFF',
    snowDensity: 1,
    cityLights: 0.85,
    ui: {
      '--sky-bg': '#111317',
      '--sky-surface': 'rgba(24, 27, 33, 0.88)',
      '--sky-text': '#F3F4F6',
      '--sky-muted': '#A3A9B3',
      '--sky-rule': '#2C313A',
      '--sky-accent': '#E8455F',
      '--sky-on-accent': PALETTE.white,
      '--sky-glow': '0 0 22px rgba(255, 84, 112, 0.4)',
      '--sky-route': '#FF5470',
      '--sky-route-glow': '#FF5470',
    },
    light: { hemiSky: '#DCE6FF', hemiGround: '#1A1C20', hemi: 1.2, moon: 2.0, exposure: 1.15, lanternGlow: 1 },
    workshop: { bg: '#07080B', fog: '#1A1D23', hemiSky: '#FFF1D6', hemiGround: '#1A1C20', hemi: 0.55, sun: '#DCE6FF', sunI: 0.8, window: '#15171B', windowGlow: '#2A2D33', stars: 1, exposure: 1.05 },
  },
}

/** Barvy 3D saní, dárků a dílny. Stylizovaný realismus: červený lak, stříbrné kování, kožešina. */
export const SLEIGH = {
  lacquer: '#A3142D',
  lacquerDeep: '#5E0B1A',
  gold: '#C9CED6',
  goldBright: '#E6E9ED',
  velvet: '#3A3E45',
  wood: '#3B2A22',
  coat: '#BD1834',
  fur: '#F7F5F0',
  skin: '#F0C6A8',
  cheek: '#E88D86',
  boot: '#1D1F23',
  mitten: '#3A3E45',
  sack: '#5A4A3A',
  rope: '#C9B48A',
  reindeer: '#8A6547',
  reindeerLight: '#D9C2A0',
  hoof: '#2A211C',
  antler: '#E6D6B8',
  harness: '#23262B',
  eye: '#120D0C',
  lantern: PALETTE.warm,
  gifts: ['#FFFFFF', '#F3F4F6', '#BD1834', '#DCE0E5', '#FFFFFF'],
  ribbons: ['#BD1834', '#BD1834', '#FFFFFF', '#BD1834', '#23262B'],
} as const
