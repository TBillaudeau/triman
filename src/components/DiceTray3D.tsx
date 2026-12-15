import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type ImpactTone = 'chug' | 'gold' | 'emerald' | null;

interface DiceTray3DProps {
  dice: [number, number];
  rollTrigger: number;
  turnKey?: string | number;
  isRolling: boolean;
  canRoll: boolean;
  allowTapHint?: boolean;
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

const DIE_SIZE = 1.15;
const DIE_HALF = DIE_SIZE / 2;
const DIE_CORNER_RADIUS = DIE_SIZE * 0.205;
const ROLL_DURATION = 0.86; // seconds

// Local face normals: +Y=1, -Y=6, +X=2, -X=5, +Z=3, -Z=4
// Matches BoxGeometry material groups: 0:+X(2), 1:-X(5), 2:+Y(1), 3:-Y(6), 4:+Z(3), 5:-Z(4)
const FACE_UP_EULERS: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  6: [Math.PI, 0, 0],
  2: [0, 0, Math.PI / 2],
  5: [0, 0, -Math.PI / 2],
  3: [-Math.PI / 2, 0, 0],
  4: [Math.PI / 2, 0, 0],
};

interface FaceBasis {
  value: number;
  normal: [number, number, number];
  tu: [number, number, number];
  tv: [number, number, number];
}

// Exact BoxGeometry face order & tangent basis (T_u x T_v === normal)
const BOX_FACE_SPECS: FaceBasis[] = [
  { value: 2, normal: [1, 0, 0], tu: [0, 0, -1], tv: [0, 1, 0] }, // 0: +X
  { value: 5, normal: [-1, 0, 0], tu: [0, 0, 1], tv: [0, 1, 0] }, // 1: -X
  { value: 1, normal: [0, 1, 0], tu: [1, 0, 0], tv: [0, 0, -1] }, // 2: +Y
  { value: 6, normal: [0, -1, 0], tu: [1, 0, 0], tv: [0, 0, 1] }, // 3: -Y
  { value: 3, normal: [0, 0, 1], tu: [1, 0, 0], tv: [0, 1, 0] }, // 4: +Z
  { value: 4, normal: [0, 0, -1], tu: [-1, 0, 0], tv: [0, 1, 0] }, // 5: -Z
];

// Normalized UV-space pip centers around (0.5, 0.5)
const PIP_OFFSET_UV = 0.21;
const PIP_LAYOUTS_UV: Record<number, Array<[number, number]>> = {
  1: [[0.5, 0.5]],
  2: [
    [0.5 - PIP_OFFSET_UV, 0.5 + PIP_OFFSET_UV],
    [0.5 + PIP_OFFSET_UV, 0.5 - PIP_OFFSET_UV],
  ],
  3: [
    [0.5 - PIP_OFFSET_UV, 0.5 + PIP_OFFSET_UV],
    [0.5, 0.5],
    [0.5 + PIP_OFFSET_UV, 0.5 - PIP_OFFSET_UV],
  ],
  4: [
    [0.5 - PIP_OFFSET_UV, 0.5 - PIP_OFFSET_UV],
    [0.5 + PIP_OFFSET_UV, 0.5 - PIP_OFFSET_UV],
    [0.5 - PIP_OFFSET_UV, 0.5 + PIP_OFFSET_UV],
    [0.5 + PIP_OFFSET_UV, 0.5 + PIP_OFFSET_UV],
  ],
  5: [
    [0.5 - PIP_OFFSET_UV, 0.5 - PIP_OFFSET_UV],
    [0.5 + PIP_OFFSET_UV, 0.5 - PIP_OFFSET_UV],
    [0.5, 0.5],
    [0.5 - PIP_OFFSET_UV, 0.5 + PIP_OFFSET_UV],
    [0.5 + PIP_OFFSET_UV, 0.5 + PIP_OFFSET_UV],
  ],
  6: [
    [0.5 - PIP_OFFSET_UV, 0.5 - PIP_OFFSET_UV],
    [0.5 + PIP_OFFSET_UV, 0.5 - PIP_OFFSET_UV],
    [0.5 - PIP_OFFSET_UV, 0.5],
    [0.5 + PIP_OFFSET_UV, 0.5],
    [0.5 - PIP_OFFSET_UV, 0.5 + PIP_OFFSET_UV],
    [0.5 + PIP_OFFSET_UV, 0.5 + PIP_OFFSET_UV],
  ],
};

