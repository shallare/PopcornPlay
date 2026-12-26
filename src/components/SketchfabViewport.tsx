import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Check, Loader2, Sparkles } from 'lucide-react';
import type { CharacterPreset } from '../data/characters';

export interface CachedGlbAsset {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
}

const glbPromiseCache = new Map<string, Promise<CachedGlbAsset>>();
const MAX_GLB_CACHE_ENTRIES = 8;

/**
 * Browser-side equivalent of the server GLB compatibility converter:
 * converts removed `KHR_materials_pbrSpecularGlossiness` into `pbrMetallicRoughness`
 * so legacy Sketchfab GLBs fetched directly from Sketchfab CDN render in Three.js >= 0.150.
 */
function convertSpecGlossGlbArrayBuffer(input: ArrayBuffer): ArrayBuffer {
  if (input.byteLength < 28) return input;
  const view = new DataView(input);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
    return input;
  }
  const jsonChunkLen = view.getUint32(12, true);
  const jsonChunkType = view.getUint32(16, true);
  if (jsonChunkType !== 0x4e4f534a || 20 + jsonChunkLen > input.byteLength) {
    return input;
  }
  const rawJsonBytes = new Uint8Array(input, 20, jsonChunkLen);
  const rawJsonStr = new TextDecoder('utf-8').decode(rawJsonBytes);
  if (!rawJsonStr.includes('KHR_materials_pbrSpecularGlossiness')) {
    return input;
  }
  try {
    const json = JSON.parse(rawJsonStr) as {
      extensionsRequired?: string[];
      extensionsUsed?: string[];
      materials?: Array<{
        pbrMetallicRoughness?: Record<string, unknown>;
        extensions?: Record<string, unknown>;
      }>;
    };
    if (Array.isArray(json.materials)) {
      for (const mat of json.materials) {
        const sg = mat.extensions?.KHR_materials_pbrSpecularGlossiness as
          | {
              diffuseFactor?: number[];
              diffuseTexture?: Record<string, unknown>;
              glossinessFactor?: number;
              specularFactor?: number[];
            }
          | undefined;
        if (!sg) continue;
        const pbr: Record<string, unknown> = mat.pbrMetallicRoughness
          ? { ...mat.pbrMetallicRoughness }
          : {};
        if (Array.isArray(sg.diffuseFactor) && pbr.baseColorFactor === undefined) {
          pbr.baseColorFactor = sg.diffuseFactor;
        }
        if (sg.diffuseTexture && pbr.baseColorTexture === undefined) {
          pbr.baseColorTexture = sg.diffuseTexture;
        }
        if (pbr.metallicFactor === undefined) {
          const spec = Array.isArray(sg.specularFactor) ? sg.specularFactor : null;
          const maxSpec = spec ? Math.max(spec[0] ?? 0, spec[1] ?? 0, spec[2] ?? 0) : 0.1;
          pbr.metallicFactor = maxSpec > 0.45 ? 0.55 : 0.08;
        }
        if (pbr.roughnessFactor === undefined) {
          const gloss = typeof sg.glossinessFactor === 'number' ? sg.glossinessFactor : 0.45;
          pbr.roughnessFactor = Math.max(0.12, Math.min(0.95, 1 - gloss));
        }
        mat.pbrMetallicRoughness = pbr;
        if (mat.extensions) {
          delete mat.extensions.KHR_materials_pbrSpecularGlossiness;
          if (Object.keys(mat.extensions).length === 0) {
            delete mat.extensions;
          }
        }
      }
    }
    if (Array.isArray(json.extensionsRequired)) {
      json.extensionsRequired = json.extensionsRequired.filter(
        (e) => e !== 'KHR_materials_pbrSpecularGlossiness'
      );
      if (json.extensionsRequired.length === 0) delete json.extensionsRequired;
    }
    if (Array.isArray(json.extensionsUsed)) {
      json.extensionsUsed = json.extensionsUsed.filter(
        (e) => e !== 'KHR_materials_pbrSpecularGlossiness'
      );
      if (json.extensionsUsed.length === 0) delete json.extensionsUsed;
    }

    const encodedJson = new TextEncoder().encode(JSON.stringify(json));
    const padLen = (4 - (encodedJson.byteLength % 4)) % 4;
    const paddedJsonLen = encodedJson.byteLength + padLen;
    const tail = new Uint8Array(input, 20 + jsonChunkLen);
    const totalLen = 12 + 8 + paddedJsonLen + tail.byteLength;
    const out = new Uint8Array(totalLen);
    const outView = new DataView(out.buffer);
    outView.setUint32(0, 0x46546c67, true);
    outView.setUint32(4, 2, true);
    outView.setUint32(8, totalLen, true);
    outView.setUint32(12, paddedJsonLen, true);
    outView.setUint32(16, 0x4e4f534a, true);
    out.set(encodedJson, 20);
    for (let i = 0; i < padLen; i++) {
      out[20 + encodedJson.byteLength + i] = 0x20;
    }
    out.set(tail, 20 + paddedJsonLen);
    return out.buffer;
  } catch {
    return input;
  }
}

