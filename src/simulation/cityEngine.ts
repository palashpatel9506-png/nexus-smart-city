import { runPathfinding } from '../algorithms/pathfinding';
import type {
  AlgorithmPlaybackState,
  AlgorithmResult,
  AlgorithmType,
  CityBuilding,
  CityNode,
  CityRoad,
  CitySnapshot,
  CityZone,
  EventCategory,
  Incident,
  IncidentType,
  LiveEvent,
  Vehicle,
} from '../types/city';
import { generateCityData, getEffectiveSpeedKmh } from './cityGenerator';

export function formatSimTime(totalSeconds: number): string {
  const s = Math.floor(totalSeconds) % 86400;
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export class CitySimulationEngine {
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
  activeAlgorithm: AlgorithmType;
  playback: AlgorithmPlaybackState;

  private eventSeq = 1;
  private incidentSeq = 102;
  private historyAccum = 0;
  private trafficWaveAccum = 0;
  private responseTimesSec: number[] = [118, 94, 142, 86, 108];
  private routeLengthsKm: number[] = [3.4, 4.1, 2.8, 5.2, 3.9];
  private citywideFlowHistory: Array<{
    timeLabel: string;
    density: number;
    avgSpeed: number;
    incidents: number;
  }> = [];
  private algoStats = {
    dijkstra: { totalNodes: 42, totalMs: 0.48, runs: 3 },
    astar: { totalNodes: 19, totalMs: 0.24, runs: 4 },
    bfs: { totalNodes: 36, totalMs: 0.16, runs: 2 },
  };

  constructor() {
    const initial = generateCityData();
    this.nodes = initial.nodes;
    this.nodeList = Object.values(this.nodes);
    this.roads = initial.roads;
    this.roadList = Object.values(this.roads);
    this.buildings = initial.buildings;
    this.zones = initial.zones;
    this.vehicles = initial.vehicles;
    this.incidents = initial.incidents;
    this.simTimeSec = 14 * 3600 + 32 * 60; // 14:32:00
    this.activeAlgorithm = 'astar';
    this.events = [];
    this.playback = {
      active: false,
      result: null,
      revealedCount: 0,
      complete: false,
      vehicleId: null,
    };

    // Seed initial historical citywide telemetry points
    for (let i = 15; i >= 1; i--) {
      const t = this.simTimeSec - i * 30;
      const baseD = 0.34 + Math.sin(i * 0.45) * 0.08;
      this.citywideFlowHistory.push({
        timeLabel: formatSimTime(t).slice(0, 5),
        density: Number(baseD.toFixed(2)),
        avgSpeed: Number((48 - baseD * 22).toFixed(1)),
        incidents: i < 4 ? 1 : 0,
      });
    }

    // Route the initial incident ambulance A-17 to INC-101
    const inc = this.incidents[0];
    const amb = this.vehicles.find((v) => v.id === 'AMB_17');
    if (inc && amb) {
      const res = runPathfinding('astar', amb.currentNodeId, inc.nodeId, this.nodes, this.roads);
      this.applyRouteToVehicle(amb, res, inc.id);
      this.playback = {
        active: true,
        result: res,
        revealedCount: res.visitedOrder.length,
        complete: true,
        vehicleId: amb.id,
      };
    }

    this.pushEvent(
      'SYSTEM',
      'NEXUS GRID ONLINE',
      `${this.nodeList.length} intersections • ${this.roadList.length} road links synchronized`,
      'success'
    );
    this.pushEvent('TRAFFIC', 'TRAFFIC SPIKE', 'Sector 14 → MG Road (+28% load)', 'warn');
    this.pushEvent('INCIDENT', 'INCIDENT INC-101', 'Collision reported @ MG Central Hub', 'critical');
    this.pushEvent('DISPATCH', 'AMBULANCE DISPATCHED', 'Unit A-17 en route via A* corridor', 'info');
  }

  private pushEvent(
    category: EventCategory,
    title: string,
    detail: string,
    severity: LiveEvent['severity']
  ): void {
    const ev: LiveEvent = {
      id: `EV_${this.eventSeq++}`,
      simTimeStr: formatSimTime(this.simTimeSec),
      category,
      title,
      detail,
      severity,
    };
    this.events.unshift(ev);
    if (this.events.length > 48) {
      this.events.length = 48;
    }
  }

  private recordAlgoStats(res: AlgorithmResult): void {
    const bucket = this.algoStats[res.algorithm];
    bucket.totalNodes += res.nodesExplored;
    bucket.totalMs += res.executionTimeMs;
    bucket.runs += 1;
    if (res.reachable && res.pathLengthKm > 0) {
      this.routeLengthsKm.push(res.pathLengthKm);
      if (this.routeLengthsKm.length > 30) this.routeLengthsKm.shift();
    }
  }

  private clearEmergencyCorridorFlags(): void {
    for (const r of this.roadList) {
      r.isEmergencyCorridor = false;
    }
    for (const v of this.vehicles) {
      if (v.kind !== 'car' && (v.status === 'DISPATCHED' || v.status === 'EN_ROUTE')) {
        for (let i = Math.max(0, v.routeIndex); i < v.routeRoadIds.length; i++) {
          const road = this.roads[v.routeRoadIds[i]];
          if (road && !road.blocked) {
            road.isEmergencyCorridor = true;
          }
        }
      }
    }
  }

  private applyRouteToVehicle(vehicle: Vehicle, res: AlgorithmResult, incidentId: string | null): void {
    if (!res.reachable || res.pathNodes.length < 2) return;
    vehicle.routeNodes = res.pathNodes;
    vehicle.routeRoadIds = res.pathRoadIds;
    vehicle.routeIndex = 0;
    vehicle.destinationNodeId = res.endNodeId;
    vehicle.assignedIncidentId = incidentId;
    vehicle.status = incidentId ? 'DISPATCHED' : 'EN_ROUTE';
    vehicle.etaSeconds = res.estimatedTimeSec;

    const firstRoad = this.roads[res.pathRoadIds[0]];
    if (firstRoad) {
      const fromNode = res.pathNodes[0];
      const toNode = res.pathNodes[1];
      vehicle.roadId = firstRoad.id;
      vehicle.currentNodeId = fromNode;
      vehicle.targetNodeId = toNode;
      vehicle.direction = firstRoad.from === fromNode ? 1 : -1;
      vehicle.progress = 0.05;
    }
    this.clearEmergencyCorridorFlags();
  }

  tick(dtSeconds: number, speedMultiplier: number, paused: boolean): void {
    // Playback wavefront advances even smoothly when not paused (or slowly when triggered)
    if (this.playback.active && this.playback.result && !this.playback.complete) {
      const total = this.playback.result.visitedOrder.length;
      const stepPerSec = Math.max(18, total * 1.45);
      this.playback.revealedCount = Math.min(
        total,
        this.playback.revealedCount + dtSeconds * stepPerSec
      );
      if (this.playback.revealedCount >= total) {
        this.playback.complete = true;
      }
    }

    if (paused) return;

    const dt = dtSeconds * speedMultiplier;
    this.simTimeSec += dt;

    // 1. Update traffic lights
    for (const node of this.nodeList) {
      if (!node.hasTrafficLight) continue;
      node.lightTimer += dt;
      if (node.lightTimer >= 12) {
        node.lightTimer = 0;
        node.lightPhase = node.lightPhase === 'NS_GREEN' ? 'EW_GREEN' : 'NS_GREEN';
      }
    }

    // 2. Smooth ambient traffic waves
    this.trafficWaveAccum += dt;
    if (this.trafficWaveAccum >= 3.5) {
      this.trafficWaveAccum = 0;
      for (const road of this.roadList) {
        if (road.blocked) continue;
        const drift = (Math.sin(this.simTimeSec * 0.02 + road.lengthKm * 12) * 0.03) +
          (Math.random() - 0.5) * 0.04;
        // Slowly relax extreme spikes toward baseDensity unless high load
        const pull = (road.baseDensity - road.trafficDensity) * 0.045;
        road.trafficDensity = Number(
          Math.max(0.08, Math.min(0.96, road.trafficDensity + drift + pull)).toFixed(2)
        );
      }
    }

    // 3. Record analytics history every 6 sim seconds
    this.historyAccum += dt;
    if (this.historyAccum >= 6) {
      this.historyAccum = 0;
      for (const road of this.roadList) {
        road.history.push(road.trafficDensity);
        if (road.history.length > 28) road.history.shift();
      }
      const metrics = this.computeAggregateMetrics();
      this.citywideFlowHistory.push({
        timeLabel: formatSimTime(this.simTimeSec).slice(0, 5),
        density: metrics.avgTrafficDensity,
        avgSpeed: metrics.avgSpeedKmh,
        incidents: metrics.activeIncidentCount,
      });
      if (this.citywideFlowHistory.length > 28) {
        this.citywideFlowHistory.shift();
      }
    }

    // 4. Advance all vehicles along graph edges
    for (const v of this.vehicles) {
      this.advanceVehicle(v, dt);
    }

    // 5. Progress active incidents once emergency unit arrives at scene
    for (const inc of this.incidents) {
      if (inc.resolved) continue;
      const unit = this.vehicles.find((v) => v.id === inc.assignedUnitId);
      if (unit && unit.status === 'AT_SCENE' && unit.assignedIncidentId === inc.id) {
        inc.responseProgress = Math.min(1, inc.responseProgress + dt * 0.09);
        if (inc.responseProgress >= 1) {
          inc.resolved = true;
          unit.status = 'PATROL';
          unit.assignedIncidentId = null;
          unit.destinationNodeId = null;
          unit.routeNodes = [];
          unit.routeRoadIds = [];
          const elapsed = Math.max(25, Math.round(this.simTimeSec - inc.createdAtSimSec));
          this.responseTimesSec.push(elapsed);
          if (this.responseTimesSec.length > 20) this.responseTimesSec.shift();
          this.clearEmergencyCorridorFlags();
          this.pushEvent(
            'INCIDENT',
            `CLEARED ${inc.code}`,
            `${unit.callsign} stabilized ${inc.locationLabel}`,
            'success'
          );
        }
      }
    }
  }

  private advanceVehicle(v: Vehicle, dt: number): void {
    const road = this.roads[v.roadId];
    if (!road) return;

    if (road.blocked) {
      if (v.kind !== 'car' && v.destinationNodeId) {
        this.rerouteVehicle(v, 'Blocked segment encountered');
        return;
      }
      // Civilian vehicle U-turns on blocked road
      v.direction = v.direction === 1 ? -1 : 1;
      const tmp = v.currentNodeId;
      v.currentNodeId = v.targetNodeId;
      v.targetNodeId = tmp;
      v.progress = Math.max(0.05, 1 - v.progress);
      return;
    }

    const roadSpeed = getEffectiveSpeedKmh(road);
    const emergencyBoost = v.kind !== 'car' && (v.status === 'DISPATCHED' || v.status === 'EN_ROUTE') ? 1.42 : 1.0;
    const effectiveKmh = Math.min(v.maxSpeedKmh, roadSpeed * emergencyBoost);

    // Check intersection red light near end of edge for civilian vehicles
    let signalMultiplier = 1.0;
    if (v.kind === 'car' && v.progress > 0.84) {
      const targetNode = this.nodes[v.targetNodeId];
      const currentNode = this.nodes[v.currentNodeId];
      if (targetNode?.hasTrafficLight && currentNode) {
        const dx = Math.abs(targetNode.x - currentNode.x);
        const dz = Math.abs(targetNode.z - currentNode.z);
        const isNS = dz >= dx;
        const green =
          (isNS && targetNode.lightPhase === 'NS_GREEN') ||
          (!isNS && targetNode.lightPhase === 'EW_GREEN');
        if (!green) signalMultiplier = 0.08;
      }
    }

    if (v.status === 'AT_SCENE') {
      v.speedKmh = 0;
      return;
    }

    v.speedKmh = Number((effectiveKmh * signalMultiplier).toFixed(1));
    const distPerSecKm = (v.speedKmh / 3600) * 8.5; // visual simulation time scale so movement feels crisp
    const deltaProgress = (distPerSecKm / Math.max(0.15, road.lengthKm)) * dt;

    v.progress += deltaProgress;
    v.distanceTraveledKm = Number((v.distanceTraveledKm + distPerSecKm * dt).toFixed(2));
    if (v.etaSeconds > 0) {
      v.etaSeconds = Math.max(0, Number((v.etaSeconds - dt).toFixed(1)));
    }

    if (v.progress < 1) return;

    // Reached targetNodeId
    const arrivedNodeId = v.targetNodeId;
    v.currentNodeId = arrivedNodeId;
    v.progress = 0;

    // Follow active route if any
    if (v.routeNodes.length > 1 && v.routeIndex + 1 < v.routeNodes.length) {
      v.routeIndex += 1;
      if (v.routeIndex >= v.routeRoadIds.length) {
        // Arrived at final destination!
        if (v.assignedIncidentId) {
          v.status = 'AT_SCENE';
          v.speedKmh = 0;
          this.clearEmergencyCorridorFlags();
          this.pushEvent(
            'DISPATCH',
            `${v.callsign} ON SCENE`,
            `Arrived @ ${this.nodes[arrivedNodeId]?.label ?? arrivedNodeId}`,
            'info'
          );
          return;
        } else {
          v.status = 'PATROL';
          v.destinationNodeId = null;
          v.routeNodes = [];
          v.routeRoadIds = [];
          this.clearEmergencyCorridorFlags();
        }
      } else {
        const nextRoadId = v.routeRoadIds[v.routeIndex];
        const nextRoad = this.roads[nextRoadId];
        if (nextRoad && !nextRoad.blocked) {
          v.roadId = nextRoad.id;
          v.targetNodeId = v.routeNodes[v.routeIndex + 1];
          v.direction = nextRoad.from === arrivedNodeId ? 1 : -1;
          return;
        } else if (v.destinationNodeId) {
          this.rerouteVehicle(v, 'Road unavailable');
          return;
        }
      }
    }

    // Pick next random unblocked neighbor road (preferring not to U-turn)
    const node = this.nodes[arrivedNodeId];
    if (!node) return;
    const candidates = node.neighborRoadIds
      .map((id) => this.roads[id])
      .filter((r) => r && !r.blocked);

    if (candidates.length === 0) return;
    const nonBacktrack = candidates.filter((r) => r.id !== road.id);
    const pool = nonBacktrack.length > 0 ? nonBacktrack : candidates;
    const nextRoad = pool[Math.floor(Math.random() * pool.length)];

    v.roadId = nextRoad.id;
    v.direction = nextRoad.from === arrivedNodeId ? 1 : -1;
    v.targetNodeId = v.direction === 1 ? nextRoad.to : nextRoad.from;
  }

  private rerouteVehicle(v: Vehicle, reason: string): void {
    if (!v.destinationNodeId) return;
    const res = runPathfinding(
      this.activeAlgorithm,
      v.currentNodeId,
      v.destinationNodeId,
      this.nodes,
      this.roads
    );
    if (res.reachable) {
      this.recordAlgoStats(res);
      this.applyRouteToVehicle(v, res, v.assignedIncidentId);
      this.playback = {
        active: true,
        result: res,
        revealedCount: 0,
        complete: false,
        vehicleId: v.id,
      };
      this.pushEvent(
        'ROUTING',
        'ROUTE RECALCULATED',
        `${v.callsign} via ${res.algorithm.toUpperCase()} (${reason})`,
        'info'
      );
    }
  }

  // --- Interactive Command Actions ---

  toggleBlockRoad(roadId: string): void {
    const road = this.roads[roadId];
    if (!road) return;
    road.blocked = !road.blocked;
    this.pushEvent(
      'NETWORK',
      road.blocked ? 'ROAD BLOCKED' : 'ROAD REOPENED',
      `${road.name} (${road.district})`,
      road.blocked ? 'critical' : 'success'
    );

    // Recalculate any active routed vehicles affected by this road
    for (const v of this.vehicles) {
      if (v.destinationNodeId && v.routeRoadIds.includes(roadId)) {
        this.rerouteVehicle(v, `${road.name} blocked`);
      }
    }
    this.clearEmergencyCorridorFlags();
  }

  boostTrafficOnRoad(roadId: string, amount = 0.38): void {
    const road = this.roads[roadId];
    if (!road || road.blocked) return;
    road.trafficDensity = Number(Math.min(0.98, road.trafficDensity + amount).toFixed(2));
    this.pushEvent(
      'TRAFFIC',
      'TRAFFIC SURGE',
      `${road.name} load at ${Math.round(road.trafficDensity * 100)}%`,
      'warn'
    );

    // Recalculate active routes traversing this heavily congested road
    for (const v of this.vehicles) {
      if (v.destinationNodeId && v.routeRoadIds.includes(roadId)) {
        this.rerouteVehicle(v, 'Congestion weight shift');
      }
    }
  }

  normalizeRoadTraffic(roadId: string): void {
    const road = this.roads[roadId];
    if (!road) return;
    road.trafficDensity = road.baseDensity;
    this.pushEvent('TRAFFIC', 'FLOW NORMALIZED', `${road.name} cleared to nominal`, 'success');
  }

  spawnIncident(nodeId: string, type: IncidentType = 'COLLISION'): Incident | null {
    const node = this.nodes[nodeId];
    if (!node) return null;
    const roadId = node.neighborRoadIds[0] ?? this.roadList[0].id;
    const road = this.roads[roadId];
    if (road) {
      road.trafficDensity = Math.min(0.95, road.trafficDensity + 0.35);
    }

    const code = `INC-${this.incidentSeq++}`;
    const incident: Incident = {
      id: `INC_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      code,
      type,
      severity: type === 'FIRE' || type === 'COLLISION' ? 'CRITICAL' : 'HIGH',
      nodeId,
      roadId,
      locationLabel: node.label,
      createdAtSimSec: this.simTimeSec,
      assignedUnitId: null,
      resolved: false,
      responseProgress: 0,
    };

    // Find best emergency unit matching incident type (fallback to any available emergency unit)
    const preferredKind = type === 'FIRE' ? 'fire' : type === 'HAZARD' ? 'police' : 'ambulance';
    const candidates = this.vehicles.filter(
      (v) => v.kind !== 'car' && v.status === 'PATROL'
    );
    const sameKind = candidates.filter((v) => v.kind === preferredKind);
    const pool = sameKind.length > 0 ? sameKind : candidates.length > 0 ? candidates : this.vehicles.filter((v) => v.kind !== 'car');

    let bestUnit: Vehicle | null = null;
    let bestRes: AlgorithmResult | null = null;
    for (const unit of pool) {
      const res = runPathfinding(this.activeAlgorithm, unit.currentNodeId, nodeId, this.nodes, this.roads);
      if (res.reachable && (!bestRes || res.estimatedTimeSec < bestRes.estimatedTimeSec)) {
        bestRes = res;
        bestUnit = unit;
      }
    }

    if (bestUnit && bestRes) {
      incident.assignedUnitId = bestUnit.id;
      this.recordAlgoStats(bestRes);
      this.applyRouteToVehicle(bestUnit, bestRes, incident.id);
      this.playback = {
        active: true,
        result: bestRes,
        revealedCount: 0,
        complete: false,
        vehicleId: bestUnit.id,
      };
      this.pushEvent('INCIDENT', `${code} ${type}`, `${node.label} • ${incident.severity}`, 'critical');
      this.pushEvent(
        'DISPATCH',
        `${bestUnit.callsign} DISPATCHED`,
        `Via ${bestRes.algorithm.toUpperCase()} (${bestRes.pathLengthKm} km)`,
        'info'
      );
    } else {
      this.pushEvent('INCIDENT', `${code} ${type}`, `${node.label} • Awaiting unit`, 'critical');
    }

    this.incidents.unshift(incident);
    return incident;
  }

  resolveIncident(incidentId: string): void {
    const inc = this.incidents.find((i) => i.id === incidentId);
    if (!inc || inc.resolved) return;
    inc.resolved = true;
    inc.responseProgress = 1;
    if (inc.assignedUnitId) {
      const unit = this.vehicles.find((v) => v.id === inc.assignedUnitId);
      if (unit) {
        unit.status = 'PATROL';
        unit.assignedIncidentId = null;
        unit.destinationNodeId = null;
        unit.routeNodes = [];
        unit.routeRoadIds = [];
      }
    }
    this.clearEmergencyCorridorFlags();
    this.pushEvent('INCIDENT', `RESOLVED ${inc.code}`, `Manual override @ ${inc.locationLabel}`, 'success');
  }

  dispatchVehicleToNode(
    vehicleId: string,
    destinationNodeId: string,
    algorithm: AlgorithmType = this.activeAlgorithm
  ): AlgorithmResult | null {
    const vehicle = this.vehicles.find((v) => v.id === vehicleId);
    if (!vehicle || !this.nodes[destinationNodeId]) return null;
    this.activeAlgorithm = algorithm;

    const startNodeId = vehicle.currentNodeId;
    const res = runPathfinding(algorithm, startNodeId, destinationNodeId, this.nodes, this.roads);
    this.recordAlgoStats(res);

    if (res.reachable) {
      this.applyRouteToVehicle(vehicle, res, vehicle.assignedIncidentId);
      this.playback = {
        active: true,
        result: res,
        revealedCount: 0,
        complete: false,
        vehicleId: vehicle.id,
      };
      this.pushEvent(
        'ROUTING',
        `PATH COMPUTED (${algorithm.toUpperCase()})`,
        `${vehicle.callsign} → ${this.nodes[destinationNodeId].label} • ${res.nodesExplored} nodes`,
        'info'
      );
    } else {
      this.playback = {
        active: true,
        result: res,
        revealedCount: res.visitedOrder.length,
        complete: true,
        vehicleId: vehicle.id,
      };
      this.pushEvent(
        'ROUTING',
        'ROUTE UNREACHABLE',
        `No unblocked path to ${this.nodes[destinationNodeId].label}`,
        'critical'
      );
    }
    return res;
  }

  setActiveAlgorithm(algo: AlgorithmType): void {
    this.activeAlgorithm = algo;
  }

  private computeAggregateMetrics() {
    let speedSum = 0;
    for (const v of this.vehicles) speedSum += v.speedKmh;
    const avgSpeedKmh = Number((speedSum / Math.max(1, this.vehicles.length)).toFixed(1));

    let densitySum = 0;
    let congested = 0;
    let blocked = 0;
    for (const r of this.roadList) {
      if (r.blocked) {
        blocked++;
      } else {
        densitySum += r.trafficDensity;
        if (r.trafficDensity >= 0.62) congested++;
      }
    }
    const activeRoads = Math.max(1, this.roadList.length - blocked);
    const avgTrafficDensity = Number((densitySum / activeRoads).toFixed(2));
    const activeIncidentCount = this.incidents.filter((i) => !i.resolved).length;
    const healthPenalty = blocked * 1.8 + congested * 0.45 + activeIncidentCount * 2.4;
    const systemHealthPct = Number(Math.max(64, Math.min(99.8, 99.6 - healthPenalty)).toFixed(1));

    return {
      avgSpeedKmh,
      avgTrafficDensity,
      congestedRoadCount: congested,
      blockedRoadCount: blocked,
      activeIncidentCount,
      systemHealthPct,
    };
  }

  getSnapshot(): CitySnapshot {
    const metrics = this.computeAggregateMetrics();
    const avgResp =
      this.responseTimesSec.reduce((a, b) => a + b, 0) / Math.max(1, this.responseTimesSec.length);
    const avgRoute =
      this.routeLengthsKm.reduce((a, b) => a + b, 0) / Math.max(1, this.routeLengthsKm.length);

    return {
      nodes: this.nodes,
      nodeList: this.nodeList,
      roads: this.roads,
      roadList: this.roadList,
      buildings: this.buildings,
      zones: this.zones,
      vehicles: this.vehicles.map((v) => ({ ...v })),
      incidents: this.incidents.map((i) => ({ ...i })),
      events: [...this.events],
      simTimeSec: this.simTimeSec,
      avgSpeedKmh: metrics.avgSpeedKmh,
      avgTrafficDensity: metrics.avgTrafficDensity,
      congestedRoadCount: metrics.congestedRoadCount,
      blockedRoadCount: metrics.blockedRoadCount,
      activeIncidentCount: metrics.activeIncidentCount,
      systemHealthPct: metrics.systemHealthPct,
      citywideFlowHistory: [...this.citywideFlowHistory],
      avgResponseTimeSec: Math.round(avgResp),
      avgRouteLengthKm: Number(avgRoute.toFixed(2)),
      algoBenchmarks: {
        dijkstra: {
          avgNodes: Math.round(this.algoStats.dijkstra.totalNodes / this.algoStats.dijkstra.runs),
          avgMs: Number((this.algoStats.dijkstra.totalMs / this.algoStats.dijkstra.runs).toFixed(2)),
          runs: this.algoStats.dijkstra.runs,
        },
        astar: {
          avgNodes: Math.round(this.algoStats.astar.totalNodes / this.algoStats.astar.runs),
          avgMs: Number((this.algoStats.astar.totalMs / this.algoStats.astar.runs).toFixed(2)),
          runs: this.algoStats.astar.runs,
        },
        bfs: {
          avgNodes: Math.round(this.algoStats.bfs.totalNodes / this.algoStats.bfs.runs),
          avgMs: Number((this.algoStats.bfs.totalMs / this.algoStats.bfs.runs).toFixed(2)),
          runs: this.algoStats.bfs.runs,
        },
      },
    };
  }
}
