import React from 'react';
import type { AlgorithmPlaybackState, AlgorithmType } from '../../types/city';

interface TelemetryPanelProps {
  playback: AlgorithmPlaybackState;
  activeAlgorithm: AlgorithmType;
}

export const TelemetryPanel: React.FC<TelemetryPanelProps> = ({
  playback,
  activeAlgorithm,
}) => {
  const res = playback.result;
  const algoName = (res?.algorithm ?? activeAlgorithm).toUpperCase();
  const explored = res ? Math.min(res.nodesExplored, Math.floor(playback.revealedCount)) : 0;
  const progressPct =
    res && res.nodesExplored > 0 ? Math.round((explored / res.nodesExplored) * 100) : 0;

  return (
    <div className="hud-panel px-3 py-2 flex items-center gap-4 border-l-2 border-l-cyan-400">
      <div>
        <div className="hud-label">ALGORITHM</div>
        <div className="hud-value text-[12px] font-semibold text-cyan-300 mt-0.5">
          {algoName === 'ASTAR' ? 'A*' : algoName}
        </div>
      </div>

      <div className="h-6 w-[1px] bg-slate-400/15" />

      <div>
        <div className="hud-label">NODES EXPLORED</div>
        <div className="hud-value text-[12px] font-semibold mt-0.5">
          {res ? explored : '—'}
          {res && !playback.complete && (
            <span className="text-[9px] text-cyan-400 ml-1">({progressPct}%)</span>
          )}
        </div>
      </div>

      <div className="h-6 w-[1px] bg-slate-400/15" />

      <div>
        <div className="hud-label">PATH LENGTH</div>
        <div className="hud-value text-[12px] font-semibold mt-0.5">
          {res ? (res.reachable ? `${res.pathLengthKm} km` : 'BLOCKED') : '—'}
        </div>
      </div>

      <div className="h-6 w-[1px] bg-slate-400/15" />

      <div>
        <div className="hud-label">EXECUTION TIME</div>
        <div className="hud-value text-[12px] font-semibold mt-0.5">
          {res ? `${res.executionTimeMs} ms` : '—'}
        </div>
      </div>
    </div>
  );
};
