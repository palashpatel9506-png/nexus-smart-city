import * as THREE from 'three';
import type { CityNode, CityRoad } from '../../types/city';
import { getRoadStatus } from '../../simulation/cityGenerator';

export interface RoadMeshEntry {
  roadId: string;
  asphaltMesh: THREE.Mesh;
  statusStripMesh: THREE.Mesh;
  blockedBarMesh: THREE.Mesh;
  heatCurtainMesh: THREE.Mesh;
}

const STATUS_STRIP_COLORS = {
  normal: new THREE.Color('#10b981'),
  busy: new THREE.Color('#fbbf24'),
  heavy: new THREE.Color('#fb7185'),
  blocked: new THREE.Color('#ef4444'),
  emergency: new THREE.Color('#38bdf8'),
};

const ASPHALT_COLORS = {
  normal: new THREE.Color('#1e2c3f'),
  busy: new THREE.Color('#2c2820'),
  heavy: new THREE.Color('#351e26'),
  blocked: new THREE.Color('#47131a'),
  emergency: new THREE.Color('#12364d'),
};

export function buildRoadMeshes(
  roads: CityRoad[],
  nodes: Record<string, CityNode>
): { group: THREE.Group; entries: Record<string, RoadMeshEntry>; pickables: THREE.Object3D[] } {
  const group = new THREE.Group();
  const entries: Record<string, RoadMeshEntry> = {};
  const pickables: THREE.Object3D[] = [];

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

  for (const road of roads) {
    const a = nodes[road.from];
    const b = nodes[road.to];
    if (!a || !b) continue;

    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const cx = (a.x + b.x) / 2;
    const cz = (a.z + b.z) / 2;

    const width =
      road.roadClass === 'highway'
        ? 3.2
        : road.roadClass === 'bridge'
        ? 2.95
        : road.roadClass === 'arterial'
        ? 2.45
        : 1.85;

    const asphaltMat = new THREE.MeshStandardMaterial({
      color: ASPHALT_COLORS.normal.clone(),
      roughness: 0.72,
      metalness: 0.22,
    });
    const asphaltMesh = new THREE.Mesh(unitBoxGeo, asphaltMat);
    asphaltMesh.scale.set(width, road.roadClass === 'bridge' ? 0.42 : 0.16, len);
    asphaltMesh.position.set(cx, road.roadClass === 'bridge' ? 0.24 : 0.09, cz);
    asphaltMesh.rotation.y = angle;
    asphaltMesh.userData = { entityType: 'road', entityId: road.id };
    group.add(asphaltMesh);
    pickables.push(asphaltMesh);

    const stripMat = new THREE.MeshBasicMaterial({
      color: STATUS_STRIP_COLORS.normal.clone(),
      transparent: true,
      opacity: 0.85,
    });
    const statusStripMesh = new THREE.Mesh(unitBoxGeo, stripMat);
    statusStripMesh.scale.set(width * 0.24, 0.07, Math.max(0.5, len - 0.8));
    statusStripMesh.position.set(cx, road.roadClass === 'bridge' ? 0.48 : 0.19, cz);
    statusStripMesh.rotation.y = angle;
    group.add(statusStripMesh);

    // Hazard block barrier across midpoint (visible only when blocked)
    const blockedMat = new THREE.MeshBasicMaterial({
      color: '#f43f5e',
      transparent: true,
      opacity: 0.95,
    });
    const blockedBarMesh = new THREE.Mesh(unitBoxGeo, blockedMat);
    blockedBarMesh.scale.set(width * 1.45, 0.65, 1.0);
    blockedBarMesh.position.set(cx, 0.5, cz);
    blockedBarMesh.rotation.y = angle;
    blockedBarMesh.visible = road.blocked;
    group.add(blockedBarMesh);

    // Translucent vertical traffic density heat ribbon
    const heatMat = new THREE.MeshBasicMaterial({
      color: '#2dd4bf',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const heatCurtainMesh = new THREE.Mesh(unitBoxGeo, heatMat);
    heatCurtainMesh.scale.set(width * 0.68, 1.0, Math.max(0.5, len - 1.2));
    heatCurtainMesh.position.set(cx, 0.75, cz);
    heatCurtainMesh.rotation.y = angle;
    heatCurtainMesh.visible = false;
    group.add(heatCurtainMesh);

    entries[road.id] = {
      roadId: road.id,
      asphaltMesh,
      statusStripMesh,
      blockedBarMesh,
      heatCurtainMesh,
    };
  }

  return { group, entries, pickables };
}

export function updateRoadMeshes(
  roads: CityRoad[],
  entries: Record<string, RoadMeshEntry>,
  selectedRoadId: string | null,
  hoveredRoadId: string | null,
  showTrafficOverlay: boolean,
  pulsePhase: number
): void {
  for (const road of roads) {
    const entry = entries[road.id];
    if (!entry) continue;

    const status = getRoadStatus(road);
    const isSelected = road.id === selectedRoadId;
    const isHovered = road.id === hoveredRoadId;

    const asphaltMat = entry.asphaltMesh.material as THREE.MeshStandardMaterial;
    const stripMat = entry.statusStripMesh.material as THREE.MeshBasicMaterial;

    asphaltMat.color.copy(ASPHALT_COLORS[status]);
    stripMat.color.copy(STATUS_STRIP_COLORS[status]);

    if (isSelected) {
      asphaltMat.emissive.set('#0284c7');
      asphaltMat.emissiveIntensity = 0.75;
      stripMat.color.set('#7dd3fc');
      stripMat.opacity = 1;
    } else if (isHovered) {
      asphaltMat.emissive.set('#0369a1');
      asphaltMat.emissiveIntensity = 0.5;
      stripMat.opacity = 1;
    } else {
      asphaltMat.emissive.set('#000000');
      asphaltMat.emissiveIntensity = 0;
      if (status === 'emergency') {
        stripMat.opacity = 0.72 + 0.28 * Math.sin(pulsePhase * 6);
      } else if (status === 'heavy') {
        stripMat.opacity = 0.84 + 0.16 * Math.sin(pulsePhase * 3);
      } else if (status === 'normal') {
        stripMat.opacity = 0.52 + road.trafficDensity * 0.35;
      } else {
        stripMat.opacity = 0.92;
      }
    }

    entry.blockedBarMesh.visible = road.blocked;
    if (road.blocked) {
      const bMat = entry.blockedBarMesh.material as THREE.MeshBasicMaterial;
      bMat.opacity = 0.65 + 0.35 * Math.abs(Math.sin(pulsePhase * 5));
    }

    entry.heatCurtainMesh.visible = showTrafficOverlay && !road.blocked;
    if (entry.heatCurtainMesh.visible) {
      const h = 0.4 + road.trafficDensity * 2.8;
      entry.heatCurtainMesh.scale.y = h;
      entry.heatCurtainMesh.position.y = 0.22 + h * 0.5;
      const hMat = entry.heatCurtainMesh.material as THREE.MeshBasicMaterial;
      if (road.trafficDensity >= 0.72) hMat.color.set('#fb7185');
      else if (road.trafficDensity >= 0.42) hMat.color.set('#fbbf24');
      else hMat.color.set('#2dd4bf');
      hMat.opacity = 0.22 + road.trafficDensity * 0.3;
    }
  }
}