function getPipRadiusUV(faceValue: number): number {
  return faceValue === 1 ? 0.094 : 0.081;
}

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

/**
 * Builds a watertight, organically rounded casino bone-ivory die geometry with
 * true 3D physically carved concave pip dimples and analytical seam-free normals.
 */
function createCarvedCasinoDieGeometry(segments: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(
    DIE_SIZE,
    DIE_SIZE,
    DIE_SIZE,
    segments,
    segments,
    segments
  );

  const posAttr = geo.attributes.position;
  const normAttr = geo.attributes.normal;
  const uvAttr = geo.attributes.uv;

  const h = DIE_HALF;
  const radius = DIE_CORNER_RADIUS;
  const inner = h - radius;

  for (let i = 0; i < posAttr.count; i++) {
    const ox = posAttr.getX(i);
    const oy = posAttr.getY(i);
    const oz = posAttr.getZ(i);

    const onx = normAttr.getX(i);
    const ony = normAttr.getY(i);
    const onz = normAttr.getZ(i);

    // Identify BoxGeometry face strictly from its initial cardinal normal
    let faceIdx = 0;
    if (onx > 0.5) faceIdx = 0;
    else if (onx < -0.5) faceIdx = 1;
    else if (ony > 0.5) faceIdx = 2;
    else if (ony < -0.5) faceIdx = 3;
    else if (onz > 0.5) faceIdx = 4;
    else faceIdx = 5;

    const face = BOX_FACE_SPECS[faceIdx];

    // 1. Project onto an exact smooth rounded cube (100% continuous across face seams)
    const cx = Math.max(-inner, Math.min(inner, ox));
    const cy = Math.max(-inner, Math.min(inner, oy));
    const cz = Math.max(-inner, Math.min(inner, oz));

    const dx = ox - cx;
    const dy = oy - cy;
    const dz = oz - cz;
    const dist = Math.hypot(dx, dy, dz);

    let px = ox;
    let py = oy;
    let pz = oz;
    let nx = onx;
    let ny = ony;
    let nz = onz;

    if (dist > 1e-6) {
      const inv = 1 / dist;
      nx = dx * inv;
      ny = dy * inv;
      nz = dz * inv;
      px = cx + nx * radius;
      py = cy + ny * radius;
      pz = cz + nz * radius;
    }

    // 2. Carve smooth concave hemispherical bowls at each pip center in UV space
    const u = uvAttr.getX(i);
    const v = uvAttr.getY(i);
    const pips = PIP_LAYOUTS_UV[face.value];
    const pipR = getPipRadiusUV(face.value) * DIE_SIZE;
    const lipR = pipR * 1.18;
    const maxDepth = pipR * 0.58;

    let totalDepth = 0;
    let gradU = 0;
    let gradV = 0;

    for (let p = 0; p < pips.length; p++) {
      const du = (u - pips[p][0]) * DIE_SIZE;
      const dv = (v - pips[p][1]) * DIE_SIZE;
      const r = Math.hypot(du, dv);

      if (r < lipR) {
        const t = r / lipR;
        const cosHalf = Math.cos(Math.PI * 0.5 * t);
        const uCos = cosHalf * cosHalf; // 1 at center -> 0 at lip
        // Fuller spherical cavity with a C1-smooth entry fillet lip
        const profile = uCos * (1 + 0.52 * (1 - uCos));
        totalDepth += maxDepth * profile;

        if (r > 1e-6) {
          const duDt = -0.5 * Math.PI * Math.sin(Math.PI * t);
          const dfDu = 1.52 - 1.04 * uCos;
          const dhDr = (maxDepth * dfDu * duDt) / lipR; // <= 0
          gradU += dhDr * (du / r);
          gradV += dhDr * (dv / r);
        }
      }
    }

    if (totalDepth > 0) {
      px -= nx * totalDepth;
      py -= ny * totalDepth;
      pz -= nz * totalDepth;

      // Analytical surface normal inside the concave bowl: N_carved = normalize(N + gradU*Tu + gradV*Tv)
      const cnx = nx + gradU * face.tu[0] + gradV * face.tv[0];
      const cny = ny + gradU * face.tu[1] + gradV * face.tv[1];
      const cnz = nz + gradU * face.tu[2] + gradV * face.tv[2];
      const len = Math.hypot(cnx, cny, cnz) || 1;
      nx = cnx / len;
      ny = cny / len;
      nz = cnz / len;
    }

    posAttr.setXYZ(i, px, py, pz);
    normAttr.setXYZ(i, nx, ny, nz);
  }

  posAttr.needsUpdate = true;
  normAttr.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  return geo;
}

