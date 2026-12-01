import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CitySimulationEngine } from '../../simulation/cityEngine';
import type {
  AlgorithmPlaybackState,
  AlgorithmType,
  InteractionMode,
  SelectionTarget,
} from '../../types/city';
import { buildRoadMeshes, updateRoadMeshes, type RoadMeshEntry } from './Road';
import {
  buildIntersectionLayer,
  updateIntersectionLayer,
  type IntersectionLightEntry,
} from './TrafficLayer';
import { buildCivilianVehicleMesh, computeVehicleWorldTransform } from './Vehicle';
import {
  animateEmergencyVehicle,
  buildEmergencyVehicleMesh,
  type EmergencyMeshRefs,
} from './EmergencyVehicle';
import {
  animateIncidentMarker,
  buildIncidentMarker,
  type IncidentMeshEntry,
} from './IncidentMarker';
import { RouteVisualizerManager } from './RouteVisualizer';
import { getEffectiveSpeedKmh, getRoadStatus } from '../../simulation/cityGenerator';

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

interface CityMapProps {
  engine: CitySimulationEngine;
  selection: SelectionTarget;
  interactionMode: InteractionMode;
  showTrafficOverlay: boolean;
  showLabels: boolean;
  cameraMode: '3d' | '2d';
  cameraCommandSeq: number;
  cameraCommandType: 'mode' | 'zoomIn' | 'zoomOut' | 'reset';
  onSelectEntity: (target: SelectionTarget) => void;
  overridePlayback?: AlgorithmPlaybackState;
  overrideAlgoColor?: AlgorithmType;
  externalCameraPose?: CameraPose | null;
  onCameraMove?: (pose: CameraPose) => void;
  compactLabels?: boolean;
}

interface ProjectedTag {
  id: string;
  label: string;
  sub?: string;
  x: number;
  y: number;
  accent: 'cyan' | 'red' | 'amber' | 'muted';
}

interface HoverTip {
  x: number;
  y: number;
  maxWidth: number;
  title: string;
  subtitle: string;
  accent: string;
}

