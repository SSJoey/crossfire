import { plateauRamps } from '@crossfire/shared/rules/plateau';
import type { MapLayout } from '@crossfire/shared/rules/maps';
import { TUNING } from '@crossfire/shared/tuning';
import { pulse } from './alerts';

/**
 * Stage 3l (NOTES.md 2026-12-01, "JCCJ's decisions for 3l" 5 and "Stage 3l planning"): the
 * minimap, about 180 px in the bottom right, above the controls list, in both camera modes. It
 * shows the wall, The Coil's rock rows, the roads, the props and the citadel (a static layer,
 * drawn once per layout on its own canvas), and the heroes, enemies and flares (redrawn about 10
 * times a second on a canvas above it). It is turned like the screen: the camera looks toward −z,
 * so +x is right and +z is down. Drawn through `MinimapCtx`, a slice of the 2D canvas context.
 */

const MM = TUNING.client.minimap;

/** The parts of `CanvasRenderingContext2D` the minimap uses. */
export interface MinimapCtx {
  fillStyle: string | object;
  strokeStyle: string | object;
  lineWidth: number;
  globalAlpha: number;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(): void;
  fill(): void;
}

export interface MinimapHero {
  x: number;
  z: number;
  color: number;
  me: boolean;
  standing: boolean;
}

/**
 * One update's units. The game reuses these objects and arrays; the counts (when given) say how
 * many entries are live, so nothing is allocated per update.
 */
export interface MinimapFrame {
  heroes: MinimapHero[];
  enemies: { x: number; z: number }[];
  flares: { x: number; z: number; color: number }[];
  heroCount?: number;
  enemyCount?: number;
  flareCount?: number;
  /** The citadel's health, 0–1 (1 with no citadel). */
  citadelFrac: number;
  /** Stage P1b (point 10): hits on the citadel continue, so its disc pulses red. */
  citadelHit?: boolean;
  /** Stage P1b: the client clock (s), for the pulses. */
  timeSec?: number;
  /** Stage 9: where the hold point stands (absent: the map centre) and the next site, once announced. */
  hold?: { x: number; z: number };
  nextHold?: { x: number; z: number } | null;
  /** Stage P1b (point 13): crate places and the pings of new ones (`age` 0..1). */
  crates?: { x: number; z: number }[];
  crateCount?: number;
  pings?: { x: number; z: number; age: number }[];
  pingCount?: number;
}

/** How far from the centre the minimap reaches (m): the wall (or the ring) plus a margin. */
export function minimapExtent(m: MapLayout): number {
  return (m.wall ? m.wall.circumradius : m.ring.radius) + MM.marginM;
}

/** A world point on a minimap `size` px across that shows ±`extent` m (written into `out`). */
export function toMinimap(
  x: number,
  z: number,
  extent: number,
  size: number,
  out: { px: number; py: number },
): void {
  const k = size / 2 / extent;
  out.px = size / 2 + x * k;
  out.py = size / 2 + z * k;
}

const TAU = Math.PI * 2;
const cssCache = new Map<number, string>();
function css(hex: number): string {
  let s = cssCache.get(hex);
  if (!s) {
    s = `#${hex.toString(16).padStart(6, '0')}`;
    cssCache.set(hex, s);
  }
  return s;
}

export class Minimap {
  /** How many times the static layer was drawn (read by tests). */
  builds = 0;
  private layout: MapLayout | null = null;
  private dirty = false;
  private extent = 1;
  private readonly p = { px: 0, py: 0 };
  private readonly q = { px: 0, py: 0 };

  constructor(readonly size: number = MM.sizePx) {}

  /** The rocks drawn in the static layer (The Coil's rows; 0 elsewhere). */
  get rocks(): number {
    return this.layout?.barriers.length ?? 0;
  }

  setLayout(m: MapLayout): void {
    if (m === this.layout) return;
    this.layout = m;
    this.extent = minimapExtent(m);
    this.dirty = true;
  }

  /** A hero's dot radius (px): mine is larger. */
  dotRadius(me: boolean): number {
    return me ? MM.meDotPx : MM.heroDotPx;
  }

  /** Draws the static layer when the layout changed, then this update's units. */
  draw(staticCtx: MinimapCtx, ctx: MinimapCtx, f: MinimapFrame): void {
    if (!this.layout) return;
    if (this.dirty) {
      this.drawStatic(staticCtx, this.layout);
      this.dirty = false;
      this.builds++;
    }
    this.drawUnits(ctx, f);
  }

  private at(x: number, z: number, out = this.p): { px: number; py: number } {
    toMinimap(x, z, this.extent, this.size, out);
    return out;
  }

  private disc(ctx: MinimapCtx, x: number, z: number, rPx: number): void {
    const p = this.at(x, z);
    ctx.beginPath();
    ctx.arc(p.px, p.py, rPx, 0, TAU);
    ctx.fill();
  }

