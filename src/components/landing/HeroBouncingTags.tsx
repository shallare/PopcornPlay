import React, { useEffect, useRef, useState } from 'react';

interface HeroBouncingTagsProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  cinemaWordRef: React.RefObject<HTMLSpanElement | null>;
  mobileWordRef: React.RefObject<HTMLSpanElement | null>;
  leftCardRef: React.RefObject<HTMLDivElement | null>;
  rightCardRef: React.RefObject<HTMLDivElement | null>;
}

interface Pt {
  x: number;
  y: number;
}

/** Smooth quadratic parabola sampler for silky rubber-ball arcs */
function sampleArc(p0: Pt, p1: Pt, apexOffsetY: number, steps: number): Pt[] {
  const cx = (p0.x + p1.x) * 0.5;
  const cy = Math.min(p0.y, p1.y) - apexOffsetY;
  const pts: Pt[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    pts.push({
      x: inv * inv * p0.x + 2 * inv * t * cx + t * t * p1.x,
      y: inv * inv * p0.y + 2 * inv * t * cy + t * t * p1.y,
    });
  }
  return pts;
}

function getRel(el: HTMLElement, stageRect: DOMRect) {
  const r = el.getBoundingClientRect();
  return {
    cx: r.left - stageRect.left + r.width / 2,
    cy: r.top - stageRect.top + r.height / 2,
    top: r.top - stageRect.top,
    left: r.left - stageRect.left,
    right: r.right - stageRect.left,
  };
}