export const CityMap: React.FC<CityMapProps> = ({
  engine,
  selection,
  interactionMode,
  showTrafficOverlay,
  showLabels,
  cameraMode,
  cameraCommandSeq,
  cameraCommandType,
  onSelectEntity,
  overridePlayback,
  overrideAlgoColor,
  externalCameraPose,
  onCameraMove,
  compactLabels = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [projectedTags, setProjectedTags] = useState<ProjectedTag[]>([]);
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);

  // Refs to keep animation loop synchronized with latest React props without re-mounting WebGL
  const selectionRef = useRef(selection);
  const interactionModeRef = useRef(interactionMode);
  const showTrafficOverlayRef = useRef(showTrafficOverlay);
  const showLabelsRef = useRef(showLabels);
  const onSelectRef = useRef(onSelectEntity);
  const overridePlaybackRef = useRef(overridePlayback);
  const overrideAlgoColorRef = useRef(overrideAlgoColor);
  const onCameraMoveRef = useRef(onCameraMove);
  const initialCameraModeRef = useRef(cameraMode);

  useEffect(() => {
    selectionRef.current = selection;
    interactionModeRef.current = interactionMode;
    showTrafficOverlayRef.current = showTrafficOverlay;
    showLabelsRef.current = showLabels;
    onSelectRef.current = onSelectEntity;
    overridePlaybackRef.current = overridePlayback;
    overrideAlgoColorRef.current = overrideAlgoColor;
    onCameraMoveRef.current = onCameraMove;
  }, [
    selection,
    interactionMode,
    showTrafficOverlay,
    showLabels,
    onSelectEntity,
    overridePlayback,
    overrideAlgoColor,
    onCameraMove,
  ]);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const applyingExternalPoseRef = useRef(false);

  // Handle camera commands from HUD
  useEffect(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    if (cameraCommandType === 'reset' || cameraCommandType === 'mode') {
      if (cameraMode === '2d') {
        cam.position.set(0, 178, 0.1);
        ctrl.target.set(0, 0, 0);
      } else {
        cam.position.set(0, 118, 128);
        ctrl.target.set(0, 0, -2);
      }
      ctrl.update();
    } else if (cameraCommandType === 'zoomIn') {
      const dir = new THREE.Vector3().subVectors(ctrl.target, cam.position);
      if (dir.length() > 35) {
        cam.position.addScaledVector(dir, 0.2);
        ctrl.update();
      }
    } else if (cameraCommandType === 'zoomOut') {
      const dir = new THREE.Vector3().subVectors(ctrl.target, cam.position);
      if (dir.length() < 260) {
        cam.position.addScaledVector(dir, -0.22);
        ctrl.update();
      }
    }
  }, [cameraMode, cameraCommandSeq, cameraCommandType]);

  // Apply external synchronized camera pose (for Algorithm Comparison dual viewport)
  useEffect(() => {
    if (!externalCameraPose || !cameraRef.current || !controlsRef.current) return;
    applyingExternalPoseRef.current = true;
    cameraRef.current.position.set(...externalCameraPose.position);
    controlsRef.current.target.set(...externalCameraPose.target);
    controlsRef.current.update();
    applyingExternalPoseRef.current = false;
  }, [externalCameraPose]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1424');
    scene.fog = new THREE.FogExp2('#0c1424', 0.00175);

    const camera = new THREE.PerspectiveCamera(42, width / height, 1, 600);
    if (initialCameraModeRef.current === '2d') {
      camera.position.set(0, 178, 0.1);
    } else {
      camera.position.set(0, 118, 128);
    }
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 32;
    controls.maxDistance = 260;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.target.set(0, 0, -2);
    controls.update();
    controlsRef.current = controls;

    controls.addEventListener('change', () => {
      if (applyingExternalPoseRef.current || !onCameraMoveRef.current) return;
      onCameraMoveRef.current({
        position: [camera.position.x, camera.position.y, camera.position.z],
        target: [controls.target.x, controls.target.y, controls.target.z],
      });
    });

    // Rich multi-tone twilight studio lighting so architectural volumes pop cleanly
    const hemi = new THREE.HemisphereLight('#7dd3fc', '#1e293b', 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff5e6', 1.45);
    keyLight.position.set(75, 145, 85);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.85);
    rimLight.position.set(-95, 70, -90);
    scene.add(rimLight);

    // 1. Ground & crisp midnight-slate topographic grid
    const groundGeo = new THREE.PlaneGeometry(360, 280);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#0f1829',
      roughness: 0.92,
      metalness: 0.08,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    scene.add(ground);

    const grid = new THREE.GridHelper(280, 56, '#233856', '#16243a');
    grid.position.y = 0.0;
    scene.add(grid);

    // 2. Zones (Vibrant Emerald Park, Cerulean Harbor Channel, District Zoning)
    for (const zone of engine.zones) {
      if (zone.kind === 'water') {
        const riverGeo = new THREE.PlaneGeometry(zone.width, zone.depth);
        const riverMat = new THREE.MeshStandardMaterial({
          color: '#0a3a5c',
          emissive: '#06263d',
          emissiveIntensity: 0.45,
          roughness: 0.2,
          metalness: 0.65,
        });
        const river = new THREE.Mesh(riverGeo, riverMat);
        river.rotation.x = -Math.PI / 2;
        river.position.set(zone.x, 0.02, zone.z);
        scene.add(river);

        const shoreEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(zone.width, 0.08, zone.depth));
        const shoreLine = new THREE.LineSegments(
          shoreEdges,
          new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72 })
        );
        shoreLine.position.set(zone.x, 0.05, zone.z);
        scene.add(shoreLine);
      } else if (zone.kind === 'park') {
        const parkGeo = new THREE.PlaneGeometry(zone.width, zone.depth);
        const parkMat = new THREE.MeshStandardMaterial({
          color: '#0f3c2d',
          roughness: 0.85,
        });
        const park = new THREE.Mesh(parkGeo, parkMat);
        park.rotation.x = -Math.PI / 2;
        park.position.set(zone.x, 0.02, zone.z);
        scene.add(park);

        const parkBorder = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(zone.width, 0.08, zone.depth)),
          new THREE.LineBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.75 })
        );
        parkBorder.position.set(zone.x, 0.05, zone.z);
        scene.add(parkBorder);

        // Stylized low-poly emerald tree clusters in Central Reserve Park
        const treeGeo = new THREE.ConeGeometry(1.35, 3.2, 6);
        const treeMatA = new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.75 });
        const treeMatB = new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.8 });
        const treeCoords = [
          [-72, -32], [-66, -34], [-53, -33], [-47, -28],
          [-70, -21], [-62, -18], [-55, -22], [-49, -17],
          [-68, -11], [-57, -11], [-46, -12], [-74, -27],
        ];
        treeCoords.forEach(([tx, tz], idx) => {
          const tree = new THREE.Mesh(treeGeo, idx % 2 === 0 ? treeMatA : treeMatB);
          tree.position.set(tx, 1.6, tz);
          scene.add(tree);
        });
      } else {
        const districtBorderColors: Record<string, string> = {
          CORE: '#38bdf8',
          TECH_PARK: '#2dd4bf',
          NORTH_MED: '#60a5fa',
          INDUSTRIAL: '#f59e0b',
        };
        const dBorder = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(zone.width, 0.06, zone.depth)),
          new THREE.LineBasicMaterial({
            color: districtBorderColors[zone.id] ?? '#475569',
            transparent: true,
            opacity: 0.35,
          })
        );
        dBorder.position.set(zone.x, 0.03, zone.z);
        scene.add(dBorder);
      }
    }

    // 3. District-themed low-poly architectural massing with lively edge highlights
    const buildingGroup = new THREE.Group();
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const bEdgesGeo = new THREE.EdgesGeometry(bGeo);

    const bMaterials: Record<string, THREE.MeshStandardMaterial> = {
      CORE: new THREE.MeshStandardMaterial({
        color: '#263e5e',
        roughness: 0.48,
        metalness: 0.42,
      }),
      TECH_PARK: new THREE.MeshStandardMaterial({
        color: '#1b414f',
        roughness: 0.52,
        metalness: 0.38,
      }),
      NORTH_MED: new THREE.MeshStandardMaterial({
        color: '#344963',
        roughness: 0.55,
        metalness: 0.25,
      }),
      INDUSTRIAL: new THREE.MeshStandardMaterial({
        color: '#3e332a',
        roughness: 0.72,
        metalness: 0.2,
      }),
      GREENBELT: new THREE.MeshStandardMaterial({
        color: '#1f4d3d',
        roughness: 0.65,
        metalness: 0.2,
      }),
    };

    const edgeMaterials: Record<string, THREE.LineBasicMaterial> = {
      CORE: new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.42 }),
      TECH_PARK: new THREE.LineBasicMaterial({ color: '#2dd4bf', transparent: true, opacity: 0.44 }),
      NORTH_MED: new THREE.LineBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.36 }),
      INDUSTRIAL: new THREE.LineBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.35 }),
      GREENBELT: new THREE.LineBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.48 }),
    };

    for (const b of engine.buildings) {
      const mat = bMaterials[b.district] ?? bMaterials.NORTH_MED;
      const eMat = edgeMaterials[b.district] ?? edgeMaterials.NORTH_MED;
      const mesh = new THREE.Mesh(bGeo, mat);
      mesh.scale.set(b.width, b.height, b.depth);
      mesh.position.set(b.x, b.height / 2, b.z);
      buildingGroup.add(mesh);

      const wire = new THREE.LineSegments(bEdgesGeo, eMat);
      wire.scale.set(b.width, b.height, b.depth);
      wire.position.set(b.x, b.height / 2, b.z);
      buildingGroup.add(wire);
    }
    scene.add(buildingGroup);

    // 4. Roads & Intersections
    const roadLayer = buildRoadMeshes(engine.roadList, engine.nodes);
    scene.add(roadLayer.group);
    const roadEntries: Record<string, RoadMeshEntry> = roadLayer.entries;

    const intersectionLayer = buildIntersectionLayer(engine.nodeList);
    scene.add(intersectionLayer.group);
    const nodeEntries: Record<string, IntersectionLightEntry> = intersectionLayer.entries;

    // 5. Vehicles & Emergency Fleet
    const vehicleGroup = new THREE.Group();
    scene.add(vehicleGroup);
    const civilianMeshes = new Map<string, THREE.Group>();
    const emergencyMeshes = new Map<string, EmergencyMeshRefs>();
    const vehiclePickables: THREE.Object3D[] = [];

    for (const v of engine.vehicles) {
      if (v.kind === 'car') {
        const mesh = buildCivilianVehicleMesh(v);
        civilianMeshes.set(v.id, mesh);
        vehicleGroup.add(mesh);
        vehiclePickables.push(mesh);
      } else {
        const refs = buildEmergencyVehicleMesh(v);
        emergencyMeshes.set(v.id, refs);
        vehicleGroup.add(refs.group);
        vehiclePickables.push(refs.group);
      }
    }

    // 6. Incidents dynamic group
    const incidentGroup = new THREE.Group();
    scene.add(incidentGroup);
    const incidentMeshes = new Map<string, IncidentMeshEntry>();

    // 7. Route & Algorithm Wavefront Visualizer
    const routeVis = new RouteVisualizerManager();
    scene.add(routeVis.group);

    // 8. Raycasting for Hover & Click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hoveredRoadId: string | null = null;
    let downPos = { x: 0, y: 0 };

    const getHitEntity = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const incidentObjs = Array.from(incidentMeshes.values()).map((i) => i.group);
      const allPickables = [
        ...incidentObjs,
        ...vehiclePickables,
        ...intersectionLayer.pickables,
        ...roadLayer.pickables,
      ];
      const hits = raycaster.intersectObjects(allPickables, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj && !obj.userData?.entityType) {
          obj = obj.parent;
        }
        if (obj?.userData?.entityType) {
          return {
            entityType: obj.userData.entityType as 'road' | 'vehicle' | 'incident' | 'node',
            entityId: obj.userData.entityId as string,
          };
        }
      }
      return null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const hit = getHitEntity(e.clientX, e.clientY);
      if (!hit) {
        hoveredRoadId = null;
        setHoverTip(null);
        renderer.domElement.style.cursor =
          interactionModeRef.current === 'select' ? 'grab' : 'crosshair';
        return;
      }

      renderer.domElement.style.cursor = 'pointer';
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;

      if (hit.entityType === 'road') {
        hoveredRoadId = hit.entityId;
        const r = engine.roads[hit.entityId];
        if (r) {
          const st = getRoadStatus(r).toUpperCase();
          setHoverTip({
            x: relX,
            y: relY,
            maxWidth: rect.width,
            title: r.name,
            subtitle: `${st} • ${Math.round(r.trafficDensity * 100)}% LOAD • ${Math.round(
              getEffectiveSpeedKmh(r)
            )} KM/H`,
            accent: r.blocked ? '#ef4444' : r.trafficDensity > 0.68 ? '#f59e0b' : '#22d3ee',
          });
        }
      } else {
        hoveredRoadId = null;
        if (hit.entityType === 'vehicle') {
          const v = engine.vehicles.find((item) => item.id === hit.entityId);
          if (v) {
            setHoverTip({
              x: relX,
              y: relY,
              maxWidth: rect.width,
              title: v.callsign,
              subtitle: `${v.kind.toUpperCase()} • ${v.status} • ${v.speedKmh} KM/H`,
              accent: v.kind === 'car' ? '#94a3b8' : '#22d3ee',
            });
          }
        } else if (hit.entityType === 'incident') {
          const inc = engine.incidents.find((item) => item.id === hit.entityId);
          if (inc) {
            setHoverTip({
              x: relX,
              y: relY,
              maxWidth: rect.width,
              title: `${inc.code} • ${inc.type}`,
              subtitle: `${inc.severity} @ ${inc.locationLabel}`,
              accent: '#ef4444',
            });
          }
        } else if (hit.entityType === 'node') {
          const n = engine.nodes[hit.entityId];
          if (n) {
            setHoverTip({
              x: relX,
              y: relY,
              maxWidth: rect.width,
              title: n.label,
              subtitle: `${n.district} • ${n.hasTrafficLight ? n.lightPhase.replace('_', ' ') : 'UNSIGNALIZED'}`,
              accent: '#22d3ee',
            });
          }
        }
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (moved > 6) return; // user was panning/orbiting

      const hit = getHitEntity(e.clientX, e.clientY);
      if (!hit) {
        if (interactionModeRef.current === 'select') {
          onSelectRef.current(null);
        }
        return;
      }
      onSelectRef.current({ type: hit.entityType, id: hit.entityId });
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Resize observer
    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Key landmark nodes for subtle projected spatial labels
    const landmarkNodes = engine.nodeList.filter(
      (n) =>
        n.facility !== 'none' ||
        n.id === 'N_2_3' ||
        n.id === 'N_4_4' ||
        n.id === 'N_2_4' ||
        n.id === 'N_7_3'
    );

    let animId = 0;
    let labelFrameCounter = 0;
    const startMs = performance.now();
    const tmpVec = new THREE.Vector3();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const elapsed = (performance.now() - startMs) / 1000;

      controls.update();

      const sel = selectionRef.current;
      const selectedRoadId = sel?.type === 'road' ? sel.id : null;
      const selectedNodeId = sel?.type === 'node' ? sel.id : null;
      const selectedVehicleId = sel?.type === 'vehicle' ? sel.id : null;
      const selectedIncidentId = sel?.type === 'incident' ? sel.id : null;

      updateRoadMeshes(
        engine.roadList,
        roadEntries,
        selectedRoadId,
        hoveredRoadId,
        showTrafficOverlayRef.current,
        elapsed
      );

      updateIntersectionLayer(engine.nodeList, nodeEntries, selectedNodeId);

      // Update vehicle transforms
      for (const v of engine.vehicles) {
        const tf = computeVehicleWorldTransform(v, engine.nodes);
        if (!tf) continue;

        if (v.kind === 'car') {
          const mesh = civilianMeshes.get(v.id);
          if (mesh) {
            mesh.position.set(tf.x, 0, tf.z);
            mesh.rotation.y = tf.angle;
          }
        } else {
          const refs = emergencyMeshes.get(v.id);
          if (refs) {
            refs.group.position.set(tf.x, 0, tf.z);
            refs.group.rotation.y = tf.angle;
            animateEmergencyVehicle(refs, v, v.id === selectedVehicleId, elapsed);
          }
        }
      }

      // Sync incident markers
      const activeIds = new Set<string>();
      for (const inc of engine.incidents) {
        if (inc.resolved) continue;
        activeIds.add(inc.id);
        let entry = incidentMeshes.get(inc.id);
        if (!entry) {
          const node = engine.nodes[inc.nodeId];
          if (node) {
            entry = buildIncidentMarker(inc, node);
            incidentMeshes.set(inc.id, entry);
            incidentGroup.add(entry.group);
          }
        }
        if (entry) {
          animateIncidentMarker(entry, inc.id === selectedIncidentId, elapsed);
        }
      }
      for (const [id, entry] of incidentMeshes.entries()) {
        if (!activeIds.has(id)) {
          incidentGroup.remove(entry.group);
          incidentMeshes.delete(id);
        }
      }

      // Sync algorithm visualization & selected vehicle route
      const selectedVeh = selectedVehicleId
        ? engine.vehicles.find((v) => v.id === selectedVehicleId)
        : null;
      const focusedRoute =
        selectedVeh && selectedVeh.routeNodes.length >= 2 ? selectedVeh.routeNodes : null;

      const activePlayback = overridePlaybackRef.current ?? engine.playback;
      routeVis.sync(
        activePlayback,
        focusedRoute,
        engine.nodes,
        overrideAlgoColorRef.current
      );
      routeVis.animate(elapsed);

      renderer.render(scene, camera);

      // Update projected HTML spatial labels at 15fps to avoid excessive React re-renders
      labelFrameCounter++;
      if (showLabelsRef.current && labelFrameCounter % 4 === 0) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const nextTags: ProjectedTag[] = [];

        if (!compactLabels) {
          for (const n of landmarkNodes) {
            tmpVec.set(n.x, 2.2, n.z).project(camera);
            if (tmpVec.z > 1) continue;
            const sx = (tmpVec.x * 0.5 + 0.5) * w;
            const sy = (-tmpVec.y * 0.5 + 0.5) * h;
            if (sx < 40 || sx > w - 40 || sy < 40 || sy > h - 40) continue;
            nextTags.push({
              id: n.id,
              label: n.label,
              accent:
                n.facility === 'hospital'
                  ? 'cyan'
                  : n.facility === 'fire_station'
                  ? 'amber'
                  : 'muted',
              x: sx,
              y: sy,
            });
          }
        }

        // Always tag active incidents and dispatched emergency units
        for (const inc of engine.incidents) {
          if (inc.resolved) continue;
          const n = engine.nodes[inc.nodeId];
          if (!n) continue;
          tmpVec.set(n.x, 5.2, n.z).project(camera);
          if (tmpVec.z > 1) continue;
          const sx = (tmpVec.x * 0.5 + 0.5) * w;
          const sy = (-tmpVec.y * 0.5 + 0.5) * h;
          if (sx < 20 || sx > w - 20 || sy < 20 || sy > h - 20) continue;
          nextTags.push({
            id: `tag_${inc.id}`,
            label: `${inc.code} • ${inc.type}`,
            sub: inc.severity,
            accent: 'red',
            x: sx,
            y: sy,
          });
        }

        for (const v of engine.vehicles) {
          if (v.kind === 'car') continue;
          if (v.status === 'PATROL' && v.id !== selectedVehicleId) continue;
          const tf = computeVehicleWorldTransform(v, engine.nodes);
          if (!tf) continue;
          tmpVec.set(tf.x, 2.2, tf.z).project(camera);
          if (tmpVec.z > 1) continue;
          const sx = (tmpVec.x * 0.5 + 0.5) * w;
          const sy = (-tmpVec.y * 0.5 + 0.5) * h;
          if (sx < 20 || sx > w - 20 || sy < 20 || sy > h - 20) continue;
          nextTags.push({
            id: `tag_${v.id}`,
            label: v.callsign,
            sub: v.status,
            accent: 'cyan',
            x: sx,
            y: sy,
          });
        }

        setProjectedTags(nextTags);
      } else if (!showLabelsRef.current && labelFrameCounter % 15 === 0) {
        setProjectedTags((prev) => (prev.length > 0 ? [] : prev));
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [engine, compactLabels]);

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden select-none">
      {/* Projected tactical map tags */}
      {showLabels && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {projectedTags.map((tag) => {
            const borderCls =
              tag.accent === 'red'
                ? 'border-red-500/60 bg-red-950/75 text-red-200'
                : tag.accent === 'cyan'
                ? 'border-cyan-400/50 bg-[#07131a]/85 text-cyan-200'
                : tag.accent === 'amber'
                ? 'border-amber-500/45 bg-[#181207]/85 text-amber-200'
                : 'border-slate-500/30 bg-[#090d13]/75 text-slate-300';
            return (
              <div
                key={tag.id}
                style={{
                  transform: `translate(${tag.x}px, ${tag.y}px) translate(-50%, -100%)`,
                }}
                className={`absolute top-0 left-0 px-1.5 py-0.5 border text-[9px] font-mono-tech tracking-wider whitespace-nowrap ${borderCls}`}
              >
                <span>{tag.label}</span>
                {tag.sub && (
                  <span className="ml-1.5 opacity-75 text-[8px]">{tag.sub}</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Cursor hover telemetry readout */}
      {hoverTip && (
        <div
          style={{
            left: Math.min(hoverTip.x + 14, hoverTip.maxWidth - 210),
            top: Math.max(hoverTip.y - 44, 12),
          }}
          className="pointer-events-none absolute z-30 hud-panel-solid px-2.5 py-1.5 border border-slate-400/25 shadow-lg"
        >
          <div className="flex items-center gap-1.5">
            <span
              className="w-1.5 h-1.5 inline-block"
              style={{ backgroundColor: hoverTip.accent }}
            />
            <span className="text-[11px] font-semibold text-slate-100 tracking-tight">
              {hoverTip.title}
            </span>
          </div>
          <div className="text-[9.5px] font-mono-tech text-[#8b98a9] mt-0.5">
            {hoverTip.subtitle}
          </div>
        </div>
      )}
    </div>
  );
};
