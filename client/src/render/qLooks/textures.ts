import type * as THREE from 'three';
import { canvasTexture } from '../textures';
import type { LookTextures } from './types';

const TAU = Math.PI * 2;

/** Keeps what is already drawn inside a soft circle. */
function mask(g: CanvasRenderingContext2D, s: number, inner: number, outer: number): void {
  g.globalCompositeOperation = 'destination-in';
  const gr = g.createRadialGradient(s / 2, s / 2, s * inner, s / 2, s / 2, s * outer);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
  g.globalCompositeOperation = 'source-over';
}

function blobs(g: CanvasRenderingContext2D, s: number, n: number, color: string, spread: number): void {
  for (let i = 0; i < n; i++) {
    const x = s * (0.5 + (Math.random() - 0.5) * spread);
    const y = s * (0.5 + (Math.random() - 0.5) * spread);
    const r = s * (0.08 + Math.random() * 0.16);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${color},0.35)`);
    gr.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  }
}

export function lookTextures(glow: THREE.Texture, ring: THREE.Texture): LookTextures {
  const tex = (size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) =>
    canvasTexture(size, draw, false);
  const circle = (g: CanvasRenderingContext2D, c: number, r: number) => {
    g.beginPath();
    g.arc(c, c, r, 0, TAU);
    g.stroke();
  };
  return {
    glow,
    ring,
    ticks: tex(256, (g, s) => {
      const c = s / 2;
      g.strokeStyle = '#fff';
      g.lineCap = 'round';
      g.lineWidth = 4;
      circle(g, c, c * 0.94);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        g.beginPath();
        g.moveTo(c + Math.cos(a) * c * 0.8, c + Math.sin(a) * c * 0.8);
        g.lineTo(c + Math.cos(a) * c * 0.97, c + Math.sin(a) * c * 0.97);
        g.stroke();
      }
    }),
    cracks: tex(512, (g, s) => {
      const c = s / 2;
      g.lineCap = 'round';
      g.strokeStyle = '#fff';
      g.shadowColor = '#fff';
      g.shadowBlur = 8;
      const crack = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
        if (len < 16 || depth > 2) return;
        let px = x;
        let py = y;
        for (let i = 0; i < 6; i++) {
          a += (Math.random() - 0.5) * 0.6;
          const nx = px + (Math.cos(a) * len) / 6;
          const ny = py + (Math.sin(a) * len) / 6;
          g.lineWidth = w;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(nx, ny);
          g.stroke();
          px = nx;
          py = ny;
          if (i === 2 || i === 4)
            crack(px, py, a + (Math.random() < 0.5 ? -0.8 : 0.8), len * 0.45, w * 0.6, depth + 1);
        }
      };
      for (let i = 0; i < 11; i++) crack(c, c, (i / 11) * TAU + Math.random() * 0.4, c * 0.9, 5, 0);
      mask(g, s, 0.4, 0.5);
    }),
    scorch: tex(256, (g, s) => {
      blobs(g, s, 40, '255,255,255', 0.5);
      mask(g, s, 0.32, 0.5);
    }),
    spiral: tex(512, (g, s) => {
      const c = s / 2;
      g.lineCap = 'round';
      for (let arm = 0; arm < 4; arm++) {
        g.beginPath();
        for (let i = 0; i <= 80; i++) {
          const f = i / 80;
          const r = c * (0.06 + 0.92 * f);
          const a = (arm * Math.PI) / 2 + f * 3.6;
          const x = c + Math.cos(a) * r;
          const y = c + Math.sin(a) * r;
          if (i) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.lineWidth = 12;
        g.strokeStyle = 'rgba(255,255,255,0.45)';
        g.stroke();
        g.lineWidth = 4;
        g.strokeStyle = '#fff';
        g.stroke();
      }
      mask(g, s, 0.35, 0.5);
    }),
    ripple: tex(512, (g, s) => {
      const c = s / 2;
      g.strokeStyle = '#fff';
      for (let i = 1; i <= 7; i++) {
        g.globalAlpha = 0.95 - i * 0.1;
        g.lineWidth = 6 - i * 0.5;
        circle(g, c, c * (0.15 + i * 0.12));
      }
      g.globalAlpha = 1;
    }),
    wind: tex(256, (g, s) => {
      g.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        const x = Math.random() * s;
        const y = Math.random() * s;
        const len = 50 + Math.random() * 90;
        g.strokeStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.5})`;
        g.lineWidth = 2 + Math.random() * 3;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + len / 2, y + 8, x + len, y);
        g.stroke();
      }
    }),
    cloud: tex(256, (g, s) => {
      blobs(g, s, 46, '255,255,255', 0.6);
      mask(g, s, 0.3, 0.5);
    }),
    chevron: tex(128, (g, s) => {
      g.strokeStyle = '#fff';
      g.lineWidth = 16;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(s * 0.3, s * 0.15);
      g.lineTo(s * 0.72, s * 0.5);
      g.lineTo(s * 0.3, s * 0.85);
      g.stroke();
    }),
    hex: tex(256, (g, s) => {
      // Sides of length r; the pattern repeats across the dome.
      const r = s / 12;
      const w = Math.sqrt(3) * r;
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      for (let row = 0; row * r * 1.5 < s + r; row++)
        for (let col = 0; col * w < s + w; col++) {
          const cx = col * w + (row % 2 ? w / 2 : 0);
          const cy = row * r * 1.5;
          g.beginPath();
          for (let i = 0; i <= 6; i++) {
            const a = (i / 6) * TAU + Math.PI / 6;
            const x = cx + Math.cos(a) * r;
            const y = cy + Math.sin(a) * r;
            if (i) g.lineTo(x, y);
            else g.moveTo(x, y);
          }
          g.stroke();
        }
    }),
    slash: tex(128, (g, s) => {
      const gr = g.createLinearGradient(0, 0, s, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.5, 'rgba(255,255,255,1)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, s * 0.5);
      g.quadraticCurveTo(s * 0.5, s * 0.36, s, s * 0.5);
      g.quadraticCurveTo(s * 0.5, s * 0.64, 0, s * 0.5);
      g.fill();
    }),
    plus: tex(64, (g, s) => {
      g.fillStyle = '#fff';
      g.fillRect(s * 0.4, s * 0.15, s * 0.2, s * 0.7);
      g.fillRect(s * 0.15, s * 0.4, s * 0.7, s * 0.2);
    }),
  };
}
