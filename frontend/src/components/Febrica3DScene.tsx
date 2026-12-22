import { useEffect, useRef } from 'react';
import { useTheme } from '../hooks/useTheme';

export interface Febrica3DSceneProps {
  /** Scroll-driven progress 0..1 across the 4 pinned hero scenes */
  scrollProgress: number;
  className?: string;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function rotateY(p: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c };
}

function rotateX(p: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x, y: p.y * c - p.z * s, z: p.y * s + p.z * c };
}

function drawEllipticalShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  isDark: boolean,
  alpha = 1
) {
  const g = ctx.createRadialGradient(x, y, rx * 0.1, x, y, rx);
  g.addColorStop(0, isDark ? `rgba(0,0,0,${(0.45 * alpha).toFixed(3)})` : `rgba(23,36,58,${(0.13 * alpha).toFixed(3)})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStonePedestal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  radiusX: number,
  height: number,
  isDark: boolean,
  alpha: number
) {
  if (alpha <= 0.01) return;
  const ry = radiusX * 0.27;
  ctx.save();
  ctx.globalAlpha = alpha;

  // Floor contact shadow
  drawEllipticalShadow(ctx, cx, topY + height + 6, radiusX * 1.25, ry * 1.15, isDark, alpha * 0.9);

  // Cylinder body gradient (warm cream/stone studio lighting)
  const bodyGrad = ctx.createLinearGradient(cx - radiusX, topY, cx + radiusX, topY);
  if (isDark) {
    bodyGrad.addColorStop(0, '#1B283D');
    bodyGrad.addColorStop(0.32, '#2B3B55');
    bodyGrad.addColorStop(0.75, '#192538');
    bodyGrad.addColorStop(1, '#121B2B');
  } else {
    bodyGrad.addColorStop(0, '#DDD4C6');
    bodyGrad.addColorStop(0.28, '#F6F2EB');
    bodyGrad.addColorStop(0.68, '#E7DED0');
    bodyGrad.addColorStop(1, '#CFC4B4');
  }

  ctx.beginPath();
  ctx.moveTo(cx - radiusX, topY);
  ctx.lineTo(cx - radiusX, topY + height);
  ctx.ellipse(cx, topY + height, radiusX, ry, 0, Math.PI, 0, true);
  ctx.lineTo(cx + radiusX, topY);
  ctx.closePath();
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Subtle rim stroke
  ctx.strokeStyle = isDark ? 'rgba(242,239,233,0.08)' : 'rgba(23,36,58,0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Top face ellipse
  const topGrad = ctx.createRadialGradient(
    cx - radiusX * 0.25,
    topY - ry * 0.3,
    radiusX * 0.08,
    cx,
    topY,
    radiusX * 1.05
  );
  if (isDark) {
    topGrad.addColorStop(0, '#364968');
    topGrad.addColorStop(1, '#202E44');
  } else {
    topGrad.addColorStop(0, '#FFFFFF');
    topGrad.addColorStop(0.65, '#F2ECE2');
    topGrad.addColorStop(1, '#E2D8C8');
  }
  ctx.beginPath();
  ctx.ellipse(cx, topY, radiusX, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = topGrad;
  ctx.fill();
  ctx.strokeStyle = isDark ? 'rgba(242,239,233,0.14)' : 'rgba(23,36,58,0.1)';
  ctx.stroke();

  ctx.restore();
}

function drawCeramicVessel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  radius: number,
  bodyH: number,
  lidLift: number,
  rotAngle: number,
  isDark: boolean,
  alpha: number,
  style: 'ceramic' | 'glass' | 'synthetic',
  timeSec: number
) {
  if (alpha <= 0.01) return;
  const ry = radius * 0.28;
  const topY = baseY - bodyH;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Contact shadow
  drawEllipticalShadow(ctx, cx, baseY + 4, radius * 1.18, ry * 1.1, isDark, alpha);

  // Back interior dark ellipse visible when lid lifts
  ctx.beginPath();
  ctx.ellipse(cx, topY, radius, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? '#0B1220' : '#D9D0C1';
  ctx.fill();

  // Internal structured data elements visible inside vessel when lid lifts
  if (lidLift > 0.03) {
    const innerCount = 12;
    for (let i = 0; i < innerCount; i++) {
      const a = (i / innerCount) * Math.PI * 2 + rotAngle * 1.4;
      const layer = i % 3;
      const rIn = radius * (style === 'synthetic' ? 0.56 : 0.42 + (layer * 0.1));
      const px = cx + Math.cos(a) * rIn;
      const py = topY - lidLift * (18 + layer * 24) + Math.sin(a) * ry * 0.55 + Math.sin(timeSec * 1.4 + i) * 3;
      const s = (4.5 + layer * 1.3) * (radius / 58);

      ctx.save();
      ctx.globalAlpha = alpha * smoothstep(0.02, 0.3, lidLift) * 0.92;
      if (style === 'synthetic' || i % 2 === 0) {
        ctx.fillStyle = isDark ? '#F2EFE9' : '#17243A';
        ctx.beginPath();
        ctx.arc(px, py, s * 0.72, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = isDark ? '#9EB3CF' : '#C9B5A4';
        ctx.strokeStyle = isDark ? '#F2EFE9' : '#17243A';
        ctx.lineWidth = 0.8;
        ctx.translate(px, py);
        ctx.rotate(a * 0.5);
        ctx.fillRect(-s * 0.65, -s * 0.65, s * 1.3, s * 1.3);
        ctx.strokeRect(-s * 0.65, -s * 0.65, s * 1.3, s * 1.3);
      }
      ctx.restore();
    }
  }

  // Front cylinder wall
  const wallGrad = ctx.createLinearGradient(cx - radius, topY, cx + radius, topY);
  if (style === 'glass') {
    if (isDark) {
      wallGrad.addColorStop(0, 'rgba(180,200,226,0.22)');
      wallGrad.addColorStop(0.24, 'rgba(242,239,233,0.42)');
      wallGrad.addColorStop(0.55, 'rgba(100,126,162,0.16)');
      wallGrad.addColorStop(1, 'rgba(20,31,49,0.4)');
    } else {
      wallGrad.addColorStop(0, 'rgba(218,210,198,0.45)');
      wallGrad.addColorStop(0.25, 'rgba(255,255,255,0.78)');
      wallGrad.addColorStop(0.62, 'rgba(232,223,210,0.42)');
      wallGrad.addColorStop(1, 'rgba(185,176,164,0.48)');
    }
  } else if (style === 'synthetic') {
    if (isDark) {
      wallGrad.addColorStop(0, '#1E2D45');
      wallGrad.addColorStop(0.3, '#3B4F6E');
      wallGrad.addColorStop(0.7, '#22334D');
      wallGrad.addColorStop(1, '#141F31');
    } else {
      wallGrad.addColorStop(0, '#1B2A42');
      wallGrad.addColorStop(0.28, '#324869');
      wallGrad.addColorStop(0.68, '#17243A');
      wallGrad.addColorStop(1, '#0F1827');
    }
  } else {
    // Warm ceramic ivory/beige
    if (isDark) {
      wallGrad.addColorStop(0, '#2A3950');
      wallGrad.addColorStop(0.3, '#445875');
      wallGrad.addColorStop(0.72, '#24334A');
      wallGrad.addColorStop(1, '#162033');
    } else {
      wallGrad.addColorStop(0, '#DDD2C2');
      wallGrad.addColorStop(0.28, '#FFFFFF');
      wallGrad.addColorStop(0.66, '#EDE5DA');
      wallGrad.addColorStop(1, '#D1C4B2');
    }
  }

  ctx.beginPath();
  ctx.moveTo(cx - radius, topY);
  ctx.lineTo(cx - radius, baseY);
  ctx.ellipse(cx, baseY, radius, ry, 0, Math.PI, 0, true);
  ctx.lineTo(cx + radius, topY);
  ctx.ellipse(cx, topY, radius, ry, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = wallGrad;
  ctx.fill();

  // Horizontal subtle band / structured grid etched onto body
  if (style === 'synthetic') {
    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(242,239,233,0.28)' : 'rgba(247,245,239,0.28)';
    ctx.lineWidth = 1;
    for (let r = 1; r <= 3; r++) {
      const bandY = topY + (bodyH * r) / 4;
      ctx.beginPath();
      ctx.ellipse(cx, bandY, radius * 0.99, ry * 0.96, 0, 0, Math.PI, false);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    // Minimal editorial label stripe
    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(242,239,233,0.18)' : 'rgba(23,36,58,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, topY + bodyH * 0.48, radius * 0.99, ry * 0.96, 0, 0.15, Math.PI - 0.15, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, topY + bodyH * 0.62, radius * 0.99, ry * 0.96, 0, 0.25, Math.PI - 0.25, false);
    ctx.stroke();
    ctx.restore();
  }

  // Rim line
  ctx.beginPath();
  ctx.ellipse(cx, topY, radius, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle =
    style === 'synthetic'
      ? isDark
        ? 'rgba(242,239,233,0.35)'
        : 'rgba(247,245,239,0.4)'
      : isDark
        ? 'rgba(242,239,233,0.24)'
        : 'rgba(23,36,58,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Floating domed lid (lifts smoothly in Scene 2–4!)
  const lidY = topY - lidLift * (bodyH * 0.92);
  const lidH = Math.max(12, radius * 0.34);
  const lidGrad = ctx.createLinearGradient(cx - radius, lidY, cx + radius, lidY);
  if (style === 'synthetic') {
    lidGrad.addColorStop(0, isDark ? '#324563' : '#24354F');
    lidGrad.addColorStop(0.35, isDark ? '#546B8F' : '#3E5579');
    lidGrad.addColorStop(1, isDark ? '#1A263A' : '#111C2D');
  } else {
    lidGrad.addColorStop(0, isDark ? '#2B3A52' : '#E2D8C8');
    lidGrad.addColorStop(0.35, isDark ? '#4E6282' : '#FFFFFF');
    lidGrad.addColorStop(1, isDark ? '#1C293E' : '#D4C7B6');
  }

  ctx.beginPath();
  ctx.moveTo(cx - radius * 1.03, lidY);
  ctx.lineTo(cx - radius * 1.03, lidY - lidH);
  ctx.ellipse(cx, lidY - lidH, radius * 1.03, ry * 0.95, 0, Math.PI, 0, false);
  ctx.lineTo(cx + radius * 1.03, lidY);
  ctx.ellipse(cx, lidY, radius * 1.03, ry * 1.02, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = lidGrad;
  ctx.fill();

  // Lid top face
  ctx.beginPath();
  ctx.ellipse(cx, lidY - lidH, radius * 1.03, ry * 0.95, 0, 0, Math.PI * 2);
  ctx.fillStyle =
    style === 'synthetic'
      ? isDark
        ? '#455A7A'
        : '#2D415E'
      : isDark
        ? '#3A4E6E'
        : '#FBF8F3';
  ctx.fill();
  ctx.strokeStyle = isDark ? 'rgba(242,239,233,0.2)' : 'rgba(23,36,58,0.12)';
  ctx.stroke();

  // Delicate center finial / knob on lid
  ctx.beginPath();
  ctx.arc(cx, lidY - lidH - 5, radius * 0.14, 0, Math.PI * 2);
  ctx.fillStyle = style === 'synthetic' ? '#F7F5EF' : isDark ? '#F2EFE9' : '#17243A';
  ctx.fill();

  ctx.restore();
}

function drawCrystalLattice(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rotYAngle: number,
  rotXAngle: number,
  isDark: boolean,
  alpha: number
) {
  if (alpha <= 0.01) return;
  const raw: Vec3[] = [
    { x: 0, y: -radius * 1.15, z: 0 },
    { x: radius, y: 0, z: 0 },
    { x: 0, y: 0, z: radius },
    { x: -radius, y: 0, z: 0 },
    { x: 0, y: 0, z: -radius },
    { x: 0, y: radius * 1.15, z: 0 },
  ];
  const faces = [
    [0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1],
    [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4],
  ];
  const rotated = raw.map((v) => rotateX(rotateY(v, rotYAngle), rotXAngle));
  const projected = rotated.map((v) => ({ x: cx + v.x, y: cy + v.y, z: v.z }));

  ctx.save();
  ctx.globalAlpha = alpha;

  const sorted = faces
    .map((f) => ({ f, z: (rotated[f[0]].z + rotated[f[1]].z + rotated[f[2]].z) / 3 }))
    .sort((a, b) => a.z - b.z);

  for (const { f, z } of sorted) {
    ctx.beginPath();
    ctx.moveTo(projected[f[0]].x, projected[f[0]].y);
    ctx.lineTo(projected[f[1]].x, projected[f[1]].y);
    ctx.lineTo(projected[f[2]].x, projected[f[2]].y);
    ctx.closePath();
    ctx.fillStyle = isDark
      ? z > 0
        ? 'rgba(242,239,233,0.16)'
        : 'rgba(143,163,191,0.08)'
      : z > 0
        ? 'rgba(255,255,255,0.68)'
        : 'rgba(232,223,210,0.42)';
    ctx.fill();
    ctx.strokeStyle = isDark ? 'rgba(242,239,233,0.45)' : 'rgba(23,36,58,0.28)';
    ctx.lineWidth = z > 0 ? 1.1 : 0.7;
    ctx.stroke();
  }

  // Vertex pearls
  ctx.fillStyle = isDark ? '#F2EFE9' : '#17243A';
  for (const p of projected) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFloatingCube(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  ang: number,
  isDark: boolean,
  alpha: number,
  warm = false
) {
  if (alpha <= 0.01) return;
  const s = size / 2;
  const verts: Vec3[] = [
    { x: -s, y: -s, z: -s }, { x: s, y: -s, z: -s }, { x: s, y: s, z: -s }, { x: -s, y: s, z: -s },
    { x: -s, y: -s, z: s }, { x: s, y: -s, z: s }, { x: s, y: s, z: s }, { x: -s, y: s, z: s },
  ].map((v) => rotateX(rotateY(v, ang), ang * 0.6));
  const faces = [
    [0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 3, 7, 4],
  ];
  ctx.save();
  ctx.globalAlpha = alpha;
  const sorted = faces
    .map((f) => ({ f, z: f.reduce((acc, i) => acc + verts[i].z, 0) / 4 }))
    .sort((a, b) => a.z - b.z);
  for (const { f, z } of sorted) {
    ctx.beginPath();
    f.forEach((vi, i) => {
      const px = cx + verts[vi].x;
      const py = cy + verts[vi].y;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    if (isDark) {
      ctx.fillStyle = warm
        ? z > 0 ? 'rgba(227,212,200,0.45)' : 'rgba(180,164,148,0.22)'
        : z > 0 ? 'rgba(242,239,233,0.24)' : 'rgba(143,163,191,0.12)';
      ctx.strokeStyle = 'rgba(242,239,233,0.4)';
    } else {
      ctx.fillStyle = warm
        ? z > 0 ? 'rgba(232,217,203,0.88)' : 'rgba(218,200,184,0.65)'
        : z > 0 ? 'rgba(255,255,255,0.88)' : 'rgba(232,223,210,0.68)';
      ctx.strokeStyle = 'rgba(23,36,58,0.2)';
    }
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
  ctx.restore();
}

function drawMiniSheet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  tilt: number,
  isDark: boolean,
  alpha: number
) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.fillStyle = isDark ? '#18253A' : '#FFFFFF';
  ctx.strokeStyle = isDark ? 'rgba(242,239,233,0.22)' : 'rgba(23,36,58,0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 6);
  ctx.fill();
  ctx.stroke();
  // Header strip
  ctx.fillStyle = isDark ? '#F2EFE9' : '#17243A';
  ctx.fillRect(-w / 2 + 10, -h / 2 + 10, w * 0.44, 4);
  // Subtle rows
  ctx.fillStyle = isDark ? 'rgba(143,163,191,0.4)' : '#D9D0C1';
  ctx.fillRect(-w / 2 + 10, -h / 2 + 21, w - 20, 3);
  ctx.fillRect(-w / 2 + 10, -h / 2 + 29, (w - 20) * 0.78, 3);
  ctx.fillRect(-w / 2 + 10, -h / 2 + 37, (w - 20) * 0.9, 3);
  ctx.restore();
}

export function Febrica3DScene({ scrollProgress, className = '' }: Febrica3DSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const scrollTargetRef = useRef(scrollProgress);
  scrollTargetRef.current = scrollProgress;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = canvas.clientWidth || 1000;
    let height = canvas.clientHeight || 620;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(rect.width, 320);
      height = Math.max(rect.height, 360);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const pointerTarget = { x: 0, y: 0 };
    const pointer = { x: 0, y: 0 };
    let smoothScroll = prefersReduced ? 0.55 : scrollTargetRef.current;

    const onPointer = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerTarget.x = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
      pointerTarget.y = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
    };
    const onLeave = () => {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    };

    window.addEventListener('resize', resize);
    canvas.addEventListener('pointermove', onPointer);
    canvas.addEventListener('pointerleave', onLeave);

    let rafId = 0;

    const draw = (now: number) => {
      const t = now / 1000;
      const isDark = themeRef.current === 'dark';
      const isMobile = width < 700;

      // Smooth damped interpolation
      smoothScroll = lerp(smoothScroll, prefersReduced ? 0.55 : scrollTargetRef.current, 0.08);
      pointer.x = lerp(pointer.x, pointerTarget.x, 0.05);
      pointer.y = lerp(pointer.y, pointerTarget.y, 0.05);

      const s = clamp01(smoothScroll);
      const cx = width * 0.5;
      const cy = height * 0.52;
      const sc = Math.min(width / 1080, height / 620, 1.15);

      // Soft editorial studio background
      ctx.fillStyle = isDark ? '#0E1624' : '#F7F5EF';
      ctx.fillRect(0, 0, width, height);

      const studioGlow = ctx.createRadialGradient(cx, cy - 30 * sc, 20, cx, cy, Math.max(width, height) * 0.58);
      if (isDark) {
        studioGlow.addColorStop(0, 'rgba(42, 62, 96, 0.36)');
        studioGlow.addColorStop(0.55, 'rgba(20, 31, 49, 0.14)');
        studioGlow.addColorStop(1, 'rgba(14, 22, 36, 0)');
      } else {
        studioGlow.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
        studioGlow.addColorStop(0.52, 'rgba(240, 232, 221, 0.36)');
        studioGlow.addColorStop(1, 'rgba(247, 245, 239, 0)');
      }
      ctx.fillStyle = studioGlow;
      ctx.fillRect(0, 0, width, height);

      // Scene weights
      // S1: 0.00 - 0.24 (Three Pedestals)
      // S2: 0.24 - 0.52 (Central Ceramic/Glass Vessel lifts lid)
      // S3: 0.52 - 0.78 (Floating 3D Cubes, Columns, CSV sheets, Spheres)
      // S4: 0.78 - 1.00 (Transformation: Original -> Pattern -> Synthetic)
      const s1Out = 1 - smoothstep(0.18, 0.32, s);
      const s2In = smoothstep(0.18, 0.32, s);
      const lidLift = smoothstep(0.3, 0.52, s) * 0.95 + Math.sin(t * 0.8) * 0.03 * smoothstep(0.3, 0.5, s);
      const s3Elements = smoothstep(0.42, 0.62, s);
      const s4Transform = smoothstep(0.7, 0.96, s);

      const pxOff = pointer.x * 16 * sc;
      const pyOff = pointer.y * 8 * sc;

      // ---------- SCENE 1: THREE STEPPED CREAM/STONE PEDESTALS ----------
      if (s1Out > 0.02) {
        const pedSpread = (isMobile ? 115 : 225) * sc;
        // Left pedestal (Original Dataset)
        const lx = cx - pedSpread + pxOff * 0.7;
        const lTopY = cy + 68 * sc + pyOff * 0.5;
        drawStonePedestal(ctx, lx, lTopY, 64 * sc, 72 * sc, isDark, s1Out);
        drawCeramicVessel(ctx, lx, lTopY - 2, 42 * sc, 82 * sc, 0.02, t * 0.3, isDark, s1Out, 'ceramic', t);

        // Center pedestal (tallest — Pattern Analysis crystal)
        const mx = cx + pxOff;
        const mTopY = cy + 36 * sc + pyOff * 0.6;
        drawStonePedestal(ctx, mx, mTopY, 76 * sc, 104 * sc, isDark, s1Out);
        drawCrystalLattice(
          ctx,
          mx,
          mTopY - 64 * sc + Math.sin(t * 1.1) * 5 * sc,
          44 * sc,
          t * 0.38 + pointer.x * 0.3,
          0.26 + pointer.y * 0.2,
          isDark,
          s1Out
        );

        // Right pedestal (Synthetic Dataset refined vessel)
        const rx = cx + pedSpread + pxOff * 0.7;
        const rTopY = cy + 60 * sc + pyOff * 0.5;
        drawStonePedestal(ctx, rx, rTopY, 64 * sc, 80 * sc, isDark, s1Out);
        drawCeramicVessel(ctx, rx, rTopY - 2, 42 * sc, 88 * sc, 0.02, -t * 0.3, isDark, s1Out, 'synthetic', t);
      }

      // ---------- SCENE 2–4: LARGE CENTRAL OPENING VESSEL ----------
      if (s2In > 0.02) {
        // Vessel glides slightly left in Scene 4 to reveal emerging Synthetic Dataset on the right
        const vesselX = lerp(cx, cx - (isMobile ? 95 : 195) * sc, s4Transform) + pxOff * 0.85;
        const vesselBaseY = cy + 122 * sc + pyOff * 0.5;
        const vesselScale = lerp(0.92, 1.0, s2In) * lerp(1.0, 0.82, s4Transform);
        const vesselR = (isMobile ? 54 : 74) * sc * vesselScale;
        const vesselH = (isMobile ? 105 : 140) * sc * vesselScale;

        // Subtle central pedestal under hero vessel
        drawStonePedestal(ctx, vesselX, vesselBaseY + 2, vesselR * 1.38, 46 * sc, isDark, s2In);

        // Main vessel (ceramic/glass lid lifting upward!)
        drawCeramicVessel(
          ctx,
          vesselX,
          vesselBaseY,
          vesselR,
          vesselH,
          lidLift,
          t * 0.25 + pointer.x * 0.25,
          isDark,
          s2In,
          'ceramic',
          t
        );

        // ---------- SCENE 3: FLOATING 3D DATA ELEMENTS ----------
        if (s3Elements > 0.02) {
          const elemFade = s3Elements * (1 - s4Transform * 0.65);
          const orbit = t * 0.28 + pointer.x * 0.3;

          const cubes = isMobile ? 4 : 7;
          for (let i = 0; i < cubes; i++) {
            const ang = (i / cubes) * Math.PI * 2 + orbit;
            const ex = vesselX + Math.cos(ang) * (isMobile ? 120 : 210) * sc;
            const ey = cy - 22 * sc + Math.sin(ang * 1.3) * 86 * sc + Math.sin(t + i) * 6;
            const sz = (16 + (i % 3) * 6) * sc;
            drawFloatingCube(ctx, ex, ey, sz, t * 0.55 + i, isDark, elemFade * 0.95, i % 2 === 1);
          }

          // Miniature feature columns
          if (!isMobile) {
            for (let c = 0; c < 4; c++) {
              const bx = vesselX + (c % 2 === 0 ? -1 : 1) * (155 + c * 32) * sc;
              const by = cy + 30 * sc + Math.sin(t * 0.9 + c * 1.4) * 14 * sc;
              const ch = (26 + c * 10) * sc;
              ctx.save();
              ctx.globalAlpha = elemFade * 0.88;
              ctx.fillStyle = isDark
                ? c % 2 === 0 ? '#2E405E' : '#D9D0C1'
                : c % 2 === 0 ? '#17243A' : '#E3D4C8';
              ctx.beginPath();
              ctx.roundRect(bx - 6 * sc, by - ch, 12 * sc, ch, 3);
              ctx.fill();
              ctx.restore();
            }
          }

          // Floating CSV sheets
          drawMiniSheet(
            ctx,
            vesselX - (isMobile ? 105 : 225) * sc,
            cy - 78 * sc + Math.sin(t * 0.7) * 7,
            74 * sc,
            52 * sc,
            -0.08,
            isDark,
            elemFade * 0.92
          );
          drawMiniSheet(
            ctx,
            vesselX + (isMobile ? 108 : 228) * sc,
            cy + 28 * sc + Math.cos(t * 0.65) * 7,
            74 * sc,
            52 * sc,
            0.07,
            isDark,
            elemFade * 0.92
          );
        }

        // ---------- SCENE 4: TRANSFORMATION -> PATTERN -> SYNTHETIC VESSEL ----------
        if (s4Transform > 0.02) {
          const midX = cx + pxOff * 0.6;
          const synthX = cx + (isMobile ? 95 : 195) * sc + pxOff * 0.85;
          const synthBaseY = cy + 122 * sc + pyOff * 0.5;
          const smallR = (isMobile ? 48 : 62) * sc;
          const smallH = (isMobile ? 90 : 118) * sc;

          // Pattern Learning crystal hovering between the two vessels
          drawCrystalLattice(
            ctx,
            midX,
            cy - 34 * sc + Math.sin(t * 1.1) * 5 * sc,
            34 * sc * smoothstep(0.05, 0.5, s4Transform),
            t * 0.48,
            0.25,
            isDark,
            s4Transform * 0.95
          );

          // Flowing transformation arc particles (Original -> Pattern -> Synthetic)
          const flowCount = isMobile ? 14 : 24;
          for (let i = 0; i < flowCount; i++) {
            const p = ((t * 0.38 + i / flowCount) % 1);
            const fx = lerp(vesselX + vesselR * 0.3, synthX - smallR * 0.3, p);
            const arc = Math.sin(p * Math.PI) * (92 + (i % 3) * 18) * sc;
            const fy = cy - 18 * sc - arc + (i % 5 - 2) * 5 * sc;
            ctx.save();
            ctx.globalAlpha = s4Transform * Math.sin(p * Math.PI) * 0.88;
            ctx.fillStyle = p > 0.5
              ? isDark ? '#F2EFE9' : '#17243A'
              : isDark ? '#8FA3BF' : '#C2AE99';
            ctx.beginPath();
            ctx.arc(fx, fy, (2.6 + (i % 2) * 1.3) * sc, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Emerging Synthetic Vessel on pedestal (right side)
          drawStonePedestal(ctx, synthX, synthBaseY + 2, smallR * 1.38, 46 * sc, isDark, s4Transform);
          drawCeramicVessel(
            ctx,
            synthX,
            synthBaseY,
            smallR,
            smallH,
            (1 - smoothstep(0.45, 0.92, s4Transform)) * 0.48,
            -t * 0.25,
            isDark,
            s4Transform,
            'synthetic',
            t
          );
        }
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointermove', onPointer);
      canvas.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`block h-full w-full ${className}`}
      aria-label="Interactive 3D animation of FEBRICA transforming real-world data vessels into organized synthetic datasets"
    />
  );
}

export default Febrica3DScene;
