import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type ImpactTone = 'chug' | 'gold' | 'emerald' | null;

interface DiceTray3DProps {
  dice: [number, number];
  rollTrigger: number;
  turnKey?: string | number;
  isRolling: boolean;
  canRoll: boolean;
  compact?: boolean;
  faceToFace?: boolean;
  paused?: boolean;
  impactTone?: ImpactTone;
  impactKey?: number;
  onTapTray: () => void;
}

// Reusable module-scope math objects (Zero GC inside render loop)
const _upAxis = new THREE.Vector3(0, 1, 0);
const _spinAxis = new THREE.Vector3();
const _qSpin = new THREE.Quaternion();
const _qYaw = new THREE.Quaternion();
const _qFace = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();
const _eulerTmp = new THREE.Euler();

const DIE_SIZE = 1.08;
const DIE_HALF = DIE_SIZE / 2;
const ROLL_DURATION = 0.86; // seconds

// Local face normals: +Y=1, -Y=6, +X=2, -X=5, +Z=3, -Z=4
const FACE_UP_EULERS: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  6: [Math.PI, 0, 0],
  2: [0, 0, Math.PI / 2],
  5: [0, 0, -Math.PI / 2],
  3: [-Math.PI / 2, 0, 0],
  4: [Math.PI / 2, 0, 0],
};

function getFaceUpQuaternion(value: number, yawRad: number, out: THREE.Quaternion) {
  const [ex, ey, ez] = FACE_UP_EULERS[value] ?? [0, 0, 0];
  _eulerTmp.set(ex, ey, ez, 'XYZ');
  _qFace.setFromEuler(_eulerTmp);
  _qYaw.setFromAxisAngle(_upAxis, yawRad);
  out.multiplyQuaternions(_qYaw, _qFace);
  return out;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Procedural emerald velvet baize tabletop with subtle double-gold hairline ring */
function createCasinoBaizeTextures(maxAnisotropy: number) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  ctx.fillStyle = '#0A291B';
  ctx.fillRect(0, 0, size, size);

  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bumpImg = bCtx.createImageData(size, size);
  const bData = bumpImg.data;

  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < data.length; i += 4) {
    const n = (rand() - 0.5) * 12;
    data[i] = Math.max(0, Math.min(255, data[i] + n * 0.85));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n * 1.15));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n * 0.9));

    const bVal = Math.max(0, Math.min(255, 128 + n * 5));
    bData[i] = bVal;
    bData[i + 1] = bVal;
    bData[i + 2] = bVal;
    bData[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);

  // Subtle gold hairline arena lines
  ctx.strokeStyle = 'rgba(181, 136, 44, 0.28)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.34, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(181, 136, 44, 0.14)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.315, 0, Math.PI * 2);
  ctx.stroke();

  const colorTex = new THREE.CanvasTexture(colorCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = maxAnisotropy;

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.anisotropy = maxAnisotropy;

  return { colorTex, bumpTex };
}

function createContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Composite 3D Die: Rounded beveled warm-pearl body + recessed pip collars + glossy poker-green-3 & ink pips */
function createCompositeDie(
  bodyGeo: THREE.BufferGeometry,
  pipGeo: THREE.BufferGeometry,
  ringGeo: THREE.BufferGeometry,
  bodyMat: THREE.Material,
  darkPipMat: THREE.Material,
  accentPipMat: THREE.Material,
  collarMat: THREE.Material
): THREE.Group {
  const dieGroup = new THREE.Group();

  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  dieGroup.add(body);

  const o = 0.255 * DIE_SIZE;
  const layouts: Record<number, Array<[number, number]>> = {
    1: [[0, 0]],
    2: [
      [-o, -o],
      [o, o],
    ],
    3: [
      [-o, -o],
      [0, 0],
      [o, o],
    ],
    4: [
      [-o, -o],
      [o, -o],
      [-o, o],
      [o, o],
    ],
    5: [
      [-o, -o],
      [o, -o],
      [0, 0],
      [-o, o],
      [o, o],
    ],
    6: [
      [-o, -o],
      [o, -o],
      [-o, 0],
      [o, 0],
      [-o, o],
      [o, o],
    ],
  };

  interface FaceSpec {
    value: number;
    normal: [number, number, number];
    u: [number, number, number];
    v: [number, number, number];
    rot: [number, number, number];
  }

  const faces: FaceSpec[] = [
    { value: 1, normal: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1], rot: [-Math.PI / 2, 0, 0] },
    { value: 6, normal: [0, -1, 0], u: [1, 0, 0], v: [0, 0, -1], rot: [Math.PI / 2, 0, 0] },
    { value: 2, normal: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], rot: [0, Math.PI / 2, 0] },
    { value: 5, normal: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], rot: [0, -Math.PI / 2, 0] },
    { value: 3, normal: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], rot: [0, 0, 0] },
    { value: 4, normal: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], rot: [0, Math.PI, 0] },
  ];

  const surfaceDist = DIE_HALF + 0.002;

  for (const face of faces) {
    const pipMat = face.value === 3 ? accentPipMat : darkPipMat;
    const coords = layouts[face.value];

    for (const [pu, pv] of coords) {
      const px = face.normal[0] * surfaceDist + face.u[0] * pu + face.v[0] * pv;
      const py = face.normal[1] * surfaceDist + face.u[1] * pu + face.v[1] * pv;
      const pz = face.normal[2] * surfaceDist + face.u[2] * pu + face.v[2] * pv;

      const collar = new THREE.Mesh(ringGeo, collarMat);
      collar.position.set(px, py, pz);
      collar.rotation.set(face.rot[0], face.rot[1], face.rot[2]);
      dieGroup.add(collar);

      const pip = new THREE.Mesh(pipGeo, pipMat);
      pip.position.set(
        px + face.normal[0] * 0.004,
        py + face.normal[1] * 0.004,
        pz + face.normal[2] * 0.004
      );
      pip.rotation.set(face.rot[0], face.rot[1], face.rot[2]);
      dieGroup.add(pip);
    }
  }

  return dieGroup;
}

interface DieAnimState {
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  targetQuat: THREE.Quaternion;
  spinAxis: THREE.Vector3;
  totalSpinRad: number;
  peakHeight: number;
  phaseOffset: number;
}

