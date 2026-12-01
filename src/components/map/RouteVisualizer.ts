import * as THREE from 'three';
import type { AlgorithmPlaybackState, AlgorithmType, CityNode } from '../../types/city';

const ALGO_COLORS: Record<AlgorithmType, string> = {
  astar: '#22d3ee',
  dijkstra: '#f59e0b',
  bfs: '#818cf8',
};

export class RouteVisualizerManager {
  group: THREE.Group;
  private exploredGroup: THREE.Group;
  private pathGroup: THREE.Group;
  private pulseBeads: THREE.Mesh[] = [];
  private currentRoutePoints: THREE.Vector3[] = [];
  private lastSignature = '';

  constructor() {
    this.group = new THREE.Group();
    this.exploredGroup = new THREE.Group();
    this.pathGroup = new THREE.Group();
    this.group.add(this.exploredGroup);
    this.group.add(this.pathGroup);
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children[0];
      g.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    }
  }

  sync(
    playback: AlgorithmPlaybackState,
    focusedVehicleRoute: string[] | null,
    nodes: Record<string, CityNode>,
    overrideAlgoColor?: AlgorithmType
  ): void {
    const revealedInt = playback.result ? Math.floor(playback.revealedCount) : 0;
    const resultKey = playback.result
      ? `${playback.result.algorithm}:${playback.result.startNodeId}->${playback.result.endNodeId}:${revealedInt}:${playback.complete}`
      : 'none';
    const focusKey = focusedVehicleRoute ? focusedVehicleRoute.join(',') : 'none';
    const signature = `${resultKey}|${focusKey}|${overrideAlgoColor ?? ''}`;

    if (signature === this.lastSignature) return;
    this.lastSignature = signature;

    this.clearGroup(this.exploredGroup);
    this.clearGroup(this.pathGroup);
    this.pulseBeads = [];
    this.currentRoutePoints = [];

    // 1. Render progressive exploration wavefront
    if (playback.active && playback.result) {
      const res = playback.result;
      const algoColor = ALGO_COLORS[overrideAlgoColor ?? res.algorithm];
      const visitedSlice = res.visitedOrder.slice(0, revealedInt);
      const visitedSet = new Set(visitedSlice);

      const nodeGeo = new THREE.CylinderGeometry(0.9, 0.9, 0.14, 14);
      const nodeMat = new THREE.MeshBasicMaterial({
        color: algoColor,
        transparent: true,
        opacity: 0.58,
      });

      const frontierGeo = new THREE.RingGeometry(1.1, 1.55, 18);
      const frontierMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });

      const lastVisitedIdx = visitedSlice.length - 1;
      for (let i = 0; i < visitedSlice.length; i++) {
        const node = nodes[visitedSlice[i]];
        if (!node) continue;
        const m = new THREE.Mesh(nodeGeo, nodeMat);
        m.position.set(node.x, 0.28, node.z);
        this.exploredGroup.add(m);

        // Highlight wavefront frontier nodes
        if (i >= lastVisitedIdx - 2 && !playback.complete) {
          const ring = new THREE.Mesh(frontierGeo, frontierMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(node.x, 0.34, node.z);
          this.exploredGroup.add(ring);
        }
      }

      // Explored edge lines
      const edgePoints: THREE.Vector3[] = [];
      for (const edge of res.exploredEdges) {
        if (!visitedSet.has(edge.from) || !visitedSet.has(edge.to)) continue;
        const a = nodes[edge.from];
        const b = nodes[edge.to];
        if (!a || !b) continue;
        edgePoints.push(new THREE.Vector3(a.x, 0.31, a.z));
        edgePoints.push(new THREE.Vector3(b.x, 0.31, b.z));
      }
      if (edgePoints.length > 0) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(edgePoints);
        const lineMat = new THREE.LineBasicMaterial({
          color: algoColor,
          transparent: true,
          opacity: 0.52,
        });
        const lines = new THREE.LineSegments(lineGeo, lineMat);
        this.exploredGroup.add(lines);
      }

      // 2. Render final shortest path once exploration completes
      if (playback.complete && res.reachable && res.pathNodes.length >= 2) {
        this.buildHighlightedPath(res.pathNodes, nodes, algoColor);
      }
    } else if (focusedVehicleRoute && focusedVehicleRoute.length >= 2) {
      this.buildHighlightedPath(focusedVehicleRoute, nodes, '#22d3ee');
    }
  }

  private buildHighlightedPath(
    pathNodes: string[],
    nodes: Record<string, CityNode>,
    color: string
  ): void {
    const pts: THREE.Vector3[] = [];
    for (const id of pathNodes) {
      const n = nodes[id];
      if (n) pts.push(new THREE.Vector3(n.x, 0.52, n.z));
    }
    if (pts.length < 2) return;
    this.currentRoutePoints = pts;

    // Elevated glowing segments along route
    const segGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.92,
      });
      const seg = new THREE.Mesh(segGeo, mat);
      seg.scale.set(0.68, 0.16, len);
      seg.position.set((a.x + b.x) / 2, 0.45, (a.z + b.z) / 2);
      seg.rotation.y = angle;
      this.pathGroup.add(seg);
    }

    // Start & Destination beacons
    const startMat = new THREE.MeshBasicMaterial({ color: '#10b981' });
    const endMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const markerGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.4, 16);

    const startMesh = new THREE.Mesh(markerGeo, startMat);
    startMesh.position.set(pts[0].x, 0.48, pts[0].z);
    this.pathGroup.add(startMesh);

    const endMesh = new THREE.Mesh(markerGeo, endMat);
    endMesh.position.set(pts[pts.length - 1].x, 0.48, pts[pts.length - 1].z);
    this.pathGroup.add(endMesh);

    // Animated directional pulse beads
    const beadGeo = new THREE.SphereGeometry(0.45, 10, 10);
    for (let i = 0; i < 4; i++) {
      const beadMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
      const bead = new THREE.Mesh(beadGeo, beadMat);
      this.pathGroup.add(bead);
      this.pulseBeads.push(bead);
    }
  }

  animate(elapsed: number): void {
    if (this.currentRoutePoints.length < 2 || this.pulseBeads.length === 0) return;

    const totalSegs = this.currentRoutePoints.length - 1;
    for (let b = 0; b < this.pulseBeads.length; b++) {
      const tGlobal = (elapsed * 0.42 + b / this.pulseBeads.length) % 1;
      const scaled = tGlobal * totalSegs;
      const segIdx = Math.min(totalSegs - 1, Math.floor(scaled));
      const localT = scaled - segIdx;
      const p0 = this.currentRoutePoints[segIdx];
      const p1 = this.currentRoutePoints[segIdx + 1];
      this.pulseBeads[b].position.set(
        p0.x + (p1.x - p0.x) * localT,
        0.65,
        p0.z + (p1.z - p0.z) * localT
      );
    }
  }
}
