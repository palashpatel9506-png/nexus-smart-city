import React from 'react';
import { Eye, Layers, Compass, Plus, Minus, RotateCcw } from 'lucide-react';

interface TrafficOverlayProps {
  showTrafficOverlay: boolean;
  onToggleTrafficOverlay: () => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  cameraMode: '3d' | '2d';
  onToggleCameraMode: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetCamera: () => void;
}

export const TrafficOverlay: React.FC<TrafficOverlayProps> = ({
  showTrafficOverlay,
  onToggleTrafficOverlay,
  showLabels,
  onToggleLabels,
  cameraMode,
  onToggleCameraMode,
  onZoomIn,
  onZoomOut,
  onResetCamera,
}) => {
  return (
    <div className="flex flex-col items-end gap-1.5 pointer-events-auto">
      {/* Compact road state legend */}
      <div className="hud-panel px-2.5 py-1.5 flex items-center gap-3 text-[10px] font-mono-tech text-[#cbd5e1]">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-[3px] bg-[#10b981] inline-block" />
          NORMAL
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-[3px] bg-[#fbbf24] inline-block" />
          BUSY
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-[3px] bg-[#fb7185] inline-block" />
          HEAVY
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-[3px] bg-[#ef4444] border border-rose-200/70 inline-block" />
          BLOCKED
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-[3px] bg-[#38bdf8] inline-block" />
          EMG ROUTE
        </span>
      </div>

      {/* Map view & camera controls */}
      <div className="hud-panel flex items-center divide-x divide-slate-400/15">
        <button
          onClick={onToggleTrafficOverlay}
          title="Toggle 3D Traffic Density Heat Layer"
          className={`px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] font-mono-tech tracking-wider transition-colors cursor-pointer ${
            showTrafficOverlay
              ? 'bg-cyan-500/15 text-cyan-300'
              : 'text-[#8b98a9] hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <Layers className="w-3 h-3" />
          HEAT LAYER
        </button>

        <button
          onClick={onToggleLabels}
          title="Toggle District & Landmark Tags"
          className={`px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] font-mono-tech tracking-wider transition-colors cursor-pointer ${
            showLabels
              ? 'bg-cyan-500/15 text-cyan-300'
              : 'text-[#8b98a9] hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <Eye className="w-3 h-3" />
          TAGS
        </button>

        <button
          onClick={onToggleCameraMode}
          title="Switch 3D Perspective / 2D Top-Down"
          className="px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] font-mono-tech tracking-wider text-cyan-300 hover:bg-white/5 transition-colors cursor-pointer"
        >
          <Compass className="w-3 h-3" />
          {cameraMode === '3d' ? '3D TILT' : '2D TOP'}
        </button>

        <button
          onClick={onZoomIn}
          title="Zoom In"
          className="p-1.5 text-[#8b98a9] hover:text-slate-100 hover:bg-white/5 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={onZoomOut}
          title="Zoom Out"
          className="p-1.5 text-[#8b98a9] hover:text-slate-100 hover:bg-white/5 transition-colors cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={onResetCamera}
          title="Reset Camera View"
          className="p-1.5 text-[#8b98a9] hover:text-cyan-300 hover:bg-white/5 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
