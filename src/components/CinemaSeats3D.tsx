import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Crown, Ear, MicOff, RotateCcw, Star } from 'lucide-react';
import { resolveCharacterPreset } from '../data/characters';
import type { AudioMode, RoomMember } from '../types';
import { CharacterAvatar } from './CharacterAvatar';

interface CinemaSeats3DProps {
  capacity: number;
  seated: RoomMember[];
  hostId: string;
  myUserId?: string;
  actualIsHost: boolean;
  speakingMap: Record<string, boolean>;
  audioMode: AudioMode;
  audioTargets: string[];
  youLabel: string;
  onMoveSeat: (seatIdx: number) => void;
  onSelectMember: (member: RoomMember) => void;
}

function createCarpetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 64, 64);
    const img = ctx.getImageData(0, 0, 64, 64);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const px = (i / 4) % 64;
      const py = Math.floor(i / 4 / 64);
      const weave = ((px + py) % 2 === 0 ? 10 : -10) + ((px * 7 + py * 13) % 15) - 7;
      const val = Math.max(0, Math.min(255, 128 + weave));
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0,0,0,0.68)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

function acquireWebGL2Context(): {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  isSoftware: boolean;
} | null {
  try {
    const canvas = document.createElement('canvas');
    const attrs: WebGLContextAttributes = {
      alpha: true,
      antialias: true,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    };
    const gl = canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null;
    if (!gl) return null;

    let isSoftware = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const rendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
        isSoftware = /swiftshader|llvmpipe|software|mesa offscreen/i.test(rendererStr);
      }
    } catch {
      isSoftware = false;
    }
    return { canvas, gl, isSoftware };
  } catch {
    return null;
  }
}

