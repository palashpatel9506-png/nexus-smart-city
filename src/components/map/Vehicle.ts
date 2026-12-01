import * as THREE from 'three';
import type { CityNode, Vehicle } from '../../types/city';

const CIVILIAN_PALETTE = [
  { body: '#cbd5e1', cabin: '#f1f5f9' }, // pearl silver
  { body: '#60a5fa', cabin: '#bae6fd' }, // sky sedan
  { body: '#f59e0b', cabin: '#fde68a' }, // city cab amber
  { body: '#2dd4bf', cabin: '#99f6e4' }, // electric teal
  { body: '#94a3b8', cabin: '#e2e8f0' }, // slate metallic
];

export function computeVehicleWorldTransform(
  vehicle: Vehicle,
  nodes: Record<string, CityNode>
): { x: number; z: number; angle: number } | null {
  const from = nodes[vehicle.currentNodeId];
  const to = nodes[vehicle.targetNodeId];
  if (!from || !to) return null;

  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz) || 1;
  // Right-hand lane offset perpendicular to heading
  const perpX = -dz / len;
  const perpZ = dx / len;
  const laneOffset = vehicle.kind === 'car' ? 0.44 : 0.54;

  const x = from.x + dx * vehicle.progress + perpX * laneOffset;
  const z = from.z + dz * vehicle.progress + perpZ * laneOffset;
  const angle = Math.atan2(dx, dz);

  return { x, z, angle };
}

export function buildCivilianVehicleMesh(vehicle: Vehicle): THREE.Group {
  const group = new THREE.Group();
  group.userData = { entityType: 'vehicle', entityId: vehicle.id };

  // Deterministic lively vehicle finish based on vehicle id
  const hash = vehicle.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const swatch = CIVILIAN_PALETTE[hash % CIVILIAN_PALETTE.length];

  const bodyGeo = new THREE.BoxGeometry(0.72, 0.34, 1.32);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: swatch.body,
    roughness: 0.35,
    metalness: 0.45,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.36;
  body.userData = { entityType: 'vehicle', entityId: vehicle.id };
  group.add(body);

  const cabinGeo = new THREE.BoxGeometry(0.56, 0.22, 0.68);
  const cabinMat = new THREE.MeshStandardMaterial({
    color: swatch.cabin,
    roughness: 0.25,
    metalness: 0.55,
  });
  const cabin = new THREE.Mesh(cabinGeo, cabinMat);
  cabin.position.set(0, 0.58, -0.05);
  cabin.userData = { entityType: 'vehicle', entityId: vehicle.id };
  group.add(cabin);

  // Warm forward headlights & ruby taillights
  const headGeo = new THREE.BoxGeometry(0.52, 0.09, 0.08);
  const headMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  const head = new THREE.Mesh(headGeo, headMat);
  head.position.set(0, 0.36, 0.66);
  group.add(head);

  const tailGeo = new THREE.BoxGeometry(0.5, 0.08, 0.08);
  const tailMat = new THREE.MeshBasicMaterial({ color: '#f43f5e' });
  const tail = new THREE.Mesh(tailGeo, tailMat);
  tail.position.set(0, 0.36, -0.66);
  group.add(tail);

  return group;
}
