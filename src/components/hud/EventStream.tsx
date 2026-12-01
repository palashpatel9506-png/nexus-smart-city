import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { EventCategory, LiveEvent } from '../../types/city';

interface EventStreamProps {
  events: LiveEvent[];
}

export const EventStream: React.FC<EventStreamProps> = ({ events }) => {
  const [filter, setFilter] = useState<'ALL' | EventCategory>('ALL');

  const visible =
    filter === 'ALL' ? events.slice(0, 18) : events.filter((e) => e.category === filter).slice(0, 18);

  return (
    <aside className="pointer-events-auto w-[262px] max-h-[calc(100vh-140px)] flex flex-col hud-panel reticle-corners select-none">
      <div className="px-2.5 py-2 hud-hairline-b flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 bg-cyan-400 animate-pulse" />
          <span className="hud-label text-slate-200">LIVE EVENT STREAM</span>
        </div>
        <span className="text-[9px] font-mono-tech text-[#64748b]">{events.length} LOGS</span>
      </div>

      {/* Category Filter */}
      <div className="px-2 py-1 hud-hairline-b flex items-center gap-1 overflow-x-auto">
        {(['ALL', 'INCIDENT', 'DISPATCH', 'ROUTING', 'TRAFFIC'] as const).map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`px-1.5 py-0.5 text-[8.5px] font-mono-tech tracking-wider transition-colors cursor-pointer ${
              filter === cat
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-[#64748b] hover:text-slate-200 border border-transparent'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Feed Items */}
      <div className="flex-1 overflow-y-auto nx-scroll divide-y divide-slate-400/10">
        <AnimatePresence initial={false}>
          {visible.map((ev) => {
            const barColor =
              ev.severity === 'critical'
                ? 'bg-red-500'
                : ev.severity === 'warn'
                ? 'bg-amber-400'
                : ev.severity === 'success'
                ? 'bg-emerald-400'
                : 'bg-cyan-400';
            const titleColor =
              ev.severity === 'critical'
                ? 'text-red-300'
                : ev.severity === 'warn'
                ? 'text-amber-200'
                : ev.severity === 'success'
                ? 'text-emerald-300'
                : 'text-cyan-200';

            return (
              <motion.div
                key={ev.id}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="relative pl-3 pr-2.5 py-2 hover:bg-white/[0.025] transition-colors"
              >
                <span className={`absolute left-0 top-2 bottom-2 w-[2px] ${barColor}`} />
                <div className="text-[9.5px] font-mono-tech text-[#64748b] leading-none">
                  {ev.simTimeStr}
                </div>
                <div className={`text-[10.5px] font-mono-tech font-semibold tracking-wide mt-1 ${titleColor}`}>
                  {ev.title}
                </div>
                <div className="text-[11px] text-[#9aa8b8] leading-snug mt-0.5">{ev.detail}</div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </aside>
  );
};
