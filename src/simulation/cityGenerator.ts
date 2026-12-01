import type {
  CityBuilding,
  CityNode,
  CityRoad,
  CityZone,
  DistrictId,
  IntersectionFacility,
  RoadClass,
  RoadStatus,
  Vehicle,
  Incident,
} from '../types/city';

export const WORLD_TO_KM = 0.028; // 1 world unit = 28m => ~6.2km x 4.4km metro grid

export function getRoadStatus(road: CityRoad): RoadStatus {
  if (road.blocked) return 'blocked';
  if (road.isEmergencyCorridor) return 'emergency';
  if (road.trafficDensity >= 0.72) return 'heavy';
  if (road.trafficDensity >= 0.42) return 'busy';
  return 'normal';
}

export function getEffectiveSpeedKmh(road: CityRoad): number {
  if (road.blocked) return 0;
  const factor = Math.max(0.14, 1 - 0.82 * Math.pow(road.trafficDensity, 1.35));
  return Math.max(8, road.speedLimitKmh * factor);
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function getDistrictAt(col: number, row: number): DistrictId {
  if (row === 5) return 'HARBOR';
  if (col >= 1 && col <= 2 && row >= 1 && row <= 2) return 'GREENBELT';
  if (col >= 3 && col <= 5 && row >= 1 && row <= 3) return 'CORE';
  if (col >= 6 && row >= 1 && row <= 4) return 'TECH_PARK';
  if (col >= 2 && col <= 5 && row === 0) return 'NORTH_MED';
  return 'INDUSTRIAL';
}

const STREET_NAMES_H: string[] = [
  'North Ring Rd',
  'Hospital Way',
  'Central Pkwy',
  'MG Road',
  'South Ring Rd',
  'Harbor Quay',
];

const STREET_NAMES_V: string[] = [
  'West Ring Rd',
  'Foundry Ave',
  'Sector 14 Ave',
  'Civic Spine',
  'Nexus Blvd',
  'Station Blvd',
  'East Ring Rd',
  'Tech Corridor',
  'Perimeter Hwy',
];

export function generateCityData(): {
  nodes: Record<string, CityNode>;
  roads: Record<string, CityRoad>;
  buildings: CityBuilding[];
  zones: CityZone[];
  vehicles: Vehicle[];
  incidents: Incident[];
} {
  const rand = seededRandom(42019);

  // 9 cols x 6 rows (54 main intersections) + 4 expressway interchange nodes
  const cols = 9;
  const rows = 6;
  const xCoords = [-96, -72, -48, -24, 0, 24, 48, 72, 96];
  // River channel sits between row 4 (z=26) and row 5 (z=58)
  const zCoords = [-62, -38, -14, 10, 32, 62];

  const nodes: Record<string, CityNode> = {};
  const roads: Record<string, CityRoad> = {};

  const facilityMap: Record<string, IntersectionFacility> = {
    'N_3_0': 'hospital',
    'N_6_2': 'hospital',
    'N_1_3': 'fire_station',
    'N_7_4': 'fire_station',
    'N_4_2': 'police_hq',
    'N_4_5': 'police_hq',
    'N_5_3': 'transit_hub',
  };

  const labelOverrides: Record<string, string> = {
    'N_3_0': 'North Trauma Ctr',
    'N_6_2': 'East Med Hub',
    'N_1_3': 'Fire Station FD-01',
    'N_7_4': 'Fire Station FD-04',
    'N_4_2': 'Nexus Central HQ',
    'N_4_5': 'Harbor Precinct',
    'N_5_3': 'MG Central Hub',
    'N_2_3': 'Sector 14 Junction',
    'N_4_4': 'Civic Span North',
    'N_2_4': 'Harbor Bridge North',
    'N_7_3': 'Tech Viaduct Plaza',
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = `N_${c}_${r}`;
      const district = getDistrictAt(c, r);
      // Slight organic jitter on outer nodes while keeping arterial grid readable
      const jitterX = c === 0 || c === cols - 1 ? 0 : (rand() - 0.5) * 2.2;
      const jitterZ = r >= 4 ? 0 : (rand() - 0.5) * 1.8;
      const x = Number((xCoords[c] + jitterX).toFixed(2));
      const z = Number((zCoords[r] + jitterZ).toFixed(2));
      const hasLight = (c + r) % 2 === 0 || c === 4 || r === 3;

      nodes[id] = {
        id,
        label: labelOverrides[id] ?? `${district.slice(0, 4)}-${c}${r}`,
        x,
        z,
        district,
        hasTrafficLight: hasLight,
        lightPhase: (c + r) % 2 === 0 ? 'NS_GREEN' : 'EW_GREEN',
        lightTimer: rand() * 14,
        facility: facilityMap[id] ?? 'none',
        neighborRoadIds: [],
      };
    }
  }

  let roadSeq = 1;
  const addRoad = (
    fromId: string,
    toId: string,
    name: string,
    roadClass: RoadClass,
    baseDensity: number
  ) => {
    const a = nodes[fromId];
    const b = nodes[toId];
    if (!a || !b) return;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const distUnits = Math.hypot(dx, dz);
    const lengthKm = Number((distUnits * WORLD_TO_KM).toFixed(2));
    const speedLimitKmh =
      roadClass === 'highway'
        ? 80
        : roadClass === 'bridge'
        ? 65
        : roadClass === 'arterial'
        ? 55
        : 40;
    const lanes = roadClass === 'highway' ? 4 : roadClass === 'arterial' || roadClass === 'bridge' ? 3 : 2;
    const id = `R_${roadSeq++}`;

    const history: number[] = [];
    let hVal = baseDensity;
    for (let i = 0; i < 24; i++) {
      hVal = Math.max(0.06, Math.min(0.95, hVal + (rand() - 0.48) * 0.14));
      history.push(Number(hVal.toFixed(2)));
    }

    const road: CityRoad = {
      id,
      name,
      from: fromId,
      to: toId,
      roadClass,
      lanes,
      speedLimitKmh,
      lengthKm,
      trafficDensity: baseDensity,
      baseDensity,
      blocked: false,
      isEmergencyCorridor: false,
      district: a.district,
      history,
    };

    roads[id] = road;
    a.neighborRoadIds.push(id);
    b.neighborRoadIds.push(id);
  };

  // Horizontal roads
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 1; c++) {
      // Skip one link inside Greenbelt park for organic park feel
      if (r === 1 && c === 1) continue;

      const isHighway = r === 0 || r === 4;
      const isArterial = r === 2 || r === 3 || r === 5;
      const roadClass: RoadClass = isHighway ? 'highway' : isArterial ? 'arterial' : 'street';
      const baseName = STREET_NAMES_H[r] ?? `Cross Ave ${r}`;
      const suffix = c < 3 ? 'W' : c > 5 ? 'E' : 'Ctr';
      const density =
        r === 3 && c >= 2 && c <= 5
          ? 0.62 + rand() * 0.16 // MG Road busy core
          : r === 0
          ? 0.28 + rand() * 0.18
          : 0.15 + rand() * 0.34;
      addRoad(`N_${c}_${r}`, `N_${c + 1}_${r}`, `${baseName} ${suffix}`, roadClass, Number(density.toFixed(2)));
    }
  }

  // Vertical roads (note: between row 4 and row 5 is the Harbor River -> only 3 bridges!)
  const bridgeCols = new Set([2, 4, 7]);
  const bridgeNames: Record<number, string> = {
    2: 'Harbor Bridge',
    4: 'Civic Span',
    7: 'Tech Viaduct',
  };

  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows - 1; r++) {
      // Skip crossing river unless it's one of the 3 bridges
      if (r === 4 && !bridgeCols.has(c)) continue;
      // Skip inner Greenbelt link
      if (c === 1 && r === 1) continue;

      const isBridge = r === 4;
      const isHighway = c === 0 || c === 8;
      const isArterial = c === 2 || c === 4 || c === 7;
      const roadClass: RoadClass = isBridge
        ? 'bridge'
        : isHighway
        ? 'highway'
        : isArterial
        ? 'arterial'
        : 'street';

      const name = isBridge
        ? bridgeNames[c]
        : `${STREET_NAMES_V[c] ?? `Meridian ${c}`} S${r + 1}`;
      const density = isBridge
        ? 0.48 + rand() * 0.25
        : c === 4 && r >= 1 && r <= 3
        ? 0.54 + rand() * 0.22
        : 0.14 + rand() * 0.36;

      addRoad(`N_${c}_${r}`, `N_${c}_${r + 1}`, name, roadClass, Number(density.toFixed(2)));
    }
  }

  // Strategic diagonal expressway / bypass links for non-grid realism
  addRoad('N_0_1', 'N_1_0', 'NW Ring Ramp', 'highway', 0.26);
  addRoad('N_7_0', 'N_8_1', 'NE Ring Ramp', 'highway', 0.29);
  addRoad('N_3_2', 'N_4_3', 'Nexus Diagonal', 'arterial', 0.45);
  addRoad('N_5_1', 'N_6_2', 'Tech Link Expressway', 'arterial', 0.34);

  // Zones (Districts, Greenbelt Park, Harbor Canal)
  const zones: CityZone[] = [
    { id: 'GREENBELT', name: 'CENTRAL RESERVE', x: -60, z: -26, width: 44, depth: 44, kind: 'park' },
    { id: 'HARBOR', name: 'HARBOR CHANNEL', x: 0, z: 47, width: 224, depth: 15, kind: 'water' },
    { id: 'CORE', name: 'CENTRAL CORE', x: 0, z: -4, width: 72, depth: 56, kind: 'district' },
    { id: 'NORTH_MED', name: 'NORTH MED CAMPUS', x: -12, z: -50, width: 92, depth: 22, kind: 'district' },
    { id: 'TECH_PARK', name: 'TECH CORRIDOR', x: 72, z: -4, width: 46, depth: 68, kind: 'district' },
    { id: 'INDUSTRIAL', name: 'WEST LOGISTICS', x: -84, z: 12, width: 24, depth: 44, kind: 'district' },
  ];

  // Procedural low-poly architectural blocks tucked cleanly inside each city block
  const buildings: CityBuilding[] = [];
  let bIdx = 1;
  for (let r = 0; r < rows - 1; r++) {
    if (r === 4) continue; // river channel
    for (let c = 0; c < cols - 1; c++) {
      // Leave Greenbelt Park open with only 2 small civic pavilions
      const isPark = c === 1 && (r === 1 || r === 2);
      const cellCenterX = (xCoords[c] + xCoords[c + 1]) / 2;
      const cellCenterZ = (zCoords[r] + zCoords[r + 1]) / 2;
      const district = getDistrictAt(c, r);

      if (isPark) {
        buildings.push({
          id: `B_${bIdx++}`,
          x: cellCenterX + 3,
          z: cellCenterZ - 2,
          width: 4.5,
          depth: 4.5,
          height: 1.4,
          district: 'GREENBELT',
          kind: 'facility',
        });
        continue;
      }

      const subCount = district === 'CORE' || district === 'TECH_PARK' ? 4 : 3;
      const offsets = [
        [-5.2, -4.6],
        [5.2, -4.6],
        [-5.2, 4.6],
        [5.2, 4.6],
      ];

      for (let i = 0; i < subCount; i++) {
        const [ox, oz] = offsets[i];
        const w = 5.2 + rand() * 3.4;
        const d = 4.6 + rand() * 3.2;
        let height = 2.4 + rand() * 4.5;
        let kind: CityBuilding['kind'] = 'midrise';

        if (district === 'CORE') {
          height = 6.5 + rand() * 14.5;
          kind = height > 12 ? 'tower' : 'midrise';
        } else if (district === 'TECH_PARK') {
          height = 5.0 + rand() * 10.5;
          kind = height > 10 ? 'tower' : 'midrise';
        } else if (district === 'NORTH_MED') {
          height = 3.2 + rand() * 5.2;
          kind = 'facility';
        } else if (district === 'INDUSTRIAL') {
          height = 1.8 + rand() * 2.6;
          kind = 'warehouse';
        }

        buildings.push({
          id: `B_${bIdx++}`,
          x: Number((cellCenterX + ox + (rand() - 0.5) * 1.1).toFixed(2)),
          z: Number((cellCenterZ + oz + (rand() - 0.5) * 1.1).toFixed(2)),
          width: Number(w.toFixed(2)),
          depth: Number(d.toFixed(2)),
          height: Number(height.toFixed(2)),
          district,
          kind,
        });
      }
    }
  }

  const roadList = Object.values(roads);

  // Spawn initial civilian traffic
  const vehicles: Vehicle[] = [];
  for (let i = 1; i <= 48; i++) {
    const road = roadList[Math.floor(rand() * roadList.length)];
    const dir: 1 | -1 = rand() > 0.5 ? 1 : -1;
    vehicles.push({
      id: `CAR_${i}`,
      callsign: `CIV-${String(i).padStart(3, '0')}`,
      kind: 'car',
      currentNodeId: dir === 1 ? road.from : road.to,
      targetNodeId: dir === 1 ? road.to : road.from,
      roadId: road.id,
      progress: rand(),
      direction: dir,
      speedKmh: getEffectiveSpeedKmh(road),
      maxSpeedKmh: 65,
      status: 'PATROL',
      routeNodes: [],
      routeRoadIds: [],
      routeIndex: 0,
      destinationNodeId: null,
      assignedIncidentId: null,
      etaSeconds: 0,
      distanceTraveledKm: Number((rand() * 18).toFixed(1)),
    });
  }

  // Helper to place emergency unit cleanly at a station node
  const spawnEmergency = (
    id: string,
    callsign: string,
    kind: 'ambulance' | 'fire' | 'police',
    startNodeId: string
  ): Vehicle => {
    const startNode = nodes[startNodeId];
    const firstRoadId = startNode.neighborRoadIds[0];
    const firstRoad = roads[firstRoadId];
    const dir: 1 | -1 = firstRoad.from === startNodeId ? 1 : -1;
    return {
      id,
      callsign,
      kind,
      currentNodeId: startNodeId,
      targetNodeId: dir === 1 ? firstRoad.to : firstRoad.from,
      roadId: firstRoad.id,
      progress: 0.1,
      direction: dir,
      speedKmh: 58,
      maxSpeedKmh: kind === 'ambulance' ? 92 : kind === 'police' ? 96 : 82,
      status: 'PATROL',
      routeNodes: [],
      routeRoadIds: [],
      routeIndex: 0,
      destinationNodeId: null,
      assignedIncidentId: null,
      etaSeconds: 0,
      distanceTraveledKm: 0,
    };
  };

  vehicles.push(
    spawnEmergency('AMB_17', 'Unit A-17', 'ambulance', 'N_3_0'),
    spawnEmergency('AMB_04', 'Unit A-04', 'ambulance', 'N_6_2'),
    spawnEmergency('AMB_22', 'Unit A-22', 'ambulance', 'N_4_5'),
    spawnEmergency('FIRE_09', 'Engine F-09', 'fire', 'N_1_3'),
    spawnEmergency('FIRE_12', 'Engine F-12', 'fire', 'N_7_4'),
    spawnEmergency('POL_31', 'Unit P-31', 'police', 'N_4_2'),
    spawnEmergency('POL_08', 'Unit P-08', 'police', 'N_2_3'),
    spawnEmergency('POL_19', 'Unit P-19', 'police', 'N_6_4')
  );

  // Seed one initial active incident so command center immediately shows live emergency ops
  const incidentRoad =
    roadList.find((r) => r.from === 'N_5_3' || r.to === 'N_5_3') ?? roadList[18];
  const initialIncident: Incident = {
    id: 'INC_101',
    code: 'INC-101',
    type: 'COLLISION',
    severity: 'HIGH',
    nodeId: 'N_5_3',
    roadId: incidentRoad.id,
    locationLabel: 'MG Central Hub',
    createdAtSimSec: 52320,
    assignedUnitId: 'AMB_17',
    resolved: false,
    responseProgress: 0,
  };

  return {
    nodes,
    roads,
    buildings,
    zones,
    vehicles,
    incidents: [initialIncident],
  };
}
