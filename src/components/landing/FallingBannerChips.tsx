import React, { useEffect, useRef } from 'react';
import {
  Clapperboard,
  Film,
  Headphones,
  Heart,
  Mic,
  Play,
  Popcorn,
  Sparkles,
  Tv,
  Users,
} from 'lucide-react';

const CHIPS = [
  { Icon: Film, r: 22, bg: '#FFFFFF', fg: '#111114' },
  { Icon: Tv, r: 21, bg: '#111114', fg: '#FFFFFF' },
  { Icon: Popcorn, r: 23, bg: '#FFFFFF', fg: '#6C151E' },
  { Icon: Headphones, r: 21, bg: '#FFFFFF', fg: '#111114' },
  { Icon: Play, r: 20, bg: '#1E38F5', fg: '#FFFFFF' },
  { Icon: Users, r: 22, bg: '#FFFFFF', fg: '#111114' },
  { Icon: Sparkles, r: 20, bg: '#FFFFFF', fg: '#111114' },
  { Icon: Clapperboard, r: 22, bg: '#6C151E', fg: '#F5DABF' },
  { Icon: Heart, r: 20, bg: '#FFFFFF', fg: '#E11D48' },
  { Icon: Mic, r: 21, bg: '#FFFFFF', fg: '#111114' },
];

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  omega: number;
  active: boolean;
  releaseAt: number;
}

interface FallingBannerChipsProps {
  active: boolean;
}

/**
 * Real-time 2D rigid-body circle spill from the top-right corner of the chartreuse banner.
 * All circular icon chips pour out TOGETHER, collide and stack on one another,
 * roll down off the pile, bounce naturally off floor/walls, and settle organically —
 * mutating DOM transforms directly inside rAF with zero React re-renders.
 */
