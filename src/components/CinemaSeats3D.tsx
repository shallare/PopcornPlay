import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Armchair, Box, Crown, Ear, MicOff, RotateCcw, Sparkles, Star } from 'lucide-react';
import { resolveCharacterByAvatarUrl } from '../data/characters';
import { hasPlan } from '../i18n';
import type { AudioMode, RoomMember } from '../types';
import { CharacterAvatar } from './CharacterAvatar';
import { SketchfabLiveViewport } from './SketchfabViewport';

interface CinemaSeats3DProps {
  capacity: number;
  seated: RoomMember[];
  hostId: string;
  myUserId?: string;
  myCanUse3D?: boolean;
  actualIsHost: boolean;
  speakingMap: Record<string, boolean>;
  audioMode: AudioMode;
  audioTargets: string[];
  youLabel: string;
  paused?: boolean;
  onMoveSeat: (seatIdx: number) => void;
  onSelectMember: (member: RoomMember) => void;
}

// Authentic Sketchfab cinema 3D assets (CC Attribution)
const SKETCHFAB_SEAT_UID = '57967c721c4e470f9e4026160047c9bc'; // Red Cinema chair
const SKETCHFAB_SEAT_THUMB = '/images/sketchfab_cinema_chair.png';
const SKETCHFAB_ROOM_MODELS = [
  {
    id: 'ember',
    label: 'Salon VIP',
    uid: '74de3d5dbf2e48829e15eea99a3cabbc',
    name: 'Ember Screening Room',
    thumbUrl:
      'https://media.sketchfab.com/models/74de3d5dbf2e48829e15eea99a3cabbc/thumbnails/bcd408a02923489cbdb5a49baec8edc6/62f52ebdef9641cfbd23dc75565f0838.jpeg',
  },
  {
    id: 'auditorium',
    label: 'Grande Salle',
    uid: '36cb0c4af0f94f9ca233658204858305',
    name: 'Theater Cinema Auditorium',
    thumbUrl:
      'https://media.sketchfab.com/models/36cb0c4af0f94f9ca233658204858305/thumbnails/d15de49e5c8149b7b5bad73526dac751/cdd6d1aa8e214c1ebdbdc2d5193a9743.jpeg',
  },
  {
    id: 'chair',
    label: 'Fauteuil',
    uid: SKETCHFAB_SEAT_UID,
    name: 'Red Cinema chair',
    thumbUrl: SKETCHFAB_SEAT_THUMB,
  },
] as const;

type ViewMode = 'seats' | 'room3d';

interface RigBonePair {
  bone: THREE.Object3D;
  child: THREE.Object3D;
}

interface DetectedRig {
  hips: THREE.Object3D | null;
  leftThigh: RigBonePair | null;
  rightThigh: RigBonePair | null;
  leftCalf: RigBonePair | null;
  rightCalf: RigBonePair | null;
}

function findPrimaryChildBone(bone: THREE.Object3D): THREE.Object3D | null {
  return (
    bone.children.find((c) => (c as THREE.Bone).isBone && !/twist|roll|end/i.test(c.name)) ||
    bone.children.find((c) => (c as THREE.Bone).isBone) ||
    bone.children[0] ||
    null
  );
}

function detectRigBones(root: THREE.Object3D): DetectedRig {
  const bones: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) bones.push(obj);
  });

  const clean = (s: string) => s.toLowerCase().replace(/^mixamorig:/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const isSideLeft = (n: string) =>
    /\bleft\b|\bl\b|^l(?=[a-z])/.test(n) && !/\bright\b/.test(n);
  const isSideRight = (n: string) =>
    /\bright\b|\br\b|^r(?=[a-z])/.test(n) && !/\bleft\b/.test(n);
  const isExcluded = (n: string) => /twist|roll|end|toe|foot|ankle|hand|finger|arm|shoulder|helper/.test(n);

  let hips: THREE.Object3D | null = null;
  let leftThigh: RigBonePair | null = null;
  let rightThigh: RigBonePair | null = null;
  let leftCalf: RigBonePair | null = null;
  let rightCalf: RigBonePair | null = null;

  for (const b of bones) {
    const n = clean(b.name);
    if (!hips && /\b(hips|pelvis)\b/.test(n) && !/end/.test(n)) {
      hips = b;
      continue;
    }
    if (isExcluded(n)) continue;
    const isUpLeg = /upleg|upperleg|thigh/.test(n);
    const isLowLeg = !isUpLeg && /(calf|shin|lowleg|lowerleg|leg)/.test(n);

    if (isUpLeg) {
      const child = findPrimaryChildBone(b);
      if (child) {
        if (!leftThigh && isSideLeft(n)) leftThigh = { bone: b, child };
        else if (!rightThigh && isSideRight(n)) rightThigh = { bone: b, child };
      }
    } else if (isLowLeg) {
      const child = findPrimaryChildBone(b);
      if (child) {
        if (!leftCalf && isSideLeft(n)) leftCalf = { bone: b, child };
        else if (!rightCalf && isSideRight(n)) rightCalf = { bone: b, child };
      }
    }
  }

  return { hips, leftThigh, rightThigh, leftCalf, rightCalf };
}

const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _curDir = new THREE.Vector3();
const _desiredDir = new THREE.Vector3();
const _seatQuat = new THREE.Quaternion();
const _parentWorldQuat = new THREE.Quaternion();
const _parentWorldQuatInv = new THREE.Quaternion();
const _qDeltaWorld = new THREE.Quaternion();
const _qLocalDelta = new THREE.Quaternion();
const _hipsWorldPos = new THREE.Vector3();
const _wrapperWorldPos = new THREE.Vector3();

