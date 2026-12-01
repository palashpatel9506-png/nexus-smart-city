import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Ban, CheckCircle2, Gauge, Navigation, RotateCcw, Siren, X } from 'lucide-react';
import type { CitySnapshot, SelectionTarget } from '../../types/city';
import { getEffectiveSpeedKmh, getRoadStatus } from '../../simulation/cityGenerator';

interface InspectorDrawerProps {
  selection: SelectionTarget;
  snapshot: CitySnapshot;
  onClose: () => void;
  onToggleBlockRoad: (roadId: string) => void;
  onBoostTraffic: (roadId: string) => void;
  onNormalizeTraffic: (roadId: string) => void;
  onResolveIncident: (incidentId: string) => void;
  onSpawnIncidentAtNode: (nodeId: string) => void;
  onStartRouteFromVehicle: (vehicleId: string) => void;
  onRouteUnitToNode: (nodeId: string) => void;
}

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  selection,
  snapshot,
  onClose,
  onToggleBlockRoad,
  onBoostTraffic,
  onNormalizeTraffic,
  onResolveIncident,
  onSpawnIncidentAtNode,
  onStartRouteFromVehicle,
  onRouteUnitToNode,
}) => {
  if (!selection) return null;

  const renderContent = () => {
    if (selection.type === 'road') {
      const road = snapshot.roads[selection.id];
      if (!road) return null;
      const status = getRoadStatus(road);
      const effSpeed = Math.round(getEffectiveSpeedKmh(road));
      const pts = road.history
        .map((val, idx) => {
          const x = (idx / Math.max(1, road.history.length - 1)) * 180;
          const y = 28 - val * 24;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');

      return (
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="hud-label text-cyan-400">ROAD SEGMENT • {road.roadClass.toUpperCase()}</div>
              <div className="text-[14px] font-semibold text-slate-100 mt-0.5">{road.name}</div>
            </div>
            <span
              className={`px-1.5 py-0.5 text-[9px] font-mono-tech border uppercase ${
                status === 'blocked' || status === 'heavy'
                  ? 'border-red-500/50 bg-red-500/15 text-red-300'
                  : status === 'busy'
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : status === 'emergency'
                  ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              {status}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2.5 mt-3 pt-2.5 hud-hairline-t">
            <div>
              <div className="hud-label">LOAD</div>
              <div className="hud-value text-[12px] font-semibold">
                {Math.round(road.trafficDensity * 100)}%
              </div>
            </div>
            <div>
              <div className="hud-label">FLOW SPD</div>
              <div className="hud-value text-[12px] font-semibold">{effSpeed} km/h</div>
            </div>
            <div>
              <div className="hud-label">LENGTH</div>
              <div className="hud-value text-[12px] font-semibold">{road.lengthKm} km</div>
            </div>
            <div>
              <div className="hud-label">LANES</div>
              <div className="hud-value text-[12px] font-semibold">{road.lanes}L</div>
            </div>
          </div>

          {/* Live Historical Load Sparkline */}
          <div className="mt-2.5 pt-2 hud-hairline-t">
            <div className="hud-label mb-1">TRAFFIC HISTORY</div>
            <svg width="100%" height="32" viewBox="0 0 180 30" preserveAspectRatio="none">
              <polyline
                fill="none"
                stroke={road.blocked ? '#ef4444' : '#22d3ee'}
                strokeWidth="1.5"
                points={pts}
              />
            </svg>
          </div>

          <div className="flex items-center gap-1.5 mt-2.5">
            <button
              onClick={() => onToggleBlockRoad(road.id)}
              className={`flex-1 py-1.5 px-2 text-[10px] font-mono-tech border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                road.blocked
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-red-500/50 bg-red-500/15 text-red-200 hover:bg-red-500/25'
              }`}
            >
              <Ban className="w-3 h-3" />
              {road.blocked ? 'UNBLOCK' : 'BLOCK ROAD'}
            </button>
            <button
              onClick={() => onBoostTraffic(road.id)}
              disabled={road.blocked}
              className="py-1.5 px-2 text-[10px] font-mono-tech border border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
            >
              <Gauge className="w-3 h-3" />
              + LOAD
            </button>
            <button
              onClick={() => onNormalizeTraffic(road.id)}
              className="py-1.5 px-2 text-[10px] font-mono-tech border border-slate-500/30 bg-slate-800/60 text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
              title="Reset traffic load"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>
      );
    }

    if (selection.type === 'vehicle') {
      const v = snapshot.vehicles.find((item) => item.id === selection.id);
      if (!v) return null;
      const currentRoad = snapshot.roads[v.roadId];
      const destNode = v.destinationNodeId ? snapshot.nodes[v.destinationNodeId] : null;
      const isEmergency = v.kind !== 'car';

      return (
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="hud-label text-cyan-400">{v.kind.toUpperCase()} TELEMETRY</div>
              <div className="text-[14px] font-semibold text-slate-100 mt-0.5">{v.callsign}</div>
            </div>
            <span
              className={`px-1.5 py-0.5 text-[9px] font-mono-tech border ${
                v.status === 'DISPATCHED' || v.status === 'EN_ROUTE'
                  ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                  : v.status === 'AT_SCENE'
                  ? 'border-red-400/50 bg-red-500/15 text-red-200'
                  : 'border-slate-500/30 bg-slate-800/50 text-slate-300'
              }`}
            >
              {v.status}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 mt-3 pt-2.5 hud-hairline-t">
            <div>
              <div className="hud-label">SPEED</div>
              <div className="hud-value text-[12px] font-semibold">{v.speedKmh} km/h</div>
            </div>
            <div>
              <div className="hud-label">ROUTE HOPS</div>
              <div className="hud-value text-[12px] font-semibold">
                {v.routeNodes.length > 0 ? v.routeNodes.length : 'FREE'}
              </div>
            </div>
            <div>
              <div className="hud-label">ETA</div>
              <div className="hud-value text-[12px] font-semibold">
                {v.etaSeconds > 0 ? `${Math.round(v.etaSeconds)}s` : '—'}
              </div>
            </div>
          </div>

          <div className="mt-2.5 pt-2 hud-hairline-t space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span className="hud-label">CORRIDOR</span>
              <span className="font-mono-tech text-slate-200">{currentRoad?.name ?? v.roadId}</span>
            </div>
            <div className="flex justify-between">
              <span className="hud-label">DESTINATION</span>
              <span className="font-mono-tech text-cyan-300">
                {destNode ? destNode.label : 'ROAMING'}
              </span>
            </div>
          </div>

          {isEmergency && (
            <button
              onClick={() => onStartRouteFromVehicle(v.id)}
              className="mt-3 w-full py-1.5 px-2 text-[10px] font-mono-tech border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Navigation className="w-3 h-3" />
              ASSIGN DESTINATION ON MAP
            </button>
          )}
        </div>
      );
    }

    if (selection.type === 'incident') {
      const inc = snapshot.incidents.find((item) => item.id === selection.id);
      if (!inc) return null;
      const unit = inc.assignedUnitId
        ? snapshot.vehicles.find((v) => v.id === inc.assignedUnitId)
        : null;

      return (
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="hud-label text-red-400">ACTIVE INCIDENT • {inc.type}</div>
              <div className="text-[14px] font-semibold text-slate-100 mt-0.5">
                {inc.code} — {inc.locationLabel}
              </div>
            </div>
            <span className="px-1.5 py-0.5 text-[9px] font-mono-tech border border-red-500/50 bg-red-500/15 text-red-300">
              {inc.severity}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-3 pt-2.5 hud-hairline-t">
            <div>
              <div className="hud-label">ASSIGNED UNIT</div>
              <div className="hud-value text-[12px] font-semibold text-cyan-300">
                {unit ? unit.callsign : 'UNASSIGNED'}
              </div>
            </div>
            <div>
              <div className="hud-label">UNIT STATUS</div>
              <div className="hud-value text-[12px] font-semibold">
                {unit ? unit.status : 'STANDBY'}
              </div>
            </div>
          </div>

          <div className="mt-2.5">
            <div className="flex justify-between mb-1">
              <span className="hud-label">STABILIZATION</span>
              <span className="text-[10px] font-mono-tech text-slate-300">
                {Math.round(inc.responseProgress * 100)}%
              </span>
            </div>
            <div className="h-1.5 bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all"
                style={{ width: `${Math.round(inc.responseProgress * 100)}%` }}
              />
            </div>
          </div>

          <button
            onClick={() => onResolveIncident(inc.id)}
            className="mt-3 w-full py-1.5 px-2 text-[10px] font-mono-tech border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-3 h-3" />
            CLEAR & RESOLVE INCIDENT
          </button>
        </div>
      );
    }

    if (selection.type === 'node') {
      const node = snapshot.nodes[selection.id];
      if (!node) return null;
      return (
        <div>
          <div className="hud-label text-cyan-400">INTERSECTION NODE • {node.district}</div>
          <div className="text-[14px] font-semibold text-slate-100 mt-0.5">{node.label}</div>

          <div className="grid grid-cols-2 gap-2.5 mt-3 pt-2.5 hud-hairline-t">
            <div>
              <div className="hud-label">SIGNAL PHASE</div>
              <div className="hud-value text-[12px] font-semibold">
                {node.hasTrafficLight ? node.lightPhase.replace('_', ' ') : 'UNCONTROLLED'}
              </div>
            </div>
            <div>
              <div className="hud-label">CONNECTED LINKS</div>
              <div className="hud-value text-[12px] font-semibold">
                {node.neighborRoadIds.length} ROADS
              </div>
            </div>
          </div>

          <div className="flex gap-1.5 mt-3">
            <button
              onClick={() => onRouteUnitToNode(node.id)}
              className="flex-1 py-1.5 px-2 text-[10px] font-mono-tech border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              <Navigation className="w-3 h-3" />
              ROUTE HERE
            </button>
            <button
              onClick={() => onSpawnIncidentAtNode(node.id)}
              className="flex-1 py-1.5 px-2 text-[10px] font-mono-tech border border-red-500/50 bg-red-500/15 hover:bg-red-500/25 text-red-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              <Siren className="w-3 h-3" />
              ACCIDENT
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 12 }}
        transition={{ duration: 0.16 }}
        className="pointer-events-auto relative w-[290px] hud-panel-solid reticle-corners p-3 shadow-2xl select-none"
      >
        <button
          onClick={onClose}
          className="absolute top-2.5 right-2.5 text-[#64748b] hover:text-slate-100 cursor-pointer"
          title="Close Inspector"
        >
          <X className="w-3.5 h-3.5" />
        </button>
        {renderContent()}
      </motion.div>
    </AnimatePresence>
  );
};