export function FallingBannerChips({ active }: FallingBannerChipsProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chipRefs = useRef<(HTMLDivElement | null)[]>([]);
  const hasPlayedRef = useRef(false);

  useEffect(() => {
    if (!active || hasPlayedRef.current) return;
    const container = containerRef.current;
    if (!container) return;

    const W = container.clientWidth || 960;
    const H = container.clientHeight || 220;
    const padX = 14;
    const padBottom = 10;
    const scaleFactor = W < 520 ? 0.8 : 1;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      hasPlayedRef.current = true;
      let cursorX = W - padX;
      CHIPS.forEach((cfg, i) => {
        const el = chipRefs.current[i];
        if (!el) return;
        const r = cfg.r * scaleFactor;
        cursorX -= r * 2 + 6;
        el.style.width = `${r * 2}px`;
        el.style.height = `${r * 2}px`;
        el.style.opacity = '1';
        el.style.transform = `translate3d(${Math.max(padX, cursorX)}px, ${H - padBottom - r * 2}px, 0) rotate(${(i % 2 ? 1 : -1) * 12}deg)`;
      });
      return;
    }

    hasPlayedRef.current = true;

    // Seed all balls together in a pouring funnel above the TOP-RIGHT corner
    const bodies: Body[] = CHIPS.map((cfg, i) => {
      const r = cfg.r * scaleFactor;
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = W - padX - r - 8 - col * (r * 1.95 + 4) - (i % 3) * 6;
      const y = -r * 1.2 - row * (r * 2.08);
      // Pouring velocity from the top-right downward & leftward so balls collide, pile, and roll out
      const vx = -(155 + (i % 4) * 58 + row * 28);
      const vy = 70 + (i % 3) * 45;
      const el = chipRefs.current[i];
      if (el) {
        el.style.width = `${r * 2}px`;
        el.style.height = `${r * 2}px`;
        el.style.opacity = '1';
      }
      return {
        x,
        y,
        vx,
        vy,
        r,
        angle: (i * 0.7) % (Math.PI * 2),
        omega: -(2.5 + (i % 3) * 1.4),
        active: true,
        releaseAt: i * 0.028, // tightly poured together within ~250ms
      };
    });

    const GRAVITY = 1580;
    const FLOOR_REST = 0.36;
    const WALL_REST = 0.42;
    const BALL_REST = 0.28;
    const FIXED_DT = 1 / 120;
    const MAX_FRAMES = 640;

    let rafId = 0;
    let lastTs = performance.now();
    let acc = 0;
    let elapsed = 0;
    let frameCount = 0;

    const render = () => {
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const el = chipRefs.current[i];
        if (!el) continue;
        const deg = (b.angle * 180) / Math.PI;
        el.style.transform = `translate3d(${(b.x - b.r).toFixed(2)}px, ${(b.y - b.r).toFixed(2)}px, 0) rotate(${deg.toFixed(1)}deg)`;
      }
    };

    const stepPhysics = (dt: number) => {
      const cW = container.clientWidth || W;
      const cH = container.clientHeight || H;
      const floorY = cH - padBottom;
      const leftX = padX;
      const rightX = cW - padX;

      // 1. Integrate forces & velocities
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (elapsed < b.releaseAt) continue;
        b.vy += GRAVITY * dt;
        // Mild air drag
        b.vx *= 0.9985;
        b.vy *= 0.9992;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.omega * dt;
      }

      // 2. Iterative circle-circle & boundary solver so balls stack solidly & roll off one another
      for (let iter = 0; iter < 5; iter++) {
        // Pairwise circle-circle collisions
        for (let i = 0; i < bodies.length; i++) {
          const a = bodies[i];
          if (elapsed < a.releaseAt) continue;
          for (let j = i + 1; j < bodies.length; j++) {
            const b = bodies[j];
            if (elapsed < b.releaseAt) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distSq = dx * dx + dy * dy;
            const minDist = a.r + b.r;
            if (distSq >= minDist * minDist || distSq === 0) continue;

            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;

            // Positional correction (equal mass, solid stacking)
            const corr = overlap * 0.52;
            a.x -= nx * corr;
            a.y -= ny * corr;
            b.x += nx * corr;
            b.y += ny * corr;

            if (iter === 0) {
              // Normal relative velocity
              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const vn = rvx * nx + rvy * ny;
              if (vn < 0) {
                const jImp = (-(1 + BALL_REST) * vn) * 0.5;
                a.vx -= jImp * nx;
                a.vy -= jImp * ny;
                b.vx += jImp * nx;
                b.vy += jImp * ny;

                // Tangential friction & rolling torque so upper balls roll off lower ones naturally
                const tx = -ny;
                const ty = nx;
                const vt = rvx * tx + rvy * ty;
                const jt = -vt * 0.22;
                a.vx -= jt * tx;
                a.vy -= jt * ty;
                b.vx += jt * tx;
                b.vy += jt * ty;

                a.omega -= (jt / a.r) * 1.1;
                b.omega += (jt / b.r) * 1.1;
              }
            }
          }
        }

        // Walls & floor
        for (let i = 0; i < bodies.length; i++) {
          const b = bodies[i];
          if (elapsed < b.releaseAt) continue;

          if (b.y + b.r > floorY) {
            b.y = floorY - b.r;
            if (b.vy > 0) {
              if (Math.abs(b.vy) < 42) {
                b.vy = 0;
              } else {
                b.vy = -b.vy * FLOOR_REST;
              }
            }
            // Ground rolling friction & realistic spin coupling
            b.vx *= 0.991;
            if (Math.abs(b.vx) < 4) {
              b.vx = 0;
              b.omega *= 0.85;
            } else {
              b.omega = b.vx / b.r;
            }
          }

          if (b.x - b.r < leftX) {
            b.x = leftX + b.r;
            if (b.vx < 0) b.vx = -b.vx * WALL_REST;
            b.omega *= 0.78;
          } else if (b.x + b.r > rightX) {
            b.x = rightX - b.r;
            if (b.vx > 0) b.vx = -b.vx * WALL_REST;
            b.omega *= 0.78;
          }
        }
      }
    };

    const tick = (now: number) => {
      const frameDt = Math.min(0.033, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      acc += frameDt;

      let steps = 0;
      while (acc >= FIXED_DT && steps < 6) {
        elapsed += FIXED_DT;
        stepPhysics(FIXED_DT);
        acc -= FIXED_DT;
        steps++;
      }

      render();
      frameCount++;

      // Stop loop once everything has naturally settled
      let totalSpeed = 0;
      for (let i = 0; i < bodies.length; i++) {
        totalSpeed += Math.abs(bodies[i].vx) + Math.abs(bodies[i].vy);
      }
      if (elapsed > 0.9 && (totalSpeed < 12 || frameCount > MAX_FRAMES)) {
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    render();
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [active]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 pointer-events-none overflow-hidden"
      aria-hidden="true"
    >
      {CHIPS.map(({ Icon, bg, fg }, i) => (
        <div
          key={i}
          ref={(el) => {
            chipRefs.current[i] = el;
          }}
          style={{
            opacity: 0,
            backgroundColor: bg,
            color: fg,
            position: 'absolute',
            left: 0,
            top: 0,
          }}
          className="rounded-full shadow-[0_10px_24px_-8px_rgba(0,0,0,0.34)] flex items-center justify-center will-change-transform"
        >
          <Icon className="w-[46%] h-[46%]" />
        </div>
      ))}
    </div>
  );
}
