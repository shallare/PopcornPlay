import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, Play, RotateCw } from 'lucide-react';
import type { CharacterPreset } from '../data/characters';

interface SketchfabViewerApi {
  start: () => void;
  play: (cb?: (err: unknown) => void) => void;
  seekTo?: (time: number, cb?: (err: unknown) => void) => void;
  getAnimations: (cb: (err: unknown, animations: [string, string, number][]) => void) => void;
  setCurrentAnimationByUID: (uid: string, cb?: (err: unknown) => void) => void;
  getCameraLookAt: (
    cb: (
      err: unknown,
      camera: { position: [number, number, number]; target: [number, number, number] }
    ) => void
  ) => void;
  setCameraLookAt: (
    eye: [number, number, number],
    target: [number, number, number],
    duration?: number,
    cb?: (err: unknown) => void
  ) => void;
  addEventListener: (event: string, cb: () => void) => void;
}

declare global {
  interface Window {
    Sketchfab?: new (version: string, iframe: HTMLIFrameElement) => {
      init: (
        uid: string,
        options: Record<string, unknown> & {
          success: (api: SketchfabViewerApi) => void;
          error: () => void;
        }
      ) => void;
    };
  }
}

let sketchfabSdkPromise: Promise<boolean> | null = null;
function loadSketchfabViewerApi(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Sketchfab) return Promise.resolve(true);
  if (sketchfabSdkPromise) return sketchfabSdkPromise;

  sketchfabSdkPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-sketchfab-sdk="1"]');
    if (existing) {
      if (existing.dataset.loaded === '1') {
        resolve(Boolean(window.Sketchfab));
        return;
      }
      if (existing.dataset.loaded === 'err') {
        existing.remove();
      } else {
        const timeout = window.setTimeout(() => {
          if (!window.Sketchfab) sketchfabSdkPromise = null;
          resolve(Boolean(window.Sketchfab));
        }, 8000);
        existing.addEventListener(
          'load',
          () => {
            window.clearTimeout(timeout);
            resolve(Boolean(window.Sketchfab));
          },
          { once: true }
        );
        existing.addEventListener(
          'error',
          () => {
            window.clearTimeout(timeout);
            sketchfabSdkPromise = null;
            resolve(false);
          },
          { once: true }
        );
        return;
      }
    }

    const script = document.createElement('script');
    script.src = 'https://static.sketchfab.com/api/sketchfab-viewer-1.12.1.js';
    script.async = true;
    script.setAttribute('data-sketchfab-sdk', '1');
    const timeout = window.setTimeout(() => {
      if (!window.Sketchfab) sketchfabSdkPromise = null;
      resolve(Boolean(window.Sketchfab));
    }, 8000);
    script.onload = () => {
      window.clearTimeout(timeout);
      script.dataset.loaded = '1';
      resolve(Boolean(window.Sketchfab));
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      script.dataset.loaded = 'err';
      sketchfabSdkPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return sketchfabSdkPromise;
}