const DiceTray3DInner: React.FC<DiceTray3DProps> = ({
  dice,
  rollTrigger,
  turnKey,
  isRolling,
  canRoll,
  compact = false,
  faceToFace = false,
  paused = false,
  impactTone = null,
  impactKey = 0,
  onTapTray,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [showTapHint, setShowTapHint] = useState(false);

  const stateRef = useRef({
    dice,
    rollTrigger,
    paused,
    animating: false,
    animTime: 0,
    lastProcessedTrigger: rollTrigger,
    triggerRoll: null as null | ((d1: number, d2: number) => void),
    redraw: null as null | (() => void),
  });

  stateRef.current.dice = dice;
  stateRef.current.paused = paused;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#05160E');
    scene.fog = new THREE.FogExp2('#05160E', 0.045);

    const initialRect = container.getBoundingClientRect();
    let lastW = Math.max(Math.round(initialRect.width), 1);
    let lastH = Math.max(Math.round(initialRect.height), 1);
    const camera = new THREE.PerspectiveCamera(34, lastW / lastH, 0.1, 40);
    camera.position.set(0, 5.8, 3.6);
    camera.lookAt(0, 0.15, 0);
    renderer.setSize(lastW, lastH, false);

    const applyCameraAndSize = (w: number, h: number) => {
      const aspect = w / h;
      camera.aspect = aspect;
      if (faceToFace) {
        // Pure top-down overhead view so both facing players read the top face straight-on
        const yHeight = 6.2;
        const requiredZoom = (7.1 / Math.max(aspect, 0.52)) / yHeight;
        const clampedZoom = Math.min(Math.max(requiredZoom, 0.85), 1.85);
        camera.position.set(0, yHeight * clampedZoom, 0.001);
        camera.lookAt(0, 0, 0);
      } else {
        const zTilt = compact ? 1.55 : 3.4;
        const yHeight = compact ? 6.15 : 5.55;
        const baseDist = Math.hypot(yHeight, zTilt);
        // Keep full horizontal & vertical framing without distortion on any mobile aspect ratio
        const requiredZoom = (7.45 / Math.max(aspect, 0.52)) / baseDist;
        const clampedZoom = Math.min(Math.max(requiredZoom, 0.92), 1.92);
        camera.position.set(0, yHeight * clampedZoom, zTilt * clampedZoom);
        camera.lookAt(0, 0.15, 0);
      }
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    const syncSizeIfNeeded = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(Math.round(rect.width), 1);
      const h = Math.max(Math.round(rect.height), 1);
      if (w !== lastW || h !== lastH) {
        lastW = w;
        lastH = h;
        applyCameraAndSize(w, h);
      }
    };

    applyCameraAndSize(lastW, lastH);

    // Studio environment reflections (dispose temporary env scene immediately)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Warm overhead lamp + emerald felt bounce + gold rim light
    const hemiLight = new THREE.HemisphereLight('#FFF3DC', '#0A291B', 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFEAD0', 2.25);
    if (faceToFace) {
      keyLight.position.set(1.2, 9.0, 1.2);
    } else {
      keyLight.position.set(3.2, 8.2, 3.4);
    }
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 16;
    const d = 4.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#B5882C', 0.55);
    rimLight.position.set(-4.0, 3.6, -3.2);
    scene.add(rimLight);

    // Seamless matte emerald baize tabletop
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const { colorTex: padColorTex, bumpTex: padBumpTex } =
      createCasinoBaizeTextures(maxAniso);

    const floorGeo = new THREE.PlaneGeometry(24, 24);
    const floorMat = new THREE.MeshStandardMaterial({
      map: padColorTex,
      bumpMap: padBumpTex,
      bumpScale: 0.014,
      roughness: 0.94,
      metalness: 0.02,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Flush inlaid brushed-brass arena ring
    const arenaRingGeo = new THREE.RingGeometry(2.16, 2.2, 72);
    const arenaRingMat = new THREE.MeshStandardMaterial({
      color: '#A67B24',
      roughness: 0.32,
      metalness: 0.72,
      transparent: true,
      opacity: 0.48,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const arenaRing = new THREE.Mesh(arenaRingGeo, arenaRingMat);
    arenaRing.rotation.x = -Math.PI / 2;
    arenaRing.position.y = 0.006;
    scene.add(arenaRing);

    // Pearl Ivory Dice + Poker-Green 3 & Ink Pips
    const dieBodyGeo = new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 5, 0.155);
    const pipGeo = new THREE.SphereGeometry(0.09, 18, 12);
    pipGeo.scale(1, 1, 0.28);
    const ringGeo = new THREE.RingGeometry(0.084, 0.106, 20);

    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: '#FAF7F2',
      roughness: 0.2,
      metalness: 0.02,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
      reflectivity: 0.7,
    });

    const inkPipMat = new THREE.MeshPhysicalMaterial({
      color: '#050608',
      roughness: 0.45,
      metalness: 0.0,
      clearcoat: 0.18,
      clearcoatRoughness: 0.35,
      envMapIntensity: 0.15,
    });

    const accentPipMat = new THREE.MeshPhysicalMaterial({
      color: '#08451F',
      emissive: '#031C0C',
      emissiveIntensity: 0.14,
      roughness: 0.4,
      metalness: 0.0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.18,
    });

    const collarMat = new THREE.MeshStandardMaterial({
      color: '#D7D1C5',
      roughness: 0.5,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const die1 = createCompositeDie(
      dieBodyGeo,
      pipGeo,
      ringGeo,
      pearlMat,
      inkPipMat,
      accentPipMat,
      collarMat
    );
    const die2 = createCompositeDie(
      dieBodyGeo,
      pipGeo,
      ringGeo,
      pearlMat,
      inkPipMat,
      accentPipMat,
      collarMat
    );

    scene.add(die1);
    scene.add(die2);

    // Dynamic contact shadows beneath each die
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.75, 1.75);
    const shadowMat1 = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    });
    const shadowMat2 = shadowMat1.clone();

    const shadow1 = new THREE.Mesh(shadowGeo, shadowMat1);
    shadow1.rotation.x = -Math.PI / 2;
    shadow1.position.y = 0.012;
    scene.add(shadow1);

    const shadow2 = new THREE.Mesh(shadowGeo, shadowMat2);
    shadow2.rotation.x = -Math.PI / 2;
    shadow2.position.y = 0.012;
    scene.add(shadow2);

    const restPos1 = new THREE.Vector3(-0.95, DIE_HALF, 0.12);
    const restPos2 = new THREE.Vector3(0.95, DIE_HALF, -0.1);

    const snapDice = (d1: number, d2: number) => {
      die1.position.copy(restPos1);
      die2.position.copy(restPos2);
      getFaceUpQuaternion(d1, -0.2, die1.quaternion);
      getFaceUpQuaternion(d2, 0.25, die2.quaternion);
      shadow1.position.set(die1.position.x, 0.012, die1.position.z);
      shadow2.position.set(die2.position.x, 0.012, die2.position.z);
      shadow1.scale.setScalar(1);
      shadow2.scale.setScalar(1);
      shadowMat1.opacity = 0.58;
      shadowMat2.opacity = 0.58;
    };

    snapDice(stateRef.current.dice[0], stateRef.current.dice[1]);

    const animStates: [DieAnimState, DieAnimState] = [
      {
        startPos: new THREE.Vector3(),
        endPos: new THREE.Vector3(),
        targetQuat: new THREE.Quaternion(),
        spinAxis: new THREE.Vector3(1, 0.4, 0.6).normalize(),
        totalSpinRad: Math.PI * 6,
        peakHeight: 2.1,
        phaseOffset: 0,
      },
      {
        startPos: new THREE.Vector3(),
        endPos: new THREE.Vector3(),
        targetQuat: new THREE.Quaternion(),
        spinAxis: new THREE.Vector3(-0.6, 0.5, 1).normalize(),
        totalSpinRad: Math.PI * 6.5,
        peakHeight: 2.35,
        phaseOffset: 0.06,
      },
    ];

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTimestamp = performance.now();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function updateDieFrame(
      die: THREE.Group,
      shadow: THREE.Mesh,
      shadowMat: THREE.MeshBasicMaterial,
      anim: DieAnimState,
      elapsed: number
    ) {
      const localT = THREE.MathUtils.clamp(
        (elapsed - anim.phaseOffset) / (ROLL_DURATION - anim.phaseOffset),
        0,
        1
      );

      const posEase = 1 - Math.pow(1 - localT, 2.7);
      die.position.x = THREE.MathUtils.lerp(anim.startPos.x, anim.endPos.x, posEase);
      die.position.z = THREE.MathUtils.lerp(anim.startPos.z, anim.endPos.z, posEase);

      let bounceY = 0;
      if (localT < 0.52) {
        const u = localT / 0.52;
        bounceY = Math.sin(u * Math.PI) * anim.peakHeight;
      } else if (localT < 0.8) {
        const u = (localT - 0.52) / 0.28;
        bounceY = Math.sin(u * Math.PI) * (anim.peakHeight * 0.3);
      } else if (localT < 0.94) {
        const u = (localT - 0.8) / 0.14;
        bounceY = Math.sin(u * Math.PI) * (anim.peakHeight * 0.08);
      }

      const spinLift = Math.sin(localT * Math.PI) * 0.15 * (1 - localT);
      die.position.y = DIE_HALF + bounceY + spinLift;

      const spinRemaining = Math.pow(1 - localT, 2.2) * anim.totalSpinRad;
      _spinAxis.copy(anim.spinAxis);
      _qSpin.setFromAxisAngle(_spinAxis, spinRemaining);
      _qTarget.copy(anim.targetQuat);
      die.quaternion.copy(_qTarget).premultiply(_qSpin);
      if (localT >= 0.999) {
        die.quaternion.copy(_qTarget);
      }

      shadow.position.set(die.position.x, 0.012, die.position.z);
      const heightRatio = THREE.MathUtils.clamp(bounceY / anim.peakHeight, 0, 1);
      shadow.scale.setScalar(1 + heightRatio * 0.45);
      shadowMat.opacity = 0.58 * (1 - heightRatio * 0.58);
    }

    function isHiddenOrPaused() {
      return stateRef.current.paused || document.visibilityState === 'hidden';
    }

    function renderOnce() {
      if (disposed || isHiddenOrPaused()) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed || isHiddenOrPaused()) {
          renderBusy = false;
          return;
        }
        renderDirty = false;
        syncSizeIfNeeded();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !stateRef.current.animating) {
            renderOnce();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    function tickAnimation() {
      if (disposed) return;
      if (isHiddenOrPaused()) {
        // Snap cleanly to final dice orientation without burning GPU while hidden
        updateDieFrame(die1, shadow1, shadowMat1, animStates[0], ROLL_DURATION);
        updateDieFrame(die2, shadow2, shadowMat2, animStates[1], ROLL_DURATION);
        stateRef.current.animating = false;
        return;
      }
      const now = performance.now();
      const dt = Math.min((now - lastTimestamp) / 1000, 0.08);
      lastTimestamp = now;

      stateRef.current.animTime += dt;
      const elapsed = stateRef.current.animTime;

      updateDieFrame(die1, shadow1, shadowMat1, animStates[0], elapsed);
      updateDieFrame(die2, shadow2, shadowMat2, animStates[1], elapsed);

      syncSizeIfNeeded();
      renderer.render(scene, camera);

      if (elapsed < ROLL_DURATION) {
        if (isSoftwareGl) {
          afterDraw(tickAnimation);
        } else {
          frameId = requestAnimationFrame(tickAnimation);
        }
      } else {
        updateDieFrame(die1, shadow1, shadowMat1, animStates[0], ROLL_DURATION);
        updateDieFrame(die2, shadow2, shadowMat2, animStates[1], ROLL_DURATION);
        syncSizeIfNeeded();
        renderer.render(scene, camera);
        stateRef.current.animating = false;
      }
    }

    const startRollAnimation = (d1: number, d2: number) => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);

      const leftX = -0.78 - Math.random() * 0.42;
      const leftZ = (Math.random() - 0.5) * 0.85;
      const rightX = 0.78 + Math.random() * 0.42;
      const rightZ = (Math.random() - 0.5) * 0.85;

      const throwFromLeft = Math.random() > 0.5;
      const entryX1 = throwFromLeft ? -2.3 : 2.3;
      const entryX2 = throwFromLeft ? -1.8 : 1.8;

      animStates[0].startPos.set(entryX1, 1.5, 1.3);
      animStates[0].endPos.set(leftX, DIE_HALF, leftZ);
      getFaceUpQuaternion(d1, (Math.random() - 0.5) * 1.1, animStates[0].targetQuat);
      animStates[0].spinAxis
        .set(0.7 + Math.random() * 0.6, 0.35, (Math.random() - 0.5) * 1.2)
        .normalize();
      animStates[0].totalSpinRad = Math.PI * (5.5 + Math.random() * 2.5);
      animStates[0].peakHeight = 1.9 + Math.random() * 0.45;
      animStates[0].phaseOffset = 0;

      animStates[1].startPos.set(entryX2, 1.7, 1.45);
      animStates[1].endPos.set(rightX, DIE_HALF, rightZ);
      getFaceUpQuaternion(d2, (Math.random() - 0.5) * 1.1, animStates[1].targetQuat);
      animStates[1].spinAxis
        .set(-(0.6 + Math.random() * 0.6), 0.45, 0.5 + Math.random() * 0.7)
        .normalize();
      animStates[1].totalSpinRad = Math.PI * (6.0 + Math.random() * 2.5);
      animStates[1].peakHeight = 2.1 + Math.random() * 0.45;
      animStates[1].phaseOffset = 0.06;

      stateRef.current.animating = true;
      stateRef.current.animTime = 0;
      lastTimestamp = performance.now();
      tickAnimation();
    };

    stateRef.current.triggerRoll = startRollAnimation;
    stateRef.current.redraw = renderOnce;

    const handleViewportResize = () => {
      if (disposed || isHiddenOrPaused()) return;
      syncSizeIfNeeded();
      if (!stateRef.current.animating) {
        if (!isSoftwareGl) {
          renderer.render(scene, camera);
        } else {
          renderOnce();
        }
      }
    };

    const handleVisibilityChange = () => {
      if (disposed) return;
      if (document.visibilityState === 'hidden') {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
      } else if (!stateRef.current.paused) {
        syncSizeIfNeeded();
        renderOnce();
      }
    };

    const resizeObserver = new ResizeObserver(handleViewportResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleViewportResize);
    window.addEventListener('orientationchange', handleViewportResize);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let contextLostTimer: number | null = null;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      contextLostTimer = window.setTimeout(() => {
        if (!disposed) setWebglError(true);
      }, 2500);
    };
    const onContextRestored = () => {
      if (contextLostTimer !== null) {
        window.clearTimeout(contextLostTimer);
        contextLostTimer = null;
      }
      setWebglError(false);
      syncSizeIfNeeded();
      renderOnce();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    renderOnce();

    return () => {
      disposed = true;
      stateRef.current.triggerRoll = null;
      stateRef.current.redraw = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      if (contextLostTimer !== null) {
        window.clearTimeout(contextLostTimer);
      }
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleViewportResize);
      window.removeEventListener('orientationchange', handleViewportResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      envTarget.dispose();
      padColorTex.dispose();
      padBumpTex.dispose();
      shadowTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      arenaRingGeo.dispose();
      arenaRingMat.dispose();
      dieBodyGeo.dispose();
      pipGeo.dispose();
      ringGeo.dispose();
      pearlMat.dispose();
      inkPipMat.dispose();
      accentPipMat.dispose();
      collarMat.dispose();
      shadowGeo.dispose();
      shadowMat1.dispose();
      shadowMat2.dispose();
      renderer.dispose();
    };
  }, [compact, faceToFace]);

  useEffect(() => {
    if (!paused) {
      stateRef.current.redraw?.();
    }
  }, [paused]);

  useEffect(() => {
    if (rollTrigger !== stateRef.current.lastProcessedTrigger) {
      stateRef.current.lastProcessedTrigger = rollTrigger;
      stateRef.current.triggerRoll?.(dice[0], dice[1]);
    }
  }, [rollTrigger, dice]);

  useEffect(() => {
    setShowTapHint(false);
    if (isRolling || !canRoll) return;

    const timer = window.setTimeout(() => {
      setShowTapHint(true);
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [isRolling, canRoll, rollTrigger, turnKey]);

  const impactRingClass =
    impactTone === 'chug'
      ? 'ring-2 ring-[#E05A5A]/80'
      : impactTone === 'gold'
      ? 'ring-2 ring-[#B5882C]/80'
      : impactTone === 'emerald'
      ? 'ring-2 ring-[#4EC592]/75'
      : 'ring-1 ring-[#B5882C]/24';

  const impactOverlayClass =
    impactTone === 'chug'
      ? 'bg-[#E05A5A]/18'
      : impactTone === 'gold'
      ? 'bg-[#B5882C]/18'
      : 'bg-[#4EC592]/15';

  return (
    <div
      className={`relative w-full flex-1 shrink-0 overflow-hidden rounded-2xl bg-[#05160E] shadow-[0_14px_34px_rgba(0,0,0,0.48)] transition-shadow duration-300 ${impactRingClass} ${
        compact
          ? 'min-h-[180px] sm:min-h-[240px]'
          : 'min-h-[220px] sm:min-h-[340px]'
      }`}
    >
      <div
        ref={mountRef}
        onClick={() => {
          if (canRoll && !isRolling) onTapTray();
        }}
        role="button"
        tabIndex={canRoll && !isRolling ? 0 : -1}
        aria-label={`Plateau de dés 3D affichant ${dice[0]} et ${dice[1]}. Appuie pour lancer les dés.`}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && canRoll && !isRolling) {
            e.preventDefault();
            onTapTray();
          }
        }}
        className={`absolute inset-0 ${
          canRoll && !isRolling ? 'cursor-pointer' : 'cursor-default'
        }`}
      />

      {impactTone && impactKey > 0 && (
        <div
          key={impactKey}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-2xl animate-impact-flash ${impactOverlayClass}`}
        />
      )}

      {!isRolling && (
        <>
          {faceToFace && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 left-2.5 inline-flex rotate-180 items-center rounded-md bg-[#040D09]/68 backdrop-blur-xl backdrop-saturate-150 px-2 py-1 ring-1 ring-[#B5882C]/28 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
            >
              <span className="font-mono text-[11px] font-semibold leading-none text-[#B5882C] tabular-nums">
                {dice[0]} + {dice[1]} = {dice[0] + dice[1]}
              </span>
            </div>
          )}

          <div className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center rounded-md bg-[#040D09]/68 backdrop-blur-xl backdrop-saturate-150 px-2 py-1 ring-1 ring-[#B5882C]/28 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
            <span className="font-mono text-[11px] font-semibold leading-none text-[#B5882C] tabular-nums">
              {dice[0]} + {dice[1]} = {dice[0] + dice[1]}
            </span>
          </div>
        </>
      )}

      {!isRolling && canRoll && showTapHint && (
        <>
          {faceToFace && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 right-3 rotate-180 text-[11px] font-medium text-[#9EB8AA] animate-tap-blink"
            >
              Toucher pour lancer
            </span>
          )}
          <span className="pointer-events-none absolute bottom-2.5 left-3 text-[11px] font-medium text-[#9EB8AA] animate-tap-blink">
            Toucher pour lancer
          </span>
        </>
      )}

      {webglError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#081912] p-6 text-center">
          <p className="font-mono text-4xl font-bold text-[#F3EFE4] tabular-nums">
            {dice[0]} · {dice[1]}
          </p>
        </div>
      )}
    </div>
  );
};

export const DiceTray3D = React.memo(DiceTray3DInner);
export default DiceTray3D;
