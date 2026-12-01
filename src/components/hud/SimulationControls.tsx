import React from 'react';
import { Pause, Play, AlertTriangle } from 'lucide-react';

interface SimulationControlsProps {
  paused: boolean;
  speed: number;
  onTogglePause: () => void;
  onChangeSpeed: (speed: number) => void;
  onQuickSpawnIncident: () => void;
}

const SPEEDS = [0.5, 1, 2, 4];

export const SimulationControls: React.FC<SimulationControlsProps> = ({
  paused,
  speed,
  onTogglePause,
  onChangeSpeed,
  onQuickSpawnIncident,
}) => {
  return (
    <div className="flex items-center gap-2">
      <button
        onClick={onQuickSpawnIncident}
        title="Trigger Simulated Road Incident"
        className="px-2.5 py-1 border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-300 text-[10px] font-mono-tech tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
      >
        <AlertTriangle className="w-3 h-3" />
        + INCIDENT
      </button>

      <div className="flex items-center border border-slate-400/20 bg-[#0b1017]">
        <button
          onClick={onTogglePause}
          title={paused ? 'Resume Simulation' : 'Pause Simulation'}
          className="px-2 py-1 text-slate-200 hover:text-cyan-300 hover:bg-white/5 border-r border-slate-400/15 transition-colors cursor-pointer flex items-center gap-1 text-[10px] font-mono-tech"
        >
          {paused ? <Play className="w-3 h-3 text-emerald-400" /> : <Pause className="w-3 h-3 text-cyan-400" />}
          <span>{paused ? 'RESUME' : 'PAUSE'}</span>
        </button>

        {SPEEDS.map((s) => (
          <button
            key={s}
            onClick={() => onChangeSpeed(s)}
            className={`px-1.5 py-1 text-[10px] font-mono-tech transition-colors cursor-pointer ${
              speed === s
                ? 'bg-cyan-500/20 text-cyan-300 font-semibold'
                : 'text-[#6e7d91] hover:text-slate-200'
            }`}
          >
            {s}x
          </button>
        ))}
      </div>
    </div>
  );
};
