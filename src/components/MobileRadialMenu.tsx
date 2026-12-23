import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { ActiveTab } from '../store/usePopcornStore';

export interface RadialNavItem {
  id: ActiveTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: boolean;
}

interface MobileRadialMenuProps {
  items: RadialNavItem[];
  activeTab: ActiveTab;
  onSelect: (id: ActiveTab) => void;
}

export function MobileRadialMenu({ items, activeTab, onSelect }: MobileRadialMenuProps) {
  const [open, setOpen] = useState(false);
  const [radius, setRadius] = useState(114);

  useEffect(() => {
    const computeRadius = () => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 375;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 667;
      const minDim = Math.min(vw, vh);
      // Guarantee full 360° ring + button diameters + labels fit comfortably inside viewport
      setRadius(Math.min(122, Math.max(94, Math.floor((minDim - 116) / 2))));
    };
    computeRadius();
    window.addEventListener('resize', computeRadius);
    return () => window.removeEventListener('resize', computeRadius);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const count = items.length || 1;
  const stepDeg = 360 / count;

  return (
    <div className="md:hidden">
      {/* Closed State: Compact floating circular FAB tucked cleanly in bottom-right */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ouvrir le menu de navigation"
          aria-expanded={false}
          style={{ bottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
          className="fixed right-4 z-[60] w-[54px] h-[54px] rounded-full bg-[#6C151E]/95 text-[#F5DABF] ring-1 ring-[#F5DABF]/55 shadow-[0_12px_34px_rgba(0,0,0,0.65),0_0_24px_rgba(217,65,84,0.32)] backdrop-blur-xl flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
        >
          <Menu className="w-6 h-6" />
        </button>
      )}

      {/* Open State: Full-screen frosted overlay + 360° orbital ring centered safely */}
      <div
        aria-hidden={!open}
        className={`fixed inset-0 z-[80] flex items-center justify-center transition-opacity duration-200 ${
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Dark Frosted Scrim */}
        <button
          type="button"
          aria-label="Fermer le menu"
          onClick={() => setOpen(false)}
          className="absolute inset-0 bg-black/72 backdrop-blur-md cursor-pointer"
        />

        {/* Subtle 360° Orbital Guide Ring */}
        <div
          aria-hidden="true"
          style={{
            width: `${radius * 2}px`,
            height: `${radius * 2}px`,
          }}
          className={`absolute rounded-full border border-white/15 bg-white/[0.03] pointer-events-none transition-transform duration-300 ${
            open ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
          }`}
        />

        {/* 360° Radial Navigation Items */}
        <nav
          aria-label="Navigation principale"
          className="relative w-0 h-0 flex items-center justify-center"
        >
          {items.map((item, idx) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const angleRad = ((-90 + idx * stepDeg) * Math.PI) / 180;
            const tx = Math.round(Math.cos(angleRad) * radius);
            const ty = Math.round(Math.sin(angleRad) * radius);
            const delayMs = open ? idx * 35 : 0;

            return (
              <button
                key={item.id}
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => {
                  onSelect(item.id);
                  setOpen(false);
                }}
                style={{
                  transform: open
                    ? `translate(${tx}px, ${ty}px) scale(1)`
                    : 'translate(0px, 0px) scale(0.35)',
                  opacity: open ? 1 : 0,
                  transitionDelay: `${delayMs}ms`,
                  transitionTimingFunction: 'cubic-bezier(0.34, 1.38, 0.64, 1)',
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 left-0 top-0 flex flex-col items-center gap-1.5 transition-[transform,opacity] duration-300 cursor-pointer focus:outline-none group"
              >
                <span
                  className={`w-[52px] h-[52px] rounded-full flex items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.58)] backdrop-blur-xl transition-transform group-active:scale-90 ${
                    item.accent
                      ? active
                        ? 'bg-[#F5DABF] text-[#1C1410] ring-2 ring-white'
                        : 'bg-[#6C151E] text-[#F5DABF] ring-1 ring-[#F5DABF]/60 gold-glow'
                      : active
                        ? 'bg-white text-[#1C1410] ring-2 ring-[#F5DABF]/80'
                        : 'bg-[#1D161A]/90 text-white ring-1 ring-white/25 hover:bg-white/20'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span
                  className={`text-[11px] font-semibold tracking-tight whitespace-nowrap drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] ${
                    active ? 'text-[#F5DABF]' : 'text-white/95'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}

          {/* Central Close (X) Button */}
          <button
            type="button"
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
            aria-label="Fermer le menu de navigation"
            aria-expanded={open}
            className={`relative z-10 w-[58px] h-[58px] rounded-full bg-[#F5DABF] text-[#1C1410] ring-2 ring-white/70 shadow-[0_12px_36px_rgba(0,0,0,0.7)] flex items-center justify-center cursor-pointer active:scale-90 transition-transform duration-300 ${
              open ? 'rotate-90 scale-100' : 'rotate-0 scale-75'
            }`}
          >
            <X className="w-6 h-6 stroke-[2.5]" />
          </button>
        </nav>
      </div>
    </div>
  );
}
