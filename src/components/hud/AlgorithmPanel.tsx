import React from 'react';
import { GitCompare, Play } from 'lucide-react';
import type {
  AlgorithmPlaybackState,
  AlgorithmType,
  CityNode,
  Vehicle,
} from '../../types/city';
import { TelemetryPanel } from './TelemetryPanel';

interface AlgorithmPanelProps {
  emergencyVehicles: Vehicle[];
  nodes: CityNode[];
  selectedVehicleId: string;
  selectedDestinationId: string;
  activeAlgorithm: AlgorithmType;
  playback: AlgorithmPlaybackState;
  onChangeVehicle: (id: string) => void;
  onChangeDestination: (nodeId: string) => void;
  onChangeAlgorithm: (algo: AlgorithmType) => void;
  onRunAlgorithm: () => void;
  onOpenCompare: () => void;
}

const ALGOS: Array<{ id: AlgorithmType; label: string }> = [
  { id: 'dijkstra', label: 'DIJKSTRA' },
  { id: 'astar', label: 'A*' },
  { id: 'bfs', label: 'BFS' },
];

export const AlgorithmPanel: React.FC<AlgorithmPanelProps> = ({
  emergencyVehicles,
  nodes,
  selectedVehicleId,
  selectedDestinationId,
  activeAlgorithm,
  playback,
  onChangeVehicle,
  onChangeDestination,
  onChangeAlgorithm,
  onRunAlgorithm,
  onOpenCompare,
}) => {
  const destinationNodes = nodes.filter(
    (n) =>
      n.facility !== 'none' ||
      n.id === 'N_2_3' ||
      n.id === 'N_4_4' ||
      n.id === 'N_7_3' ||
      n.id === 'N_0_0' ||
      n.id === 'N_8_5'
  );

  return (
    <div className="pointer-events-auto flex flex-col gap-1.5 select-none">
      {/* Telemetry Strip */}
      <TelemetryPanel playback={playback} activeAlgorithm={activeAlgorithm} />

      {/* Dispatch & Pathfinding Control Bar */}
      <div className="hud-panel px-2.5 py-2 flex flex-wrap items-center gap-2">
        <div className="flex flex-col">
          <span className="hud-label mb-0.5">UNIT</span>
          <select
            value={selectedVehicleId}
            onChange={(e) => onChangeVehicle(e.target.value)}
            className="bg-[#0d1626] border border-sky-300/25 text-[11px] font-mono-tech text-slate-100 px-2 py-1 focus:outline-none focus:border-sky-400"
          >
            {emergencyVehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.callsign} ({v.status})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col">
          <span className="hud-label mb-0.5">DESTINATION</span>
          <select
            value={selectedDestinationId}
            onChange={(e) => onChangeDestination(e.target.value)}
            className="bg-[#0d1626] border border-sky-300/25 text-[11px] font-mono-tech text-slate-100 px-2 py-1 focus:outline-none focus:border-sky-400"
          >
            {destinationNodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col">
          <span className="hud-label mb-0.5">METHOD</span>
          <div className="flex border border-sky-300/25 bg-[#0d1626]">
            {ALGOS.map((a) => (
              <button
                key={a.id}
                onClick={() => onChangeAlgorithm(a.id)}
                className={`px-2 py-1 text-[10px] font-mono-tech transition-colors cursor-pointer ${
                  activeAlgorithm === a.id
                    ? 'bg-cyan-500/20 text-cyan-300 font-semibold'
                    : 'text-[#8b98a9] hover:text-slate-200'
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-end gap-1.5 pt-3">
          <button
            onClick={onRunAlgorithm}
            className="px-2.5 py-1 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 text-cyan-200 text-[10px] font-mono-tech tracking-wider flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Play className="w-3 h-3" />
            RUN PATH
          </button>

          <button
            onClick={onOpenCompare}
            title="Compare Dijkstra vs A* Spatially"
            className="px-2 py-1 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-mono-tech tracking-wider flex items-center gap-1 transition-colors cursor-pointer"
          >
            <GitCompare className="w-3 h-3" />
            VS
          </button>
        </div>
      </div>
    </div>
  );
};
