// UI texts. The whole app is in English.

export const t = {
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
  missionTitle: "Santa's Mission",
  missionStats: (bots: number, branches: number, stops: number) => `${bots} bots · ${branches} branches · ${stops} stops`,
  error: (msg: string) => `Error: ${msg}`,
}
