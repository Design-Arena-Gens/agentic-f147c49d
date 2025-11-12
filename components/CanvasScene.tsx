"use client";

import { useEffect, useRef } from "react";

type Droplet = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number; // 0..1
  hue: number;
};

type Sparkle = {
  x: number;
  y: number;
  radius: number;
  phase: number;
};

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

export default function CanvasScene() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;

    let width = 0;
    let height = 0;

    const DPR = Math.min(2, window.devicePixelRatio || 1);

    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = Math.floor(rect.width);
      height = Math.floor(rect.height);
      canvas.width = Math.floor(width * DPR);
      canvas.height = Math.floor(height * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }

    const droplets: Droplet[] = [];
    const sparkles: Sparkle[] = [];

    function seededRand(seed: number) {
      // xorshift32
      let x = seed | 0;
      return () => {
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        return (x >>> 0) / 4294967296;
      };
    }

    const rand = seededRand(42);

    function initSparkles() {
      sparkles.length = 0;
      const count = 80;
      for (let i = 0; i < count; i++) {
        const x = rand() * width * 0.7;
        const y = rand() * height * 0.5;
        const radius = 0.5 + rand() * 1.8;
        sparkles.push({ x, y, radius, phase: rand() * Math.PI * 2 });
      }
    }

    function drawBackground() {
      // Teal to deep cyan sky
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, "#0f7f87"); // vibrant teal
      grad.addColorStop(1, "#073a40"); // deep cyan
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Golden sun glow from right
      const sunX = width * 0.85;
      const sunY = height * 0.25;
      const radial = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, Math.max(width, height) * 0.7);
      radial.addColorStop(0, "rgba(255, 200, 90, 0.55)");
      radial.addColorStop(1, "rgba(255, 200, 90, 0)");
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, width, height);

      // Dappled light (soft bokeh)
      for (let i = 0; i < 25; i++) {
        const r = 20 + rand() * 60;
        const x = rand() * width * 0.9;
        const y = rand() * height * 0.7;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "rgba(255, 240, 200, 0.14)");
        g.addColorStop(1, "rgba(255, 240, 200, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // City skyline silhouette
      const baseY = height * 0.85;
      ctx.save();
      ctx.translate(0, baseY);
      const buildingCount = 12;
      for (let i = 0; i < buildingCount; i++) {
        const bw = 30 + rand() * 60;
        const bh = 60 + rand() * 160;
        const bx = (i / buildingCount) * width + rand() * 20 - 10;
        ctx.fillStyle = "rgba(5, 25, 28, 0.9)";
        ctx.fillRect(bx, -bh, bw, bh);
      }
      ctx.restore();

      // Abstract leaves silhouettes at top-left
      ctx.save();
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = "#1aa58f"; // teal-green leaf tone
      for (let i = 0; i < 6; i++) {
        const lx = 20 + i * 40;
        const ly = 50 + i * 15;
        const w = 120 + i * 10;
        const h = 36 + i * 6;
        ctx.beginPath();
        ctx.ellipse(lx, ly, w, h, (i * Math.PI) / 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function spawnBottleArcAndSplash(t: number) {
      // Parametric arc (bottle trajectory)
      const arcT = (t % 8000) / 8000; // 8s loop slow-motion
      const p0 = { x: width * 0.15, y: height * 0.35 };
      const p1 = { x: width * 0.45, y: height * 0.05 };
      const p2 = { x: width * 0.7, y: height * 0.45 };

      const u = 1 - arcT;
      const bx = u * u * p0.x + 2 * u * arcT * p1.x + arcT * arcT * p2.x;
      const by = u * u * p0.y + 2 * u * arcT * p1.y + arcT * arcT * p2.y;

      // Draw the bottle as a curved capsule
      drawBottle(bx, by, arcT);

      // Impact near center-bottom triggers splash
      const impactX = width * 0.52;
      const impactY = height * 0.78;
      const dx = bx - impactX;
      const dy = by - impactY;
      const dist = Math.hypot(dx, dy);
      if (dist < 12 && droplets.length < 400) {
        // burst
        for (let i = 0; i < 120; i++) {
          const ang = -Math.PI / 2 + (rand() - 0.5) * 1.2; // upward cone
          const speed = 1.2 + rand() * 2.2;
          droplets.push({
            x: impactX + (rand() - 0.5) * 8,
            y: impactY + (rand() - 0.5) * 8,
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed - 0.2,
            radius: 1.4 + rand() * 2.2,
            life: 1,
            hue: 182 + rand() * 20 // teal-aqua range
          });
        }
      }
    }

    function drawBottle(x: number, y: number, t: number) {
      ctx.save();
      // Slow rotation
      const angle = (t * Math.PI * 2) % (Math.PI * 2);
      ctx.translate(x, y);
      ctx.rotate(angle * 0.2);

      // Bottle body
      const gradient = ctx.createLinearGradient(0, -20, 0, 20);
      gradient.addColorStop(0, "rgba(180, 240, 255, 0.15)");
      gradient.addColorStop(0.5, "rgba(60, 220, 210, 0.45)");
      gradient.addColorStop(1, "rgba(10, 60, 70, 0.6)");
      ctx.fillStyle = gradient;
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.lineWidth = 2;

      ctx.beginPath();
      ctx.moveTo(-10, -18);
      ctx.lineTo(10, -18);
      ctx.quadraticCurveTo(14, -12, 14, -6);
      ctx.lineTo(14, 12);
      ctx.quadraticCurveTo(14, 18, 8, 22);
      ctx.lineTo(-8, 22);
      ctx.quadraticCurveTo(-14, 18, -14, 12);
      ctx.lineTo(-14, -6);
      ctx.quadraticCurveTo(-14, -12, -10, -18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glass highlight
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.beginPath();
      ctx.moveTo(-6, -16);
      ctx.quadraticCurveTo(-8, 0, -6, 20);
      ctx.stroke();

      ctx.restore();
    }

    function updateAndDrawDroplets(dt: number) {
      const gravity = 0.35; // slow motion feel
      const air = 0.995;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (let i = droplets.length - 1; i >= 0; i--) {
        const d = droplets[i];
        d.vy += gravity * dt * 0.06;
        d.vx *= air;
        d.vy *= air;
        d.x += d.vx * dt * 0.12;
        d.y += d.vy * dt * 0.12;
        d.life -= 0.005 * dt;

        // floor bounce
        if (d.y > height * 0.86) {
          d.y = height * 0.86;
          d.vy = -Math.abs(d.vy) * 0.45;
          d.vx *= 0.85;
        }

        // fade and cull
        if (d.life <= 0 || d.x < -20 || d.x > width + 20 || d.y < -20 || d.y > height + 40) {
          droplets.splice(i, 1);
          continue;
        }

        const alpha = clamp(d.life, 0, 1) * 0.9;
        ctx.fillStyle = `hsla(${d.hue}, 80%, 60%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
        ctx.fill();

        // specular sparkle per droplet
        ctx.fillStyle = "rgba(255, 255, 200, 0.8)";
        ctx.beginPath();
        ctx.arc(d.x - d.radius * 0.3, d.y - d.radius * 0.3, d.radius * 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawSparkles(t: number) {
      ctx.save();
      for (const s of sparkles) {
        const blink = 0.5 + 0.5 * Math.sin(t * 0.004 + s.phase);
        const a = 0.15 + 0.4 * blink;
        ctx.fillStyle = `rgba(255, 240, 210, ${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius * (0.8 + 0.4 * blink), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawForegroundLeavesHighlights() {
      // subtle golden rim lights to imply sun-kissed leaves
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(255, 210, 120, 0.25)";
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const lx = 20 + i * 40;
        const ly = 50 + i * 15;
        const w = 120 + i * 10;
        const h = 36 + i * 6;
        ctx.beginPath();
        ctx.ellipse(lx, ly, w, h, (i * Math.PI) / 10, 0.5, 2.1);
        ctx.stroke();
      }
      ctx.restore();
    }

    let last = performance.now();

    function frame(now: number) {
      const dt = clamp((now - last) / 16.67, 0.5, 2.5); // normalize to ~60fps units
      last = now;

      drawBackground();
      drawSparkles(now);
      spawnBottleArcAndSplash(now);
      updateAndDrawDroplets(dt);
      drawForegroundLeavesHighlights();

      animationRef.current = requestAnimationFrame(frame);
    }

    function onResize() {
      resize();
      initSparkles();
    }

    onResize();
    animationRef.current = requestAnimationFrame(frame);
    window.addEventListener("resize", onResize);

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return <canvas ref={canvasRef} className="scene-canvas" aria-label="Urban dawn splash animation" />;
}