function aimBoneInSeatSpace(
  pair: RigBonePair,
  seatSpaceTargetDir: THREE.Vector3,
  seatWorldQuat: THREE.Quaternion,
  blend = 1.0
) {
  pair.bone.updateWorldMatrix(true, true);
  pair.bone.getWorldPosition(_pA);
  pair.child.getWorldPosition(_pB);
  _curDir.subVectors(_pB, _pA);
  if (_curDir.lengthSq() < 1e-6) return;
  _curDir.normalize();

  _desiredDir.copy(seatSpaceTargetDir).normalize().applyQuaternion(seatWorldQuat).normalize();
  _qDeltaWorld.setFromUnitVectors(_curDir, _desiredDir);
  if (blend < 1.0) {
    _qDeltaWorld.slerp(new THREE.Quaternion(), 1 - blend);
  }

  const parent = pair.bone.parent;
  if (parent) {
    parent.getWorldQuaternion(_parentWorldQuat);
    _parentWorldQuatInv.copy(_parentWorldQuat).invert();
    _qLocalDelta.copy(_parentWorldQuatInv).multiply(_qDeltaWorld).multiply(_parentWorldQuat);
    pair.bone.quaternion.premultiply(_qLocalDelta);
  } else {
    pair.bone.quaternion.premultiply(_qDeltaWorld);
  }
  pair.bone.updateMatrixWorld(true);
}

const _leftThighDir = new THREE.Vector3(0.08, -0.05, 1.0);
const _rightThighDir = new THREE.Vector3(-0.08, -0.05, 1.0);
const _leftCalfDir = new THREE.Vector3(0.03, -1.0, 0.22);
const _rightCalfDir = new THREE.Vector3(-0.03, -1.0, 0.22);

function applySeatedPose(
  wrapper: THREE.Object3D,
  rig: DetectedRig,
  seatSlot: THREE.Object3D,
  cushionTopY: number,
  cushionCenterZ: number,
  hasLegs: boolean,
  bobY: number
) {
  if (!hasLegs) {
    wrapper.position.set(0, cushionTopY + bobY, cushionCenterZ);
    return;
  }

  seatSlot.getWorldQuaternion(_seatQuat);

  if (rig.leftThigh) aimBoneInSeatSpace(rig.leftThigh, _leftThighDir, _seatQuat, 0.96);
  if (rig.rightThigh) aimBoneInSeatSpace(rig.rightThigh, _rightThighDir, _seatQuat, 0.96);
  if (rig.leftCalf) aimBoneInSeatSpace(rig.leftCalf, _leftCalfDir, _seatQuat, 0.95);
  if (rig.rightCalf) aimBoneInSeatSpace(rig.rightCalf, _rightCalfDir, _seatQuat, 0.95);

  // Ground the character's hips/pelvis directly on the Sketchfab chair's real cushion top
  if (rig.hips) {
    wrapper.position.set(0, cushionTopY, cushionCenterZ - 0.04);
    wrapper.updateWorldMatrix(true, true);
    rig.hips.getWorldPosition(_hipsWorldPos);
    seatSlot.getWorldPosition(_wrapperWorldPos);
    const targetHipsWorldY = _wrapperWorldPos.y + cushionTopY + 0.08 + bobY;
    const shiftY = THREE.MathUtils.clamp(targetHipsWorldY - _hipsWorldPos.y, -0.85, 0.45);
    wrapper.position.y += shiftY;
  } else {
    wrapper.position.set(0, cushionTopY + bobY, cushionCenterZ);
  }
}

function pickBestSeatedClip(clips: THREE.AnimationClip[]): THREE.AnimationClip | null {
  if (!clips || clips.length === 0) return null;
  let best = clips[0];
  let bestScore = -999;
  for (const clip of clips) {
    const n = clip.name.toLowerCase();
    let score = 0;
    if (/sit|seat|chair/.test(n)) score += 100;
    if (/idle|breath|wait|stand/.test(n)) score += 80;
    if (/wave|look|talk|show/.test(n)) score += 30;
    if (/die|dead|death|attack|atk|hit|hurt|jump|run|sprint|walk|back|fall|punch/.test(n)) score -= 80;
    if (score > bestScore) {
      bestScore = score;
      best = clip;
    }
  }
  return best;
}

/**
 * Strips the second overlapping seat from Sketchfab "Red Cinema chair" (57967c721c4e470f9e4026160047c9bc)
 * so every theater seat slot holds one authentic single velvet chair, then measures exact cushion surface.
 */
function extractSingleSketchfabChair(raw: THREE.Object3D): {
  chair: THREE.Object3D;
  cushionTopY: number;
  cushionCenterZ: number;
  chairTopY: number;
} {
  const toRemove: THREE.Object3D[] = [];
  raw.traverse((obj) => {
    if (/cinema_seat_(?:cushion_2|arm_rest_3|side_3)/i.test(obj.name)) {
      toRemove.push(obj);
    }
  });
  for (const obj of toRemove) {
    obj.parent?.remove(obj);
  }

  raw.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(raw);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  rawBox.getSize(size);
  rawBox.getCenter(center);

  // Normalize single chair width to 0.86m (fits cleanly inside 0.98m spacing with zero armrest overlap)
  const scale = size.x > 0 ? 0.86 / size.x : 1;
  raw.scale.setScalar(scale);
  raw.position.set(-center.x * scale, -rawBox.min.y * scale, -center.z * scale);
  raw.updateMatrixWorld(true);

  const normBox = new THREE.Box3().setFromObject(raw);
  let cushionTopY = Math.max(0.32, Math.min(0.62, normBox.max.y * 0.42));
  let cushionCenterZ = 0.08;

  raw.traverse((obj) => {
    if (/cinema_seat_cushion_1_cube/i.test(obj.name)) {
      const cBox = new THREE.Box3().setFromObject(obj);
      if (!cBox.isEmpty()) {
        cushionTopY = cBox.max.y;
        cushionCenterZ = (cBox.min.z + cBox.max.z) * 0.5;
      }
    }
  });

  return {
    chair: raw,
    cushionTopY,
    cushionCenterZ,
    chairTopY: normBox.max.y,
  };
}

