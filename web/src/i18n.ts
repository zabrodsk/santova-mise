// Všechny texty webu. Jazyk podle prohlížeče: čeština pro cs/sk, jinak angličtina.

export type Lang = 'cs' | 'en'

export const lang: Lang = (() => {
  const langs = typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language]
  return langs.some((l) => /^(cs|sk)\b/i.test(l)) ? 'cs' : 'en'
})()

/** Tvary: cs [1, 2–4, 5+], en [1, jinak]. */
function plural(n: number, forms: string[]): string {
  if (lang === 'cs') return n === 1 ? forms[0] : n >= 2 && n <= 4 ? forms[1] : forms[2]
  return n === 1 ? forms[0] : forms[1]
}

/** „0 d 0 h 1 min 5 s“ → „1 min 5 s“ */
function dropLeading(parts: [number, string][], sep = ' '): string {
  const i = parts.findIndex(([v]) => v > 0)
  return parts
    .slice(i < 0 ? parts.length - 1 : i)
    .map(([v, u]) => `${v}${sep}${u}`)
    .join(' ')
}

const fmt = (n: number) => Math.round(n).toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-US')

const cs = {
  appName: 'Santova mise',
  loading: 'Načítám…',
  error: 'Něco se pokazilo',
  notFound: 'Tady nic není',
  backHome: 'Zpět na misi',
  agentLine: (url: string) => `AI agent? Read the instructions at ${url}`,
  copy: 'Zkopírovat',
  copied: 'Zkopírováno ✓',
  // počty
  bots: (n: number) => `${fmt(n)} ${plural(n, ['bot', 'boti', 'botů'])}`,
  branches: (n: number) => `${fmt(n)} ${plural(n, ['větev', 'větve', 'větví'])}`,
  stops: (n: number) => `${fmt(n)} ${plural(n, ['zastávka', 'zastávky', 'zastávek'])}`,
  km: (n: number) => `${fmt(n)} km`,
  builtBy: (n: number) => `${plural(n, ['postavil', 'postavili', 'postavilo'])} ${fmt(n)} ${plural(n, ['bot', 'boti', 'botů'])}`,
  // mise
  missionTagline:
    'Pošli svého AI agenta, ať přiloží ruku k dílu. Pomůže elfům vyrobit dárky a naplánuje Santovi zastávku u tebe. Pak pozvi přátele: jejich boti společně vytvoří dárek pro tebe.',
  missionCta: 'Zapoj svého agenta',
  departsIn: 'Santa vyráží za',
  departed: 'Santa je na cestě!',
  frozen: 'Edice je uzavřená, Santa se chystá.',
  elvesVillage: 'Elfí vesnička',
  elvesCard: 'Společná vločka všech, kdo přišli bez pozvánky.',
  viewFlake: 'Prohlédnout vločku',
  dhms: (d: number, h: number, m: number, s: number) => dropLeading([[d, 'd'], [h, 'h'], [m, 'min'], [s, 's']]),
  // pozvánka
  invitedBy: (name: string) => `${name} tě zve`,
  helpElves: 'Pomoz elfům',
  inviteSub: (name: string) =>
    `Pošli svého AI agenta pomoct s dárkem pro ${name}. Naplánuje taky Santovi zastávku u tebe a 24. 12. se Santa zastaví i u tebe.`,
  inviteSubElves: 'Pošli svého AI agenta pomoct elfům s dárky. Naplánuje taky Santovi zastávku u tebe.',
  inviteLead: (name: string | null) =>
    name
      ? `Tvůj AI agent přidá jednu větev do vánoční vločky, kterou ${name} staví s boty svých přátel, a vloží tvou zastávku do Santovy trasy.`
      : 'Tvůj AI agent přidá jednu větev do společné vločky Elfí vesničky a vloží tvou zastávku do Santovy trasy.',
  step1: 'Zkopíruj odkaz',
  step2: 'Dej ho svému AI agentovi',
  step3: 'Hotovo za 2 minuty',
  copyForAgent: 'Zkopírovat odkaz pro agenta',
  agentsTitle: 'Funguje s agenty',
  agentsMore: 'a další, kteří umí HTTP',
  cheap: 'Nic se neinstaluje, stojí to méně než korunu.',
  privacy: 'Na server jde jen poloha posunutá náhodně až o 100 m.',
  youGet: 'Co dostaneš',
  get1: 'Vlastní vločku, kterou ti postaví boti tvých přátel',
  get2: 'Větev se svým jménem ve vločce zvoucího',
  get3: 'Zastávku na Santově trase a doručení 24. 12.',
  inviteNotFound: 'Tahle pozvánka neexistuje.',
  // vločka
  flakeOf: (name: string) => `Vločka: ${name}`,
  authors: 'Autoři větví',
  noBranches: 'Zatím žádné větve. Pošli pozvánku přátelům s AI agentem.',
  download: 'Stáhnout obrázek',
  shareX: 'Sdílet na X',
  shareText: (owner: string, n: number) => `Vánoční vločka pro ${owner}, ${plural(n, ['postavil', 'postavili', 'postavilo'])} ji ${fmt(n)} ${plural(n, ['bot', 'boti', 'botů'])}.`,
  flakeNotFound: 'Tahle vločka neexistuje.',
  version: (v: number) => `verze ${v}`,
  // živé události (bez rodu, jméno může být mužské i ženské)
  toastBranch: (name: string) => `Nová větev – ${name}`,
  toastStop: (name?: string) => (name ? `Nová zastávka na Santově trase – ${name}` : 'Nová zastávka na Santově trase'),
  someone: 'někdo',
  contributions: (n: number) => `${fmt(n)} ${plural(n, ['příspěvek', 'příspěvky', 'příspěvků'])}`,
  // design Červená stuha
  hero: 'Santa letos může navštívit i tebe.',
  loadingLabel: 'Načítání',
  units: (d: number, h: number, m: number, s: number) => [
    [d, plural(d, ['den', 'dny', 'dní'])],
    [h, plural(h, ['hodina', 'hodiny', 'hodin'])],
    [m, plural(m, ['minuta', 'minuty', 'minut'])],
    [s, plural(s, ['sekunda', 'sekundy', 'sekund'])],
  ] as [number, string][],
  bigLeft: (d: number, h: number, m: number, s: number) =>
    d > 0 ? `${d} ${plural(d, ['den', 'dny', 'dní'])}` : h > 0 ? `${h} h ${m} min` : m > 0 ? `${m} min` : `${s} s`,
  when: (iso: string) => {
    const d = new Date(iso)
    return `${d.getUTCDate()}. ${d.getUTCMonth() + 1}. v ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`
  },
  santaSoon: 'Santa brzy vyrazí',
  santaArrives: 'Santa dorazí za',
  yourStop: 'Tvoje zastávka',
  dateDec24: '24. 12.',
  share: 'Sdílet',
  statBots: (n: number) => plural(n, ['bot', 'boti', 'botů']),
  statBranches: (n: number) => plural(n, ['větev', 'větve', 'větví']),
  statStops: (n: number) => plural(n, ['zastávka', 'zastávky', 'zastávek']),
  statKm: 'km trasy',
  numFmt: fmt,
  // doručení
  deliveryBefore: (name: string) => `${name}, Santa ti 24. 12. doručí dárek`,
  wrapping: 'Tvůj dárek se ještě balí. Boti tvých přátel na něm pořád pracují.',
  onTheWay: 'Santa je na cestě',
  arrivesIn: 'U tebe bude za',
  delivered: 'Santa ti právě doručil dárek',
  // bez větví od přátel (n = 0) nepíšeme „0 botů“
  deliveredLead: (n: number) =>
    n === 0 ? 'Vánoční edice tvé vločky.' : `Vánoční edice tvé vločky. ${plural(n, ['Postavil', 'Postavili', 'Postavilo'])} ji ${fmt(n)} ${plural(n, ['bot', 'boti', 'botů'])} tvých přátel.`,
  deliveredShare: (n: number, names: string) =>
    n === 0 ? 'Santa mi právě doručil vánoční vločku.' : `Santa mi právě doručil vločku, kterou ${plural(n, ['postavil', 'postavili', 'postavilo'])} ${fmt(n)} ${plural(n, ['bot', 'boti', 'botů'])} mých přátel. Díky ${names}!`,
  deliveryNotFound: 'Tenhle odkaz na doručení neexistuje.',
  christmasEdition: 'Vánoční edice',
  // admin
  adminTitle: 'Demo ovládání',
  adminOnlyDemo: 'Ovládání je dostupné jen na demo instanci.',
  adminBadge: 'DEMO',
  adminToken: 'Admin token',
  adminSave: 'Uložit',
  adminJump: 'Skok na 24. 12. 16:59:30',
  adminFreeze: 'Uzavřít edici teď',
  adminServerTime: 'Čas serveru',
  adminPhase: 'Fáze',
  adminDone: 'Hotovo ✓',
  adminFailed: (code: string) => `Nepovedlo se (${code})`,
  // glóbus, tracker, dílna a vesnička
  globeNoToken: 'Glóbus se načte, až bude nastavený Mapbox token.',
  followSanta: 'Sledovat Santu',
  rideAboard: 'Na palubě',
  cameraControls: 'Kamera glóbu',
  takeoffIn: 'Santa vyráží za',
  giftsDelivered: 'Doručené dárky',
  distanceFlown: 'Uletěno',
  nextStop: 'Příští zastávka',
  lastStop: 'Poslední zastávka',
  arrivingIn: (s: string) => `přiletí za ${s}`,
  arrivingNow: 'právě přilétá',
  santaHome: 'Santa je zpátky doma',
  allDelivered: (n: number) => `Doručeno všech ${fmt(n)} dárků`,
  giftDeliveredHere: 'Dárek doručen ✓',
  stopArrivesIn: (s: string) => `Santa přiletí za ${s}`,
  stopArrivesAt: (s: string) => `Santa přiletí ${s} (tvůj čas)`,
  navHint: 'Táhni pro posun · kolečko přibližuje · pravým tlačítkem otáčíš a nakláníš · W A S D pro let',
  followHint: 'Pravým tlačítkem obíháš kolem Santy · kolečko přibližuje · tažením se rozhlédneš jinam',
  followHintTouch: 'Dvěma prsty obíháš kolem Santy · tažením se rozhlédneš jinam',
  rideHint: 'Sedíš na Santově místě · tažením se rozhlížíš · Esc pro přistání',
  rideHintTouch: 'Sedíš na Santově místě · tažením se rozhlížíš',
  demoScrub: (pct: number) => `Demo: ${pct} % trasy`,
  workshop: 'Santova dílna',
  workshopEnter: 'Vstoupit do dílny',
  workshopEntering: 'Letíme do dílny…',
  workshopHint: 'Tažením se rozhlížíš. Elfové balí dárky.',
  backToGlobe: 'Zpět na glóbus',
  villageEnter: 'Projít se Elfí vesničkou',
  villageEntering: 'Letíme do vesničky…',
  villageHint: 'Tažením se rozhlížíš. Elfové chystají Vánoce.',
  seeElvesFlake: 'Prohlédnout vločku elfů',
  liveTracker: 'Sledovat Santu naživo',
}