  /**
   * Stage 6a: the disc and its ramps. Stage 6b2 (NOTES.md "Stage 6b2 planning"): in the sand top's
   * colour, the ramps in the ramp's; the outline and chevrons come after the roads.
   */
  private drawPlateau(ctx: MinimapCtx, k: number): void {
    const P = TUNING.maps.plateau;
    ctx.fillStyle = MM.plateauTop;
    this.disc(ctx, 0, 0, P.radius * k);
    ctx.strokeStyle = MM.plateauRamp;
    ctx.lineWidth = P.rampWidth * k;
    ctx.beginPath();
    for (const r of plateauRamps()) {
      const a = this.at(r.along.x, r.along.z, this.p);
      ctx.moveTo(a.px, a.py);
      for (const q of [r.turn, r.top]) {
        const b = this.at(q.x, q.z, this.q);
        ctx.lineTo(b.px, b.py);
      }
    }
    ctx.stroke();
  }

  /** Stage 6b2: the cliff's outline between the ramps, and one chevron up each ramp. */
  private drawPlateauMarks(ctx: MinimapCtx, k: number): void {
    const P = TUNING.maps.plateau;
    const c = this.at(0, 0, this.p);
    const cx = c.px;
    const cy = c.py;
    const angles = P.rampAnglesDeg.map((a) => (a * Math.PI) / 180).sort((a, b) => a - b);
    const gap = Math.asin(Math.min(1, P.rampWidth / 2 / P.radius));
    ctx.strokeStyle = MM.plateauCliff;
    ctx.lineWidth = Math.max(1.5, 0.8 * k);
    for (let i = 0; i < angles.length; i++) {
      const a0 = angles[i]! + gap;
      const a1 = (i + 1 < angles.length ? angles[i + 1]! : angles[0]! + TAU) - gap;
      ctx.beginPath();
      ctx.arc(cx, cy, P.radius * k, a0, a1);
      ctx.stroke();
    }
    // Up the foot leg, at its middle: the way the ramp climbs.
    ctx.strokeStyle = MM.plateauChevron;
    ctx.lineWidth = Math.max(1, 0.5 * k);
    const s = Math.max(2.5, P.rampWidth * 0.35 * k);
    for (const r of plateauRamps()) {
      const l = r.along;
      const m = this.at(l.x + (l.dx * l.len) / 2, l.z + (l.dz * l.len) / 2, this.p);
      // dx, dz on the map are the world's (+x right, +z down).
      ctx.beginPath();
      ctx.moveTo(m.px - l.dx * s - l.dz * s, m.py - l.dz * s + l.dx * s);
      ctx.lineTo(m.px + l.dx * s, m.py + l.dz * s);
      ctx.lineTo(m.px - l.dx * s + l.dz * s, m.py - l.dz * s - l.dx * s);
      ctx.stroke();
    }
  }