async function fetchValidGlb(
  targetUrl: string,
  credentials: RequestCredentials,
  timeoutMs = 55_000
): Promise<ArrayBuffer> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(targetUrl, {
      credentials,
      signal: controller.signal,
    });
    if (!res.ok) {
      const retryHeader = Number.parseInt(res.headers.get('retry-after') || '0', 10);
      let serverError = '';
      let needsToken = false;
      let reason = '';
      const errCt = (res.headers.get('content-type') || '').toLowerCase();
      if (errCt.includes('application/json')) {
        try {
          const payload = (await res.json()) as {
            error?: string;
            needsToken?: boolean;
            reason?: string;
          };
          if (typeof payload.error === 'string') serverError = payload.error.trim();
          if (payload.needsToken === true) needsToken = true;
          if (typeof payload.reason === 'string') reason = payload.reason;
        } catch {
          // ignore malformed error body
        }
      }
      const err = new Error(serverError ? `HTTP ${res.status} · ${serverError}` : `HTTP ${res.status}`) as Error & {
        status?: number;
        retryAfter?: number;
        needsToken?: boolean;
        reason?: string;
      };
      err.status = res.status;
      err.retryAfter = Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : 0;
      err.needsToken = needsToken;
      err.reason = reason;
      throw err;
    }
    if (res.redirected && res.url.includes('__cookie_check')) {
      const err = new Error('Session cookie check required') as Error & { status?: number };
      err.status = 401;
      throw err;
    }
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html') || ct.includes('application/json')) {
      throw new Error(`Unexpected GLB content-type: ${ct}`);
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 28) {
      throw new Error(`GLB payload too small (${buf.byteLength} bytes)`);
    }
    const magic = new DataView(buf).getUint32(0, true);
    if (magic !== 0x46546c67) {
      throw new Error('Invalid GLB binary header');
    }
    return buf;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function loadGlbAsset(uid: string): Promise<CachedGlbAsset> {
  const normalizedUid = uid.trim().toLowerCase();
  const existing = glbPromiseCache.get(normalizedUid);
  if (existing) {
    // Refresh LRU position
    glbPromiseCache.delete(normalizedUid);
    glbPromiseCache.set(normalizedUid, existing);
    return existing;
  }

  const promise = (async (): Promise<CachedGlbAsset> => {
    const baseUrl = `/api/sketchfab/model/${encodeURIComponent(normalizedUid)}`;
    let arrayBuffer: ArrayBuffer | null = null;
    let lastErr: unknown = null;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        arrayBuffer = await fetchValidGlb(baseUrl, 'include');
        break;
      } catch (err) {
        lastErr = err;
        const status = (err as { status?: number })?.status;
        const retryAfter = (err as { retryAfter?: number })?.retryAfter || 0;
        const needsToken = (err as { needsToken?: boolean })?.needsToken === true;

        if (needsToken || status === 404 || status === 400) break;

        // If the server hit a payload/proxy limit (e.g. Vercel 4.5MB cap), fetch via signed CDN URL
        if (status === 413 || status === 502 || status === 504 || attempt === 1) {
          try {
            const urlRes = await fetch(`${baseUrl}?mode=url`, {
              credentials: 'include',
              signal: AbortSignal.timeout(15_000),
            });
            if (urlRes.ok) {
              const urlJson = (await urlRes.json()) as { ok?: boolean; url?: string };
              if (urlJson.ok && typeof urlJson.url === 'string' && urlJson.url.startsWith('https://')) {
                arrayBuffer = await fetchValidGlb(urlJson.url, 'omit', 60_000);
                break;
              }
            }
          } catch (fallbackErr) {
            lastErr = fallbackErr;
          }
        }

        if (attempt < 2) {
          const delayMs = Math.min(4500, Math.max(900, retryAfter > 0 ? retryAfter * 1000 : 1200 * (attempt + 1)));
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }
    }

    if (!arrayBuffer) {
      throw lastErr || new Error('GLB download failed');
    }

    const compatibleBuffer = convertSpecGlossGlbArrayBuffer(arrayBuffer);
    const loader = new GLTFLoader();
    return await new Promise<CachedGlbAsset>((resolve, reject) => {
      loader.parse(
        compatibleBuffer,
        '',
        (gltf) => {
          resolve({
            scene: gltf.scene,
            clips: Array.isArray(gltf.animations) ? gltf.animations : [],
          });
        },
        (err) => {
          reject(err);
        }
      );
    });
  })().catch((err) => {
    glbPromiseCache.delete(normalizedUid);
    console.warn('[3D] Failed to load Sketchfab model', normalizedUid, err);
    throw err;
  });

  if (glbPromiseCache.size >= MAX_GLB_CACHE_ENTRIES) {
    const oldestKey = glbPromiseCache.keys().next().value;
    if (oldestKey) glbPromiseCache.delete(oldestKey);
  }
  glbPromiseCache.set(normalizedUid, promise);
  return promise;
}

