import React from 'react';
import {
  Ban,
  Flame,
  Gauge,
  MousePointer,
  Navigation,
  Shield,
  Siren,
  Truck,
} from 'lucide-react';
import type { CitySnapshot, InteractionMode, SelectionTarget } from '../../types/city';

interface ControlPanelProps {
  snapshot: CitySnapshot;
  interactionMode: InteractionMode;
  onChangeMode: (mode: InteractionMode) => void;
  onSelectEntity: (target: SelectionTarget) => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  snapshot,
  interactionMode,
  onChangeMode,
  onSelectEntity,
}) => {
  const emergencyUnits = snapshot.vehicles.filter((v) => v.kind !== 'car');
  const ambulances = emergencyUnits.filter((v) => v.kind === 'ambulance');
  const fireUnits = emergencyUnits.filter((v) => v.kind === 'fire');
  const policeUnits = emergencyUnits.filter((v) => v.kind === 'police');
  const activeRoads = snapshot.roadList.length - snapshot.blockedRoadCount;

  const tools: Array<{
    mode: InteractionMode;
    label: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    { mode: 'select', label: 'INSPECT', icon: <MousePointer className="w-3 h-3" />, accent: 'cyan' },
    { mode: 'block_road', label: 'BLOCK RD', icon: <Ban className="w-3 h-3" />, accent: 'red' },
    { mode: 'spawn_accident', label: 'ACCIDENT', icon: <Siren className="w-3 h-3" />, accent: 'red' },
    { mode: 'boost_traffic', label: 'TRAFFIC +', icon: <Gauge className="w-3 h-3" />, accent: 'amber' },
    { mode: 'set_route', label: 'SET ROUTE', icon: <Navigation className="w-3 h-3" />, accent: 'cyan' },
  ];

  return (
    <aside className="pointer-events-auto w-[246px] flex flex-col gap-1.5 select-none">
      {/* Compact Tactical Tool Strip */}
      <div className="hud-panel reticle-corners p-2">
        <div className="flex items-center justify-between mb-1.5">
          <span className="hud-label">FIELD COMMAND</span>
          <span className="text-[9px] font-mono-tech text-cyan-400">
            {interactionMode.replace('_', ' ').toUpperCase()}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {tools.map((t) => {
            const active = interactionMode === t.mode;
            const activeCls =
              t.accent === 'red'
                ? 'bg-red-500/20 border-red-400/60 text-red-200'
                : t.accent === 'amber'
                ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                : 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200';
            return (
              <button
                key={t.mode}
                onClick={() => onChangeMode(t.mode)}
                title={t.label}
                className={`py-1.5 px-1 border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? activeCls
                    : 'border-slate-400/15 bg-[#080c12]/70 text-[#8b98a9] hover:text-slate-100 hover:border-slate-400/30'
                }`}
              >
                {t.icon}
                <span className="text-[7.5px] font-mono-tech tracking-wider leading-none">
                  {t.label.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Operational HUD Telemetry */}
      <div className="hud-panel divide-y divide-sky-300/15">
        {/* TRAFFIC */}
        <div className="p-2.5 border-l-2 border-l-sky-400/80">
          <div className="flex items-center justify-between mb-2">
            <span className="hud-label text-sky-300 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-sky-400 inline-block" />
              TRAFFIC
            </span>
            <span className="text-[9px] font-mono-tech text-teal-300/80">LIVE TELEMETRY</span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            <div>
              <div className="hud-label">ACTIVE VEHICLES</div>
              <div className="hud-value text-[14px] font-semibold">{snapshot.vehicles.length}</div>
            </div>
            <div>
              <div className="hud-label">AVG SPEED</div>
              <div className="hud-value text-[14px] font-semibold">
                {snapshot.avgSpeedKmh} <span className="text-[10px] text-[#64748b]">KM/H</span>
              </div>
            </div>
            <div>
              <div className="hud-label">CONGESTED ROADS</div>
              <div
                className={`hud-value text-[14px] font-semibold ${
                  snapshot.congestedRoadCount > 12 ? 'text-amber-300' : 'text-slate-100'
                }`}
              >
                {snapshot.congestedRoadCount}
              </div>
            </div>
            <div>
              <div className="hud-label">TRAFFIC DENSITY</div>
              <div className="hud-value text-[14px] font-semibold">
                {Math.round(snapshot.avgTrafficDensity * 100)}%
              </div>
            </div>
          </div>
          {/* Micro density bar */}
          <div className="mt-2 h-1 w-full bg-slate-800/80 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                snapshot.avgTrafficDensity > 0.65
                  ? 'bg-red-500'
                  : snapshot.avgTrafficDensity > 0.42
                  ? 'bg-amber-400'
                  : 'bg-cyan-400'
              }`}
              style={{ width: `${Math.round(snapshot.avgTrafficDensity * 100)}%` }}
            />
          </div>
        </div>

        {/* EMERGENCY */}
        <div className="p-2.5 border-l-2 border-l-rose-500/80">
          <div className="flex items-center justify-between mb-2">
            <span className="hud-label text-rose-300 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-rose-500 inline-block" />
              EMERGENCY
            </span>
            <span className="text-[9px] font-mono-tech text-rose-300 bg-rose-500/15 px-1.5 py-[1px] border border-rose-500/30">
              {snapshot.activeIncidentCount} ACTIVE
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 mb-2">
            <div>
              <div className="hud-label">ACTIVE INCIDENTS</div>
              <div
                className={`hud-value text-[14px] font-semibold ${
                  snapshot.activeIncidentCount > 0 ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {snapshot.activeIncidentCount}
              </div>
            </div>
            <div>
              <div className="hud-label">AMBULANCES</div>
              <div className="hud-value text-[14px] font-semibold flex items-center gap-1">
                <Truck className="w-3 h-3 text-cyan-400" />
                {ambulances.length}
              </div>
            </div>
            <div>
              <div className="hud-label">FIRE TRUCKS</div>
              <div className="hud-value text-[14px] font-semibold flex items-center gap-1">
                <Flame className="w-3 h-3 text-orange-400" />
                {fireUnits.length}
              </div>
            </div>
            <div>
              <div className="hud-label">POLICE UNITS</div>
              <div className="hud-value text-[14px] font-semibold flex items-center gap-1">
                <Shield className="w-3 h-3 text-sky-400" />
                {policeUnits.length}
              </div>
            </div>
          </div>

          {/* Direct quick-focus chips for active emergency fleet */}
          <div className="flex flex-wrap gap-1 pt-1">
            {emergencyUnits.slice(0, 6).map((u) => {
              const busy = u.status === 'DISPATCHED' || u.status === 'EN_ROUTE' || u.status === 'AT_SCENE';
              return (
                <button
                  key={u.id}
                  onClick={() => onSelectEntity({ type: 'vehicle', id: u.id })}
                  className={`px-1.5 py-0.5 text-[9px] font-mono-tech border transition-colors cursor-pointer ${
                    busy
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-500/20 bg-slate-900/60 text-[#8b98a9] hover:text-slate-100'
                  }`}
                >
                  {u.callsign.replace('Unit ', '').replace('Engine ', '')}
                </button>
              );
            })}
          </div>
        </div>

        {/* NETWORK */}
        <div className="p-2.5 border-l-2 border-l-emerald-400/80">
          <div className="flex items-center justify-between mb-1.5">
            <span className="hud-label text-emerald-300 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-emerald-400 inline-block" />
              NETWORK
            </span>
            <span className="text-[9px] font-mono-tech text-emerald-300 bg-emerald-500/15 px-1.5 py-[1px] border border-emerald-400/30">
              ONLINE
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <div className="hud-label">ACTIVE RDS</div>
              <div className="hud-value text-[13px] font-semibold">{activeRoads}</div>
            </div>
            <div>
              <div className="hud-label">BLOCKED</div>
              <div
                className={`hud-value text-[13px] font-semibold ${
                  snapshot.blockedRoadCount > 0 ? 'text-red-400' : 'text-slate-200'
                }`}
              >
                {snapshot.blockedRoadCount}
              </div>
            </div>
            <div>
              <div className="hud-label">NODES</div>
              <div className="hud-value text-[13px] font-semibold">{snapshot.nodeList.length}</div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
