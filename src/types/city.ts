export type RoadStatus = 'normal' | 'busy' | 'heavy' | 'blocked' | 'emergency';

export type RoadClass = 'highway' | 'arterial' | 'street' | 'bridge';

export type DistrictId =
  | 'CORE'
  | 'NORTH_MED'
  | 'TECH_PARK'
  | 'HARBOR'
  | 'INDUSTRIAL'
  | 'GREENBELT';

export type IntersectionFacility =
  | 'none'
  | 'hospital'
  | 'fire_station'
  | 'police_hq'
  | 'transit_hub';

export interface CityNode {
  id: string;
  label: string;
  x: number;
  z: number;
  district: DistrictId;
  hasTrafficLight: boolean;
  lightPhase: 'NS_GREEN' | 'EW_GREEN';
  lightTimer: number;
  facility: IntersectionFacility;
  neighborRoadIds: string[];
}

export interface CityRoad {
  id: string;
  name: string;
  from: string;
  to: string;
  roadClass: RoadClass;
  lanes: number;
  speedLimitKmh: number;
  lengthKm: number;
  trafficDensity: number; // 0.0 -> 1.0
  baseDensity: number;
  blocked: boolean;
  isEmergencyCorridor: boolean;
  district: DistrictId;
  history: number[]; // rolling density samples 0..1 for Analytics
}

export interface CityBuilding {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  district: DistrictId;
  kind: 'tower' | 'midrise' | 'facility' | 'warehouse';
}

export interface CityZone {
  id: DistrictId;
  name: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  kind: 'district' | 'park' | 'water';
}

export type VehicleKind = 'car' | 'ambulance' | 'fire' | 'police';

export type EmergencyStatus = 'PATROL' | 'DISPATCHED' | 'EN_ROUTE' | 'AT_SCENE' | 'RETURNING';

export interface Vehicle {
  id: string;
  callsign: string;
  kind: VehicleKind;
  currentNodeId: string;
  targetNodeId: string;
  roadId: string;
  progress: number; // 0..1 along current road
  direction: 1 | -1; // 1 = from->to, -1 = to->from
  speedKmh: number;
  maxSpeedKmh: number;
  // Emergency & routed fields
  status: EmergencyStatus;
  routeNodes: string[];
  routeRoadIds: string[];
  routeIndex: number;
  destinationNodeId: string | null;
  assignedIncidentId: string | null;
  etaSeconds: number;
  distanceTraveledKm: number;
}

export type IncidentSeverity = 'CRITICAL' | 'HIGH' | 'MODERATE';

export type IncidentType = 'COLLISION' | 'MEDICAL' | 'FIRE' | 'HAZARD';

export interface Incident {
  id: string;
  code: string;
  type: IncidentType;
  severity: IncidentSeverity;
  nodeId: string;
  roadId: string;
  locationLabel: string;
  createdAtSimSec: number;
  assignedUnitId: string | null;
  resolved: boolean;
  responseProgress: number; // 0..1 once unit reaches scene
}

export type AlgorithmType = 'astar' | 'dijkstra' | 'bfs';

export interface AlgorithmResult {
  algorithm: AlgorithmType;
  startNodeId: string;
  endNodeId: string;
  visitedOrder: string[];
  exploredEdges: Array<{ from: string; to: string; roadId: string }>;
  pathNodes: string[];
  pathRoadIds: string[];
  nodesExplored: number;
  pathLengthKm: number;
  estimatedTimeSec: number;
  executionTimeMs: number;
  memoryPeakNodes: number;
  reachable: boolean;
}

export interface AlgorithmPlaybackState {
  active: boolean;
  result: AlgorithmResult | null;
  revealedCount: number;
  complete: boolean;
  vehicleId: string | null;
}

export type EventCategory = 'TRAFFIC' | 'DISPATCH' | 'ROUTING' | 'INCIDENT' | 'NETWORK' | 'SYSTEM';

export interface LiveEvent {
  id: string;
  simTimeStr: string;
  category: EventCategory;
  title: string;
  detail: string;
  severity: 'info' | 'warn' | 'critical' | 'success';
}

export type InteractionMode =
  | 'select'
  | 'block_road'
  | 'spawn_accident'
  | 'boost_traffic'
  | 'set_route';

export type ViewMode = 'operations' | 'analytics' | 'compare';

export type SelectionTarget =
  | { type: 'road'; id: string }
  | { type: 'vehicle'; id: string }
  | { type: 'incident'; id: string }
  | { type: 'node'; id: string }
  | null;

export interface CitySnapshot {
  nodes: Record<string, CityNode>;
  nodeList: CityNode[];
  roads: Record<string, CityRoad>;
  roadList: CityRoad[];
  buildings: CityBuilding[];
  zones: CityZone[];
  vehicles: Vehicle[];
  incidents: Incident[];
  events: LiveEvent[];
  simTimeSec: number;
  avgSpeedKmh: number;
  avgTrafficDensity: number;
  congestedRoadCount: number;
  blockedRoadCount: number;
  activeIncidentCount: number;
  systemHealthPct: number;
  citywideFlowHistory: Array<{ timeLabel: string; density: number; avgSpeed: number; incidents: number }>;
  avgResponseTimeSec: number;
  avgRouteLengthKm: number;
  algoBenchmarks: {
    dijkstra: { avgNodes: number; avgMs: number; runs: number };
    astar: { avgNodes: number; avgMs: number; runs: number };
    bfs: { avgNodes: number; avgMs: number; runs: number };
  };
}
