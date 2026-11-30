import { useEffect, useRef } from "react";

/**
 * Мелкий падающий снег поверх фона приложения.
 *
 * Слой рисуется на canvas, а не сотней DOM-узлов: 46 снежинок в React-разметке
 * заставляли бы пересчитывать layout каждый кадр. Клики слой не перехватывает
 * (`pointer-events-none`), модальные окна лежат выше (`z-50` против `z-40`),
 * поэтому снег не мешает ни вводу в поля, ни работе в диалогах.
 *
 * Снежинки белые с холодной тенью: фон зимней темы почти белый, и без тени
 * белое на белом просто не видно. Крупные рисуются шестилучевой звёздочкой,
 * мелкие — точкой (на 1–2 px лучи сливаются в кашу).
 *
 * Анимация уважает `prefers-reduced-motion` и встаёт на паузу, когда окно
 * скрыто, — иначе Electron жжёт CPU в фоне.
 */

interface Flake {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  phase: number;
  spin: number;
  spinSpeed: number;
  alpha: number;
  star: boolean;
}

export default function Snowfall({ count = 34 }: { count?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    let raf = 0;
    let last = 0;

    const makeFlake = (spreadVertically: boolean): Flake => {
      const r = 1.4 + Math.random() * 2.6;
      return {
        x: Math.random() * width,
        y: spreadVertically ? Math.random() * height : -6 - Math.random() * 40,
        r,
        speed: 16 + r * 12 + Math.random() * 18,
        drift: 5 + Math.random() * 13,
        phase: Math.random() * Math.PI * 2,
        spin: Math.random() * Math.PI,
        spinSpeed: (Math.random() - 0.5) * 0.7,
        alpha: 0.34 + Math.random() * 0.3,
        star: r > 2.6,
      };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!flakes.length) flakes = Array.from({ length: count }, () => makeFlake(true));
      else flakes.forEach((f) => {
        f.x = Math.min(f.x, width);
        f.y = Math.min(f.y, height);
      });
    };

    const drawFlake = (f: Flake) => {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.spin);
      ctx.globalAlpha = f.alpha;
      // Фон зимней темы почти белый, поэтому чисто белая снежинка на нём пропадает.
      // Рисуем дважды: холодный контур шире, поверх — белая заливка.
      ctx.lineCap = "round";
      const path = () => {
        ctx.beginPath();
        if (f.star) {
          for (let i = 0; i < 3; i += 1) {
            const a = (Math.PI / 3) * i;
            const dx = Math.cos(a) * f.r;
            const dy = Math.sin(a) * f.r;
            ctx.moveTo(dx, dy);
            ctx.lineTo(-dx, -dy);
          }
        } else {
          ctx.arc(0, 0, f.r * 0.66, 0, Math.PI * 2);
        }
      };

      path();
      ctx.strokeStyle = "rgba(126, 156, 198, 0.38)";
      ctx.lineWidth = Math.max(1.5, f.r * 0.66);
      ctx.stroke();

      path();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.97)";
      ctx.lineWidth = Math.max(0.8, f.r * 0.3);
      ctx.stroke();
      if (!f.star) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.97)";
        ctx.fill();
      }
      ctx.restore();
    };

    const tick = (ts: number) => {
      raf = requestAnimationFrame(tick);
      const dt = last ? Math.min((ts - last) / 1000, 0.05) : 0.016;
      last = ts;
      ctx.clearRect(0, 0, width, height);
      flakes.forEach((f) => {
        f.y += f.speed * dt;
        f.phase += dt * 0.9;
        f.x += Math.sin(f.phase) * f.drift * dt;
        f.spin += f.spinSpeed * dt;
        if (f.y - f.r > height) {
          f.y = -f.r * 2 - Math.random() * 20;
          f.x = Math.random() * width;
        }
        if (f.x < -12) f.x = width + 12;
        if (f.x > width + 12) f.x = -12;
        drawFlake(f);
      });
    };

    const start = () => {
      if (raf) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      if (!raf) return;
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    resize();
    start();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stop();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [count]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-snowfall=""
      className="pointer-events-none fixed inset-0 z-40 h-full w-full"
    />
  );
}