  private drawStatic(ctx: MinimapCtx, m: MapLayout): void {
    const S = this.size;
    const k = S / 2 / this.extent;
    ctx.clearRect(0, 0, S, S);
    ctx.globalAlpha = 1;
    ctx.fillStyle = MM.background;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2, 0, TAU);
    ctx.fill();
    // The playable ground: inside the wall, or the ring.
    ctx.fillStyle = MM.ground;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, (m.wall ? m.wall.apothem : m.ring.radius) * k, 0, TAU);
    ctx.fill();
    // Stage 6a: the Plateau's raised ground.
    if (m.id === 'plateau') this.drawPlateau(ctx, k);
    // The roads.
    const net = m.network;
    if (net) {
      ctx.strokeStyle = MM.road;
      ctx.lineWidth = Math.max(1, 1.6 * k);
      ctx.beginPath();
      for (let r = 0; r < net.from.length; r++) {
        const a = this.at(net.x[net.from[r]!]!, net.z[net.from[r]!]!, this.p);
        const b = this.at(net.x[net.to[r]!]!, net.z[net.to[r]!]!, this.q);
        ctx.moveTo(a.px, a.py);
        ctx.lineTo(b.px, b.py);
      }
      ctx.stroke();
    }
    if (m.id === 'plateau') this.drawPlateauMarks(ctx, k);
    // The wall and its towers, The Coil's rows, the props.
    ctx.fillStyle = MM.wall;
    for (const o of m.walls) this.disc(ctx, o.x, o.z, Math.max(1, o.r * k));
    // Stage 8: The Spiral's sealed walls.
    for (const o of m.enemySolids ?? [])
      if (o.kind === 'sealed') this.disc(ctx, o.x, o.z, Math.max(0.8, o.r * k));
    ctx.fillStyle = MM.rock;
    for (const o of m.barriers) this.disc(ctx, o.x, o.z, Math.max(0.8, o.r * k));
    for (const o of m.props) this.disc(ctx, o.x, o.z, Math.max(1, o.r * k));
  }

  private drawUnits(ctx: MinimapCtx, f: MinimapFrame): void {
    const S = this.size;
    const m = this.layout!;
    const k = S / 2 / this.extent;
    ctx.clearRect(0, 0, S, S);
    ctx.globalAlpha = 1;
    // The citadel (or the hold platform), dimmed as it loses health.
    ctx.fillStyle = MM.citadel;
    ctx.globalAlpha = m.citadel ? 0.35 + 0.65 * Math.max(0, Math.min(1, f.citadelFrac)) : 0.5;
    const hx = f.hold?.x ?? 0;
    const hz = f.hold?.z ?? 0;
    this.disc(ctx, hx, hz, Math.max(2, m.ring.holdRadius * k));
    ctx.globalAlpha = 1;
    // Stage 9: the announced next site, a pulsing ring.
    if (f.nextHold) {
      const q = this.at(f.nextHold.x, f.nextHold.z);
      ctx.strokeStyle = MM.nextHoldColor;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.5 + 0.5 * pulse(f.timeSec ?? 0, MM.pulseSec);
      ctx.beginPath();
      ctx.arc(q.px, q.py, MM.nextHoldPx, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Stage P1b: red while hits on the citadel continue.
    if (f.citadelHit) {
      ctx.fillStyle = MM.hitColor;
      ctx.globalAlpha = 0.25 + 0.6 * pulse(f.timeSec ?? 0, MM.pulseSec);
      this.disc(ctx, hx, hz, Math.max(2, m.ring.holdRadius * k));
      ctx.globalAlpha = 1;
    }
    // Flares under the units.
    const nf = f.flareCount ?? f.flares.length;
    for (let i = 0; i < nf; i++) {
      const fl = f.flares[i]!;
      const p = this.at(fl.x, fl.z);
      ctx.strokeStyle = css(fl.color);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.px, p.py, MM.flarePx, 0, TAU);
      ctx.stroke();
    }
    // Stage P1b: crates (a gold square, dark outline) and the ping of a new one, under the units.
    const nc = f.crateCount ?? f.crates?.length ?? 0;
    const half = MM.cratePx / 2;
    for (let i = 0; i < nc; i++) {
      const c = f.crates![i]!;
      const p = this.at(c.x, c.z);
      ctx.fillStyle = MM.crateColor;
      ctx.fillRect(p.px - half, p.py - half, MM.cratePx, MM.cratePx);
      ctx.strokeStyle = MM.crateEdge;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.px - half, p.py - half);
      ctx.lineTo(p.px + half, p.py - half);
      ctx.lineTo(p.px + half, p.py + half);
      ctx.lineTo(p.px - half, p.py + half);
      ctx.lineTo(p.px - half, p.py - half);
      ctx.stroke();
    }
    const np = f.pingCount ?? f.pings?.length ?? 0;
    for (let i = 0; i < np; i++) {
      const g = f.pings![i]!;
      const p = this.at(g.x, g.z);
      ctx.strokeStyle = MM.crateColor;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 1 - g.age;
      ctx.beginPath();
      ctx.arc(p.px, p.py, half + (MM.pingPx - half) * g.age, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = MM.enemyColor;
    const ne = f.enemyCount ?? f.enemies.length;
    for (let i = 0; i < ne; i++) {
      const e = f.enemies[i]!;
      this.disc(ctx, e.x, e.z, MM.enemyDotPx);
    }
    const nh = f.heroCount ?? f.heroes.length;
    for (let i = 0; i < nh; i++) {
      const h = f.heroes[i]!;
      if (h.me) continue;
      ctx.globalAlpha = h.standing ? 1 : 0.45;
      // A white edge, so a red player's dot never reads as an enemy's.
      const p = this.at(h.x, h.z);
      ctx.fillStyle = css(h.color);
      ctx.beginPath();
      ctx.arc(p.px, p.py, this.dotRadius(false), 0, TAU);
      ctx.fill();
      ctx.strokeStyle = MM.heroEdge;
      ctx.lineWidth = 1;
      ctx.stroke();
      if (!h.standing) this.cross(ctx, p.px, p.py, f.timeSec ?? 0);
    }
    ctx.globalAlpha = 1;
    // My hero last, on top, with a gold edge.
    for (let i = 0; i < nh; i++) {
      const h = f.heroes[i]!;
      if (!h.me) continue;
      const p = this.at(h.x, h.z);
      ctx.fillStyle = css(h.color);
      ctx.beginPath();
      ctx.arc(p.px, p.py, this.dotRadius(true), 0, TAU);
      ctx.fill();
      ctx.strokeStyle = MM.meEdge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (!h.standing) this.cross(ctx, p.px, p.py, f.timeSec ?? 0);
    }
  }

  /** Stage P1b (point 11): a pulsing red cross over a downed hero's dot. */
  private cross(ctx: MinimapCtx, px: number, py: number, timeSec: number): void {
    const r = MM.crossPx * (1 + 0.5 * pulse(timeSec, MM.pulseSec));
    ctx.globalAlpha = 1;
    ctx.strokeStyle = MM.crossColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - r, py);
    ctx.lineTo(px + r, py);
    ctx.moveTo(px, py - r);
    ctx.lineTo(px, py + r);
    ctx.stroke();
  }
}