export function SketchfabLiveViewport({
  uid,
  thumbUrl,
  name,
  className = '',
  interactive = true,
  showMoveButton = true,
}: {
  uid: string;
  thumbUrl: string;
  name: string;
  priority?: 'high' | 'normal';
  className?: string;
  interactive?: boolean;
  showMoveButton?: boolean;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const apiRef = useRef<SketchfabViewerApi | null>(null);
  const animationsRef = useRef<[string, string, number][]>([]);
  const currentAnimIdxRef = useRef(0);
  const baseCameraRef = useRef<{
    target: [number, number, number];
    radius: number;
    azimuth: number;
    elev: number;
  } | null>(null);

  const [viewerReady, setViewerReady] = useState(false);
  const [fallbackDirectIframe, setFallbackDirectIframe] = useState(false);
  const [animatingPulse, setAnimatingPulse] = useState(false);
  const [hasAnimations, setHasAnimations] = useState(false);

  const performRandomMovement = useCallback(() => {
    const api = apiRef.current;
    if (!api) return;
    setAnimatingPulse(true);
    window.setTimeout(() => setAnimatingPulse(false), 600);

    try {
      const anims = animationsRef.current;
      if (anims.length > 0) {
        let nextIdx = Math.floor(Math.random() * anims.length);
        if (anims.length > 1 && nextIdx === currentAnimIdxRef.current) {
          nextIdx = (currentAnimIdxRef.current + 1 + Math.floor(Math.random() * (anims.length - 1))) % anims.length;
        }
        currentAnimIdxRef.current = nextIdx;
        const chosen = anims[nextIdx];
        if (chosen?.[0]) {
          api.setCurrentAnimationByUID(chosen[0], () => {
            try {
              api.seekTo?.(0);
              api.play();
            } catch {
              // ignore viewer playback error
            }
          });
        } else {
          api.play();
        }
      }

      const camBase = baseCameraRef.current;
      if (camBase) {
        const [tx, ty, tz] = camBase.target;
        const az = camBase.azimuth + (Math.random() - 0.5) * 2.1;
        const el = Math.max(-0.45, Math.min(0.75, camBase.elev + (Math.random() - 0.5) * 0.45));
        const r = camBase.radius * (0.86 + Math.random() * 0.24);
        const nx = tx + r * Math.cos(el) * Math.sin(az);
        const ny = ty + r * Math.sin(el);
        const nz = tz + r * Math.cos(el) * Math.cos(az);
        api.setCameraLookAt([nx, ny, nz], [tx, ty, tz], 1.15);
      }
    } catch {
      // ignore transient viewer API errors
    }
  }, []);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    apiRef.current = null;
    animationsRef.current = [];
    baseCameraRef.current = null;
    setHasAnimations(false);
    setViewerReady(false);
    setFallbackDirectIframe(false);

    // 90ms debounce prevents React StrictMode double-init collisions on the viewer SDK
    const bootTimer = window.setTimeout(() => {
      loadSketchfabViewerApi().then((sdkOk) => {
        if (cancelled) return;
        const iframe = iframeRef.current;
        if (!iframe || !iframe.isConnected || !sdkOk || !window.Sketchfab) {
          if (!cancelled) {
            setFallbackDirectIframe(true);
            setViewerReady(true);
          }
          return;
        }

        try {
          const client = new window.Sketchfab('1.12.1', iframe);
          client.init(uid, {
            autostart: 1,
            autospin: 0,
            transparent: 1,
            ui_controls: 0,
            ui_infos: 0,
            ui_stop: 0,
            ui_inspector: 0,
            ui_watermark: 0,
            ui_watermark_link: 0,
            ui_hint: 0,
            ui_help: 0,
            ui_settings: 0,
            ui_vr: 0,
            ui_fullscreen: 0,
            ui_annotations: 0,
            ui_fadeout: 0,
            preload: 1,
            dnt: 1,
            success: (api: SketchfabViewerApi) => {
              if (cancelled || !iframe.isConnected) return;
              apiRef.current = api;
              try {
                api.start();
                api.addEventListener('viewerready', () => {
                  if (cancelled || !iframe.isConnected || apiRef.current !== api) return;
                  setViewerReady(true);

                  try {
                    api.getAnimations((err, animations) => {
                      if (cancelled || err || !Array.isArray(animations) || animations.length === 0) {
                        return;
                      }
                      animationsRef.current = animations;
                      setHasAnimations(true);
                      const randIdx = Math.floor(Math.random() * animations.length);
                      currentAnimIdxRef.current = randIdx;
                      const firstAnim = animations[randIdx];
                      if (firstAnim?.[0]) {
                        api.setCurrentAnimationByUID(firstAnim[0], () => {
                          try {
                            api.play();
                          } catch {
                            // ignore
                          }
                        });
                      } else {
                        api.play();
                      }
                    });
                  } catch {
                    // ignore animation query error
                  }

                  try {
                    api.getCameraLookAt((camErr, cam) => {
                      if (cancelled || camErr || !cam?.position || !cam?.target) return;
                      const [tx, ty, tz] = cam.target;
                      const dx = cam.position[0] - tx;
                      const dy = cam.position[1] - ty;
                      const dz = cam.position[2] - tz;
                      const radius = Math.max(0.5, Math.hypot(dx, dy, dz));
                      const azimuth = Math.atan2(dx, dz);
                      const elev = Math.asin(Math.max(-0.9, Math.min(0.9, dy / radius)));
                      baseCameraRef.current = { target: [tx, ty, tz], radius, azimuth, elev };
                    });
                  } catch {
                    // ignore camera query error
                  }
                });
              } catch {
                if (!cancelled) setViewerReady(true);
              }
            },
            error: () => {
              if (!cancelled) {
                setFallbackDirectIframe(true);
                setViewerReady(true);
              }
            },
          });
        } catch {
          if (!cancelled) {
            setFallbackDirectIframe(true);
            setViewerReady(true);
          }
        }
      });
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(bootTimer);
      apiRef.current = null;
    };
  }, [uid]);

  const directSrc = fallbackDirectIframe
    ? `https://sketchfab.com/models/${uid}/embed?autostart=1&transparent=1&ui_controls=0&ui_infos=0&ui_stop=0&ui_inspector=0&ui_watermark=0&ui_hint=0&ui_help=0&ui_settings=0&ui_vr=0&ui_fullscreen=0&ui_annotations=0&dnt=1`
    : undefined;

  return (
    <div className={`relative overflow-hidden bg-[#120d11] ${className}`}>
      <img
        src={thumbUrl}
        alt={name}
        draggable={false}
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          viewerReady ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      />

      {!viewerReady && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/30 pointer-events-none">
          <Loader2 className="w-5 h-5 text-[#F5DABF] animate-spin" />
        </div>
      )}

      <iframe
        key={uid}
        ref={iframeRef}
        src={directSrc}
        title={name}
        allow="autoplay; fullscreen; xr-spatial-tracking"
        className={`absolute inset-0 w-full h-full border-0 transition-opacity duration-300 ${
          viewerReady ? 'opacity-100' : 'opacity-0'
        } ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
      />

      {showMoveButton && viewerReady && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            performRandomMovement();
          }}
          title="Déclencher un mouvement 3D"
          className={`absolute bottom-2.5 right-2.5 z-20 px-3 py-1.5 rounded-full bg-black/70 hover:bg-[#6C151E] border border-[#F5DABF]/45 text-[#F5DABF] text-[11px] font-bold inline-flex items-center gap-1.5 backdrop-blur-md transition-all cursor-pointer shadow-lg ${
            animatingPulse ? 'scale-105 bg-[#6C151E]' : ''
          }`}
        >
          {hasAnimations ? (
            <Play className="w-3 h-3 fill-current" />
          ) : (
            <RotateCw className="w-3 h-3" />
          )}
          <span>Mouvement</span>
        </button>
      )}
    </div>
  );
}

export function SketchfabCharacterGallery({
  characters,
  selectedId,
  onSelect,
  layout = 'row',
  stageHeightClass = 'h-[138px]',
}: {
  characters: CharacterPreset[];
  selectedId?: string;
  onSelect: (char: CharacterPreset) => void;
  layout?: 'row' | 'grid';
  stageHeightClass?: string;
}) {
  return (
    <div
      className={
        layout === 'row'
          ? 'flex flex-nowrap gap-3 overflow-x-auto pb-2 no-scrollbar snap-x snap-mandatory'
          : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3'
      }
    >
      {characters.map((char) => {
        const selected = selectedId === char.id;
        return (
          <button
            key={char.id}
            type="button"
            onClick={() => onSelect(char)}
            className={`group rounded-[18px] p-2 transition-all cursor-pointer flex flex-col justify-between text-left border select-none ${
              layout === 'row' ? 'w-[144px] sm:w-[158px] shrink-0 snap-start' : 'w-full'
            } ${
              selected
                ? 'bg-[#6C151E]/45 border-[#F5DABF]/75 shadow-[0_10px_28px_rgba(108,21,30,0.42)]'
                : 'bg-white/[0.06] border-white/14 hover:bg-white/[0.11] hover:border-white/30'
            }`}
          >
            <div className={`relative w-full ${stageHeightClass} rounded-[12px] overflow-hidden bg-[#120d11]`}>
              <img
                src={char.thumbUrl}
                alt={char.name}
                loading="lazy"
                decoding="async"
                draggable={false}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              {selected && (
                <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#F5DABF] text-[#1C1410] flex items-center justify-center shadow z-10">
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
              )}
            </div>

            <div className="pt-2 px-0.5 space-y-0.5">
              <p className="text-xs font-bold text-white truncate group-hover:text-[#F5DABF] transition-colors">
                {char.name}
              </p>
              <p className="text-[10px] text-white/60 truncate">{char.category}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
