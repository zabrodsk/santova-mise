// Tvary dat podle docs/plan/00-kontrakt.md, sekce 6. Neměnit bez změny kontraktu.

export type Phase = 'preparing' | 'frozen' | 'departed'

/** [id, lat, lon] */
export type RouteStop = [string, number, number]

export interface Route {
  version: number
  lengthKm: number
  stops: RouteStop[]
}

export interface Mission {
  phase: Phase
  now: string
  departureAt: string
  demo: boolean
  counts: { participants: number; branches: number; stops: number }
  route: Route
}

export interface Person {
  name: string
  xHandle?: string | null
}

/** [x1, y1, x2, y2, w, kind]; kind 0 kmen, 1 bodlinka, 2 zakončení */
export type Seg = [number, number, number, number, number, number]

export interface FlakeBranch {
  id: string
  author: Person | null
  acceptedAt: string | null
  segs: Seg[]
}

export interface Flake {
  flakeId: string
  owner: Person | null
  version: number
  maxRadius: number
  branches: FlakeBranch[]
}

export interface Invite {
  code: string
  inviter: Person | null
  flakeId: string
  isRoot: boolean
}

export type EventType = 'branch_added' | 'stop_inserted' | 'joined'

export interface MissionEvent {
  seq: number
  type: EventType
  at: string
  flakeId?: string
  branchId?: string
  stopId?: string
  name?: string
}

export interface EventsResponse {
  seq: number
  events: MissionEvent[]
}

export interface Delivery {
  participant: { name: string }
  phase: Phase
  departureAt: string
  edition: Flake
  stop: { id: string; lat: number; lon: number }
  route: Route
  arrivalAt: string
}