/**
 * Generates warm vintage bone-ivory + deep forest-emerald carved pip PBR maps
 * (color, roughness, and crisp circular lip micro-bump) for a single die face.
 */
function createDieFaceMaterial(faceValue: number, maxAnisotropy: number) {
  const colorSize = 512;
  const roughSize = 256;

  // --- 1. Color / Albedo Canvas (warm vintage bone-ivory + deep emerald enamel) ---
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = colorSize;
  colorCanvas.height = colorSize;
  const cCtx = colorCanvas.getContext('2d')!;

  // Subtle warm bone-ivory radial warmth (creamy center, gently richer edges)
  const bgGrad = cCtx.createRadialGradient(
    colorSize * 0.46,
    colorSize * 0.44,
    colorSize * 0.08,
    colorSize * 0.5,
    colorSize * 0.5,
    colorSize * 0.72
  );
  bgGrad.addColorStop(0, '#F5EFE0');
  bgGrad.addColorStop(0.68, '#EFE6D2');
  bgGrad.addColorStop(1, '#E6D9BE');
  cCtx.fillStyle = bgGrad;
  cCtx.fillRect(0, 0, colorSize, colorSize);

  // Ultra-fine organic bone / satin resin micro-speckle
  let seed = 4127 + faceValue * 919;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const imgData = cCtx.getImageData(0, 0, colorSize, colorSize);
  const pxData = imgData.data;
  for (let i = 0; i < pxData.length; i += 4) {
    const grain = (rand() - 0.5) * 4.5;
    pxData[i] = Math.max(0, Math.min(255, pxData[i] + grain));
    pxData[i + 1] = Math.max(0, Math.min(255, pxData[i + 1] + grain * 0.96));
    pxData[i + 2] = Math.max(0, Math.min(255, pxData[i + 2] + grain * 0.85));
  }
  cCtx.putImageData(imgData, 0, 0);

  // --- 2. Roughness Canvas (satin ivory ~0.27 vs glossy lacquered enamel inside pips ~0.14) ---
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = roughSize;
  roughCanvas.height = roughSize;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = 'rgb(70, 70, 70)'; // ~0.275 satin bone-ivory
  rCtx.fillRect(0, 0, roughSize, roughSize);

  // --- 3. Micro-Bump Canvas (crisp circular carved lip edge + subtle ivory polish) ---
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = colorSize;
  bumpCanvas.height = colorSize;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = 'rgb(196, 196, 196)';
  bCtx.fillRect(0, 0, colorSize, colorSize);

  const pips = PIP_LAYOUTS_UV[faceValue];
  const pipRadiusUV = getPipRadiusUV(faceValue);

  for (const [pu, pv] of pips) {
    // Remember CanvasTexture has flipY = true: v=1 maps to y=0
    const cx = pu * colorSize;
    const cy = (1 - pv) * colorSize;
    const r = pipRadiusUV * colorSize;

    // Soft ambient-occlusion shadow halo on the ivory chamfer lip around the dimple
    const aoGrad = cCtx.createRadialGradient(cx, cy, r * 0.92, cx, cy, r * 1.24);
    aoGrad.addColorStop(0, 'rgba(72, 58, 36, 0.34)');
    aoGrad.addColorStop(0.55, 'rgba(104, 88, 60, 0.14)');
    aoGrad.addColorStop(1, 'rgba(104, 88, 60, 0)');
    cCtx.fillStyle = aoGrad;
    cCtx.beginPath();
    cCtx.arc(cx, cy, r * 1.24, 0, Math.PI * 2);
    cCtx.fill();

    // Deep glossy piano-black ink enamel inside the carved bowl
    const pipGrad = cCtx.createRadialGradient(
      cx - r * 0.14,
      cy - r * 0.14,
      r * 0.08,
      cx,
      cy,
      r * 1.02
    );
    pipGrad.addColorStop(0, '#050607');
    pipGrad.addColorStop(0.55, '#0D0F12');
    pipGrad.addColorStop(0.86, '#171A1F');
    pipGrad.addColorStop(1, '#040506');
    cCtx.fillStyle = pipGrad;
    cCtx.beginPath();
    cCtx.arc(cx, cy, r, 0, Math.PI * 2);
    cCtx.fill();

    // Subtle crisp dark inner rim seam right where black enamel meets carved ivory
    cCtx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
    cCtx.lineWidth = 2.2;
    cCtx.beginPath();
    cCtx.arc(cx, cy, r * 0.985, 0, Math.PI * 2);
    cCtx.stroke();

    // Roughness inside pip: smooth glossy enamel (value ~36/255 = 0.14) with matte bevel rim
    const rcx = pu * roughSize;
    const rcy = (1 - pv) * roughSize;
    const rr = pipRadiusUV * roughSize;
    const rGrad = rCtx.createRadialGradient(rcx, rcy, rr * 0.15, rcx, rcy, rr * 1.15);
    rGrad.addColorStop(0, 'rgb(34, 34, 34)');
    rGrad.addColorStop(0.82, 'rgb(42, 42, 42)');
    rGrad.addColorStop(0.95, 'rgb(96, 96, 96)');
    rGrad.addColorStop(1, 'rgb(70, 70, 70)');
    rCtx.fillStyle = rGrad;
    rCtx.beginPath();
    rCtx.arc(rcx, rcy, rr * 1.15, 0, Math.PI * 2);
    rCtx.fill();

    // Bump map: crisp circular rim drop right at r so Retina specular catches a sharp carved edge
    const bGrad = bCtx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r * 1.16);
    bGrad.addColorStop(0, 'rgb(28, 28, 28)');
    bGrad.addColorStop(0.76, 'rgb(64, 64, 64)');
    bGrad.addColorStop(0.92, 'rgb(142, 142, 142)');
    bGrad.addColorStop(1, 'rgb(196, 196, 196)');
    bCtx.fillStyle = bGrad;
    bCtx.beginPath();
    bCtx.arc(cx, cy, r * 1.16, 0, Math.PI * 2);
    bCtx.fill();
  }

  const colorTex = new THREE.CanvasTexture(colorCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = maxAnisotropy;

  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.anisotropy = maxAnisotropy;

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.anisotropy = maxAnisotropy;

  const material = new THREE.MeshPhysicalMaterial({
    map: colorTex,
    roughnessMap: roughTex,
    roughness: 1.0, // Driven per-pixel by roughTex (0.27 ivory / 0.14 enamel)
    bumpMap: bumpTex,
    bumpScale: 0.015,
    metalness: 0.0,
    clearcoat: 0.38,
    clearcoatRoughness: 0.26,
    reflectivity: 0.52,
    envMapIntensity: 0.68,
  });

  return { material, textures: [colorTex, roughTex, bumpTex] };
}

