import React, { useMemo, useState } from 'react';
import { Activity, Clock, Gauge, Route } from 'lucide-react';
import type { CitySimulationEngine } from '../../simulation/cityEngine';
import type { CitySnapshot, SelectionTarget } from '../../types/city';
import { CityMap } from '../map/CityMap';
import { getEffectiveSpeedKmh, getRoadStatus } from '../../simulation/cityGenerator';

interface AnalyticsViewProps {
  engine: CitySimulationEngine;
  snapshot: CitySnapshot;
  selection: SelectionTarget;
  onSelectEntity: (target: SelectionTarget) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  engine,
  snapshot,
  selection,
  onSelectEntity,
}) => {
  const [cameraMode, setCameraMode] = useState<'3d' | '2d'>('3d');
  const [camSeq, setCamSeq] = useState(0);

  // Pick selected road or default to highest-congestion road so road telemetry is always active
  const topCongested = useMemo(() => {
    return [...snapshot.roadList]
      .sort((a, b) => {
        if (a.blocked !== b.blocked) return a.blocked ? -1 : 1;
        return b.trafficDensity - a.trafficDensity;
      })
      .slice(0, 8);
  }, [snapshot.roadList]);

  const focusedRoad = useMemo(() => {
    if (selection?.type === 'road' && snapshot.roads[selection.id]) {
      return snapshot.roads[selection.id];
    }
    return topCongested[0] ?? snapshot.roadList[0];
  }, [selection, snapshot.roads, snapshot.roadList, topCongested]);

  const emergencyUnits = snapshot.vehicles.filter((v) => v.kind !== 'car');
  const busyEmergency = emergencyUnits.filter(
    (v) => v.status === 'DISPATCHED' || v.status === 'EN_ROUTE' || v.status === 'AT_SCENE'
  ).length;
  const utilizationPct = Math.round((busyEmergency / Math.max(1, emergencyUnits.length)) * 100);

  // Citywide flow polyline coordinates
  const flowHistory = snapshot.citywideFlowHistory;
  const densityPts = flowHistory
    .map((pt, i) => {
      const x = (i / Math.max(1, flowHistory.length - 1)) * 320;
      const y = 74 - pt.density * 64;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const speedPts = flowHistory
    .map((pt, i) => {
      const x = (i / Math.max(1, flowHistory.length - 1)) * 320;
      const y = 74 - Math.min(1, pt.avgSpeed / 70) * 64;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  // Focused road historical polyline
  const roadPts = focusedRoad
    ? focusedRoad.history
        .map((d, i) => {
          const x = (i / Math.max(1, focusedRoad.history.length - 1)) * 320;
          const y = 66 - d * 56;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ')
    : '';

  return (
    <div className="relative flex-1 w-full h-full grid grid-cols-1 lg:grid-cols-12 overflow-hidden bg-[#0b1220]">
      {/* Spatial Map Linked to Analytics (7 cols on lg+) */}
      <div className="relative lg:col-span-7 h-full hud-hairline-r overflow-hidden">
        <CityMap
          engine={engine}
          selection={focusedRoad ? { type: 'road', id: focusedRoad.id } : selection}
          interactionMode="select"
          showTrafficOverlay={true}
          showLabels={false}
          cameraMode={cameraMode}
          cameraCommandSeq={camSeq}
          cameraCommandType="mode"
          onSelectEntity={onSelectEntity}
          compactLabels
        />

        {/* Floating map overlay header */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
          <div className="hud-panel px-3 py-1.5 pointer-events-auto">
            <div className="hud-label text-cyan-400">SPATIAL CONGESTION HEATMAP</div>
            <div className="text-[11px] text-slate-300 mt-0.5">
              Click any road segment to inspect its live historical load profile
            </div>
          </div>

          <button
            onClick={() => {
              setCameraMode((m) => (m === '3d' ? '2d' : '3d'));
              setCamSeq((s) => s + 1);
            }}
            className="pointer-events-auto hud-panel px-2.5 py-1.5 text-[10px] font-mono-tech text-cyan-300 hover:bg-white/5 cursor-pointer"
          >
            VIEW: {cameraMode === '3d' ? '3D TILT' : '2D TOP'}
          </button>
        </div>

        {/* Focused Road Banner */}
        {focusedRoad && (
          <div className="absolute bottom-3 left-3 hud-panel-solid px-3 py-2 border-l-2 border-l-cyan-400 pointer-events-none">
            <div className="hud-label">LOCKED CORRIDOR</div>
            <div className="text-[13px] font-semibold text-slate-100 mt-0.5">
              {focusedRoad.name}
            </div>
            <div className="text-[10px] font-mono-tech text-[#8b98a9] mt-0.5">
              {getRoadStatus(focusedRoad).toUpperCase()} •{' '}
              {Math.round(focusedRoad.trafficDensity * 100)}% DENSITY •{' '}
              {Math.round(getEffectiveSpeedKmh(focusedRoad))} / {focusedRoad.speedLimitKmh} KM/H
            </div>
          </div>
        )}
      </div>

      {/* Precision Telemetry & Spatial Analytics Column (5 cols) */}
      <div className="lg:col-span-5 h-full overflow-y-auto nx-scroll bg-[#0e1728] divide-y divide-sky-300/15">
        {/* Top KPI Strip */}
        <div className="grid grid-cols-4 divide-x divide-slate-400/15">
          <div className="p-3">
            <div className="hud-label flex items-center gap-1">
              <Clock className="w-3 h-3 text-cyan-400" />
              AVG RESPONSE
            </div>
            <div className="hud-value text-[17px] font-semibold mt-1">
              {snapshot.avgResponseTimeSec}s
            </div>
          </div>
          <div className="p-3">
            <div className="hud-label flex items-center gap-1">
              <Route className="w-3 h-3 text-emerald-400" />
              AVG ROUTE
            </div>
            <div className="hud-value text-[17px] font-semibold mt-1">
              {snapshot.avgRouteLengthKm} km
            </div>
          </div>
          <div className="p-3">
            <div className="hud-label flex items-center gap-1">
              <Activity className="w-3 h-3 text-amber-400" />
              FLEET UTIL
            </div>
            <div className="hud-value text-[17px] font-semibold mt-1">{utilizationPct}%</div>
          </div>
          <div className="p-3">
            <div className="hud-label flex items-center gap-1">
              <Gauge className="w-3 h-3 text-cyan-400" />
              NET SPEED
            </div>
            <div className="hud-value text-[17px] font-semibold mt-1">
              {snapshot.avgSpeedKmh}
              <span className="text-[10px] text-[#64748b] ml-0.5">km/h</span>
            </div>
          </div>
        </div>

        {/* Selected Road Historical Graph */}
        {focusedRoad && (
          <div className="p-3.5">
            <div className="flex items-center justify-between mb-2">
              <div>
                <div className="hud-label text-cyan-400">SELECTED ROAD TRAFFIC HISTORY</div>
                <div className="text-[13px] font-semibold text-slate-100 mt-0.5">
                  {focusedRoad.name} ({focusedRoad.district})
                </div>
              </div>
              <div className="text-right font-mono-tech">
                <div className="text-[12px] text-slate-100 font-semibold">
                  {Math.round(focusedRoad.trafficDensity * 100)}%
                </div>
                <div className="text-[9px] text-[#64748b]">CURRENT LOAD</div>
              </div>
            </div>

            <div className="border border-sky-300/20 bg-[#09111f] p-2">
              <svg width="100%" height="76" viewBox="0 0 320 72" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="roadAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={focusedRoad.blocked ? '#f43f5e' : '#38bdf8'} stopOpacity="0.32" />
                    <stop offset="100%" stopColor={focusedRoad.blocked ? '#f43f5e' : '#38bdf8'} stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <line x1="0" y1="18" x2="320" y2="18" stroke="rgba(125,211,252,0.1)" />
                <line x1="0" y1="36" x2="320" y2="36" stroke="rgba(125,211,252,0.1)" />
                <line x1="0" y1="54" x2="320" y2="54" stroke="rgba(125,211,252,0.1)" />
                <polygon
                  fill="url(#roadAreaGrad)"
                  points={`0,72 ${roadPts} 320,72`}
                />
                <polyline
                  fill="none"
                  stroke={focusedRoad.blocked ? '#f43f5e' : '#38bdf8'}
                  strokeWidth="2"
                  points={roadPts}
                />
              </svg>
            </div>
          </div>
        )}

        {/* Traffic Flow Over Time */}
        <div className="p-3.5">
          <div className="flex items-center justify-between mb-2">
            <span className="hud-label">CITYWIDE TRAFFIC FLOW OVER TIME</span>
            <div className="flex items-center gap-3 text-[9.5px] font-mono-tech">
              <span className="text-amber-300 flex items-center gap-1">
                <span className="w-2 h-[2px] bg-amber-400 inline-block" /> DENSITY
              </span>
              <span className="text-cyan-300 flex items-center gap-1">
                <span className="w-2 h-[2px] bg-cyan-400 inline-block" /> AVG SPEED
              </span>
            </div>
          </div>

          <div className="border border-sky-300/20 bg-[#09111f] p-2">
            <svg width="100%" height="84" viewBox="0 0 320 80" preserveAspectRatio="none">
              <defs>
                <linearGradient id="speedAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <line x1="0" y1="20" x2="320" y2="20" stroke="rgba(125,211,252,0.1)" />
              <line x1="0" y1="40" x2="320" y2="40" stroke="rgba(125,211,252,0.1)" />
              <line x1="0" y1="60" x2="320" y2="60" stroke="rgba(125,211,252,0.1)" />
              <polygon fill="url(#speedAreaGrad)" points={`0,80 ${speedPts} 320,80`} />
              <polyline fill="none" stroke="#fbbf24" strokeWidth="1.8" points={densityPts} />
              <polyline fill="none" stroke="#2dd4bf" strokeWidth="1.8" points={speedPts} />
            </svg>
          </div>
        </div>

        {/* Road Congestion Spatial List */}
        <div className="p-3.5">
          <div className="flex items-center justify-between mb-2">
            <span className="hud-label">CONGESTION HOTSPOTS (CLICK TO LOCATE)</span>
            <span className="text-[9px] font-mono-tech text-[#64748b]">TOP 8 CORRIDORS</span>
          </div>
          <div className="space-y-1">
            {topCongested.map((road) => {
              const isFocused = focusedRoad?.id === road.id;
              const pct = Math.round(road.trafficDensity * 100);
              return (
                <button
                  key={road.id}
                  onClick={() => onSelectEntity({ type: 'road', id: road.id })}
                  className={`w-full px-2 py-1.5 border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isFocused
                      ? 'border-cyan-400/50 bg-cyan-500/10'
                      : 'border-slate-400/10 bg-[#0a0f16] hover:border-slate-400/30'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-slate-200 truncate">
                      {road.name}
                    </div>
                    <div className="text-[9px] font-mono-tech text-[#64748b]">
                      {road.district} • {road.blocked ? 'BLOCKED' : `${Math.round(getEffectiveSpeedKmh(road))} km/h`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="w-16 h-1.5 bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full ${
                          road.blocked || pct >= 72
                            ? 'bg-red-500'
                            : pct >= 42
                            ? 'bg-amber-400'
                            : 'bg-teal-400'
                        }`}
                        style={{ width: `${road.blocked ? 100 : pct}%` }}
                      />
                    </div>
                    <span className="w-9 text-right text-[10px] font-mono-tech text-slate-200">
                      {road.blocked ? 'BLK' : `${pct}%`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Algorithm Performance Benchmarks */}
        <div className="p-3.5">
          <div className="hud-label mb-2">ALGORITHM ENGINE BENCHMARKS (OBSERVED)</div>
          <div className="grid grid-cols-3 gap-2">
            {(['astar', 'dijkstra', 'bfs'] as const).map((key) => {
              const stat = snapshot.algoBenchmarks[key];
              return (
                <div key={key} className="border border-slate-400/15 bg-[#0a0f16] p-2">
                  <div className="text-[10px] font-mono-tech font-semibold text-cyan-300">
                    {key === 'astar' ? 'A*' : key.toUpperCase()}
                  </div>
                  <div className="mt-1.5 flex justify-between text-[10px] font-mono-tech">
                    <span className="text-[#64748b]">NODES</span>
                    <span className="text-slate-200">{stat.avgNodes}</span>
                  </div>
                  <div className="mt-0.5 flex justify-between text-[10px] font-mono-tech">
                    <span className="text-[#64748b]">EXEC</span>
                    <span className="text-slate-200">{stat.avgMs} ms</span>
                  </div>
                  <div className="mt-0.5 flex justify-between text-[10px] font-mono-tech">
                    <span className="text-[#64748b]">RUNS</span>
                    <span className="text-slate-400">{stat.runs}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
