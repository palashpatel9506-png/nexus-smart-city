import React, { useCallback, useEffect, useState } from 'react';
import { Play, RotateCcw, Shuffle } from 'lucide-react';
import type { CitySimulationEngine } from '../../simulation/cityEngine';
import { runPathfinding } from '../../algorithms/pathfinding';
import type { AlgorithmPlaybackState, AlgorithmResult } from '../../types/city';
import { CityMap, type CameraPose } from '../map/CityMap';

interface AlgorithmComparisonProps {
  engine: CitySimulationEngine;
}

const SCENARIOS = [
  { label: 'North Trauma → Harbor Precinct', start: 'N_3_0', end: 'N_4_5' },
  { label: 'Fire FD-01 → Tech Viaduct Plaza', start: 'N_1_3', end: 'N_7_3' },
  { label: 'East Med Hub → West Logistics', start: 'N_6_2', end: 'N_0_4' },
  { label: 'Harbor Bridge → NE Ring Ramp', start: 'N_2_5', end: 'N_8_0' },
];

export const AlgorithmComparison: React.FC<AlgorithmComparisonProps> = ({ engine }) => {
  const [startNodeId, setStartNodeId] = useState('N_3_0');
  const [endNodeId, setEndNodeId] = useState('N_4_5');
  const [dijkstraRes, setDijkstraRes] = useState<AlgorithmResult | null>(() =>
    runPathfinding('dijkstra', 'N_3_0', 'N_4_5', engine.nodes, engine.roads)
  );
  const [astarRes, setAstarRes] = useState<AlgorithmResult | null>(() =>
    runPathfinding('astar', 'N_3_0', 'N_4_5', engine.nodes, engine.roads)
  );
  const [dijkstraRevealed, setDijkstraRevealed] = useState(0);
  const [astarRevealed, setAstarRevealed] = useState(0);
  const [running, setRunning] = useState(true);

  // Synchronized dual camera pose
  const [poseLeft, setPoseLeft] = useState<CameraPose | null>(null);
  const [poseRight, setPoseRight] = useState<CameraPose | null>(null);
  const [camMode, setCamMode] = useState<'3d' | '2d'>('2d');
  const [camSeq, setCamSeq] = useState(0);

  const launchComparison = useCallback(
    (sId: string, eId: string) => {
      const dRes = runPathfinding('dijkstra', sId, eId, engine.nodes, engine.roads);
      const aRes = runPathfinding('astar', sId, eId, engine.nodes, engine.roads);
      setDijkstraRes(dRes);
      setAstarRes(aRes);
      setDijkstraRevealed(0);
      setAstarRevealed(0);
      setRunning(true);
    },
    [engine]
  );

  // Lockstep animation timer advancing both wavefronts at identical nodes/sec rate
  useEffect(() => {
    if (!running || !dijkstraRes || !astarRes) return;
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const rate = 16; // nodes per second so visual contrast is crystal clear

      setDijkstraRevealed((prev) => Math.min(dijkstraRes.visitedOrder.length, prev + dt * rate));
      setAstarRevealed((prev) => Math.min(astarRes.visitedOrder.length, prev + dt * rate));

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [running, dijkstraRes, astarRes]);

  const dijkstraComplete = Boolean(
    dijkstraRes && dijkstraRevealed >= dijkstraRes.visitedOrder.length
  );
  const astarComplete = Boolean(astarRes && astarRevealed >= astarRes.visitedOrder.length);

  const dijkstraPlayback: AlgorithmPlaybackState = {
    active: Boolean(dijkstraRes),
    result: dijkstraRes,
    revealedCount: dijkstraRevealed,
    complete: dijkstraComplete,
    vehicleId: null,
  };

  const astarPlayback: AlgorithmPlaybackState = {
    active: Boolean(astarRes),
    result: astarRes,
    revealedCount: astarRevealed,
    complete: astarComplete,
    vehicleId: null,
  };

  const nodeSavingsPct =
    dijkstraRes && astarRes && dijkstraRes.nodesExplored > 0
      ? Math.round(
          ((dijkstraRes.nodesExplored - astarRes.nodesExplored) / dijkstraRes.nodesExplored) * 100
        )
      : 0;

  const randomizeScenario = () => {
    const nodes = engine.nodeList;
    const a = nodes[Math.floor(Math.random() * nodes.length)];
    let b = nodes[Math.floor(Math.random() * nodes.length)];
    while (b.id === a.id) {
      b = nodes[Math.floor(Math.random() * nodes.length)];
    }
    setStartNodeId(a.id);
    setEndNodeId(b.id);
    launchComparison(a.id, b.id);
  };

  return (
    <div className="relative flex-1 w-full h-full flex flex-col bg-[#0b1220] overflow-hidden select-none">
      {/* Comparison Control & Telemetry Bar */}
      <div className="hud-panel-solid hud-hairline-b px-3.5 py-2 flex flex-wrap items-center justify-between gap-3 z-20">
        <div className="flex flex-wrap items-center gap-2.5">
          <div>
            <div className="hud-label text-cyan-400">SPATIAL ALGORITHM BENCHMARK</div>
            <div className="text-[12px] font-semibold text-slate-100">
              DIJKSTRA vs A* — SYNCHRONIZED DUAL CITY EXECUTION
            </div>
          </div>

          <div className="h-6 w-[1px] bg-slate-400/15 mx-1 hidden md:block" />

          {/* Scenario Presets */}
          <div className="flex items-center gap-1.5">
            <select
              value={`${startNodeId}|${endNodeId}`}
              onChange={(e) => {
                const [s, d] = e.target.value.split('|');
                setStartNodeId(s);
                setEndNodeId(d);
                launchComparison(s, d);
              }}
              className="bg-[#0d1626] border border-sky-300/25 text-[10.5px] font-mono-tech text-slate-100 px-2 py-1 focus:outline-none focus:border-sky-400"
            >
              {SCENARIOS.map((sc) => (
                <option key={sc.label} value={`${sc.start}|${sc.end}`}>
                  {sc.label}
                </option>
              ))}
              {!SCENARIOS.some((sc) => sc.start === startNodeId && sc.end === endNodeId) && (
                <option value={`${startNodeId}|${endNodeId}`}>
                  {engine.nodes[startNodeId]?.label} → {engine.nodes[endNodeId]?.label}
                </option>
              )}
            </select>

            <button
              onClick={() => launchComparison(startNodeId, endNodeId)}
              className="px-2.5 py-1 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 text-cyan-200 text-[10px] font-mono-tech flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-3 h-3" />
              REPLAY
            </button>

            <button
              onClick={randomizeScenario}
              className="px-2 py-1 bg-slate-800/70 hover:bg-slate-700/70 border border-slate-400/25 text-slate-200 text-[10px] font-mono-tech flex items-center gap-1 cursor-pointer"
            >
              <Shuffle className="w-3 h-3" />
              RANDOM
            </button>

            <button
              onClick={() => {
                setCamMode((m) => (m === '2d' ? '3d' : '2d'));
                setCamSeq((s) => s + 1);
              }}
              className="px-2 py-1 bg-slate-800/70 hover:bg-slate-700/70 border border-slate-400/25 text-cyan-300 text-[10px] font-mono-tech flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              {camMode.toUpperCase()}
            </button>
          </div>
        </div>

        {/* Efficiency Delta Readout */}
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="hud-label">A* SEARCH REDUCTION</div>
            <div className="hud-value text-[14px] font-semibold text-cyan-300">
              {nodeSavingsPct >= 0 ? `-${nodeSavingsPct}%` : `+${Math.abs(nodeSavingsPct)}%`} NODES
            </div>
          </div>
          <div className="h-6 w-[1px] bg-slate-400/15" />
          <div className="text-right">
            <div className="hud-label">OPTIMALITY</div>
            <div className="hud-value text-[12px] font-semibold text-emerald-400">
              {dijkstraRes && astarRes && dijkstraRes.pathLengthKm === astarRes.pathLengthKm
                ? 'IDENTICAL OPTIMAL'
                : 'WEIGHT OPTIMAL'}
            </div>
          </div>
        </div>
      </div>

      {/* Synchronized Dual Spatial Maps */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 overflow-hidden">
        {/* LEFT: DIJKSTRA */}
        <div className="relative h-full hud-hairline-r overflow-hidden">
          <CityMap
            engine={engine}
            selection={null}
            interactionMode="select"
            showTrafficOverlay={false}
            showLabels={false}
            cameraMode={camMode}
            cameraCommandSeq={camSeq}
            cameraCommandType="mode"
            onSelectEntity={() => {}}
            overridePlayback={dijkstraPlayback}
            overrideAlgoColor="dijkstra"
            externalCameraPose={poseLeft}
            onCameraMove={(p) => setPoseRight(p)}
            compactLabels
          />

          {/* Dijkstra Floating Telemetry HUD */}
          <div className="absolute top-3 left-3 right-3 flex items-start justify-between pointer-events-none">
            <div className="hud-panel-solid px-3 py-2 border-l-2 border-l-amber-400">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 bg-amber-400 inline-block" />
                <span className="text-[11px] font-mono-tech font-semibold text-amber-300 tracking-wider">
                  DIJKSTRA (UNIFORM COST)
                </span>
              </div>
              <div className="text-[10px] text-[#8b98a9] mt-0.5">
                Expands radially across all minimum-cost frontiers
              </div>
            </div>

            <div className="hud-panel-solid px-2.5 py-1.5 text-[10px] font-mono-tech text-amber-200">
              {dijkstraComplete ? 'CONVERGED' : 'EXPLORING...'}
            </div>
          </div>

          <div className="absolute bottom-3 left-3 right-3 hud-panel-solid px-3 py-2 grid grid-cols-4 gap-3 pointer-events-none">
            <div>
              <div className="hud-label">NODES EXPLORED</div>
              <div className="hud-value text-[14px] font-semibold text-amber-300">
                {Math.floor(dijkstraRevealed)}
                <span className="text-[10px] text-[#64748b]">
                  /{dijkstraRes?.nodesExplored ?? 0}
                </span>
              </div>
            </div>
            <div>
              <div className="hud-label">EXECUTION TIME</div>
              <div className="hud-value text-[14px] font-semibold">
                {dijkstraRes?.executionTimeMs ?? 0} ms
              </div>
            </div>
            <div>
              <div className="hud-label">PATH LENGTH</div>
              <div className="hud-value text-[14px] font-semibold">
                {dijkstraRes?.reachable ? `${dijkstraRes.pathLengthKm} km` : 'BLOCKED'}
              </div>
            </div>
            <div>
              <div className="hud-label">MEMORY PEAK</div>
              <div className="hud-value text-[14px] font-semibold">
                {dijkstraRes?.memoryPeakNodes ?? 0} nodes
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: A* */}
        <div className="relative h-full overflow-hidden">
          <CityMap
            engine={engine}
            selection={null}
            interactionMode="select"
            showTrafficOverlay={false}
            showLabels={false}
            cameraMode={camMode}
            cameraCommandSeq={camSeq}
            cameraCommandType="mode"
            onSelectEntity={() => {}}
            overridePlayback={astarPlayback}
            overrideAlgoColor="astar"
            externalCameraPose={poseRight}
            onCameraMove={(p) => setPoseLeft(p)}
            compactLabels
          />

          {/* A* Floating Telemetry HUD */}
          <div className="absolute top-3 left-3 right-3 flex items-start justify-between pointer-events-none">
            <div className="hud-panel-solid px-3 py-2 border-l-2 border-l-cyan-400">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 bg-cyan-400 inline-block" />
                <span className="text-[11px] font-mono-tech font-semibold text-cyan-300 tracking-wider">
                  A* (EUCLIDEAN HEURISTIC)
                </span>
              </div>
              <div className="text-[10px] text-[#8b98a9] mt-0.5">
                Directs wavefront toward target via admissible f(n) = g(n) + h(n)
              </div>
            </div>

            <div className="hud-panel-solid px-2.5 py-1.5 text-[10px] font-mono-tech text-cyan-200">
              {astarComplete ? 'CONVERGED' : 'EXPLORING...'}
            </div>
          </div>

          <div className="absolute bottom-3 left-3 right-3 hud-panel-solid px-3 py-2 grid grid-cols-4 gap-3 pointer-events-none">
            <div>
              <div className="hud-label">NODES EXPLORED</div>
              <div className="hud-value text-[14px] font-semibold text-cyan-300">
                {Math.floor(astarRevealed)}
                <span className="text-[10px] text-[#64748b]">
                  /{astarRes?.nodesExplored ?? 0}
                </span>
              </div>
            </div>
            <div>
              <div className="hud-label">EXECUTION TIME</div>
              <div className="hud-value text-[14px] font-semibold">
                {astarRes?.executionTimeMs ?? 0} ms
              </div>
            </div>
            <div>
              <div className="hud-label">PATH LENGTH</div>
              <div className="hud-value text-[14px] font-semibold">
                {astarRes?.reachable ? `${astarRes.pathLengthKm} km` : 'BLOCKED'}
              </div>
            </div>
            <div>
              <div className="hud-label">MEMORY PEAK</div>
              <div className="hud-value text-[14px] font-semibold">
                {astarRes?.memoryPeakNodes ?? 0} nodes
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
