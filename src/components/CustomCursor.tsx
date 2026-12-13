import React, { useEffect, useRef } from 'react';

const INTERACTIVE_SELECTOR =
  'a, button, [role="button"], select, summary, label[for], input[type="range"], input[type="checkbox"], input[type="radio"], .cursor-pointer';

export const CustomCursor: React.FC = () => {
  const ringRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!isFinePointer || prefersReducedMotion) return;

    const ring = ringRef.current;
    if (!ring) return;

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let visible = false;
    let interactive = false;
    let pressed = false;
    let rafId = 0;

    const updateVisual = () => {
      ring.style.opacity = !visible ? '0' : interactive ? '0.95' : '0.68';
      const scale = pressed ? 0.76 : interactive ? 1.38 : 1;
      ring.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%) scale(${scale})`;
      ring.style.borderColor = interactive ? '#F5DABF' : 'rgba(245, 218, 191, 0.58)';
      ring.style.backgroundColor = interactive
        ? 'rgba(108, 21, 30, 0.22)'
        : 'rgba(108, 21, 30, 0.08)';
    };

    const tick = () => {
      rafId = 0;
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      currentX += dx * 0.28;
      currentY += dy * 0.28;
      if (Math.abs(dx) < 0.35 && Math.abs(dy) < 0.35) {
        currentX = targetX;
        currentY = targetY;
        updateVisual();
        return;
      }
      updateVisual();
      rafId = window.requestAnimationFrame(tick);
    };

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'IFRAME') {
        if (visible) {
          visible = false;
          updateVisual();
        }
        return;
      }
      if (!visible) {
        currentX = e.clientX;
        currentY = e.clientY;
      }
      targetX = e.clientX;
      targetY = e.clientY;
      visible = true;
      interactive = Boolean(target?.closest(INTERACTIVE_SELECTOR));
      schedule();
    };

    const onPointerDown = () => {
      pressed = true;
      updateVisual();
    };

    const onPointerUp = () => {
      pressed = false;
      updateVisual();
    };

    const onMouseLeave = () => {
      visible = false;
      updateVisual();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('mouseleave', onMouseLeave);
    };
  }, []);

  return (
    <div
      ref={ringRef}
      aria-hidden="true"
      className="hidden md:block fixed top-0 left-0 z-[9999] pointer-events-none w-8 h-8 rounded-full border-[1.5px] opacity-0 transition-[border-color,background-color,opacity] duration-150 shadow-[0_0_16px_rgba(245,218,191,0.22)]"
    />
  );
};