export function CinemaSeats3D({
  capacity,
  seated,
  hostId,
  myUserId,
  actualIsHost,
  speakingMap,
  audioMode,
  audioTargets,
  youLabel,
  onMoveSeat,
  onSelectMember,
}: CinemaSeats3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [modelLoading, setModelLoading] = useState(true);
  const [hoveredSeat, setHoveredSeat] = useState<number | null>(null);

  // Interactive CSS-3D camera state when WebGL2 is blocked by a sandboxed browser
  const [cssOrbit, setCssOrbit] = useState({ rotX: 20, rotY: -12, zoom: 1 });
  const cssDragRef = useRef<{ active: boolean; x: number; y: number; moved: boolean }>({
    active: false,
    x: 0,
    y: 0,
    moved: false,
  });

  // Direct DOM refs for zero-rerender 3D->2D badge projection
  const badgeRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const markDirtyRef = useRef<(() => void) | null>(null);

  const seatedMap = useMemo(() => {
    const map = new Map<number, RoomMember>();
    seated.forEach((m) => {
      if (m.seat_index != null) map.set(m.seat_index, m);
    });
    return map;
  }, [seated]);

  const propsRef = useRef({
    seatedMap,
    myUserId,
    actualIsHost,
    speakingMap,
    onMoveSeat,
    onSelectMember,
  });
  propsRef.current = {
    seatedMap,
    myUserId,
    actualIsHost,
    speakingMap,
    onMoveSeat,
    onSelectMember,
  };

  const resetCameraRef = useRef<(() => void) | null>(null);

  // Wake WebGL demand-renderer whenever occupancy, hover, or speaking changes
  useEffect(() => {
    markDirtyRef.current?.();
  }, [seated, hoveredSeat, speakingMap]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    setWebglUnavailable(false);
    setModelLoading(true);

    const webglProbe = acquireWebGL2Context();
    if (!webglProbe) {
      setWebglUnavailable(true);
      setModelLoading(false);
      return;
    }

    const { canvas, gl, isSoftware } = webglProbe;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        context: gl,
        antialias: !isSoftware,
        alpha: true,
        powerPreference: isSoftware ? 'default' : 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      setModelLoading(false);
      return;
    }

    const maxDpr = isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(maxDpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.shadowMap.enabled = false;

    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();

    // Amphitheater layout calibrated for sculpted 0.78m wide cinema seats
    const perRow = capacity <= 6 ? capacity : capacity <= 12 ? 6 : capacity <= 24 ? 8 : 10;
    const rowsCount = Math.max(1, Math.ceil(capacity / perRow));
    const aisleGap = perRow >= 6 ? 0.5 : 0;
    const seatSpacing = 0.96;
    const rowDepthStep = 1.38;
    const rowRise = 0.36;

    const widthFactor = perRow * seatSpacing + aisleGap;
    const depthFactor = rowsCount * rowDepthStep;
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 80);

    const targetCenter = new THREE.Vector3(0, rowsCount * 0.22 + 0.14, (rowsCount - 1) * 0.48);

    const setInitialCamera = () => {
      const camX = Math.min(2.3, widthFactor * 0.3);
      const camZ = Math.max(4.5, rowsCount * 1.44 + 2.35 + Math.max(0, widthFactor - 6) * 0.25);
      const camY = 2.45 + rowsCount * 0.58;
      camera.position.set(camX, camY, camZ);
    };
    setInitialCamera();

    const controls = new OrbitControls(camera, canvas);
    controls.target.copy(targetCenter);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 2.8;
    controls.maxDistance = Math.max(13, depthFactor + 8.5);
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minAzimuthAngle = -Math.PI * 0.85;
    controls.maxAzimuthAngle = Math.PI * 0.85;
    controls.update();

    // Studio cinema lighting (fast & crisp without heavy shadowmap/PMREM overhead)
    const ambient = new THREE.HemisphereLight(0xfff1dc, 0x1a090d, 1.15);
    scene.add(ambient);

    const screenBounce = new THREE.DirectionalLight(0xfff4d6, 1.35);
    screenBounce.position.set(0, 4.5, -5.0);
    scene.add(screenBounce);

    const overheadKey = new THREE.DirectionalLight(0xffe7cf, 1.1);
    overheadKey.position.set(3.5, 6.5, 4.5);
    scene.add(overheadKey);

    const crimsonFillL = new THREE.PointLight(0xd92638, 9, 20, 1.35);
    crimsonFillL.position.set(-widthFactor * 0.65, 2.4, rowsCount * 0.65);
    scene.add(crimsonFillL);

    const crimsonFillR = new THREE.PointLight(0xd92638, 9, 20, 1.35);
    crimsonFillR.position.set(widthFactor * 0.65, 2.4, rowsCount * 0.65);
    scene.add(crimsonFillR);

    const carpetBump = createCarpetTexture();
    const contactShadowTex = createContactShadowTexture();

    const carpetMat = new THREE.MeshStandardMaterial({
      color: 0x15080b,
      roughness: 0.92,
      metalness: 0.05,
      bumpMap: carpetBump,
      bumpScale: 0.012,
    });
    const riserMat = new THREE.MeshStandardMaterial({
      color: 0x1e0c11,
      roughness: 0.84,
      metalness: 0.08,
    });
    const ledStripMat = new THREE.MeshStandardMaterial({
      color: 0xf5dabf,
      emissive: 0xf5dabf,
      emissiveIntensity: 1.1,
      roughness: 0.3,
    });
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
    });

    // Cinema seat state PBR materials
    const velvetEmptyMat = new THREE.MeshStandardMaterial({
      color: 0xb01a29,
      roughness: 0.78,
      metalness: 0.04,
    });
    const velvetOccupiedMat = new THREE.MeshStandardMaterial({
      color: 0xc92232,
      emissive: 0x2a0509,
      emissiveIntensity: 0.35,
      roughness: 0.72,
      metalness: 0.05,
    });
    const velvetMeMat = new THREE.MeshStandardMaterial({
      color: 0xe6293d,
      emissive: 0x520b14,
      emissiveIntensity: 0.58,
      roughness: 0.66,
      metalness: 0.08,
    });
    const velvetHoverMat = new THREE.MeshStandardMaterial({
      color: 0xde2e40,
      emissive: 0x57171f,
      emissiveIntensity: 0.72,
      roughness: 0.64,
      metalness: 0.1,
    });
    const headrestCharcoalMat = new THREE.MeshStandardMaterial({
      color: 0x171417,
      roughness: 0.72,
      metalness: 0.06,
    });
    const frameObsidianMat = new THREE.MeshStandardMaterial({
      color: 0x1b171b,
      roughness: 0.42,
      metalness: 0.32,
    });
    const chromeTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd8dce3,
      roughness: 0.2,
      metalness: 0.9,
    });

    const speakerRingMat = new THREE.MeshStandardMaterial({
      color: 0xf5dabf,
      emissive: 0xf5dabf,
      emissiveIntensity: 1.65,
      roughness: 0.2,
    });
    const occupantBodyMat = new THREE.MeshStandardMaterial({
      color: 0x261d22,
      roughness: 0.48,
      metalness: 0.2,
    });
    const occupantHeadMat = new THREE.MeshStandardMaterial({
      color: 0xf5dabf,
      emissive: 0x3b2818,
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.12,
    });

    const speakHaloGeo = new THREE.TorusGeometry(0.24, 0.015, 8, 24);
    speakHaloGeo.rotateX(Math.PI / 2);
    const standeeFrontGeo = new THREE.CircleGeometry(0.24, 32);
    const standeeRingGeo = new THREE.RingGeometry(0.24, 0.27, 32);
    const standeeBackGeo = new THREE.CircleGeometry(0.27, 32);
    const seatHitGeo = new THREE.BoxGeometry(0.84, 1.24, 0.84);
    const shadowDiscGeo = new THREE.PlaneGeometry(0.92, 0.92);
    shadowDiscGeo.rotateX(-Math.PI / 2);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    const floorGeo = new THREE.PlaneGeometry(Math.max(18, widthFactor + 8), Math.max(18, depthFactor + 10));
    floorGeo.rotateX(-Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeo, carpetMat);
    floorMesh.position.set(0, -0.01, (rowsCount - 1) * 0.65);
    scene.add(floorMesh);

    const disposableGeos: THREE.BufferGeometry[] = [
      speakHaloGeo,
      standeeFrontGeo,
      standeeRingGeo,
      standeeBackGeo,
      seatHitGeo,
      shadowDiscGeo,
      floorGeo,
    ];
    const disposableExtraMats: THREE.Material[] = [];
    const textureCache = new Map<string, THREE.Texture>();
    const texLoader = new THREE.TextureLoader();
    texLoader.setCrossOrigin('anonymous');
    const standeeRingMat = new THREE.MeshStandardMaterial({
      color: 0xf5dabf,
      emissive: 0x6c151e,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.6,
      side: THREE.DoubleSide,
    });
    const standeeBackMat = new THREE.MeshStandardMaterial({
      color: 0x140d12,
      roughness: 0.7,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    const loadedTemplates: THREE.Object3D[] = [];

    const seatAnchors: THREE.Vector3[] = [];
    const seatGroups: {
      seatIdx: number;
      group: THREE.Group;
      chairPivot: THREE.Group;
      upholsteryMeshes: THREE.Mesh[];
      occupantGroup: THREE.Group;
      characterMount: THREE.Group;
      appliedOccupantKey: string | null;
      standeeMat: THREE.MeshBasicMaterial | null;
      speakHalo: THREE.Mesh;
      hitBox: THREE.Mesh;
    }[] = [];

    for (let rIdx = 0; rIdx < rowsCount; rIdx++) {
      const seatsInThisRow = Math.min(perRow, capacity - rIdx * perRow);
      const rowY = rIdx * rowRise;
      const rowZ = rIdx * rowDepthStep;

      if (rIdx > 0) {
        const riserW = seatsInThisRow * seatSpacing + aisleGap + 1.4;
        const riserGeo = new THREE.BoxGeometry(riserW, rowY, rowDepthStep + 0.15);
        disposableGeos.push(riserGeo);
        const riser = new THREE.Mesh(riserGeo, riserMat);
        riser.position.set(0, rowY / 2 - 0.005, rowZ + 0.08);
        scene.add(riser);

        const stripGeo = new THREE.BoxGeometry(riserW * 0.96, 0.018, 0.025);
        disposableGeos.push(stripGeo);
        const strip = new THREE.Mesh(stripGeo, ledStripMat);
        strip.position.set(0, rowY - 0.005, rowZ - rowDepthStep / 2 + 0.04);
        scene.add(strip);
      }

      for (let cIdx = 0; cIdx < seatsInThisRow; cIdx++) {
        const seatIdx = rIdx * perRow + cIdx;
        const centeredCol = cIdx - (seatsInThisRow - 1) / 2;
        const aisleShift =
          aisleGap > 0 ? (centeredCol < 0 ? -aisleGap * 0.5 : centeredCol > 0 ? aisleGap * 0.5 : 0) : 0;

        const baseX = centeredCol * seatSpacing + aisleShift;
        const arcCurveZ = centeredCol * centeredCol * 0.032;
        const posX = baseX;
        const posY = rowY;
        const posZ = rowZ + arcCurveZ;
        const yawTowardScreen = -baseX * 0.042;

        const group = new THREE.Group();
        group.position.set(posX, posY, posZ);
        group.rotation.y = yawTowardScreen;

        const contactShadow = new THREE.Mesh(shadowDiscGeo, contactShadowMat);
        contactShadow.position.set(0, 0.004, 0.02);
        group.add(contactShadow);

        const chairPivot = new THREE.Group();
        group.add(chairPivot);

        const occupantGroup = new THREE.Group();

        const characterMount = new THREE.Group();
        characterMount.position.set(0, 0.34, 0.05);
        occupantGroup.add(characterMount);

        const speakHalo = new THREE.Mesh(speakHaloGeo, speakerRingMat);
        speakHalo.position.set(0, 1.15, 0.05);
        speakHalo.visible = false;
        occupantGroup.add(speakHalo);

        occupantGroup.visible = false;
        group.add(occupantGroup);

        const hitBox = new THREE.Mesh(seatHitGeo, hitMat);
        hitBox.position.set(0, 0.62, 0.0);
        hitBox.userData = { seatIdx };
        group.add(hitBox);

        scene.add(group);
        seatAnchors.push(new THREE.Vector3(posX, posY + 1.38, posZ));
        seatGroups.push({
          seatIdx,
          group,
          chairPivot,
          upholsteryMeshes: [],
          occupantGroup,
          characterMount,
          appliedOccupantKey: null,
          standeeMat: null,
          speakHalo,
          hitBox,
        });
      }
    }

    // Demand-driven animation scheduler
    let rafId = 0;
    let dirtyFrames = 3;
    const requestRender = (frames = 2) => {
      dirtyFrames = Math.max(dirtyFrames, frames);
      if (!rafId && !disposed) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };
    markDirtyRef.current = () => requestRender(6);

    resetCameraRef.current = () => {
      setInitialCamera();
      controls.target.copy(targetCenter);
      controls.update();
      requestRender(4);
    };

    // Load sculpted cinema_seat.glb once and clone across amphitheater + Sketchfab character standees
    const loader = new GLTFLoader();

    const syncSeatCharacter = (sg: (typeof seatGroups)[number], mem: RoomMember | undefined) => {
      const preset = mem ? resolveCharacterPreset(mem.profile.avatar_url, sg.seatIdx) : null;
      const texUrl =
        mem?.profile.avatar_url && /^https?:\/\//i.test(mem.profile.avatar_url)
          ? mem.profile.avatar_url
          : preset?.thumbUrl ?? null;
      const targetKey = preset && texUrl ? `${preset.id}:${texUrl}` : null;
      if (sg.appliedOccupantKey === targetKey) return;
      sg.appliedOccupantKey = targetKey;
      sg.characterMount.clear();
      if (sg.standeeMat) {
        sg.standeeMat.dispose();
        sg.standeeMat = null;
      }
      if (!preset || !texUrl || !targetKey) return;

      const portraitMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.FrontSide,
      });
      sg.standeeMat = portraitMat;

      const applyTex = (tex: THREE.Texture) => {
        if (disposed || sg.standeeMat !== portraitMat) return;
        tex.colorSpace = THREE.SRGBColorSpace;
        portraitMat.map = tex;
        portraitMat.needsUpdate = true;
        requestRender(3);
      };

      const cached = textureCache.get(texUrl);
      if (cached) {
        applyTex(cached);
      } else {
        texLoader.load(
          texUrl,
          (loaded) => {
            textureCache.set(texUrl, loaded);
            applyTex(loaded);
          },
          undefined,
          () => {
            if (preset.thumbUrl && preset.thumbUrl !== texUrl) {
              texLoader.load(preset.thumbUrl, (fallbackTex) => {
                textureCache.set(preset.thumbUrl, fallbackTex);
                applyTex(fallbackTex);
              });
            }
          }
        );
      }

      const backDisc = new THREE.Mesh(standeeBackGeo, standeeBackMat);
      backDisc.position.set(0, 0.44, -0.004);
      const portraitDisc = new THREE.Mesh(standeeFrontGeo, portraitMat);
      portraitDisc.position.set(0, 0.44, 0.002);
      const rimRing = new THREE.Mesh(standeeRingGeo, standeeRingMat);
      rimRing.position.set(0, 0.44, 0.004);
      sg.characterMount.add(backDisc, portraitDisc, rimRing);
    };

    loader.load(
      '/models/cinema_seat.glb',
      (gltf) => {
        if (disposed) return;

        const template = gltf.scene;
        template.updateMatrixWorld(true);

        const rawBox = new THREE.Box3().setFromObject(template);
        const rawSize = new THREE.Vector3();
        const rawCenter = new THREE.Vector3();
        rawBox.getSize(rawSize);
        rawBox.getCenter(rawCenter);

        const normScale = rawSize.x > 0 ? 0.78 / rawSize.x : 1;
        template.scale.setScalar(normScale);
        template.position.set(
          -rawCenter.x * normScale,
          -rawBox.min.y * normScale,
          -rawCenter.z * normScale
        );
        template.updateMatrixWorld(true);

        template.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.geometry) {
            disposableGeos.push(obj.geometry);
          }
        });

        loadedTemplates.push(template);

        for (const sg of seatGroups) {
          const clone = template.clone(true);
          const upholstery: THREE.Mesh[] = [];
          clone.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
            const label = `${obj.name} ${srcMat?.name ?? ''}`.toLowerCase();
            if (label.includes('velvet') || label.includes('fabric') || label.includes('crimson')) {
              obj.material = velvetEmptyMat;
              upholstery.push(obj);
            } else if (label.includes('headrest') || label.includes('charcoal')) {
              obj.material = headrestCharcoalMat;
            } else if (label.includes('chrome') || label.includes('trim')) {
              obj.material = chromeTrimMat;
            } else {
              obj.material = frameObsidianMat;
            }
          });
          sg.chairPivot.add(clone);
          sg.upholsteryMeshes = upholstery;
        }

        setModelLoading(false);
        requestRender(4);
      },
      undefined,
      (err) => {
        if (!disposed) {
          console.warn('Failed to load cinema_seat.glb:', err);
          setModelLoading(false);
        }
      }
    );

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const hitTargets = seatGroups.map((s) => s.hitBox);
    let activeHover: number | null = null;
    let pointerDownPos = { x: 0, y: 0 };

    const pickSeat = (clientX: number, clientY: number): number | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitTargets, false);
      if (hits.length === 0) return null;
      const idx = hits[0].object.userData?.seatIdx;
      return typeof idx === 'number' ? idx : null;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      requestRender(8);
    };

    const onPointerMove = (e: PointerEvent) => {
      const idx = pickSeat(e.clientX, e.clientY);
      if (idx !== activeHover) {
        activeHover = idx;
        setHoveredSeat(idx);
        requestRender(3);
      }
      if (idx != null) {
        canvas.style.cursor = 'pointer';
      } else {
        canvas.style.cursor = 'grab';
      }
    };

    const onPointerLeave = () => {
      if (activeHover !== null) {
        activeHover = null;
        setHoveredSeat(null);
        requestRender(3);
      }
      canvas.style.cursor = '';
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const idx = pickSeat(e.clientX, e.clientY);
      if (idx == null) return;
      const mem = propsRef.current.seatedMap.get(idx);
      if (!mem) {
        propsRef.current.onMoveSeat(idx);
      } else {
        propsRef.current.onSelectMember(mem);
      }
    };

    const onControlsChange = () => requestRender(3);
    controls.addEventListener('change', onControlsChange);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
      requestRender(4);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    let viewW = Math.max(1, container.clientWidth);
    let viewH = Math.max(1, container.clientHeight);
    const updateSize = () => {
      viewW = Math.max(1, container.clientWidth);
      viewH = Math.max(1, container.clientHeight);
      camera.aspect = viewW / viewH;
      camera.updateProjectionMatrix();
      renderer.setSize(viewW, viewH, false);
      requestRender(3);
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    const projVec = new THREE.Vector3();
    const startTime = performance.now();

    function renderFrame(now: number) {
      rafId = 0;
      if (disposed) return;

      const elapsed = (now - startTime) * 0.001;
      const controlsMoved = controls.update();

      const { seatedMap: sMap, myUserId: meId, speakingMap: spkMap } = propsRef.current;
      let anyAnimating = controlsMoved;

      for (let i = 0; i < seatGroups.length; i++) {
        const sg = seatGroups[i];
        const mem = sMap.get(sg.seatIdx);
        const isMe = mem?.user_id === meId;
        const isHovered = activeHover === sg.seatIdx;
        const isSpeaking = mem ? !!spkMap[mem.user_id] : false;

        const targetMat = isHovered
          ? velvetHoverMat
          : isMe
            ? velvetMeMat
            : mem
              ? velvetOccupiedMat
              : velvetEmptyMat;

        for (let m = 0; m < sg.upholsteryMeshes.length; m++) {
          if (sg.upholsteryMeshes[m].material !== targetMat) {
            sg.upholsteryMeshes[m].material = targetMat;
          }
        }

        const targetTilt = mem ? 0.045 : 0;
        const tiltDelta = targetTilt - sg.chairPivot.rotation.x;
        if (Math.abs(tiltDelta) > 0.001) {
          sg.chairPivot.rotation.x += tiltDelta * 0.22;
          anyAnimating = true;
        } else {
          sg.chairPivot.rotation.x = targetTilt;
        }

        sg.occupantGroup.visible = !!mem;
        syncSeatCharacter(sg, mem);
        if (mem) {
          const seed = (sg.seatIdx + 1) * 1.73;
          const swayY = Math.sin(elapsed * 1.45 + seed) * 0.14 + Math.cos(elapsed * 0.68 + seed) * 0.06;
          const bobY = Math.sin(elapsed * 2.1 + seed) * 0.032 + (isSpeaking ? Math.abs(Math.sin(elapsed * 8.5 + seed)) * 0.045 : 0);
          const tiltZ = Math.sin(elapsed * 1.15 + seed * 1.4) * 0.055;
          sg.characterMount.position.set(0, 0.34 + bobY, 0.05);
          sg.characterMount.rotation.set(0, swayY, tiltZ);
          anyAnimating = true;

          sg.speakHalo.visible = isSpeaking;
          if (isSpeaking) {
            const pulse = 1 + Math.sin(elapsed * 7 + sg.seatIdx) * 0.14;
            sg.speakHalo.scale.set(pulse, 1, pulse);
            sg.group.position.y =
              Math.floor(sg.seatIdx / perRow) * rowRise + Math.sin(elapsed * 4) * 0.012;
          } else {
            sg.group.position.y = Math.floor(sg.seatIdx / perRow) * rowRise;
          }
        } else {
          sg.group.position.y = Math.floor(sg.seatIdx / perRow) * rowRise;
        }
      }

      renderer.render(scene, camera);

      // Update projected badge DOM positions directly with zero React setState overhead
      badgeRefs.current.forEach((el, seatIdx) => {
        const anchor = seatAnchors[seatIdx];
        if (!anchor) return;
        projVec.copy(anchor).project(camera);
        const visible =
          projVec.z > -1 && projVec.z < 1 && Math.abs(projVec.x) <= 1.05 && Math.abs(projVec.y) <= 1.05;
        if (!visible) {
          el.style.opacity = '0';
          return;
        }
        const x = (projVec.x * 0.5 + 0.5) * viewW;
        const y = (-projVec.y * 0.5 + 0.5) * viewH;
        const scale = Math.max(0.76, Math.min(1.06, 1.15 - projVec.z * 0.25));
        el.style.opacity = '1';
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(2)})`;
      });

      if (dirtyFrames > 0) dirtyFrames -= 1;
      if (anyAnimating || dirtyFrames > 0) {
        rafId = requestAnimationFrame(renderFrame);
      }
    }

    requestRender(4);

    return () => {
      disposed = true;
      markDirtyRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('change', onControlsChange);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      disposableGeos.forEach((g) => g.dispose());
      loadedTemplates.forEach((tpl) => {
        tpl.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((mat) => mat?.dispose?.());
          }
        });
      });
      carpetBump.dispose();
      contactShadowTex.dispose();
      textureCache.forEach((tex) => tex.dispose());
      seatGroups.forEach((sg) => sg.standeeMat?.dispose());
      disposableExtraMats.forEach((m) => m.dispose());
      [
        carpetMat,
        riserMat,
        ledStripMat,
        contactShadowMat,
        velvetEmptyMat,
        velvetOccupiedMat,
        velvetMeMat,
        velvetHoverMat,
        headrestCharcoalMat,
        frameObsidianMat,
        chromeTrimMat,
        speakerRingMat,
        standeeRingMat,
        standeeBackMat,
        occupantBodyMat,
        occupantHeadMat,
        hitMat,
      ].forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, [capacity]);

  const perRow = capacity <= 6 ? capacity : capacity <= 12 ? 6 : capacity <= 24 ? 8 : 10;

  // Interactive draggable CSS-3D amphitheater fallback when hardware/software WebGL2 is completely disabled
  if (webglUnavailable) {
    const rowsCount = Math.max(1, Math.ceil(capacity / perRow));
    return (
      <div
        className="relative w-full h-[235px] sm:h-[265px] md:h-full md:flex-1 min-h-[220px] md:min-h-[160px] flex flex-col items-center justify-center overflow-hidden rounded-[18px] select-none cursor-grab active:cursor-grabbing"
        style={{ perspective: '920px' }}
        onPointerDown={(e) => {
          cssDragRef.current = { active: true, x: e.clientX, y: e.clientY, moved: false };
        }}
        onPointerMove={(e) => {
          if (!cssDragRef.current.active) return;
          const dx = e.clientX - cssDragRef.current.x;
          const dy = e.clientY - cssDragRef.current.y;
          if (Math.hypot(dx, dy) > 4) cssDragRef.current.moved = true;
          cssDragRef.current.x = e.clientX;
          cssDragRef.current.y = e.clientY;
          setCssOrbit((prev) => ({
            ...prev,
            rotY: Math.max(-42, Math.min(42, prev.rotY + dx * 0.32)),
            rotX: Math.max(4, Math.min(42, prev.rotX - dy * 0.25)),
          }));
        }}
        onPointerUp={() => {
          cssDragRef.current.active = false;
        }}
        onPointerLeave={() => {
          cssDragRef.current.active = false;
        }}
        onWheel={(e) => {
          setCssOrbit((prev) => ({
            ...prev,
            zoom: Math.max(0.75, Math.min(1.35, prev.zoom - e.deltaY * 0.0008)),
          }));
        }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setCssOrbit({ rotX: 20, rotY: -12, zoom: 1 });
          }}
          title="Recentrer la vue salle 3D"
          className="absolute top-2 right-2.5 z-20 min-h-[32px] px-2.5 py-1.5 rounded-full bg-[#17090C]/90 border border-white/15 text-[10px] font-semibold text-white/85 hover:text-white hover:border-[#F5DABF]/50 inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span className="hidden sm:inline">Vue 3D</span>
        </button>

        <div
          className="flex flex-col items-center gap-3 sm:gap-3.5 transition-transform duration-75"
          style={{
            transform: `scale(${cssOrbit.zoom}) rotateX(${cssOrbit.rotX}deg) rotateY(${cssOrbit.rotY}deg)`,
            transformStyle: 'preserve-3d',
          }}
        >
          {Array.from({ length: rowsCount }, (_, rIdx) => (
            <div
              key={rIdx}
              className="relative flex flex-wrap justify-center items-end gap-1.5 sm:gap-3 px-2 sm:px-4 pb-2 border-b border-[#F5DABF]/25 shadow-[0_8px_18px_rgba(0,0,0,0.45)]"
              style={{
                transform: `translateZ(${(rowsCount - 1 - rIdx) * 18}px) translateY(${rIdx * -4}px)`,
                transformStyle: 'preserve-3d',
              }}
            >
              {Array.from({ length: perRow }, (_, cIdx) => {
                const seatIdx = rIdx * perRow + cIdx;
                if (seatIdx >= capacity) return null;
                const mem = seatedMap.get(seatIdx);
                const isMe = mem?.user_id === myUserId;
                const isOwner = mem?.user_id === hostId;
                const isSpeaking = mem ? !!speakingMap[mem.user_id] : false;
                const seatCode = `${String.fromCharCode(65 + rIdx)}${cIdx + 1}`;
                const backFill = isMe ? '#E12D3E' : mem ? '#C0202F' : '#9E1826';
                const seatFill = isMe ? '#C82233' : mem ? '#A61A28' : '#85141F';
                return (
                  <button
                    key={seatIdx}
                    type="button"
                    onClick={() => {
                      if (cssDragRef.current.moved) return;
                      if (!mem) onMoveSeat(seatIdx);
                      else onSelectMember(mem);
                    }}
                    title={mem ? mem.profile.display_name : `S'asseoir · ${seatCode}`}
                    className="group relative flex flex-col items-center cursor-pointer transition-transform hover:-translate-y-1"
                    style={{ transformStyle: 'preserve-3d' }}
                  >
                    {mem && (
                      <span
                        className={`mb-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold whitespace-nowrap flex items-center gap-0.5 border ${
                          isSpeaking
                            ? 'bg-[#6C151E] border-[#F5DABF] text-white shadow-[0_0_10px_rgba(245,218,191,0.5)]'
                            : isMe
                              ? 'bg-[#2C1016] border-white/75 text-white'
                              : 'bg-black/85 border-white/25 text-white/90'
                        }`}
                      >
                        {isOwner && <Crown className="w-2.5 h-2.5 fill-[#F5DABF] text-[#F5DABF]" />}
                        <span className="max-w-[58px] truncate">
                          {isMe ? youLabel : mem.profile.display_name}
                        </span>
                      </span>
                    )}
                    <div
                      className={`relative drop-shadow-[0_8px_12px_rgba(0,0,0,0.7)] ${
                        perRow >= 8 ? 'w-10 h-10 sm:w-14 sm:h-14' : 'w-11 h-11 sm:w-14 sm:h-14'
                      }`}
                    >
                      <svg viewBox="0 0 64 64" className="w-full h-full overflow-visible">
                        <ellipse cx="32" cy="59" rx="22" ry="4" fill="rgba(0,0,0,0.55)" />
                        <rect x="11" y="45" width="4" height="12" rx="1" fill="#181418" />
                        <rect x="49" y="45" width="4" height="12" rx="1" fill="#181418" />
                        <path d="M13 30 L18 30 L18 47 L13 47 Z" fill={seatFill} stroke="#D8DCE3" strokeWidth="1.2" />
                        <path d="M46 30 L51 30 L51 47 L46 47 Z" fill={seatFill} stroke="#D8DCE3" strokeWidth="1.2" />
                        <path
                          d="M17 8 C17 5, 47 5, 47 8 L49 34 C49 36, 15 36, 15 34 Z"
                          fill={backFill}
                          stroke={isMe ? '#F5DABF' : 'rgba(245,218,191,0.35)'}
                          strokeWidth="1.2"
                        />
                        <rect x="25" y="6" width="14" height="9" rx="2.5" fill="#171417" />
                        <path d="M14 34 L50 34 L52 44 C52 47, 12 47, 12 44 Z" fill={seatFill} stroke="rgba(245,218,191,0.28)" strokeWidth="0.9" />
                        <rect x="14" y="46" width="36" height="4" rx="1.5" fill="#141114" />
                        <rect x="6" y="26" width="10" height="5" rx="2.5" fill="#1C181C" />
                        <rect x="48" y="26" width="10" height="5" rx="2.5" fill="#1C181C" />
                        <circle cx="9.5" cy="28.5" r="1.8" fill="#090708" stroke="#D8DCE3" strokeWidth="0.6" />
                        <circle cx="54.5" cy="28.5" r="1.8" fill="#090708" stroke="#D8DCE3" strokeWidth="0.6" />
                        {!mem && (
                          <text x="32" y="26" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="rgba(255,255,255,0.85)">
                            {seatCode}
                          </text>
                        )}
                      </svg>
                      {mem && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-1">
                          <CharacterAvatar
                            avatarUrl={mem.profile.avatar_url}
                            displayName={mem.profile.display_name}
                            size={28}
                            className="ring-1 ring-[#F5DABF]/75 shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
                          />
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Determine which seat pills should exist in DOM (only seated members + currently hovered empty seat)
  const visibleSeatIndices: number[] = [];
  for (let i = 0; i < capacity; i++) {
    if (seatedMap.has(i) || hoveredSeat === i) {
      visibleSeatIndices.push(i);
    }
  }

  return (
    <div className="relative w-full h-[235px] sm:h-[265px] md:h-full md:flex-1 min-h-[220px] md:min-h-[160px] overflow-hidden rounded-[18px]">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {modelLoading && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <span className="px-3 py-1 rounded-full bg-[#17090C]/90 border border-white/15 text-[11px] font-semibold text-[#F5DABF]">
            Chargement des fauteuils 3D…
          </span>
        </div>
      )}

      <button
        type="button"
        onClick={() => resetCameraRef.current?.()}
        title="Recentrer la vue salle 3D"
        className="absolute top-2 right-2.5 z-20 min-h-[32px] px-2.5 py-1.5 rounded-full bg-[#17090C]/90 border border-white/15 text-[10px] font-semibold text-white/85 hover:text-white hover:border-[#F5DABF]/50 inline-flex items-center gap-1 cursor-pointer"
      >
        <RotateCcw className="w-3 h-3" />
        <span className="hidden sm:inline">Vue 3D</span>
      </button>

      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {visibleSeatIndices.map((seatIdx) => {
          const mem = seatedMap.get(seatIdx);
          const rowIdx = Math.floor(seatIdx / perRow);
          const colIdx = seatIdx % perRow;
          const seatCode = `${String.fromCharCode(65 + rowIdx)}${colIdx + 1}`;

          if (!mem) {
            return (
              <div
                key={`empty-${seatIdx}`}
                ref={(el) => {
                  if (el) badgeRefs.current.set(seatIdx, el);
                  else badgeRefs.current.delete(seatIdx);
                }}
                style={{ opacity: 0 }}
                className="absolute top-0 left-0 px-2 py-0.5 rounded-full bg-[#190A0D]/92 border border-[#F5DABF]/55 text-[10px] font-bold text-[#F5DABF] whitespace-nowrap shadow-md"
              >
                S’asseoir · {seatCode}
              </div>
            );
          }

          const isMe = mem.user_id === myUserId;
          const isOwner = mem.user_id === hostId;
          const isCohost = mem.role === 'cohost';
          const isSpeaking = !!speakingMap[mem.user_id];
          const isTargeted = audioMode === 'users' && audioTargets.includes(mem.user_id);

          return (
            <div
              key={`mem-${seatIdx}`}
              ref={(el) => {
                if (el) badgeRefs.current.set(seatIdx, el);
                else badgeRefs.current.delete(seatIdx);
              }}
              style={{ opacity: 0 }}
              className={`absolute top-0 left-0 px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap flex items-center gap-1 shadow-md transition-colors ${
                isSpeaking
                  ? 'bg-[#6C151E] border-[#F5DABF] text-white'
                  : isMe
                    ? 'bg-[#2C1016]/95 border-white/75 text-white'
                    : 'bg-[#140A0C]/92 border-white/25 text-white/90'
              }`}
            >
              {isOwner && <Crown className="w-2.5 h-2.5 fill-[#F5DABF] text-[#F5DABF] shrink-0" />}
              {!isOwner && isCohost && <Star className="w-2.5 h-2.5 fill-[#F5DABF] text-[#F5DABF] shrink-0" />}
              <span className="max-w-[78px] truncate">{isMe ? youLabel : mem.profile.display_name}</span>
              {!mem.mic_enabled && <MicOff className="w-2.5 h-2.5 text-[#E0745E] shrink-0" />}
              {isTargeted && <Ear className="w-2.5 h-2.5 text-[#F5DABF] shrink-0" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
