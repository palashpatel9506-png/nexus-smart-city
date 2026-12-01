import * as THREE from 'three';
import type { CityNode } from '../../types/city';

export interface IntersectionLightEntry {
  nodeId: string;
  nsDot: THREE.Mesh;
  ewDot: THREE.Mesh;
  nodeBase: THREE.Mesh;
}

export function buildIntersectionLayer(nodes: CityNode[]): {
  group: THREE.Group;
  entries: Record<string, IntersectionLightEntry>;
  pickables: THREE.Object3D[];
} {
  const group = new THREE.Group();
  const entries: Record<string, IntersectionLightEntry> = {};
  const pickables: THREE.Object3D[] = [];

  const padGeo = new THREE.CylinderGeometry(1.5, 1.65, 0.24, 16);
  const dotGeo = new THREE.SphereGeometry(0.3, 10, 10);

  for (const node of nodes) {
    let padColor = '#25354b';
    if (node.facility === 'hospital') padColor = '#0e7490';
    else if (node.facility === 'fire_station') padColor = '#9a3412';
    else if (node.facility === 'police_hq') padColor = '#1d4ed8';
    else if (node.facility === 'transit_hub') padColor = '#4338ca';

    const padMat = new THREE.MeshStandardMaterial({
      color: padColor,
      roughness: 0.55,
      metalness: 0.25,
    });
    const nodeBase = new THREE.Mesh(padGeo, padMat);
    nodeBase.position.set(node.x, 0.13, node.z);
    nodeBase.userData = { entityType: 'node', entityId: node.id };
    group.add(nodeBase);
    pickables.push(nodeBase);

    // Facility rooftop ring indicator
    if (node.facility !== 'none') {
      const ringGeo = new THREE.RingGeometry(1.8, 2.25, 24);
      const ringColor =
        node.facility === 'hospital'
          ? '#2dd4bf'
          : node.facility === 'fire_station'
          ? '#fb923c'
          : node.facility === 'police_hq'
          ? '#60a5fa'
          : '#a78bfa';
      const ringMat = new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(node.x, 0.27, node.z);
      group.add(ring);
    }

    const nsMat = new THREE.MeshBasicMaterial({ color: '#34d399' });
    const ewMat = new THREE.MeshBasicMaterial({ color: '#fb7185' });
    const nsDot = new THREE.Mesh(dotGeo, nsMat);
    const ewDot = new THREE.Mesh(dotGeo, ewMat);

    nsDot.position.set(node.x, 0.4, node.z - 1.15);
    ewDot.position.set(node.x + 1.15, 0.4, node.z);
    nsDot.visible = node.hasTrafficLight;
    ewDot.visible = node.hasTrafficLight;

    group.add(nsDot);
    group.add(ewDot);

    entries[node.id] = {
      nodeId: node.id,
      nsDot,
      ewDot,
      nodeBase,
    };
  }

  return { group, entries, pickables };
}

export function updateIntersectionLayer(
  nodes: CityNode[],
  entries: Record<string, IntersectionLightEntry>,
  selectedNodeId: string | null
): void {
  for (const node of nodes) {
    const entry = entries[node.id];
    if (!entry) continue;

    if (node.hasTrafficLight) {
      const nsMat = entry.nsDot.material as THREE.MeshBasicMaterial;
      const ewMat = entry.ewDot.material as THREE.MeshBasicMaterial;
      if (node.lightPhase === 'NS_GREEN') {
        nsMat.color.set('#34d399');
        ewMat.color.set('#fb7185');
      } else {
        nsMat.color.set('#fb7185');
        ewMat.color.set('#34d399');
      }
    }

    const padMat = entry.nodeBase.material as THREE.MeshStandardMaterial;
    if (node.id === selectedNodeId) {
      padMat.emissive.set('#38bdf8');
      padMat.emissiveIntensity = 0.85;
    } else {
      padMat.emissive.set('#000000');
      padMat.emissiveIntensity = 0;
    }
  }
}
