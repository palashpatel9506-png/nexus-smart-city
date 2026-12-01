import React from 'react';
import { Activity, BarChart3, GitCompare, Radio } from 'lucide-react';
import type { ViewMode } from '../../types/city';
import { formatSimTime } from '../../simulation/cityEngine';
import { SimulationControls } from './SimulationControls';

interface TopCommandBarProps {
  simTimeSec: number;
  activeIncidentCount: number;
  blockedRoadCount: number;
  systemHealthPct: number;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  paused: boolean;
  speed: number;
  onTogglePause: () => void;
  onChangeSpeed: (s: number) => void;
  onQuickSpawnIncident: () => void;
}

export const TopCommandBar: React.FC<TopCommandBarProps> = ({
  simTimeSec,
  activeIncidentCount,
  blockedRoadCount,
  systemHealthPct,
  viewMode,
  onChangeViewMode,
  paused,
  speed,
  onTogglePause,
  onChangeSpeed,
  onQuickSpawnIncident,
}) => {
  const cityStatus =
    activeIncidentCount >= 3 || blockedRoadCount >= 3
      ? { label: 'CRITICAL', cls: 'text-red-400 border-red-500/40 bg-red-500/10' }
      : activeIncidentCount >= 1 || blockedRoadCount >= 1
      ? { label: 'ELEVATED', cls: 'text-amber-300 border-amber-500/40 bg-amber-500/10' }
      : { label: 'NOMINAL', cls: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10' };

  return (
    <header className="relative z-30 h-11 w-full hud-panel-solid hud-hairline-b border-t-2 border-t-sky-400/60 px-3.5 flex items-center justify-between gap-4 select-none">
      {/* Left Brand + Operational Identity */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-2 h-5 bg-gradient-to-b from-sky-400 to-teal-400" />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-bold tracking-[0.22em] text-slate-50 leading-none">
                NEXUS
              </span>
              <span className="text-[9px] font-mono-tech tracking-[0.14em] text-teal-300 border border-teal-400/40 bg-teal-400/10 px-1 py-[1px]">
                v4.2
              </span>
            </div>
            <div className="text-[9px] font-mono-tech tracking-[0.16em] text-[#7c93b0] leading-none mt-1">
              SMART CITY OPERATIONS
            </div>
          </div>
        </div>

        {/* Mode Switcher */}
        <nav className="hidden md:flex items-center border border-sky-300/20 bg-[#0d1626] ml-2">
          <button
            onClick={() => onChangeViewMode('operations')}
            className={`px-3 py-1.5 text-[10px] font-mono-tech tracking-[0.12em] flex items-center gap-1.5 transition-colors cursor-pointer ${
              viewMode === 'operations'
                ? 'bg-cyan-500/15 text-cyan-300 border-b border-cyan-400'
                : 'text-[#8b98a9] hover:text-slate-200'
            }`}
          >
            <Radio className="w-3 h-3" />
            LIVE OPS
          </button>
          <button
            onClick={() => onChangeViewMode('analytics')}
            className={`px-3 py-1.5 text-[10px] font-mono-tech tracking-[0.12em] flex items-center gap-1.5 border-l border-slate-400/15 transition-colors cursor-pointer ${
              viewMode === 'analytics'
                ? 'bg-cyan-500/15 text-cyan-300 border-b border-cyan-400'
                : 'text-[#8b98a9] hover:text-slate-200'
            }`}
          >
            <BarChart3 className="w-3 h-3" />
            ANALYTICS
          </button>
          <button
            onClick={() => onChangeViewMode('compare')}
            className={`px-3 py-1.5 text-[10px] font-mono-tech tracking-[0.12em] flex items-center gap-1.5 border-l border-slate-400/15 transition-colors cursor-pointer ${
              viewMode === 'compare'
                ? 'bg-cyan-500/15 text-cyan-300 border-b border-cyan-400'
                : 'text-[#8b98a9] hover:text-slate-200'
            }`}
          >
            <GitCompare className="w-3 h-3" />
            COMPARE ALGOS
          </button>
        </nav>
      </div>

      {/* Center Live Telemetry Strip */}
      <div className="hidden lg:flex items-center gap-5">
        <div className="flex items-center gap-1.5 px-2 py-0.5 border border-emerald-500/30 bg-emerald-500/10">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              paused ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
            }`}
          />
          <span className="text-[10px] font-mono-tech tracking-[0.14em] text-emerald-300">
            {paused ? 'HOLD' : 'LIVE'}
          </span>
        </div>

        <div className="flex items-center gap-5">
          <div>
            <div className="hud-label">SIM TIME</div>
            <div className="hud-value text-[12px] font-semibold">
              {formatSimTime(simTimeSec)}
            </div>
          </div>

          <div className="h-5 w-[1px] bg-slate-400/15" />

          <div>
            <div className="hud-label">CITY STATUS</div>
            <div className={`text-[10px] font-mono-tech px-1.5 py-[1px] border mt-0.5 inline-block ${cityStatus.cls}`}>
              {cityStatus.label}
            </div>
          </div>

          <div className="h-5 w-[1px] bg-slate-400/15" />

          <div>
            <div className="hud-label">SYSTEM HEALTH</div>
            <div className="hud-value text-[12px] font-semibold flex items-center gap-1.5">
              <Activity className="w-3 h-3 text-emerald-400" />
              <span>{systemHealthPct.toFixed(1)}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Simulation Controls */}
      <SimulationControls
        paused={paused}
        speed={speed}
        onTogglePause={onTogglePause}
        onChangeSpeed={onChangeSpeed}
        onQuickSpawnIncident={onQuickSpawnIncident}
      />
    </header>
  );
};
