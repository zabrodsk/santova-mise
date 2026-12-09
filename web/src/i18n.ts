// Texty rozhraní v češtině a angličtině. Jazyk podle prohlížeče, výchozí angličtina.

const cs = {
  elvesVillage: 'Elfí vesnička',
  globeNoToken: 'Glóbus se načte, až bude nastavený Mapbox token.',
  followSanta: 'Sledovat Santu',
  rideAboard: 'Na palubě',
  cameraControls: 'Kamera glóbu',
  santaArrivesIn: (min: number) => (min < 1 ? 'Santa dorazí za chvilku' : `Santa dorazí za ${min} min`),
  giftDelivered: 'Santa ti právě doručil dárek',
  santaWaits: 'Santa čeká v dílně',
  yourStop: 'Tvoje zastávka',
  delivered: (n: number, total: number) => `Doručeno ${n} z ${total}`,
  demoScrub: (pct: number) => `Ukázka: ${pct} % trasy`,
  workshop: 'Santova dílna',
  workshopEnter: 'Vstoupit do dílny',
  workshopEntering: 'Letíme k dílně…',
  workshopHint: 'Táhni a rozhlédni se. Elfové právě balí dárky.',
  backToGlobe: 'Zpět na glóbus',
}

const en: typeof cs = {
  elvesVillage: "Elves' village",
  globeNoToken: 'The globe will load once the Mapbox token is set.',
  followSanta: 'Follow Santa',
  rideAboard: 'Ride aboard',
  cameraControls: 'Globe camera',
  santaArrivesIn: (min: number) => (min < 1 ? 'Santa arrives any moment' : `Santa arrives in ${min} min`),
  giftDelivered: 'Santa just delivered your gift',
  santaWaits: 'Santa is waiting at the workshop',
  yourStop: 'Your stop',
  delivered: (n: number, total: number) => `Delivered ${n} of ${total}`,
  demoScrub: (pct: number) => `Demo: ${pct}% of the route`,
  workshop: "Santa's workshop",
  workshopEnter: 'Enter the workshop',
  workshopEntering: 'Flying to the workshop…',
  workshopHint: 'Drag to look around. The elves are wrapping gifts.',
  backToGlobe: 'Back to the globe',
}

export type Lang = 'cs' | 'en'

export const lang: Lang =
  typeof navigator !== 'undefined' && /^(cs|sk)\b/i.test(navigator.language ?? '') ? 'cs' : 'en'

export const t = lang === 'cs' ? cs : en