function formatClipLabel(rawName: string, index: number, total: number): string {
  const cleaned = rawName
    .replace(/^mixamorig:/i, '')
    .replace(/^armature\|/i, '')
    .replace(/^skeleton\|/i, '')
    .replace(/[_|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || /^take\s*\d+$/i.test(cleaned) || /^animation\s*\d*$/i.test(cleaned) || cleaned.length > 22) {
    return `Anim ${index + 1}/${total}`;
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Pure Three.js WebGL GLB viewport — loads 3D models directly from `/api/sketchfab/model/:uid`.
 * Zero Sketchfab iframe, zero play/pause overlays, zero watermarks, zero thumbnail flash.
 * Displays ONE simple button ONLY when the 3D model actually embeds multiple built-in animations.
 */
export function SketchfabLiveViewport({
  uid,
  name,
  className = '',
  interactive = true,
  fitPadding = 1.32,
}: {
  uid: string;
  name: string;
  className?: string;
  interactive?: boolean;
  fitPadding?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<THREE.AnimationAction[]>([]);
  const activeIdxRef = useRef(0);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorReason, setErrorReason] = useState<
    'missing_api' | 'needs_token' | 'invalid_token' | 'server_busy' | 'rate_limit' | 'session' | 'webgl' | 'generic'
  >('generic');
  const [errorDetail, setErrorDetail] = useState<string>('');
  const [animNames, setAnimNames] = useState<string[]>([]);
  const [animIndex, setAnimIndex] = useState(0);
  const [retryNonce, setRetryNonce] = useState(0);

  const cycleAnimation = useCallback(() => {
    const actions = actionsRef.current;
    if (actions.length <= 1) return;
    const prevIdx = activeIdxRef.current;
    const nextIdx = (prevIdx + 1) % actions.length;
    const prevAction = actions[prevIdx];
    const nextAction = actions[nextIdx];
    if (nextAction) {
      nextAction.reset().setEffectiveWeight(1).fadeIn(0.24).play();
      if (prevAction && prevAction !== nextAction) {
        prevAction.fadeOut(0.24);
      }
    }
    activeIdxRef.current = nextIdx;
    setAnimIndex(nextIdx);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !uid) return;

    let disposed = false;
    mixerRef.current = null;
    actionsRef.current = [];
    activeIdxRef.current = 0;
    setAnimNames([]);
    setAnimIndex(0);
    setErrorDetail('');
    setStatus('loading');

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          alpha: true,
        });
      } catch (err) {
        console.warn('[3D] WebGLRenderer init failed:', err);
        setErrorReason('webgl');
        setStatus('error');
        return;
      }
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.replaceChildren();
    container.appendChild(renderer.domElement);

    let contextLost = false;
    let modelLoaded = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      if (!disposed) {
        setErrorReason('webgl');
        setStatus('error');
      }
    };
    const onContextRestored = () => {
      contextLost = false;
      if (!disposed) {
        resize();
        if (modelLoaded) setStatus('ready');
      }
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    const scene = new THREE.Scene();
    let envTarget: THREE.WebGLRenderTarget | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmrem.dispose();
    } catch (err) {
      console.warn('[3D] PMREMGenerator unavailable, continuing with direct lights:', err);
    }

    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.05, 250);
    camera.position.set(0, 1.2, 3.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.enabled = interactive;
    controls.target.set(0, 0.7, 0);
    controls.update();

    scene.add(new THREE.HemisphereLight(0xfff4e6, 0x221015, 1.5));
    const keyLight = new THREE.DirectionalLight(0xfff6e5, 2.0);
    keyLight.position.set(3.2, 5.5, 4.4);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xfde6d2, 0.9);
    fillLight.position.set(0, 2.0, 5.0);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0xe54458, 0.95);
    rimLight.position.set(-3.8, 2.8, -3.5);
    scene.add(rimLight);

    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    loadGlbAsset(uid)
      .then((asset) => {
        if (disposed) return;

        let cloned: THREE.Object3D;
        try {
          cloned = SkeletonUtils.clone(asset.scene);
        } catch {
          cloned = asset.scene.clone(true);
        }
        cloned.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.frustumCulled = false;
          }
        });
        cloned.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(cloned);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const validBox =
          Number.isFinite(size.x) &&
          Number.isFinite(size.y) &&
          Number.isFinite(size.z) &&
          Number.isFinite(center.x) &&
          Number.isFinite(center.y) &&
          Number.isFinite(center.z) &&
          Math.max(size.x, size.y, size.z) > 0.0001;

        const pivot = new THREE.Group();
        if (validBox) {
          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const targetSize = 1.9;
          const scale = targetSize / maxDim;
          cloned.scale.setScalar(scale);
          cloned.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        }
        pivot.add(cloned);
        scene.add(pivot);

        pivot.updateMatrixWorld(true);
        const normBox = new THREE.Box3().setFromObject(pivot);
        const normSize = new THREE.Vector3(1.2, 1.8, 1.0);
        const normCenter = new THREE.Vector3(0, 0.9, 0);
        if (!normBox.isEmpty()) {
          const tmpSize = new THREE.Vector3();
          const tmpCenter = new THREE.Vector3();
          normBox.getSize(tmpSize);
          normBox.getCenter(tmpCenter);
          if (
            Number.isFinite(tmpSize.x) &&
            Number.isFinite(tmpSize.y) &&
            Number.isFinite(tmpSize.z) &&
            Number.isFinite(tmpCenter.x) &&
            Number.isFinite(tmpCenter.y) &&
            Number.isFinite(tmpCenter.z)
          ) {
            normSize.copy(tmpSize);
            normCenter.copy(tmpCenter);
          }
        }

        const fovRad = THREE.MathUtils.degToRad(camera.fov);
        const aspect = Math.max(0.5, camera.aspect);
        const fitH = normSize.y / (2 * Math.tan(fovRad / 2));
        const fitW = normSize.x / (2 * Math.tan(fovRad / 2) * aspect);
        const rawDist = Math.max(fitH, fitW, normSize.z * 0.7) * fitPadding + normSize.z * 0.35;
        const distance = Number.isFinite(rawDist) && rawDist > 0.2 ? rawDist : 3.2;

        controls.target.copy(normCenter);
        camera.position.set(
          normCenter.x + distance * 0.22,
          normCenter.y + normSize.y * 0.12,
          normCenter.z + Math.max(1.2, distance)
        );
        controls.minDistance = Math.max(0.5, distance * 0.38);
        controls.maxDistance = Math.max(6, distance * 3.8);
        controls.update();

        // Bind real embedded animations directly from the GLB
        if (asset.clips.length > 0) {
          try {
            const mixer = new THREE.AnimationMixer(cloned);
            mixerRef.current = mixer;
            const actions = asset.clips.map((clip) => {
              const act = mixer.clipAction(clip);
              act.setLoop(THREE.LoopRepeat, Infinity);
              return act;
            });
            actionsRef.current = actions;
            activeIdxRef.current = 0;
            actions[0].play();
            setAnimIndex(0);
            setAnimNames(
              asset.clips.map((clip, i) => formatClipLabel(clip.name, i, asset.clips.length))
            );
          } catch (err) {
            console.warn('[3D] AnimationMixer setup skipped:', err);
          }
        }

        modelLoaded = true;
        if (!contextLost) setStatus('ready');
      })
      .catch((err) => {
        console.warn('[3D] Viewport render failed for', uid, err);
        if (!disposed) {
          const st = (err as { status?: number })?.status;
          const needsToken = (err as { needsToken?: boolean })?.needsToken === true;
          const reason = (err as { reason?: string })?.reason;
          const rawMsg = err instanceof Error ? err.message : String(err ?? '');
          const shortMsg = rawMsg.slice(0, 120);
          if (st === 404) setErrorReason('missing_api');
          else if (reason === 'invalid_token') setErrorReason('invalid_token');
          else if (needsToken || reason === 'missing_token') setErrorReason('needs_token');
          else if (st === 429) setErrorReason('rate_limit');
          else if (st === 503 || st === 502 || st === 504) setErrorReason('server_busy');
          else if (st === 401 || /cookie check/i.test(rawMsg)) setErrorReason('session');
          else setErrorReason('generic');
          setErrorDetail(shortMsg);
          setStatus('error');
        }
      });

    let lastNow = performance.now();
    let rafId = 0;

    const tick = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(tick);
      if (document.hidden || contextLost) return;
      const now = performance.now();
      const delta = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      if (mixerRef.current) {
        try {
          mixerRef.current.update(delta);
        } catch {
          mixerRef.current = null;
        }
      }
      controls.update();
      try {
        renderer.render(scene, camera);
      } catch {
        // Ignore transient GPU frame error
      }
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
      actionsRef.current = [];
      scene.clear();
      controls.dispose();
      envTarget?.dispose();
      renderer.renderLists.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [uid, interactive, fitPadding, retryNonce]);

  const currentAnimLabel = animNames[animIndex] || null;

  return (
    <div
      aria-label={name}
      className={`relative overflow-hidden bg-[radial-gradient(circle_at_50%_38%,#2a1219_0%,#120b0f_72%,#0a0608_100%)] ${className}`}
    >
      <div
        ref={containerRef}
        className={`w-full h-full ${interactive ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'}`}
      />

      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Loader2 className="w-6 h-6 text-[#F5DABF]/85 animate-spin" />
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center">
          <p className="text-[11px] font-medium text-white/80">
            {errorReason === 'missing_api'
              ? 'Serveur 3D introuvable sur ce lien (404)'
              : errorReason === 'invalid_token'
                ? 'Clé Sketchfab invalide ou expirée'
                : errorReason === 'needs_token'
                  ? 'Clé Sketchfab manquante côté serveur'
                  : errorReason === 'rate_limit'
                    ? 'Trop de requêtes Sketchfab — patientez un instant'
                    : errorReason === 'server_busy'
                      ? 'Serveur 3D momentanément indisponible'
                      : errorReason === 'session'
                        ? 'Session à actualiser — rechargez la page'
                        : errorReason === 'webgl'
                          ? 'Rendu WebGL indisponible sur ce navigateur'
                          : 'Modèle 3D indisponible pour le moment'}
          </p>
          {errorDetail && (
            <p className="text-[10px] font-mono text-white/50 max-w-full break-all leading-tight px-2">
              {errorDetail}
            </p>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              glbPromiseCache.delete(uid.trim().toLowerCase());
              setRetryNonce((n) => n + 1);
            }}
            className="px-3.5 py-1.5 rounded-full bg-[#6C151E] hover:brightness-110 border border-[#F5DABF]/40 text-[#F5DABF] text-[11px] font-bold cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* Only shown when the 3D model has multiple real built-in animations */}
      {status === 'ready' && animNames.length > 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            cycleAnimation();
          }}
          title="Changer l'animation intégrée du personnage"
          className="absolute bottom-2.5 right-2.5 z-20 px-3 py-1.5 rounded-full bg-black/70 hover:bg-[#6C151E] border border-[#F5DABF]/45 text-[#F5DABF] text-[11px] font-bold inline-flex items-center gap-1.5 backdrop-blur-md transition-colors cursor-pointer shadow-lg max-w-[85%]"
        >
          <Sparkles className="w-3 h-3 shrink-0" />
          <span className="truncate">{currentAnimLabel}</span>
          <span className="text-[10px] text-white/65 tabular-nums shrink-0">
            {animIndex + 1}/{animNames.length}
          </span>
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
