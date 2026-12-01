import * as THREE from 'three';
import type { CityNode, Incident } from '../../types/city';

export interface IncidentMeshEntry {
  incidentId: string;
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  beaconCone: THREE.Mesh;
}

export function buildIncidentMarker(
  incident: Incident,
  node: CityNode
): IncidentMeshEntry {
  const group = new THREE.Group();
  group.position.set(node.x, 0.28, node.z);
  group.userData = { entityType: 'incident', entityId: incident.id };

  const color = incident.severity === 'CRITICAL' ? '#ef4444' : '#f59e0b';

  const outerGeo = new THREE.RingGeometry(2.0, 2.5, 32);
  const outerMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  const outerRing = new THREE.Mesh(outerGeo, outerMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.userData = { entityType: 'incident', entityId: incident.id };
  group.add(outerRing);

  const innerGeo = new THREE.RingGeometry(0.9, 1.35, 24);
  const innerMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const innerRing = new THREE.Mesh(innerGeo, innerMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.userData = { entityType: 'incident', entityId: incident.id };
  group.add(innerRing);

  const spireGeo = new THREE.ConeGeometry(0.75, 4.4, 4);
  const spireMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.75,
  });
  const beaconCone = new THREE.Mesh(spireGeo, spireMat);
  beaconCone.position.y = 3.1;
  beaconCone.rotation.x = Math.PI; // inverted tactical diamond pointer
  beaconCone.userData = { entityType: 'incident', entityId: incident.id };
  group.add(beaconCone);

  return {
    incidentId: incident.id,
    group,
    outerRing,
    innerRing,
    beaconCone,
  };
}

export function animateIncidentMarker(
  entry: IncidentMeshEntry,
  isSelected: boolean,
  elapsed: number
): void {
  const wave = (elapsed * 1.1) % 1;
  const outerScale = 0.8 + wave * 1.35;
  entry.outerRing.scale.set(outerScale, outerScale, 1);
  (entry.outerRing.material as THREE.MeshBasicMaterial).opacity = (1 - wave) * 0.85;

  const pulse = 1 + 0.15 * Math.sin(elapsed * 6);
  entry.innerRing.scale.set(pulse, pulse, 1);

  entry.beaconCone.rotation.y = elapsed * 1.8;
  entry.beaconCone.position.y = 3.0 + Math.sin(elapsed * 3.5) * 0.45;
  if (isSelected) {
    (entry.innerRing.material as THREE.MeshBasicMaterial).color.set('#ffffff');
  } else {
    (entry.innerRing.material as THREE.MeshBasicMaterial).color.set('#ef4444');
  }
}
