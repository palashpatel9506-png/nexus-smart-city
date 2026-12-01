import * as THREE from 'three';
import type { Vehicle } from '../../types/city';

export interface EmergencyMeshRefs {
  group: THREE.Group;
  beaconLeft: THREE.Mesh;
  beaconRight: THREE.Mesh;
  pulseRing: THREE.Mesh;
}

export function buildEmergencyVehicleMesh(vehicle: Vehicle): EmergencyMeshRefs {
  const group = new THREE.Group();
  group.userData = { entityType: 'vehicle', entityId: vehicle.id };

  const baseColor =
    vehicle.kind === 'ambulance'
      ? '#e2e8f0'
      : vehicle.kind === 'fire'
      ? '#dc2626'
      : '#1d4ed8';

  const accentColor =
    vehicle.kind === 'ambulance'
      ? '#ef4444'
      : vehicle.kind === 'fire'
      ? '#f59e0b'
      : '#38bdf8';

  const bodyGeo = new THREE.BoxGeometry(0.95, 0.55, 1.85);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: 0.35,
    metalness: 0.4,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.48;
  body.userData = { entityType: 'vehicle', entityId: vehicle.id };
  group.add(body);

  const stripeGeo = new THREE.BoxGeometry(0.98, 0.14, 1.35);
  const stripeMat = new THREE.MeshBasicMaterial({ color: accentColor });
  const stripe = new THREE.Mesh(stripeGeo, stripeMat);
  stripe.position.set(0, 0.5, -0.08);
  stripe.userData = { entityType: 'vehicle', entityId: vehicle.id };
  group.add(stripe);

  // Twin emergency lightbar beacons
  const beaconGeo = new THREE.BoxGeometry(0.28, 0.14, 0.24);
  const leftMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const rightMat = new THREE.MeshBasicMaterial({
    color: vehicle.kind === 'fire' ? '#f59e0b' : '#22d3ee',
  });

  const beaconLeft = new THREE.Mesh(beaconGeo, leftMat);
  beaconLeft.position.set(-0.22, 0.84, 0.35);
  group.add(beaconLeft);

  const beaconRight = new THREE.Mesh(beaconGeo, rightMat);
  beaconRight.position.set(0.22, 0.84, 0.35);
  group.add(beaconRight);

  // Ground telemetry halo
  const ringGeo = new THREE.RingGeometry(1.15, 1.45, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: vehicle.kind === 'fire' ? '#f97316' : '#22d3ee',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.5,
  });
  const pulseRing = new THREE.Mesh(ringGeo, ringMat);
  pulseRing.rotation.x = -Math.PI / 2;
  pulseRing.position.y = 0.25;
  group.add(pulseRing);

  return { group, beaconLeft, beaconRight, pulseRing };
}

export function animateEmergencyVehicle(
  refs: EmergencyMeshRefs,
  vehicle: Vehicle,
  isSelected: boolean,
  elapsed: number
): void {
  const activeDispatch =
    vehicle.status === 'DISPATCHED' ||
    vehicle.status === 'EN_ROUTE' ||
    vehicle.status === 'AT_SCENE';

  const flash = Math.sin(elapsed * 14) > 0;
  const leftMat = refs.beaconLeft.material as THREE.MeshBasicMaterial;
  const rightMat = refs.beaconRight.material as THREE.MeshBasicMaterial;

  if (activeDispatch) {
    leftMat.color.set(flash ? '#ef4444' : '#450a0a');
    rightMat.color.set(flash ? '#083344' : '#22d3ee');
  } else {
    leftMat.color.set('#7f1d1d');
    rightMat.color.set('#0e7490');
  }

  const ringMat = refs.pulseRing.material as THREE.MeshBasicMaterial;
  if (isSelected) {
    refs.pulseRing.visible = true;
    const s = 1.1 + 0.25 * Math.sin(elapsed * 5);
    refs.pulseRing.scale.set(s, s, 1);
    ringMat.color.set('#22d3ee');
    ringMat.opacity = 0.85;
  } else if (activeDispatch) {
    refs.pulseRing.visible = true;
    const s = 1.0 + 0.35 * ((elapsed * 1.6) % 1);
    refs.pulseRing.scale.set(s, s, 1);
    ringMat.color.set(vehicle.kind === 'fire' ? '#f97316' : '#22d3ee');
    ringMat.opacity = 0.65 * (1 - ((elapsed * 1.6) % 1));
  } else {
    refs.pulseRing.visible = false;
  }
}
