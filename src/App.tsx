import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CitySimulationEngine } from './simulation/cityEngine';
import type {
  AlgorithmType,
  CitySnapshot,
  InteractionMode,
  SelectionTarget,
  ViewMode,
} from './types/city';
import { TopCommandBar } from './components/hud/TopCommandBar';
import { ControlPanel } from './components/hud/ControlPanel';
import { EventStream } from './components/hud/EventStream';
import { AlgorithmPanel } from './components/hud/AlgorithmPanel';
import { InspectorDrawer } from './components/hud/InspectorDrawer';
import { CityMap } from './components/map/CityMap';
import { TrafficOverlay } from './components/map/TrafficOverlay';
import { AnalyticsView } from './components/views/AnalyticsView';
import { AlgorithmComparison } from './components/views/AlgorithmComparison';

export function App() {
  const [engine] = useState(() => new CitySimulationEngine());

  const [snapshot, setSnapshot] = useState<CitySnapshot>(() => engine.getSnapshot());
  const [playback, setPlayback] = useState(() => ({ ...engine.playback }));
  const [viewMode, setViewMode] = useState<ViewMode>('operations');
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);

  const [interactionMode, setInteractionMode] = useState<InteractionMode>('select');
  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [activeAlgorithm, setActiveAlgorithm] = useState<AlgorithmType>('astar');
  const [selectedVehicleId, setSelectedVehicleId] = useState('AMB_17');
  const [selectedDestinationId, setSelectedDestinationId] = useState('N_4_5');

  const [showTrafficOverlay, setShowTrafficOverlay] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [cameraMode, setCameraMode] = useState<'3d' | '2d'>('3d');
  const [cameraCommandSeq, setCameraCommandSeq] = useState(0);
  const [cameraCommandType, setCameraCommandType] = useState<
    'mode' | 'zoomIn' | 'zoomOut' | 'reset'
  >('reset');

  const pausedRef = useRef(paused);
  const speedRef = useRef(speed);
  useEffect(() => {
    pausedRef.current = paused;
    speedRef.current = speed;
  }, [paused, speed]);

  const syncStateFromEngine = useCallback(() => {
    setSnapshot(engine.getSnapshot());
    setPlayback({ ...engine.playback });
  }, [engine]);

  // 60fps simulation engine loop + 5Hz HUD telemetry refresh
  useEffect(() => {
    let raf = 0;
    let lastTime = performance.now();
    let uiAccum = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      engine.tick(dt, speedRef.current, pausedRef.current);

      uiAccum += dt;
      if (uiAccum >= 0.18) {
        uiAccum = 0;
        setSnapshot(engine.getSnapshot());
        setPlayback({ ...engine.playback });
      }
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  const emergencyVehicles = useMemo(
    () => snapshot.vehicles.filter((v) => v.kind !== 'car'),
    [snapshot.vehicles]
  );

  // Unified map click handler supporting all interactive field tools
  const handleMapSelect = useCallback(
    (target: SelectionTarget) => {
      if (!target) {
        setSelection(null);
        return;
      }

      if (interactionMode === 'block_road' && target.type === 'road') {
        engine.toggleBlockRoad(target.id);
        setSelection(target);
        syncStateFromEngine();
        return;
      }

      if (interactionMode === 'boost_traffic' && target.type === 'road') {
        engine.boostTrafficOnRoad(target.id, 0.38);
        setSelection(target);
        syncStateFromEngine();
        return;
      }

      if (interactionMode === 'spawn_accident') {
        let nodeId: string | null = null;
        if (target.type === 'node') nodeId = target.id;
        else if (target.type === 'road') {
          nodeId = engine.roads[target.id]?.to ?? null;
        }
        if (nodeId) {
          const types = ['COLLISION', 'MEDICAL', 'FIRE', 'HAZARD'] as const;
          const inc = engine.spawnIncident(
            nodeId,
            types[Math.floor(Math.random() * types.length)]
          );
          if (inc) setSelection({ type: 'incident', id: inc.id });
          setInteractionMode('select');
          syncStateFromEngine();
        }
        return;
      }

      if (interactionMode === 'set_route') {
        let destNodeId: string | null = null;
        if (target.type === 'node') destNodeId = target.id;
        else if (target.type === 'road') destNodeId = engine.roads[target.id]?.to ?? null;
        else if (target.type === 'incident') {
          destNodeId = engine.incidents.find((i) => i.id === target.id)?.nodeId ?? null;
        }
        if (destNodeId) {
          setSelectedDestinationId(destNodeId);
          engine.dispatchVehicleToNode(selectedVehicleId, destNodeId, activeAlgorithm);
          setSelection({ type: 'vehicle', id: selectedVehicleId });
          setInteractionMode('select');
          syncStateFromEngine();
        }
        return;
      }

      // Default inspect selection
      if (target.type === 'vehicle') {
        const v = engine.vehicles.find((item) => item.id === target.id);
        if (v && v.kind !== 'car') {
          setSelectedVehicleId(v.id);
        }
      }
      setSelection(target);
    },
    [activeAlgorithm, engine, interactionMode, selectedVehicleId, syncStateFromEngine]
  );

  const handleQuickSpawnIncident = useCallback(() => {
    const busyNodes = engine.nodeList.filter(
      (n) => !engine.incidents.some((inc) => !inc.resolved && inc.nodeId === n.id)
    );
    const pool = busyNodes.length > 0 ? busyNodes : engine.nodeList;
    const node = pool[Math.floor(Math.random() * pool.length)];
    const types = ['COLLISION', 'MEDICAL', 'FIRE', 'HAZARD'] as const;
    const inc = engine.spawnIncident(node.id, types[Math.floor(Math.random() * types.length)]);
    if (inc) setSelection({ type: 'incident', id: inc.id });
    syncStateFromEngine();
  }, [engine, syncStateFromEngine]);

  const handleRunAlgorithm = useCallback(() => {
    engine.dispatchVehicleToNode(selectedVehicleId, selectedDestinationId, activeAlgorithm);
    setSelection({ type: 'vehicle', id: selectedVehicleId });
    syncStateFromEngine();
  }, [activeAlgorithm, engine, selectedDestinationId, selectedVehicleId, syncStateFromEngine]);

  return (
    <div className="w-screen h-screen flex flex-col bg-[#0b1220] text-[#f1f5f9] overflow-hidden">
      {/* TOP COMMAND BAR */}
      <TopCommandBar
        simTimeSec={snapshot.simTimeSec}
        activeIncidentCount={snapshot.activeIncidentCount}
        blockedRoadCount={snapshot.blockedRoadCount}
        systemHealthPct={snapshot.systemHealthPct}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        paused={paused}
        speed={speed}
        onTogglePause={() => setPaused((p) => !p)}
        onChangeSpeed={setSpeed}
        onQuickSpawnIncident={handleQuickSpawnIncident}
      />

      {/* Compact tablet mode bar (visible below md breakpoint) */}
      <div className="flex md:hidden items-center justify-between px-3 py-1 hud-panel-solid hud-hairline-b text-[10px] font-mono-tech">
        <div className="flex gap-1">
          {(['operations', 'analytics', 'compare'] as ViewMode[]).map((m) => (
            <button
              key={m}
              onClick={() => setViewMode(m)}
              className={`px-2 py-0.5 border ${
                viewMode === m
                  ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-500/20 text-[#8b98a9]'
              }`}
            >
              {m.toUpperCase()}
            </button>
          ))}
        </div>
        <span className="text-emerald-400">{snapshot.systemHealthPct.toFixed(1)}% OK</span>
      </div>

      {/* MAIN VIEWPORT */}
      {viewMode === 'operations' && (
        <main className="relative flex-1 w-full h-full overflow-hidden">
          {/* Full-screen 3D City Digital Twin (Dominates 75-85%+ of visual area) */}
          <CityMap
            engine={engine}
            selection={selection}
            interactionMode={interactionMode}
            showTrafficOverlay={showTrafficOverlay}
            showLabels={showLabels}
            cameraMode={cameraMode}
            cameraCommandSeq={cameraCommandSeq}
            cameraCommandType={cameraCommandType}
            onSelectEntity={handleMapSelect}
          />

          {/* Active Field Tool Mode Banner */}
          {interactionMode !== 'select' && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20">
              <div className="pointer-events-auto hud-panel-solid px-3.5 py-1.5 border border-cyan-400/50 flex items-center gap-3">
                <span className="w-2 h-2 bg-cyan-400 animate-pulse" />
                <span className="text-[10.5px] font-mono-tech text-cyan-200 tracking-wider">
                  {interactionMode === 'block_road' && 'CLICK ANY ROAD SEGMENT TO BLOCK / UNBLOCK'}
                  {interactionMode === 'boost_traffic' && 'CLICK ANY ROAD SEGMENT TO INJECT TRAFFIC LOAD'}
                  {interactionMode === 'spawn_accident' &&
                    'CLICK ANY INTERSECTION OR ROAD TO TRIGGER INCIDENT'}
                  {interactionMode === 'set_route' &&
                    `CLICK DESTINATION NODE FOR ${
                      engine.vehicles.find((v) => v.id === selectedVehicleId)?.callsign ??
                      selectedVehicleId
                    }`}
                </span>
                <button
                  onClick={() => setInteractionMode('select')}
                  className="text-[9.5px] font-mono-tech text-[#8b98a9] hover:text-white border-l border-slate-500/30 pl-2 cursor-pointer"
                >
                  CANCEL
                </button>
              </div>
            </div>
          )}

          {/* LEFT FLOATING OPERATIONS HUD */}
          <div className="pointer-events-none absolute top-3 left-3 z-20 hidden sm:block">
            <ControlPanel
              snapshot={snapshot}
              interactionMode={interactionMode}
              onChangeMode={setInteractionMode}
              onSelectEntity={(target) => {
                setInteractionMode('select');
                handleMapSelect(target);
              }}
            />
          </div>

          {/* RIGHT NARROW LIVE EVENT STREAM */}
          <div className="pointer-events-none absolute top-3 right-3 z-20 hidden md:flex flex-col items-end">
            <EventStream events={snapshot.events} />
          </div>

          {/* BOTTOM-LEFT ALGORITHM EXECUTION & TELEMETRY */}
          <div className="pointer-events-none absolute bottom-3 left-3 z-20 max-w-[calc(100vw-24px)]">
            <AlgorithmPanel
              emergencyVehicles={emergencyVehicles}
              nodes={snapshot.nodeList}
              selectedVehicleId={selectedVehicleId}
              selectedDestinationId={selectedDestinationId}
              activeAlgorithm={activeAlgorithm}
              playback={playback}
              onChangeVehicle={(id) => {
                setSelectedVehicleId(id);
                setSelection({ type: 'vehicle', id });
              }}
              onChangeDestination={setSelectedDestinationId}
              onChangeAlgorithm={(algo) => {
                setActiveAlgorithm(algo);
                engine.setActiveAlgorithm(algo);
              }}
              onRunAlgorithm={handleRunAlgorithm}
              onOpenCompare={() => setViewMode('compare')}
            />
          </div>

          {/* BOTTOM-RIGHT CAMERA & TRAFFIC LAYER CONTROLS + INSPECTOR */}
          <div className="pointer-events-none absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2">
            {selection && (
              <InspectorDrawer
                selection={selection}
                snapshot={snapshot}
                onClose={() => setSelection(null)}
                onToggleBlockRoad={(roadId) => {
                  engine.toggleBlockRoad(roadId);
                  syncStateFromEngine();
                }}
                onBoostTraffic={(roadId) => {
                  engine.boostTrafficOnRoad(roadId, 0.38);
                  syncStateFromEngine();
                }}
                onNormalizeTraffic={(roadId) => {
                  engine.normalizeRoadTraffic(roadId);
                  syncStateFromEngine();
                }}
                onResolveIncident={(incId) => {
                  engine.resolveIncident(incId);
                  setSelection(null);
                  syncStateFromEngine();
                }}
                onSpawnIncidentAtNode={(nodeId) => {
                  const inc = engine.spawnIncident(nodeId, 'COLLISION');
                  if (inc) setSelection({ type: 'incident', id: inc.id });
                  syncStateFromEngine();
                }}
                onStartRouteFromVehicle={(vehId) => {
                  setSelectedVehicleId(vehId);
                  setInteractionMode('set_route');
                }}
                onRouteUnitToNode={(nodeId) => {
                  setSelectedDestinationId(nodeId);
                  engine.dispatchVehicleToNode(selectedVehicleId, nodeId, activeAlgorithm);
                  setSelection({ type: 'vehicle', id: selectedVehicleId });
                  syncStateFromEngine();
                }}
              />
            )}

            <TrafficOverlay
              showTrafficOverlay={showTrafficOverlay}
              onToggleTrafficOverlay={() => setShowTrafficOverlay((v) => !v)}
              showLabels={showLabels}
              onToggleLabels={() => setShowLabels((v) => !v)}
              cameraMode={cameraMode}
              onToggleCameraMode={() => {
                setCameraMode((m) => (m === '3d' ? '2d' : '3d'));
                setCameraCommandType('mode');
                setCameraCommandSeq((s) => s + 1);
              }}
              onZoomIn={() => {
                setCameraCommandType('zoomIn');
                setCameraCommandSeq((s) => s + 1);
              }}
              onZoomOut={() => {
                setCameraCommandType('zoomOut');
                setCameraCommandSeq((s) => s + 1);
              }}
              onResetCamera={() => {
                setCameraMode('3d');
                setCameraCommandType('reset');
                setCameraCommandSeq((s) => s + 1);
              }}
            />
          </div>
        </main>
      )}

      {viewMode === 'analytics' && (
        <AnalyticsView
          engine={engine}
          snapshot={snapshot}
          selection={selection}
          onSelectEntity={setSelection}
        />
      )}

      {viewMode === 'compare' && <AlgorithmComparison engine={engine} />}
    </div>
  );
}

export default App;