function createInitialAvatarTexture(displayName: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 128, 128);
    grad.addColorStop(0, '#8A1C28');
    grad.addColorStop(1, '#3D0D14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = 'rgba(245, 218, 191, 0.55)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.stroke();

    const ch = (displayName.trim()[0] || 'P').toUpperCase();
    ctx.fillStyle = '#F5DABF';
    ctx.font = '800 58px Lexend, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, 64, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * WebGL GLB stage powered strictly by real Sketchfab `.glb` downloads via `/api/sketchfab/model/:uid`.
 * Uses SkeletonUtils.clone + universal world-space seated posing so rigged Sketchfab characters actually sit
 * and animate inside the authentic single red cinema chair.
 */
function CinemaSeatCharacterAllowed(
  mem: RoomMember | undefined,
  myUserId?: string,
  myCanUse3D?: boolean
) {
  if (!mem) return false;
  if (hasPlan(mem.profile.plan, 'loge')) return true;
  if (mem.user_id === myUserId && myCanUse3D) return true;
  return false;
}

function SketchfabGlbStage({
  totalSeats,
  seatedMap,
  hostId,
  myUserId,
  myCanUse3D,
  speakingMap,
  audioMode,
  audioTargets,
  youLabel,
  paused,
  onMoveSeat,
  onSelectMember,
  onFallback,
}: {
  totalSeats: number;
  seatedMap: Map<number, RoomMember>;
  hostId: string;
  myUserId?: string;
  myCanUse3D?: boolean;
  speakingMap: Record<string, boolean>;
  audioMode: AudioMode;
  audioTargets: string[];
  youLabel: string;
  paused: boolean;
  onMoveSeat: (seatIdx: number) => void;
  onSelectMember: (member: RoomMember) => void;
  onFallback: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const badgeRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const resetCameraRef = useRef<(() => void) | null>(null);
  const [loading, setLoading] = useState(true);
  const [hoveredSeat, setHoveredSeat] = useState<number | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const hoveredSeatRef = useRef<number | null>(null);
  hoveredSeatRef.current = hoveredSeat;

  const propsRef = useRef({ seatedMap, myUserId, speakingMap, onMoveSeat, onSelectMember, onFallback });
  propsRef.current = { seatedMap, myUserId, speakingMap, onMoveSeat, onSelectMember, onFallback };

  const perRow = totalSeats <= 6 ? totalSeats : totalSeats <= 12 ? 6 : totalSeats <= 24 ? 8 : 10;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    setLoading(true);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      propsRef.current.onFallback();
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const rowsCount = Math.max(1, Math.ceil(totalSeats / perRow));
    const aisleGap = perRow >= 6 ? 0.48 : 0;
    const seatSpacing = 0.98;
    const rowDepthStep = 1.44;
    const rowRise = 0.36;
    const widthFactor = perRow * seatSpacing + aisleGap;
    const depthFactor = rowsCount * rowDepthStep;

    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 80);
    const targetCenter = new THREE.Vector3(0, rowsCount * 0.22 + 0.56, (rowsCount - 1) * 0.5);
    const setInitialCamera = () => {
      camera.position.set(
        Math.min(2.1, widthFactor * 0.24),
        2.15 + rowsCount * 0.42,
        Math.max(3.9, rowsCount * 1.18 + 2.55 + Math.max(0, widthFactor - 5.5) * 0.24)
      );
    };
    setInitialCamera();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(targetCenter);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = Math.max(12, depthFactor + 8);
    controls.minPolarAngle = 0.2;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.update();

    resetCameraRef.current = () => {
      setInitialCamera();
      controls.target.copy(targetCenter);
      controls.update();
    };

    scene.add(new THREE.HemisphereLight(0xfff1dc, 0x1d090d, 1.35));
    const keyLight = new THREE.DirectionalLight(0xfff4d6, 1.75);
    keyLight.position.set(3.5, 6.4, 5.0);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xe22c40, 1.0);
    rimLight.position.set(-4.0, 3.2, -4.0);
    scene.add(rimLight);

    const riserMat = new THREE.MeshStandardMaterial({ color: 0x1a0a0e, roughness: 0.85, metalness: 0.1 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xf5dabf,
      emissive: 0xf5dabf,
      emissiveIntensity: 0.95,
    });
    const hitGeo = new THREE.BoxGeometry(0.86, 1.48, 0.86);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const photoGeo = new THREE.CircleGeometry(0.24, 32);
    const ringGeo = new THREE.RingGeometry(0.24, 0.275, 32);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf5dabf,
      emissive: 0x6c151e,
      emissiveIntensity: 0.55,
      side: THREE.DoubleSide,
    });
    const charCardGeo = new THREE.PlaneGeometry(0.56, 0.68);
    const hoverRingGeo = new THREE.RingGeometry(0.42, 0.48, 32);
    const hoverRingMat = new THREE.MeshBasicMaterial({
      color: 0xf5dabf,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });

    const texLoader = new THREE.TextureLoader();
    texLoader.setCrossOrigin('anonymous');
    const gltfLoader = new GLTFLoader();
    const avatarTexCache = new Map<string, THREE.Texture>();
    const charTemplateCache = new Map<string, { scene: THREE.Object3D; clips: THREE.AnimationClip[] }>();
    const loadingCharUids = new Set<string>();
    const failedCharUids = new Set<string>();
    const disposables: (THREE.BufferGeometry | THREE.Material)[] = [
      hitGeo,
      hitMat,
      photoGeo,
      ringGeo,
      ringMat,
      charCardGeo,
      hoverRingGeo,
      hoverRingMat,
      riserMat,
      ledMat,
    ];

    interface SeatSlot {
      seatIdx: number;
      group: THREE.Group;
      chairSlot: THREE.Group;
      occupantSlot: THREE.Group;
      hoverRing: THREE.Mesh;
      hitBox: THREE.Mesh;
      appliedKey: string | null;
      mixer: THREE.AnimationMixer | null;
      charWrapper: THREE.Object3D | null;
      rig: DetectedRig | null;
      hasLegs: boolean;
      anchor: THREE.Vector3;
    }

    const seats: SeatSlot[] = [];
    let cushionTopY = 0.46;
    let cushionCenterZ = 0.08;
    let chairTopY = 1.25;

    for (let rIdx = 0; rIdx < rowsCount; rIdx++) {
      const seatsInRow = Math.min(perRow, totalSeats - rIdx * perRow);
      const rowY = rIdx * rowRise;
      const rowZ = rIdx * rowDepthStep;
      if (rIdx > 0) {
        const riserW = seatsInRow * seatSpacing + aisleGap + 1.25;
        const rGeo = new THREE.BoxGeometry(riserW, rowY, rowDepthStep + 0.14);
        const lGeo = new THREE.BoxGeometry(riserW * 0.96, 0.018, 0.025);
        disposables.push(rGeo, lGeo);
        const riser = new THREE.Mesh(rGeo, riserMat);
        riser.position.set(0, rowY / 2 - 0.005, rowZ + 0.06);
        const strip = new THREE.Mesh(lGeo, ledMat);
        strip.position.set(0, rowY - 0.005, rowZ - rowDepthStep / 2 + 0.02);
        scene.add(riser, strip);
      }
      for (let cIdx = 0; cIdx < seatsInRow; cIdx++) {
        const seatIdx = rIdx * perRow + cIdx;
        const centered = cIdx - (seatsInRow - 1) / 2;
        const shift = aisleGap > 0 ? (centered < 0 ? -aisleGap * 0.5 : centered > 0 ? aisleGap * 0.5 : 0) : 0;
        const posX = centered * seatSpacing + shift;
        const posZ = rowZ + centered * centered * 0.035;

        const group = new THREE.Group();
        group.position.set(posX, rowY, posZ);
        group.rotation.y = -posX * 0.045;

        const chairSlot = new THREE.Group();
        const occupantSlot = new THREE.Group();
        const hoverRing = new THREE.Mesh(hoverRingGeo, hoverRingMat);
        hoverRing.rotation.x = -Math.PI / 2;
        hoverRing.position.set(0, 0.012, 0.04);
        hoverRing.visible = false;

        const hitBox = new THREE.Mesh(hitGeo, hitMat);
        hitBox.position.set(0, 0.72, 0);
        hitBox.userData = { seatIdx };

        group.add(chairSlot, occupantSlot, hoverRing, hitBox);
        scene.add(group);

        seats.push({
          seatIdx,
          group,
          chairSlot,
          occupantSlot,
          hoverRing,
          hitBox,
          appliedKey: null,
          mixer: null,
          charWrapper: null,
          rig: null,
          hasLegs: false,
          anchor: new THREE.Vector3(posX, rowY + 1.56, posZ),
        });
      }
    }

    // Download the real Sketchfab Red Cinema Chair GLB and strip the duplicate second chair
    gltfLoader.load(
      `/api/sketchfab/model/${SKETCHFAB_SEAT_UID}`,
      (gltf) => {
        if (disposed) return;
        const extracted = extractSingleSketchfabChair(gltf.scene);
        cushionTopY = extracted.cushionTopY;
        cushionCenterZ = extracted.cushionCenterZ;
        chairTopY = extracted.chairTopY;

        for (const s of seats) {
          s.chairSlot.clear();
          s.chairSlot.add(extracted.chair.clone(true));
          s.anchor.y = s.group.position.y + Math.max(1.48, chairTopY + 0.34);
          // Re-seat any occupant that mounted before the chair GLB finished loading
          s.appliedKey = null;
        }
        setLoading(false);
      },
      undefined,
      () => {
        if (!disposed) propsRef.current.onFallback();
      }
    );

    const mountThumbnailCard = (slot: SeatSlot, thumbUrl: string, fallbackName: string, isRoundedPhoto: boolean) => {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
      const initKey = `init:${(fallbackName || 'P')[0].toUpperCase()}`;
      let initTex = avatarTexCache.get(initKey);
      if (!initTex) {
        initTex = createInitialAvatarTexture(fallbackName);
        avatarTexCache.set(initKey, initTex);
      }
      mat.map = initTex;

      if (thumbUrl && /^https?:\/\//i.test(thumbUrl)) {
        const cachedTex = avatarTexCache.get(thumbUrl);
        if (cachedTex) {
          mat.map = cachedTex;
        } else {
          texLoader.load(thumbUrl, (t) => {
            if (disposed) return;
            t.colorSpace = THREE.SRGBColorSpace;
            avatarTexCache.set(thumbUrl, t);
            mat.map = t;
            mat.needsUpdate = true;
          });
        }
      }

      if (isRoundedPhoto) {
        const disc = new THREE.Mesh(photoGeo, mat);
        disc.position.set(0, cushionTopY + 0.36, cushionCenterZ);
        const rim = new THREE.Mesh(ringGeo, ringMat);
        rim.position.set(0, cushionTopY + 0.36, cushionCenterZ + 0.004);
        slot.occupantSlot.add(disc, rim);
      } else {
        const card = new THREE.Mesh(charCardGeo, mat);
        card.position.set(0, cushionTopY + 0.36, cushionCenterZ);
        slot.occupantSlot.add(card);
      }
    };

    const mountOccupant = (slot: SeatSlot, mem: RoomMember | undefined) => {
      const charPreset =
        mem && CinemaSeatCharacterAllowed(mem, myUserId, myCanUse3D)
          ? resolveCharacterByAvatarUrl(mem.profile.avatar_url)
          : undefined;
      const charReady = charPreset ? charTemplateCache.has(charPreset.uid) : false;
      const charFailed = charPreset ? failedCharUids.has(charPreset.uid) : false;
      const key = mem
        ? `${mem.user_id}:${charPreset ? `sf:${charPreset.uid}:${charReady ? 'glb' : charFailed ? 'thumb' : 'wait'}` : `img:${mem.profile.avatar_url ?? ''}`}:${cushionTopY.toFixed(2)}`
        : null;
      if (slot.appliedKey === key) return;
      slot.appliedKey = key;
      slot.occupantSlot.clear();
      slot.mixer = null;
      slot.charWrapper = null;
      slot.rig = null;
      slot.hasLegs = false;
      if (!mem) return;

      if (!charPreset) {
        // Profile photo ONLY — no 3D character body
        mountThumbnailCard(slot, mem.profile.avatar_url || '', mem.profile.display_name, true);
        return;
      }

      const cached = charTemplateCache.get(charPreset.uid);
      if (cached) {
        // SkeletonUtils.clone is REQUIRED so rigged Sketchfab characters animate independently per seat
        const clone = SkeletonUtils.clone(cached.scene);
        const wrapper = new THREE.Group();
        wrapper.add(clone);
        wrapper.position.set(0, cushionTopY, cushionCenterZ);
        slot.occupantSlot.add(wrapper);

        const rig = detectRigBones(clone);
        const hasLegs = Boolean(rig.leftThigh || rig.rightThigh);
        slot.charWrapper = wrapper;
        slot.rig = rig;
        slot.hasLegs = hasLegs;

        const bestClip = pickBestSeatedClip(cached.clips);
        if (bestClip) {
          const mixer = new THREE.AnimationMixer(clone);
          const action = mixer.clipAction(bestClip);
          action.timeScale = 0.72;
          action.play();
          slot.mixer = mixer;
          // Evaluate frame 0 immediately so legs pose cleanly on mount
          mixer.update(0.001);
        }

        applySeatedPose(wrapper, rig, slot.group, cushionTopY, cushionCenterZ, hasLegs, 0);
        return;
      }

      // While streaming or if this Sketchfab model is non-downloadable, show its real Sketchfab preview card
      mountThumbnailCard(slot, charPreset.thumbUrl, charPreset.name, false);

      if (!charFailed && !loadingCharUids.has(charPreset.uid)) {
        loadingCharUids.add(charPreset.uid);
        gltfLoader.load(
          `/api/sketchfab/model/${charPreset.uid}`,
          (gltf) => {
            loadingCharUids.delete(charPreset.uid);
            if (disposed) return;
            const m = gltf.scene;
            m.updateMatrixWorld(true);
            const b = new THREE.Box3().setFromObject(m);
            const sz = new THREE.Vector3();
            const c = new THREE.Vector3();
            b.getSize(sz);
            b.getCenter(c);
            const sc = sz.y > 0 ? 1.18 / sz.y : 1;
            m.scale.setScalar(sc);
            m.position.set(-c.x * sc, -b.min.y * sc, -c.z * sc);
            charTemplateCache.set(charPreset.uid, { scene: m, clips: gltf.animations || [] });
            for (const s of seats) {
              if (s.appliedKey?.includes(`sf:${charPreset.uid}:`)) s.appliedKey = null;
            }
          },
          undefined,
          () => {
            loadingCharUids.delete(charPreset.uid);
            failedCharUids.add(charPreset.uid);
            for (const s of seats) {
              if (s.appliedKey?.includes(`sf:${charPreset.uid}:wait`)) s.appliedKey = null;
            }
          }
        );
      }
    };

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const hitTargets = seats.map((s) => s.hitBox);
    let downPos = { x: 0, y: 0 };

    const pick = (clientX: number, clientY: number): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitTargets, false);
      return typeof hits[0]?.object.userData?.seatIdx === 'number' ? hits[0].object.userData.seatIdx : null;
    };

    const onDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: PointerEvent) => {
      const idx = pick(e.clientX, e.clientY);
      setHoveredSeat((prev) => (prev === idx ? prev : idx));
      renderer.domElement.style.cursor = idx != null ? 'pointer' : 'grab';
    };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      const idx = pick(e.clientX, e.clientY);
      if (idx == null) return;
      const mem = propsRef.current.seatedMap.get(idx);
      if (!mem) propsRef.current.onMoveSeat(idx);
      else propsRef.current.onSelectMember(mem);
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);

    let viewW = Math.max(1, container.clientWidth);
    let viewH = Math.max(1, container.clientHeight);
    const resize = () => {
      viewW = Math.max(1, container.clientWidth);
      viewH = Math.max(1, container.clientHeight);
      camera.aspect = viewW / viewH;
      camera.updateProjectionMatrix();
      renderer.setSize(viewW, viewH, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const timer = new THREE.Timer();
    timer.connect(document);
    const proj = new THREE.Vector3();
    let rafId = 0;

    const tick = (timestamp?: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(tick);
      if (pausedRef.current) return;

      timer.update(timestamp);
      const delta = Math.min(0.05, timer.getDelta());
      const elapsed = timer.getElapsed();
      controls.update();

      const { seatedMap: sMap, speakingMap: spk } = propsRef.current;
      const curHover = hoveredSeatRef.current;

      for (const s of seats) {
        const mem = sMap.get(s.seatIdx);
        mountOccupant(s, mem);
        s.hoverRing.visible = curHover === s.seatIdx;

        const speaking = Boolean(mem && spk[mem.user_id]);
        const bobY = speaking ? Math.sin(elapsed * 8.5 + s.seatIdx) * 0.025 : 0;

        if (s.mixer) {
          s.mixer.update(delta);
        }
        if (s.charWrapper && s.rig) {
          applySeatedPose(s.charWrapper, s.rig, s.group, cushionTopY, cushionCenterZ, s.hasLegs, bobY);
        } else if (mem) {
          s.occupantSlot.position.y = bobY;
        }
      }

      renderer.render(scene, camera);

      badgeRefs.current.forEach((el, seatIdx) => {
        const s = seats[seatIdx];
        if (!s) return;
        proj.copy(s.anchor).project(camera);
        if (proj.z <= -1 || proj.z >= 1 || Math.abs(proj.x) > 1.05 || Math.abs(proj.y) > 1.05) {
          el.style.opacity = '0';
          return;
        }
        const x = (proj.x * 0.5 + 0.5) * viewW;
        const y = (-proj.y * 0.5 + 0.5) * viewH;
        el.style.opacity = '1';
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      });
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      timer.dispose();
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      avatarTexCache.forEach((t) => t.dispose());
      envTarget.dispose();
      renderer.dispose();
    };
  }, [totalSeats, perRow]);

  const visibleIndices = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < totalSeats; i++) {
      if (seatedMap.has(i) || hoveredSeat === i) out.push(i);
    }
    return out;
  }, [totalSeats, seatedMap, hoveredSeat]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />
      {loading && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="px-3 py-1 rounded-full bg-[#17090C]/90 border border-white/15 text-[11px] font-semibold text-[#F5DABF]">
            Chargement des modèles Sketchfab 3D…
          </span>
        </div>
      )}
      <button
        type="button"
        onClick={() => resetCameraRef.current?.()}
        title="Recentrer la vue 3D"
        className="absolute bottom-2 right-2.5 z-20 min-h-[30px] px-2.5 py-1 rounded-full bg-[#17090C]/90 border border-white/15 text-[10px] font-semibold text-white/85 hover:border-[#F5DABF]/50 inline-flex items-center gap-1 cursor-pointer"
      >
        <RotateCcw className="w-3 h-3" />
        <span>Recentrer</span>
      </button>
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {visibleIndices.map((seatIdx) => {
          const mem = seatedMap.get(seatIdx);
          const rowIdx = Math.floor(seatIdx / perRow);
          const colIdx = seatIdx % perRow;
          const code = `${String.fromCharCode(65 + rowIdx)}${colIdx + 1}`;
          if (!mem) {
            return (
              <div
                key={`e-${seatIdx}`}
                ref={(el) => {
                  if (el) badgeRefs.current.set(seatIdx, el);
                  else badgeRefs.current.delete(seatIdx);
                }}
                style={{ opacity: 0 }}
                className="absolute top-0 left-0 px-2 py-0.5 rounded-full bg-[#190A0D]/92 border border-[#F5DABF]/55 text-[10px] font-bold text-[#F5DABF] whitespace-nowrap"
              >
                S’asseoir · {code}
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
              key={`m-${seatIdx}`}
              ref={(el) => {
                if (el) badgeRefs.current.set(seatIdx, el);
                else badgeRefs.current.delete(seatIdx);
              }}
              style={{ opacity: 0 }}
              className={`absolute top-0 left-0 px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap flex items-center gap-1 ${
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

export const CinemaSeats3D = memo(function CinemaSeats3D({
  capacity,
  seated,
  hostId,
  myUserId,
  myCanUse3D,
  speakingMap,
  audioMode,
  audioTargets,
  youLabel,
  paused = false,
  onMoveSeat,
  onSelectMember,
}: CinemaSeats3DProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('seats');
  const [activeRoomModelId, setActiveRoomModelId] = useState<string>(SKETCHFAB_ROOM_MODELS[0].id);
  const [glbEnabled, setGlbEnabled] = useState(false);

  // Subtle interactive perspective orbit for the Sketchfab amphitheater seat rows
  const [orbit, setOrbit] = useState({ rotX: 16, rotY: 0, zoom: 1 });
  const dragRef = useRef<{ active: boolean; x: number; y: number; moved: boolean }>({
    active: false,
    x: 0,
    y: 0,
    moved: false,
  });

  // Automatically enable native Three.js GLB stage ONLY when SKETCHFAB_API_TOKEN is configured server-side
  useEffect(() => {
    let active = true;
    fetch('/api/sketchfab/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { configured?: boolean } | null) => {
        if (active && data?.configured) {
          setGlbEnabled(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const totalSeats = useMemo(() => {
    const maxOccupiedIdx = seated.reduce(
      (mx, m) => Math.max(mx, typeof m.seat_index === 'number' ? m.seat_index : -1),
      -1
    );
    return Math.max(capacity, maxOccupiedIdx + 1);
  }, [capacity, seated]);

  const seatedMap = useMemo(() => {
    const map = new Map<number, RoomMember>();
    seated.forEach((m) => {
      if (m.seat_index != null) map.set(m.seat_index, m);
    });
    return map;
  }, [seated]);

  const perRow = totalSeats <= 6 ? totalSeats : totalSeats <= 12 ? 6 : totalSeats <= 24 ? 8 : 10;
  const rowsCount = Math.max(1, Math.ceil(totalSeats / perRow));
  const activeRoomModel =
    SKETCHFAB_ROOM_MODELS.find((m) => m.id === activeRoomModelId) ?? SKETCHFAB_ROOM_MODELS[0];

  // Dynamic seat sizing so large rooms (up to 50 seats) stay crisp and never overflow
  const seatWidthClass =
    perRow >= 10
      ? 'w-[50px] sm:w-[62px] lg:w-[68px]'
      : perRow >= 8
        ? 'w-[56px] sm:w-[70px] lg:w-[78px]'
        : 'w-[68px] sm:w-[86px] lg:w-[98px]';

  const chairHeightClass =
    perRow >= 10
      ? 'h-[62px] sm:h-[76px] lg:h-[84px]'
      : perRow >= 8
        ? 'h-[70px] sm:h-[86px] lg:h-[94px]'
        : 'h-[82px] sm:h-[102px] lg:h-[114px]';

  return (
    <div className="relative w-full h-[245px] sm:h-[275px] md:h-full md:flex-1 min-h-[225px] md:min-h-[175px] overflow-hidden rounded-[18px] bg-gradient-to-b from-[#13060A]/60 via-[#0E0508]/75 to-[#060204]/90 border border-white/10">
      {/* Top-right compact view switcher: Sièges <-> Salle 3D (Sketchfab live) */}
      <div className="absolute top-2 right-2.5 z-30 flex items-center gap-1.5">
        <div className="inline-flex items-center p-0.5 rounded-full bg-[#17090C]/92 border border-white/15">
          <button
            type="button"
            onClick={() => setViewMode('seats')}
            className={`min-h-[28px] px-2.5 py-1 rounded-full text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              viewMode === 'seats'
                ? 'bg-[#6C151E] text-[#F5DABF]'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <Armchair className="w-3 h-3" />
            <span>Sièges</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('room3d')}
            className={`min-h-[28px] px-2.5 py-1 rounded-full text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              viewMode === 'room3d'
                ? 'bg-[#6C151E] text-[#F5DABF]'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <Box className="w-3 h-3" />
            <span>Salle 3D</span>
          </button>
        </div>

        {viewMode === 'seats' && !glbEnabled && (
          <button
            type="button"
            onClick={() => setOrbit({ rotX: 16, rotY: 0, zoom: 1 })}
            title="Recentrer les sièges"
            className="min-h-[30px] px-2 py-1 rounded-full bg-[#17090C]/92 border border-white/15 text-white/80 hover:text-white hover:border-[#F5DABF]/50 inline-flex items-center cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Mode 1: Real Live Sketchfab 3D Cinema Room / Chair Viewer (paused/unmounted during fullscreen) */}
      {viewMode === 'room3d' && !paused && (
        <div className="relative w-full h-full">
          <div className="absolute top-2 left-2.5 z-30 flex items-center gap-1">
            {SKETCHFAB_ROOM_MODELS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setActiveRoomModelId(m.id)}
                className={`min-h-[28px] px-2.5 py-1 rounded-full text-[10px] font-semibold border cursor-pointer transition-colors ${
                  activeRoomModelId === m.id
                    ? 'bg-[#F5DABF] text-[#1C1410] border-[#F5DABF]'
                    : 'bg-[#17090C]/90 text-white/80 border-white/15 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <SketchfabLiveViewport
            uid={activeRoomModel.uid}
            thumbUrl={activeRoomModel.thumbUrl}
            name={activeRoomModel.name}
            priority="high"
            interactive
            showMoveButton
            className="w-full h-full"
          />
        </div>
      )}

      {/* Mode 2: Server-backed real Sketchfab GLB Three.js Stage (when SKETCHFAB_API_TOKEN is configured) */}
      {viewMode === 'seats' && glbEnabled && (
        <SketchfabGlbStage
          totalSeats={totalSeats}
          seatedMap={seatedMap}
          hostId={hostId}
          myUserId={myUserId}
          myCanUse3D={myCanUse3D}
          speakingMap={speakingMap}
          audioMode={audioMode}
          audioTargets={audioTargets}
          youLabel={youLabel}
          paused={paused}
          onMoveSeat={onMoveSeat}
          onSelectMember={onSelectMember}
          onFallback={() => setGlbEnabled(false)}
        />
      )}

      {/* Mode 3 (Default Instant): Real Sketchfab Red Cinema Chair Amphitheater with Seated Sketchfab Characters */}
      {viewMode === 'seats' && !glbEnabled && (
        <div
          className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden select-none cursor-grab active:cursor-grabbing px-2 pt-8 pb-2"
          style={{ perspective: '1050px' }}
          onPointerDown={(e) => {
            dragRef.current = { active: true, x: e.clientX, y: e.clientY, moved: false };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
            dragRef.current.x = e.clientX;
            dragRef.current.y = e.clientY;
            setOrbit((prev) => ({
              ...prev,
              rotY: Math.max(-28, Math.min(28, prev.rotY + dx * 0.25)),
              rotX: Math.max(4, Math.min(34, prev.rotX - dy * 0.2)),
            }));
          }}
          onPointerUp={() => {
            dragRef.current.active = false;
          }}
          onPointerLeave={() => {
            dragRef.current.active = false;
          }}
          onWheel={(e) => {
            setOrbit((prev) => ({
              ...prev,
              zoom: Math.max(0.75, Math.min(1.35, prev.zoom - e.deltaY * 0.0007)),
            }));
          }}
        >
          {/* Subtle glowing cinema carpet stage line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 bottom-2 h-8 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(217,38,56,0.28),transparent_72%)]"
          />

          <div
            className="flex flex-col items-center justify-center gap-2 sm:gap-3 transition-transform duration-75 max-w-full"
            style={{
              transform: `scale(${orbit.zoom}) rotateX(${orbit.rotX}deg) rotateY(${orbit.rotY}deg)`,
              transformStyle: 'preserve-3d',
            }}
          >
            {Array.from({ length: rowsCount }, (_, rIdx) => {
              const seatsInRow = Math.min(perRow, totalSeats - rIdx * perRow);
              const aisleAfter = perRow >= 6 ? Math.floor(seatsInRow / 2) - 1 : -1;
              return (
                <div
                  key={rIdx}
                  className="relative flex items-end justify-center gap-1 sm:gap-2 px-3 sm:px-6 pb-2 border-b border-[#F5DABF]/25 shadow-[0_8px_18px_rgba(0,0,0,0.55)]"
                  style={{
                    transform: `translateZ(${(rowsCount - 1 - rIdx) * 14}px)`,
                    transformStyle: 'preserve-3d',
                  }}
                >
                  {/* Warm cinema aisle LED strip */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 inset-x-4 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#F5DABF]/55 to-transparent"
                  />

                  {Array.from({ length: seatsInRow }, (_, cIdx) => {
                    const seatIdx = rIdx * perRow + cIdx;
                    const mem = seatedMap.get(seatIdx);
                    const charPreset =
                      mem && CinemaSeatCharacterAllowed(mem, myUserId, myCanUse3D)
                        ? resolveCharacterByAvatarUrl(mem.profile.avatar_url)
                        : undefined;
                    const isMe = mem?.user_id === myUserId;
                    const isOwner = mem?.user_id === hostId;
                    const isCohost = mem?.role === 'cohost';
                    const isSpeaking = mem ? !!speakingMap[mem.user_id] : false;
                    const isTargeted = mem ? audioMode === 'users' && audioTargets.includes(mem.user_id) : false;
                    const seatCode = `${String.fromCharCode(65 + rIdx)}${cIdx + 1}`;
                    const centeredOffset = cIdx - (seatsInRow - 1) / 2;

                    return (
                      <React.Fragment key={seatIdx}>
                        <button
                          type="button"
                          onClick={() => {
                            if (dragRef.current.moved) return;
                            if (!mem) onMoveSeat(seatIdx);
                            else onSelectMember(mem);
                          }}
                          title={
                            mem
                              ? `${mem.profile.display_name}${charPreset ? ` · ${charPreset.name} (cliquer pour animer en 3D)` : ''}`
                              : `S'asseoir · ${seatCode}`
                          }
                          className={`group relative flex flex-col items-center cursor-pointer transition-transform duration-150 hover:-translate-y-1.5 ${seatWidthClass} ${
                            cIdx === aisleAfter ? 'mr-2 sm:mr-5' : ''
                          }`}
                          style={{
                            transform: `translateZ(${Math.abs(centeredOffset) * 3}px)`,
                          }}
                        >
                          {/* Name pill for occupied seat */}
                          {mem && (
                            <span
                              className={`mb-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold whitespace-nowrap flex items-center gap-0.5 border z-20 max-w-[92px] ${
                                isSpeaking
                                  ? 'bg-[#6C151E] border-[#F5DABF] text-white shadow-[0_0_12px_rgba(245,218,191,0.55)]'
                                  : isMe
                                    ? 'bg-[#2C1016]/95 border-[#F5DABF]/75 text-white'
                                    : 'bg-black/85 border-white/25 text-white/90'
                              }`}
                            >
                              {isOwner && <Crown className="w-2.5 h-2.5 fill-[#F5DABF] text-[#F5DABF] shrink-0" />}
                              {!isOwner && isCohost && (
                                <Star className="w-2.5 h-2.5 fill-[#F5DABF] text-[#F5DABF] shrink-0" />
                              )}
                              <span className="truncate">{isMe ? youLabel : mem.profile.display_name}</span>
                              {!mem.mic_enabled && <MicOff className="w-2.5 h-2.5 text-[#E0745E] shrink-0" />}
                              {isTargeted && <Ear className="w-2.5 h-2.5 text-[#F5DABF] shrink-0" />}
                            </span>
                          )}

                          {/* Real Sketchfab Red Cinema Chair */}
                          <div className={`relative w-full ${chairHeightClass} flex items-end justify-center`}>
                            <img
                              src={SKETCHFAB_SEAT_THUMB}
                              alt={`Fauteuil ${seatCode}`}
                              draggable={false}
                              className={`w-full h-full object-contain transition-all duration-200 ${
                                isSpeaking
                                  ? 'brightness-115 drop-shadow-[0_0_14px_rgba(245,218,191,0.65)]'
                                  : isMe
                                    ? 'brightness-110 drop-shadow-[0_6px_14px_rgba(225,45,62,0.55)]'
                                    : mem
                                      ? 'brightness-95 drop-shadow-[0_8px_12px_rgba(0,0,0,0.75)]'
                                      : 'brightness-85 group-hover:brightness-110 drop-shadow-[0_8px_12px_rgba(0,0,0,0.7)]'
                              }`}
                            />

                            {/* Empty seat label */}
                            {!mem && (
                              <span className="pointer-events-none absolute top-[28%] left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-black/55 text-[9px] font-bold text-[#F5DABF]/90 group-hover:bg-[#6C151E] group-hover:text-white transition-colors">
                                {seatCode}
                              </span>
                            )}

                            {/* Occupied Seat: Sketchfab 3D Character (animated!) vs Profile Photo ONLY */}
                            {mem && (
                              <div className="pointer-events-none absolute inset-0 flex items-center justify-center pt-1.5">
                                {charPreset ? (
                                  <div
                                    key={`${mem.user_id}-${charPreset.uid}`}
                                    className="animate-seat-drop-in relative flex flex-col items-center"
                                  >
                                    <div
                                      className={`relative rounded-[14px] p-0.5 bg-gradient-to-b from-[#F5DABF]/80 via-[#6C151E]/60 to-black/80 shadow-[0_8px_18px_rgba(0,0,0,0.85)] ${
                                        isSpeaking ? 'animate-seat-char-speaking' : 'animate-seat-char-idle'
                                      }`}
                                      style={{ animationDelay: `${(seatIdx % 5) * -0.7}s` }}
                                    >
                                      <img
                                        src={charPreset.thumbUrl}
                                        alt={charPreset.name}
                                        draggable={false}
                                        className={`rounded-[12px] object-cover bg-[#120d11] ${
                                          perRow >= 8
                                            ? 'w-[34px] h-[42px] sm:w-[44px] sm:h-[52px]'
                                            : 'w-[42px] h-[52px] sm:w-[54px] sm:h-[64px]'
                                        }`}
                                      />
                                      <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#6C151E] border border-[#F5DABF]/70 flex items-center justify-center text-[#F5DABF]">
                                        <Sparkles className="w-2.5 h-2.5" />
                                      </span>
                                    </div>
                                  </div>
                                ) : (
                                  <div
                                    key={`${mem.user_id}-photo`}
                                    className={`animate-seat-drop-in ${
                                      isSpeaking ? 'animate-seat-char-speaking' : ''
                                    }`}
                                  >
                                    <CharacterAvatar
                                      avatarUrl={mem.profile.avatar_url}
                                      displayName={mem.profile.display_name}
                                      size={perRow >= 8 ? 30 : 38}
                                      className={`shadow-[0_6px_14px_rgba(0,0,0,0.85)] ${
                                        isSpeaking
                                          ? 'ring-2 ring-[#F5DABF]'
                                          : isMe
                                            ? 'ring-2 ring-white/85'
                                            : 'ring-1 ring-[#F5DABF]/60'
                                      }`}
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