const TRAY_W = 4.95;
const TRAY_D = 3.05;
const TRAY_R = 1.24;
const TRAY_WALL_T = 0.24;
const TRAY_WALL_H = 0.42;

function createRoundedRectShape(w: number, d: number, r: number): THREE.Shape {
  const hw = w / 2;
  const hd = d / 2;
  const cr = Math.min(r, hw, hd);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + cr, -hd);
  shape.lineTo(hw - cr, -hd);
  shape.absarc(hw - cr, -hd + cr, cr, -Math.PI / 2, 0, false);
  shape.lineTo(hw, hd - cr);
  shape.absarc(hw - cr, hd - cr, cr, 0, Math.PI / 2, false);
  shape.lineTo(-hw + cr, hd);
  shape.absarc(-hw + cr, hd - cr, cr, Math.PI / 2, Math.PI, false);
  shape.lineTo(-hw, -hd + cr);
  shape.absarc(-hw + cr, -hd + cr, cr, Math.PI, Math.PI * 1.5, false);
  return shape;
}

/** Silky-smooth deep British-emerald velvet bed texture with soft wall AO (zero grassy noise) */
function createVelvetBedTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Smooth warm-lit emerald velvet gradient (no pixelated grass noise)
  const radGrad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.48,
    h * 0.06,
    w * 0.5,
    h * 0.5,
    w * 0.54
  );
  radGrad.addColorStop(0, '#13472C');
  radGrad.addColorStop(0.58, '#0E3922');
  radGrad.addColorStop(1, '#082315');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft recessed ambient-occlusion shadow hugging the inner stadium wall
  const innerW = TRAY_W - TRAY_WALL_T * 2;
  const innerD = TRAY_D - TRAY_WALL_T * 2;
  const innerR = Math.max(0.1, TRAY_R - TRAY_WALL_T);
  const rx = (innerR / innerW) * w;
  const ry = (innerR / innerD) * h;

  const traceStadium = (inset: number) => {
    const x0 = inset;
    const y0 = inset;
    const bw = w - inset * 2;
    const bh = h - inset * 2;
    const cr = Math.min(Math.max(rx - inset, 4), Math.max(ry - inset, 4), bw / 2, bh / 2);
    ctx.beginPath();
    ctx.moveTo(x0 + cr, y0);
    ctx.lineTo(x0 + bw - cr, y0);
    ctx.quadraticCurveTo(x0 + bw, y0, x0 + bw, y0 + cr);
    ctx.lineTo(x0 + bw, y0 + bh - cr);
    ctx.quadraticCurveTo(x0 + bw, y0 + bh, x0 + bw - cr, y0 + bh);
    ctx.lineTo(x0 + cr, y0 + bh);
    ctx.quadraticCurveTo(x0, y0 + bh, x0, y0 + bh - cr);
    ctx.lineTo(x0, y0 + cr);
    ctx.quadraticCurveTo(x0, y0, x0 + cr, y0);
    ctx.closePath();
  };

  // Universal multi-pass soft inner-wall shadow (no ctx.filter — 100% iOS Safari safe)
  const aoPasses: Array<[number, string]> = [
    [54, 'rgba(2, 13, 7, 0.14)'],
    [34, 'rgba(2, 13, 7, 0.18)'],
    [18, 'rgba(2, 12, 7, 0.24)'],
    [8, 'rgba(2, 10, 6, 0.36)'],
  ];
  for (const [lineWidth, strokeStyle] of aoPasses) {
    ctx.save();
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    traceStadium(1);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Builds the 3D sculpted emerald velvet casino dice tray with padded walls & brushed gold rim */
function createLuxuryDiceTray(maxAnisotropy: number) {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const innerW = TRAY_W - TRAY_WALL_T * 2;
  const innerD = TRAY_D - TRAY_WALL_T * 2;
  const innerR = Math.max(0.1, TRAY_R - TRAY_WALL_T);

  // 1. Inner silky emerald velvet floor (sits flush at y = 0)
  const bedShape = createRoundedRectShape(innerW + 0.04, innerD + 0.04, innerR + 0.02);
  const bedGeo = new THREE.ShapeGeometry(bedShape, 36);
  const bedPos = bedGeo.attributes.position;
  const bedUv = bedGeo.attributes.uv;
  const halfInnerW = (innerW + 0.04) / 2;
  const halfInnerD = (innerD + 0.04) / 2;
  for (let i = 0; i < bedPos.count; i++) {
    const x = bedPos.getX(i);
    const y = bedPos.getY(i);
    bedUv.setXY(i, (x + halfInnerW) / (innerW + 0.04), (y + halfInnerD) / (innerD + 0.04));
  }
  bedUv.needsUpdate = true;
  bedGeo.rotateX(-Math.PI / 2);

  const bedTex = createVelvetBedTexture(maxAnisotropy);
  const bedMat = new THREE.MeshStandardMaterial({
    map: bedTex,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.24,
  });
  const bedMesh = new THREE.Mesh(bedGeo, bedMat);
  bedMesh.receiveShadow = true;
  group.add(bedMesh);
  geometries.push(bedGeo);
  materials.push(bedMat);
  textures.push(bedTex);

  // 2. Sculpted padded emerald leather/velvet outer wall
  const outerShape = createRoundedRectShape(TRAY_W, TRAY_D, TRAY_R);
  const innerHole = createRoundedRectShape(innerW, innerD, innerR);
  outerShape.holes.push(innerHole);

  const bevelT = 0.055;
  const wallGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: TRAY_WALL_H,
    bevelEnabled: true,
    bevelThickness: bevelT,
    bevelSize: 0.048,
    bevelSegments: 5,
    curveSegments: 36,
  });
  wallGeo.rotateX(-Math.PI / 2);
  wallGeo.translate(0, bevelT - 0.04, 0);

  const wallMat = new THREE.MeshStandardMaterial({
    color: '#0B301D',
    roughness: 0.72,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);
  geometries.push(wallGeo);
  materials.push(wallMat);

  // 3. Brushed antique-gold metallic top rim hugging the wall perimeter
  const midShape = createRoundedRectShape(
    TRAY_W - TRAY_WALL_T,
    TRAY_D - TRAY_WALL_T,
    Math.max(0.1, TRAY_R - TRAY_WALL_T / 2)
  );
  const rimPts2D = midShape.getSpacedPoints(128);
  rimPts2D.pop(); // Remove duplicate closing point for closed CatmullRomCurve3
  const rimPts3D = rimPts2D.map((p) => new THREE.Vector3(p.x, 0, -p.y));
  const rimCurve = new THREE.CatmullRomCurve3(rimPts3D, true, 'centripetal');

  const rimGeo = new THREE.TubeGeometry(rimCurve, 144, 0.054, 16, true);
  rimGeo.scale(1, 0.78, 1);
  rimGeo.translate(0, TRAY_WALL_H + bevelT * 2 - 0.045, 0);

  const rimMat = new THREE.MeshStandardMaterial({
    color: '#CBA048',
    roughness: 0.28,
    metalness: 0.88,
    envMapIntensity: 1.2,
  });
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  group.add(rimMesh);
  geometries.push(rimGeo);
  materials.push(rimMat);

  return { group, geometries, materials, textures };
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
    size * 0.06,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.82)');
  grad.addColorStop(0.42, 'rgba(0, 0, 0, 0.44)');
  grad.addColorStop(0.75, 'rgba(0, 0, 0, 0.12)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
  allowTapHint = true,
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
    compact,
    faceToFace,
    paused,
    animating: false,
    animTime: 0,
    lastProcessedTrigger: rollTrigger,
    triggerRoll: null as null | ((d1: number, d2: number) => void),
    redraw: null as null | (() => void),
    updateView: null as null | (() => void),
  });

  stateRef.current.dice = dice;
  stateRef.current.compact = compact;
  stateRef.current.faceToFace = faceToFace;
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
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#06130E');
    scene.fog = new THREE.FogExp2('#06130E', 0.032);

    const initialRect = container.getBoundingClientRect();
    let lastW = Math.max(Math.round(initialRect.width), 1);
    let lastH = Math.max(Math.round(initialRect.height), 1);
    const camera = new THREE.PerspectiveCamera(34, lastW / lastH, 0.1, 40);
    camera.position.set(0, 6.05, 2.9);
    camera.lookAt(0, 0.1, 0);
    renderer.setSize(lastW, lastH, false);

    const applyCameraAndSize = (w: number, h: number) => {
      const aspect = w / h;
      const isFaceToFace = stateRef.current.faceToFace;
      const isCompact = stateRef.current.compact;
      camera.aspect = aspect;
      if (isFaceToFace) {
        // Pure top-down overhead view framing the full emerald & gold tray
        const yHeight = 6.4;
        const requiredZoom = (8.1 / Math.max(aspect, 0.54)) / yHeight;
        const clampedZoom = Math.min(Math.max(requiredZoom, 0.9), 2.0);
        camera.position.set(0, yHeight * clampedZoom, 0.001);
        camera.lookAt(0, 0, 0);
      } else {
        const zTilt = isCompact ? 1.65 : 2.9;
        const yHeight = isCompact ? 6.35 : 6.05;
        const baseDist = Math.hypot(yHeight, zTilt);
        // Frame the full 3D stadium tray cleanly across both desktop & mobile aspects
        const requiredZoom = (8.3 / Math.max(aspect, 0.54)) / baseDist;
        const clampedZoom = Math.min(Math.max(requiredZoom, 0.94), 2.05);
        camera.position.set(0, yHeight * clampedZoom, zTilt * clampedZoom);
        camera.lookAt(0, 0.1, 0);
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

    // Warm overhead casino lamp + emerald velvet bounce + brushed-gold rim light
    const hemiLight = new THREE.HemisphereLight('#FFF5E2', '#0D3620', 0.84);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF0D6', 2.25);
    const applyKeyLightPose = () => {
      if (stateRef.current.faceToFace) {
        keyLight.position.set(1.1, 9.2, 1.1);
      } else {
        keyLight.position.set(2.9, 8.6, 3.1);
      }
    };
    applyKeyLightPose();
    keyLight.castShadow = !isSoftwareGl;
    const shadowMapSize = !isSoftwareGl && window.devicePixelRatio > 1 ? 2048 : 1024;
    keyLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 16;
    const d = 4.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.016;
    keyLight.shadow.radius = 3.2;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#D2A445', 0.65);
    rimLight.position.set(-4.2, 3.8, -3.4);
    scene.add(rimLight);

    // Gentle cool-ivory fill light from opposite side to soften carved dimple contrast
    const fillLight = new THREE.DirectionalLight('#DCE9E1', 0.34);
    fillLight.position.set(-3.0, 5.2, 2.6);
    scene.add(fillLight);

    // Subtle dark salon table underneath the 3D tray (receives soft tray shadow)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const floorGeo = new THREE.PlaneGeometry(20, 20);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#06130E',
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.12,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.03;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Sculpted 3D emerald velvet & brushed antique-gold casino dice tray
    const tray = createLuxuryDiceTray(maxAniso);
    scene.add(tray.group);

    // Sculpted Monte-Carlo Bone-Ivory Dice with True 3D Carved Concave Emerald Pips
    const dieGeo = createCarvedCasinoDieGeometry(isSoftwareGl ? 18 : 32);
    const faceAssets = BOX_FACE_SPECS.map((face) =>
      createDieFaceMaterial(face.value, maxAniso)
    );
    const dieMaterials = faceAssets.map((asset) => asset.material);

    const die1 = new THREE.Mesh(dieGeo, dieMaterials);
    die1.castShadow = true;
    die1.receiveShadow = true;

    const die2 = new THREE.Mesh(dieGeo, dieMaterials);
    die2.castShadow = true;
    die2.receiveShadow = true;

    scene.add(die1);
    scene.add(die2);

    // Weighted soft contact shadows beneath each die
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.74, 1.74);
    const shadowMat1 = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.66,
    });
    const shadowMat2 = shadowMat1.clone();

    const shadow1 = new THREE.Mesh(shadowGeo, shadowMat1);
    shadow1.rotation.x = -Math.PI / 2;
    shadow1.position.y = 0.009;
    scene.add(shadow1);

    const shadow2 = new THREE.Mesh(shadowGeo, shadowMat2);
    shadow2.rotation.x = -Math.PI / 2;
    shadow2.position.y = 0.009;
    scene.add(shadow2);

    const restPos1 = new THREE.Vector3(-0.98, DIE_HALF, 0.14);
    const restPos2 = new THREE.Vector3(0.98, DIE_HALF, -0.12);

    const snapDice = (d1: number, d2: number) => {
      die1.position.copy(restPos1);
      die2.position.copy(restPos2);
      getFaceUpQuaternion(d1, -0.26, die1.quaternion);
      getFaceUpQuaternion(d2, 0.31, die2.quaternion);
      shadow1.position.set(die1.position.x, 0.009, die1.position.z);
      shadow2.position.set(die2.position.x, 0.009, die2.position.z);
      shadow1.scale.setScalar(1);
      shadow2.scale.setScalar(1);
      shadowMat1.opacity = 0.66;
      shadowMat2.opacity = 0.66;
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
      die: THREE.Object3D,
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

      shadow.position.set(die.position.x, 0.009, die.position.z);
      const heightRatio = THREE.MathUtils.clamp(bounceY / anim.peakHeight, 0, 1);
      shadow.scale.setScalar(1 + heightRatio * 0.45);
      shadowMat.opacity = 0.66 * (1 - heightRatio * 0.6);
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

      const leftX = -0.82 - Math.random() * 0.28;
      const leftZ = (Math.random() - 0.5) * 0.56;
      const rightX = 0.82 + Math.random() * 0.28;
      const rightZ = (Math.random() - 0.5) * 0.56;

      const throwFromLeft = Math.random() > 0.5;
      const entryX1 = throwFromLeft ? -2.35 : 2.35;
      const entryX2 = throwFromLeft ? -1.85 : 1.85;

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

    const updateView = () => {
      if (disposed) return;
      const rect = container.getBoundingClientRect();
      lastW = Math.max(Math.round(rect.width), 1);
      lastH = Math.max(Math.round(rect.height), 1);
      applyKeyLightPose();
      applyCameraAndSize(lastW, lastH);
      if (!stateRef.current.animating && !isHiddenOrPaused()) {
        renderer.render(scene, camera);
      }
    };

    stateRef.current.triggerRoll = startRollAnimation;
    stateRef.current.redraw = renderOnce;
    stateRef.current.updateView = updateView;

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
      stateRef.current.updateView = null;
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
      shadowTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      for (const geo of tray.geometries) geo.dispose();
      for (const mat of tray.materials) mat.dispose();
      for (const tex of tray.textures) tex.dispose();
      dieGeo.dispose();
      for (const asset of faceAssets) {
        asset.material.dispose();
        for (const tex of asset.textures) {
          tex.dispose();
        }
      }
      shadowGeo.dispose();
      shadowMat1.dispose();
      shadowMat2.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    stateRef.current.updateView?.();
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
    if (isRolling || !canRoll || !allowTapHint) return;

    const timer = window.setTimeout(() => {
      setShowTapHint(true);
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [isRolling, canRoll, allowTapHint, rollTrigger, turnKey]);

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
      className={`relative w-full flex-1 min-h-0 overflow-hidden rounded-2xl bg-[#06130E] shadow-[0_14px_34px_rgba(0,0,0,0.48)] transition-shadow duration-300 ${impactRingClass} ${
        compact
          ? 'min-h-[140px] sm:min-h-[220px]'
          : 'min-h-[160px] sm:min-h-[260px]'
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
