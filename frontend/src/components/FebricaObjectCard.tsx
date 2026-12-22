import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../hooks/useTheme';

export type ObjectKind =
  | 'copula'
  | 'ctgan'
  | 'tvae'
  | 'smote'
  | 'stats'
  | 'privacy'
  | 'upload'
  | 'generate'
  | 'evaluate';

export function FebricaObjectCanvas({
  kind,
  height = 180,
}: {
  kind: ObjectKind;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const [hovered, setHovered] = useState(false);
  const hoverRef = useRef(false);
  hoverRef.current = hovered;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = canvas.clientWidth || 260;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(rect.width, 160);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let angle = 0;
    let last = performance.now();

    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const isDark = themeRef.current === 'dark';
      angle += dt * (hoverRef.current ? 1.45 : 0.45);
      const lift = hoverRef.current ? -6 : 0;

      const cx = width / 2;
      const cy = height / 2 + lift;

      ctx.clearRect(0, 0, width, height);

      // Soft warm studio backdrop gradient
      const bg = ctx.createRadialGradient(cx, cy - 12, 8, cx, cy, Math.max(width, height) * 0.65);
      if (isDark) {
        bg.addColorStop(0, '#22314A');
        bg.addColorStop(1, '#141F31');
      } else {
        bg.addColorStop(0, '#FFFFFF');
        bg.addColorStop(0.65, '#F3EEE6');
        bg.addColorStop(1, '#E9E1D5');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Soft floor shadow
      const sh = ctx.createRadialGradient(cx, height - 22, 4, cx, height - 22, 54);
      sh.addColorStop(0, isDark ? 'rgba(0,0,0,0.4)' : 'rgba(23,36,58,0.12)');
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx, height - 22, 52, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      const navy = isDark ? '#F2EFE9' : '#17243A';
      const mid = isDark ? '#8FA3BF' : '#52627A';
      const blush = isDark ? '#B7A79B' : '#DECBC0';

      ctx.save();
      ctx.translate(cx, cy - 6);

      if (kind === 'copula' || kind === 'upload') {
        // Nested Gaussian bell rings + smooth cream sphere
        for (let r = 0; r < 3; r++) {
          ctx.beginPath();
          ctx.ellipse(0, 8 - r * 12, 44 - r * 9, 14 - r * 2, Math.sin(angle) * 0.25, 0, Math.PI * 2);
          ctx.strokeStyle = r === 1 ? navy : mid;
          ctx.lineWidth = r === 1 ? 1.5 : 1;
          ctx.stroke();
        }
        const sg = ctx.createRadialGradient(-8, -14, 3, 0, -4, 24);
        sg.addColorStop(0, isDark ? '#F2EFE9' : '#FFFFFF');
        sg.addColorStop(1, isDark ? '#43587A' : '#CFC3B2');
        ctx.beginPath();
        ctx.arc(0, -4, 20, 0, Math.PI * 2);
        ctx.fillStyle = sg;
        ctx.fill();
      } else if (kind === 'ctgan' || kind === 'generate') {
        // Dual orbiting generator/discriminator rings + central dark prism
        ctx.save();
        ctx.rotate(angle * 0.7);
        ctx.beginPath();
        ctx.ellipse(0, 0, 48, 17, 0.35, 0, Math.PI * 2);
        ctx.strokeStyle = navy;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate(-angle * 0.55);
        ctx.beginPath();
        ctx.ellipse(0, 0, 44, 15, -0.5, 0, Math.PI * 2);
        ctx.strokeStyle = mid;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();

        const sz = 24;
        ctx.beginPath();
        ctx.moveTo(0, -sz * 1.15);
        ctx.lineTo(sz, 0);
        ctx.lineTo(0, sz * 1.15);
        ctx.lineTo(-sz, 0);
        ctx.closePath();
        ctx.fillStyle = navy;
        ctx.fill();
      } else if (kind === 'tvae') {
        // Hourglass encoder-latent-decoder geometric structure
        const pinch = 10 + Math.sin(angle) * 2;
        ctx.beginPath();
        ctx.moveTo(-36, -30);
        ctx.lineTo(36, -30);
        ctx.lineTo(pinch, 0);
        ctx.lineTo(36, 30);
        ctx.lineTo(-36, 30);
        ctx.lineTo(-pinch, 0);
        ctx.closePath();
        ctx.fillStyle = isDark ? 'rgba(242,239,233,0.14)' : '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = navy;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // Latent core pearl
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fillStyle = blush;
        ctx.fill();
        ctx.strokeStyle = navy;
        ctx.stroke();
      } else if (kind === 'smote') {
        // Triangle interpolation between minority points
        const pts = [
          { x: -34, y: 20 },
          { x: 34, y: 16 },
          { x: Math.sin(angle * 0.6) * 14, y: -28 },
        ];
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        ctx.lineTo(pts[1].x, pts[1].y);
        ctx.lineTo(pts[2].x, pts[2].y);
        ctx.closePath();
        ctx.fillStyle = isDark ? 'rgba(183,167,155,0.2)' : 'rgba(222,203,192,0.45)';
        ctx.fill();
        ctx.strokeStyle = navy;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Interpolated new point
        const ix = (pts[0].x + pts[1].x + pts[2].x) / 3;
        const iy = (pts[0].y + pts[1].y + pts[2].y) / 3;
        pts.forEach((p) => {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
          ctx.fillStyle = mid;
          ctx.fill();
        });
        ctx.beginPath();
        ctx.arc(ix, iy, 8, 0, Math.PI * 2);
        ctx.fillStyle = navy;
        ctx.fill();
      } else if (kind === 'stats' || kind === 'evaluate') {
        // 3D stepped bar columns
        const bars = [0.46, 0.72, 0.96, 0.62, 0.8];
        bars.forEach((b, i) => {
          const bw = 13;
          const x = -38 + i * 17;
          const bh = (b + Math.sin(angle + i * 0.6) * 0.08) * 56;
          ctx.fillStyle = i === 2 ? navy : i % 2 === 0 ? mid : blush;
          ctx.beginPath();
          ctx.roundRect(x, 28 - bh, bw, bh, 3);
          ctx.fill();
        });
      } else if (kind === 'privacy') {
        // Concentric protective glass shield rings + calm center pearl
        ctx.beginPath();
        ctx.arc(0, 0, 38, 0, Math.PI * 2);
        ctx.strokeStyle = isDark ? 'rgba(242,239,233,0.28)' : 'rgba(23,36,58,0.2)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 26, angle, angle + Math.PI * 1.45);
        ctx.strokeStyle = navy;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fillStyle = navy;
        ctx.fill();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [kind, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="block w-full rounded-lg"
      aria-hidden="true"
    />
  );
}