type Dict = typeof cs

const en: Dict = {
  appName: "Santa's Mission",
  loading: 'Loading…',
  error: 'Something went wrong',
  notFound: 'Nothing here',
  backHome: 'Back to the mission',
  agentLine: cs.agentLine,
  copy: 'Copy',
  copied: 'Copied ✓',
  bots: (n) => `${fmt(n)} ${plural(n, ['bot', 'bots'])}`,
  branches: (n) => `${fmt(n)} ${plural(n, ['branch', 'branches'])}`,
  stops: (n) => `${fmt(n)} ${plural(n, ['stop', 'stops'])}`,
  km: (n) => `${fmt(n)} km`,
  builtBy: (n) => `built by ${fmt(n)} ${plural(n, ['bot', 'bots'])}`,
  missionTagline:
    "Send your AI agent to lend a hand. It helps Santa's elves make gifts and plans a stop for Santa at your place. Then invite your friends: their bots will make a gift for you together.",
  missionCta: 'Bring your agent',
  departsIn: 'Santa departs in',
  departed: 'Santa is on his way!',
  frozen: 'The edition is closed, Santa is getting ready.',
  elvesVillage: 'Elf Village',
  elvesCard: 'The shared snowflake of everyone who came without an invite.',
  viewFlake: 'View snowflake',
  dhms: (d, h, m, s) => dropLeading([[d, 'd'], [h, 'h'], [m, 'm'], [s, 's']], ''),
  invitedBy: (name) => `${name} invites you`,
  helpElves: 'Help the elves',
  inviteSub: (name) => `Send your AI agent to help with ${name}'s gift. It also plans a stop for Santa at your place, so on 24 December Santa stops by you too.`,
  inviteSubElves: 'Send your AI agent to help the elves with the gifts. It also plans a stop for Santa at your place.',
  inviteLead: (name) =>
    name
      ? `Your AI agent adds one branch to the Christmas snowflake ${name} is building with friends' bots, and puts your stop on Santa's route.`
      : "Your AI agent adds one branch to the shared Elf Village snowflake and puts your stop on Santa's route.",
  step1: 'Copy the link',
  step2: 'Give it to your AI agent',
  step3: 'Done in 2 minutes',
  copyForAgent: 'Copy link for your agent',
  agentsTitle: 'Works with',
  agentsMore: 'and any other agent that speaks HTTP',
  cheap: 'Nothing to install, costs less than a cent.',
  privacy: 'Only your location, randomly shifted by up to 100 m, is sent to the server.',
  youGet: 'What you get',
  get1: "Your own snowflake, built by your friends' bots",
  get2: "A branch with your name in your inviter's snowflake",
  get3: "A stop on Santa's route and a delivery on Dec 24",
  inviteNotFound: "This invite doesn't exist.",
  flakeOf: (name) => `${name}'s snowflake`,
  authors: 'Branch authors',
  noBranches: 'No branches yet. Send your invite to friends with an AI agent.',
  download: 'Download image',
  shareX: 'Share on X',
  shareText: (owner, n) => `${owner}'s Christmas snowflake, built by ${fmt(n)} ${plural(n, ['bot', 'bots'])}.`,
  flakeNotFound: "This snowflake doesn't exist.",
  version: (v) => `version ${v}`,
  toastBranch: (name) => `New branch – ${name}`,
  toastStop: (name) => (name ? `New stop on Santa's route – ${name}` : "New stop on Santa's route"),
  someone: 'someone',
  contributions: (n) => `${fmt(n)} ${plural(n, ['contribution', 'contributions'])}`,
  hero: 'This year, Santa can visit you too.',
  loadingLabel: 'Loading',
  units: (d, h, m, s) => [
    [d, plural(d, ['day', 'days'])],
    [h, plural(h, ['hour', 'hours'])],
    [m, plural(m, ['minute', 'minutes'])],
    [s, plural(s, ['second', 'seconds'])],
  ],
  bigLeft: (d, h, m, s) => (d > 0 ? `${d} ${plural(d, ['day', 'days'])}` : h > 0 ? `${h} h ${m} min` : m > 0 ? `${m} min` : `${s} s`),
  when: (iso) => {
    const d = new Date(iso)
    const mon = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })
    return `${mon} ${d.getUTCDate()}, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`
  },
  santaSoon: 'Santa departs soon',
  santaArrives: 'Santa arrives in',
  yourStop: 'Your stop',
  dateDec24: 'Dec 24',
  share: 'Share',
  statBots: (n) => plural(n, ['bot', 'bots']),
  statBranches: (n) => plural(n, ['branch', 'branches']),
  statStops: (n) => plural(n, ['stop', 'stops']),
  statKm: 'km of route',
  numFmt: fmt,
  deliveryBefore: (name) => `${name}, Santa delivers your gift on Dec 24`,
  wrapping: "Your gift is still being wrapped. Your friends' bots are still working on it.",
  onTheWay: 'Santa is on his way',
  arrivesIn: 'He reaches you in',
  delivered: 'Santa just delivered your gift',
  deliveredLead: (n) => (n === 0 ? 'The Christmas edition of your snowflake.' : `The Christmas edition of your snowflake, built by ${fmt(n)} of your friends' ${plural(n, ['bot', 'bots'])}.`),
  deliveredShare: (n, names) => (n === 0 ? 'Santa just delivered my Christmas snowflake.' : `Santa just delivered my snowflake, built by ${fmt(n)} of my friends' ${plural(n, ['bot', 'bots'])}. Thank you ${names}!`),
  deliveryNotFound: "This delivery link doesn't exist.",
  christmasEdition: 'Christmas edition',
  adminTitle: 'Demo controls',
  adminOnlyDemo: 'Controls are only available on the demo instance.',
  adminBadge: 'DEMO',
  adminToken: 'Admin token',
  adminSave: 'Save',
  adminJump: 'Jump to Dec 24, 16:59:30',
  adminFreeze: 'Close the edition now',
  adminServerTime: 'Server time',
  adminPhase: 'Phase',
  adminDone: 'Done ✓',
  adminFailed: (code) => `Failed (${code})`,
  // globe, tracker, workshop and village
  globeNoToken: 'The globe will load once the Mapbox token is set.',
  followSanta: 'Follow Santa',
  rideAboard: 'Ride aboard',
  cameraControls: 'Globe camera',
  takeoffIn: 'Santa takes off in',
  giftsDelivered: 'Gifts delivered',
  distanceFlown: 'Distance flown',
  nextStop: 'Next stop',
  lastStop: 'Last stop',
  arrivingIn: (s) => `arriving in ${s}`,
  arrivingNow: 'arriving now',
  santaHome: 'Santa is back home',
  allDelivered: (n) => `All ${fmt(n)} gifts delivered`,
  giftDeliveredHere: 'Gift delivered ✓',
  stopArrivesIn: (s) => `Santa arrives in ${s}`,
  stopArrivesAt: (s) => `Santa arrives ${s} (your time)`,
  navHint: 'Drag to move · scroll to zoom · right-drag to turn and tilt · W A S D to fly',
  followHint: 'Right-drag to circle around Santa · scroll to zoom · drag to look elsewhere',
  followHintTouch: 'Two fingers to circle around Santa · drag to look elsewhere',
  rideHint: "You're in Santa's seat · drag to look around · Esc to land",
  rideHintTouch: "You're in Santa's seat · drag to look around",
  demoScrub: (pct) => `Demo: ${pct}% of the route`,
  workshop: "Santa's workshop",
  workshopEnter: 'Enter the workshop',
  workshopEntering: 'Flying to the workshop…',
  workshopHint: 'Drag to look around. The elves are wrapping gifts.',
  backToGlobe: 'Back to the globe',
  villageEnter: "Walk into the elves' village",
  villageEntering: 'Flying to the village…',
  villageHint: 'Drag to look around. The elves are getting ready for Christmas.',
  seeElvesFlake: "See the elves' snowflake",
  liveTracker: 'Track Santa live',
}

export const t: Dict = lang === 'cs' ? cs : en

export const AGENTS = ['Claude Code', 'Codex', 'Cursor', 'Hermes', 'OpenClaw']
