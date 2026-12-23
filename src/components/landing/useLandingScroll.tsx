import React, { useEffect, useRef, useState } from 'react';

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return reduced;
}

export function useRevealOnView<T extends HTMLElement>(
  threshold = 0.12,
  rootMargin = '0px 0px -36px 0px'
): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (
      typeof window === 'undefined' ||
      !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold, rootMargin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold, rootMargin]);

  return [ref, visible];
}

/**
 * Zero-re-render direct-DOM scroll driver.
 * Updates CSS custom property `--p` (0 -> 1) and optional `--pt` (eased 0 -> 1)
 * directly on the target element inside a single rAF callback so scrolling runs
 * at silky 60/120fps with zero React re-renders.
 */
export function useScrollVar<T extends HTMLElement>(
  start = 0.12,
  span = 0.5
): React.RefObject<T | null> {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      el.style.setProperty('--p', '1');
      el.style.setProperty('--pt', '1');
      return;
    }

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const node = ref.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const total = vh + rect.height;
      const raw = Math.max(0, Math.min(1, (vh - rect.top) / Math.max(1, total)));
      const tRaw = Math.max(0, Math.min(1, (raw - start) / Math.max(0.01, span)));
      const eased = 1 - Math.pow(1 - tRaw, 3);
      node.style.setProperty('--p', raw.toFixed(4));
      node.style.setProperty('--pt', eased.toFixed(4));
    };

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [start, span]);

  return ref;
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  y?: number;
  scale?: number;
}

export function Reveal({
  children,
  className = '',
  delayMs = 0,
  y = 22,
  scale = 1,
}: RevealProps) {
  const [ref, visible] = useRevealOnView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible
          ? 'translate3d(0, 0, 0) scale(1)'
          : `translate3d(0, ${y}px, 0) scale(${scale})`,
        transition: `opacity 480ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, transform 560ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`,
        willChange: 'transform, opacity',
      }}
    >
      {children}
    </div>
  );
}

interface FloatingMentionProps {
  label: string;
  className?: string;
  colorClass: string;
  rotate?: number;
  visible?: boolean;
  delayMs?: number;
  floatDelay?: string;
}

export function FloatingMention({
  label,
  className = '',
  colorClass,
  rotate = -6,
  visible = true,
  delayMs = 0,
  floatDelay = '0s',
}: FloatingMentionProps) {
  return (
    <div
      className={`pointer-events-none select-none ${className}`}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible
          ? `translate3d(0, 0, 0) scale(1) rotate(${rotate}deg)`
          : `translate3d(0, 14px, 0) scale(0.78) rotate(${rotate * 1.4}deg)`,
        transition: `opacity 420ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, transform 540ms cubic-bezier(0.34, 1.45, 0.64, 1) ${delayMs}ms`,
      }}
    >
      <div
        className={`animate-landing-float px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-bold tracking-tight shadow-[0_14px_30px_-8px_rgba(0,0,0,0.32)] whitespace-nowrap ${colorClass}`}
        style={{ animationDelay: floatDelay }}
      >
        {label}
      </div>
    </div>
  );
}