function triggerWordImpact(el: HTMLElement | null) {
  if (!el) return;
  el.animate(
    [
      { transform: 'translate3d(0,0,0) scale(1,1)' },
      { transform: 'translate3d(0,7px,0) scale(1.06,0.9)', offset: 0.28 },
      { transform: 'translate3d(0,-3px,0) scale(0.98,1.03)', offset: 0.65 },
      { transform: 'translate3d(0,0,0) scale(1,1)' },
    ],
    { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
  );
}

function triggerCardImpact(el: HTMLElement | null, side: 'left' | 'right') {
  if (!el) return;
  const dir = side === 'left' ? -1 : 1;
  el.animate(
    [
      { transform: 'translate3d(0,0,0) rotate(0deg)' },
      { transform: `translate3d(${dir * 4}px, 12px, 0) rotate(${dir * 2.8}deg)`, offset: 0.28 },
      { transform: `translate3d(${-dir * 2}px, -3px, 0) rotate(${-dir * 0.8}deg)`, offset: 0.68 },
      { transform: 'translate3d(0,0,0) rotate(0deg)' },
    ],
    { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
  );
}

function playBallSequence(
  actor: HTMLDivElement,
  ball: HTMLDivElement,
  pill: HTMLDivElement,
  wordEl: HTMLElement,
  cardEl: HTMLElement | null,
  stageRect: DOMRect,
  side: 'left' | 'right',
  delayMs: number
) {
  const w = stageRect.width;
  const h = stageRect.height;
  const dir = side === 'left' ? -1 : 1;
  const finalRot = side === 'left' ? -8 : 7;
  const duration = 2200;

  const wp = getRel(wordEl, stageRect);
  const cp = cardEl
    ? getRel(cardEl, stageRect)
    : {
        cx: side === 'left' ? w * 0.14 : w * 0.86,
        cy: h * 0.6,
        top: h * 0.52,
        left: side === 'left' ? w * 0.08 : w * 0.78,
        right: side === 'left' ? w * 0.22 : w * 0.92,
      };

  const pStart: Pt = { x: wp.cx + dir * 8, y: -36 };
  const pWord: Pt = { x: wp.cx, y: Math.max(46, wp.top + 4) };
  const pCard: Pt = {
    x: side === 'left' ? Math.max(66, cp.cx - 12) : Math.min(w - 66, cp.cx + 12),
    y: Math.max(wp.cy + 70, cp.top + 10),
  };
  const pWall: Pt = {
    x: side === 'left' ? 18 : w - 18,
    y: Math.max(130, (wp.cy + cp.top) * 0.5),
  };
  const pEnd: Pt = {
    x:
      side === 'left'
        ? Math.max(96, wp.left - 84)
        : Math.min(w - 96, wp.right + 84),
    y: Math.max(110, wp.cy + (side === 'left' ? 6 : 12)),
  };

  // Sample true parabolic arcs for butter-smooth rubber physics
  const seg1 = sampleArc(pStart, pWord, -28, 4); // drop straight with tiny curve
  const seg2 = sampleArc(pWord, pCard, 92, 6); // high bounce off word toward outer card
  const seg3 = sampleArc(pCard, pWall, 74, 5); // snappy bounce toward screen edge
  const seg4 = sampleArc(pWall, pEnd, 64, 6); // smooth rising return arc while unfolding

  const frames: Keyframe[] = [];
  const pushPt = (
    p: Pt,
    offset: number,
    sx = 1,
    sy = 1,
    rot = 0,
    opacity = 1
  ) => {
    frames.push({
      offset,
      opacity,
      transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${sx}, ${sy}) rotate(${rot}deg)`,
    });
  };

  pushPt(pStart, 0, 0.92, 1.08, 0, 0);
  seg1.forEach((p, idx) => {
    const last = idx === seg1.length - 1;
    const o = 0.04 + ((idx + 1) / seg1.length) * 0.17;
    pushPt(p, o, last ? 1.32 : 0.9, last ? 0.7 : 1.12, 0, 1);
  });
  seg2.forEach((p, idx) => {
    const last = idx === seg2.length - 1;
    const o = 0.21 + ((idx + 1) / seg2.length) * 0.24;
    pushPt(p, o, last ? 1.28 : 0.95, last ? 0.74 : 1.06, dir * (idx * 2), 1);
  });
  seg3.forEach((p, idx) => {
    const last = idx === seg3.length - 1;
    const o = 0.45 + ((idx + 1) / seg3.length) * 0.2;
    pushPt(p, o, last ? 0.66 : 0.94, last ? 1.34 : 1.06, dir * 10, 1);
  });
  seg4.forEach((p, idx) => {
    const t = (idx + 1) / seg4.length;
    const o = 0.65 + t * 0.35;
    const isEnd = idx === seg4.length - 1;
    pushPt(
      p,
      o,
      isEnd ? 1 : 0.96 + Math.sin(t * Math.PI) * 0.06,
      isEnd ? 1 : 1.04 - Math.sin(t * Math.PI) * 0.04,
      finalRot * t,
      1
    );
  });

  // Keep actor hidden offscreen at pStart before delay completes; fill:'both' applies keyframe 0 immediately
  actor.style.opacity = '0';
  actor.style.transform = `translate3d(${pStart.x.toFixed(1)}px, ${pStart.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  ball.style.opacity = '1';
  pill.style.opacity = '0';

  const mainAnim = actor.animate(frames, {
    duration,
    delay: delayMs,
    easing: 'linear',
    fill: 'both',
  });

  const ballAnim = ball.animate(
    [
      { offset: 0, opacity: 1, transform: 'scale(1)' },
      { offset: 0.72, opacity: 1, transform: 'scale(1)' },
      { offset: 0.83, opacity: 0.3, transform: 'scale(1.4, 0.72)' },
      { offset: 0.9, opacity: 0, transform: 'scale(0.35)' },
      { offset: 1, opacity: 0, transform: 'scale(0.2)' },
    ],
    { duration, delay: delayMs, fill: 'both' }
  );

  const pillAnim = pill.animate(
    [
      {
        offset: 0,
        opacity: 0,
        transform: `scaleX(0.2) scaleY(0.55) rotate(${finalRot * 1.4}deg)`,
      },
      {
        offset: 0.72,
        opacity: 0,
        transform: `scaleX(0.2) scaleY(0.55) rotate(${finalRot * 1.4}deg)`,
      },
      {
        offset: 0.84,
        opacity: 1,
        transform: `scaleX(0.58) scaleY(1.1) rotate(${finalRot * 1.15}deg)`,
        easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)',
      },
      {
        offset: 0.94,
        opacity: 1,
        transform: `scaleX(1.06) scaleY(0.96) rotate(${finalRot * 0.95}deg)`,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      {
        offset: 1,
        opacity: 1,
        transform: `scaleX(1) scaleY(1) rotate(${finalRot}deg)`,
      },
    ],
    { duration, delay: delayMs, fill: 'both' }
  );

  // Trigger zero-React-re-render WAAPI recoils directly on the word & card DOM nodes
  const tWord = window.setTimeout(() => triggerWordImpact(wordEl), delayMs + Math.round(duration * 0.21));
  const tCard = window.setTimeout(() => triggerCardImpact(cardEl, side), delayMs + Math.round(duration * 0.45));

  return () => {
    mainAnim.cancel();
    ballAnim.cancel();
    pillAnim.cancel();
    window.clearTimeout(tWord);
    window.clearTimeout(tCard);
  };
}

export function HeroBouncingTags({
  stageRef,
  cinemaWordRef,
  mobileWordRef,
  leftCardRef,
  rightCardRef,
}: HeroBouncingTagsProps) {
  const leftActorRef = useRef<HTMLDivElement | null>(null);
  const leftBallRef = useRef<HTMLDivElement | null>(null);
  const leftPillRef = useRef<HTMLDivElement | null>(null);

  const rightActorRef = useRef<HTMLDivElement | null>(null);
  const rightBallRef = useRef<HTMLDivElement | null>(null);
  const rightPillRef = useRef<HTMLDivElement | null>(null);

  const [settled, setSettled] = useState(false);
  const [replayKey, setReplayKey] = useState(0);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const isDesktop = window.innerWidth >= 768;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!isDesktop || reduced) {
      setSettled(true);
      return;
    }

    let cleanupL: (() => void) | undefined;
    let cleanupR: (() => void) | undefined;
    let settleTimer = 0;

    // Wait two frames so layout metrics match painted coordinates cleanly
    const bootTimer = window.setTimeout(() => {
      const s = stageRef.current;
      const cw = cinemaWordRef.current;
      const mw = mobileWordRef.current;
      const la = leftActorRef.current;
      const lb = leftBallRef.current;
      const lp = leftPillRef.current;
      const ra = rightActorRef.current;
      const rb = rightBallRef.current;
      const rp = rightPillRef.current;
      if (!s || !cw || !mw || !la || !lb || !lp || !ra || !rb || !rp) return;

      const stageRect = s.getBoundingClientRect();
      setSettled(false);

      cleanupL = playBallSequence(
        la,
        lb,
        lp,
        cw,
        leftCardRef.current,
        stageRect,
        'left',
        120
      );

      cleanupR = playBallSequence(
        ra,
        rb,
        rp,
        mw,
        rightCardRef.current,
        stageRect,
        'right',
        260
      );

      settleTimer = window.setTimeout(() => setSettled(true), 2550);
    }, 140);

    return () => {
      window.clearTimeout(bootTimer);
      window.clearTimeout(settleTimer);
      cleanupL?.();
      cleanupR?.();
    };
  }, [stageRef, cinemaWordRef, mobileWordRef, leftCardRef, rightCardRef, replayKey]);

  return (
    <div
      aria-hidden="true"
      className="hidden md:block absolute inset-0 z-40 pointer-events-none select-none overflow-x-clip"
    >
      {/* Left Physics Actor: Blue Ball -> @cinéphiles */}
      <div
        ref={leftActorRef}
        onClick={() => setReplayKey((k) => k + 1)}
        className={`absolute top-0 left-0 will-change-transform flex items-center justify-center ${
          settled ? 'pointer-events-auto cursor-pointer' : ''
        }`}
        style={{ opacity: 0, transform: 'translate3d(-9999px, -9999px, 0)' }}
      >
        <div
          className={
            settled
              ? 'animate-landing-float relative flex items-center justify-center'
              : 'relative flex items-center justify-center'
          }
        >
          <div
            ref={leftBallRef}
            className="w-8 h-8 rounded-full will-change-transform"
            style={{
              background:
                'radial-gradient(circle at 32% 30%, #60A5FA 0%, #2563EB 48%, #1E3A8A 100%)',
              boxShadow:
                '0 10px 26px -4px rgba(37, 99, 235, 0.72), inset 0 2px 4px rgba(255,255,255,0.55)',
            }}
          />
          <div
            ref={leftPillRef}
            className="absolute px-4 py-1.5 rounded-full bg-[#1D4ED8] text-white text-xs lg:text-[13px] font-bold tracking-tight whitespace-nowrap shadow-[0_14px_30px_-8px_rgba(29,78,216,0.65)] ring-1 ring-white/25 origin-center will-change-transform"
          >
            @cinéphiles
          </div>
        </div>
      </div>

      {/* Right Physics Actor: Emerald Ball -> @animefans */}
      <div
        ref={rightActorRef}
        onClick={() => setReplayKey((k) => k + 1)}
        className={`absolute top-0 left-0 will-change-transform flex items-center justify-center ${
          settled ? 'pointer-events-auto cursor-pointer' : ''
        }`}
        style={{ opacity: 0, transform: 'translate3d(-9999px, -9999px, 0)' }}
      >
        <div
          className={
            settled
              ? 'animate-landing-float relative flex items-center justify-center'
              : 'relative flex items-center justify-center'
          }
          style={{ animationDelay: '0.75s' }}
        >
          <div
            ref={rightBallRef}
            className="w-8 h-8 rounded-full will-change-transform"
            style={{
              background:
                'radial-gradient(circle at 32% 30%, #6EE7B7 0%, #10B981 48%, #047857 100%)',
              boxShadow:
                '0 10px 26px -4px rgba(16, 185, 129, 0.7), inset 0 2px 4px rgba(255,255,255,0.55)',
            }}
          />
          <div
            ref={rightPillRef}
            className="absolute px-4 py-1.5 rounded-full bg-[#10B981] text-white text-xs lg:text-[13px] font-bold tracking-tight whitespace-nowrap shadow-[0_14px_30px_-8px_rgba(16,185,129,0.6)] ring-1 ring-white/25 origin-center will-change-transform"
          >
            @animefans
          </div>
        </div>
      </div>
    </div>
  );
}
