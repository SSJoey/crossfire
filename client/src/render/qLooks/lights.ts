import * as THREE from 'three';
import { groundY } from '../ground';

interface Held {
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  age: number;
}

interface Flash {
  t: number;
  dur: number;
  peak: number;
}

/**
 * Stage H3v: four point lights made once (a changing light count recompiles every shader). Two are
 * held by the youngest zones, two take turns flashing. Off on Low.
 */
export class LookLights {
  readonly group = new THREE.Group();
  private readonly lights = Array.from({ length: 4 }, () => new THREE.PointLight(0xffffff, 0, 16, 2));
  private readonly held: Held[] = Array.from({ length: 2 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    color: 0,
    intensity: 0,
    age: Infinity,
  }));
  private readonly flashes: Flash[] = Array.from({ length: 2 }, () => ({ t: 0, dur: 0, peak: 0 }));
  private next = 0;

  constructor() {
    this.group.add(...this.lights);
  }

  /** Switching changes the scene's light count, so only a tier change calls this. */
  setEnabled(on: boolean): void {
    this.group.visible = on;
  }

  /** Starts a frame's `long` calls. */
  begin(): void {
    for (const h of this.held) h.age = Infinity;
  }

  /** A zone asks for a held light this frame; the two youngest get one. */
  long(x: number, y: number, z: number, color: number, intensity: number, age: number): void {
    const [a, b] = this.held as [Held, Held];
    const slot = a.age >= b.age ? a : b;
    if (age >= slot.age) return;
    slot.x = x;
    slot.y = y + groundY(x, z);
    slot.z = z;
    slot.color = color;
    slot.intensity = intensity;
    slot.age = age;
  }

  flash(x: number, y: number, z: number, color: number, peak: number, dur: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.flashes.length;
    const f = this.flashes[i]!;
    f.t = 0;
    f.dur = dur;
    f.peak = peak;
    const l = this.lights[2 + i]!;
    l.position.set(x, y + groundY(x, z), z);
    l.color.setHex(color);
    l.intensity = peak;
  }

  /** Applies the frame's held lights and decays the flashes. */
  end(dt: number): void {
    for (let i = 0; i < 2; i++) {
      const h = this.held[i]!;
      const l = this.lights[i]!;
      if (h.age === Infinity) {
        l.intensity = 0;
        continue;
      }
      l.position.set(h.x, h.y, h.z);
      l.color.setHex(h.color);
      l.intensity = h.intensity;
    }
    for (let i = 0; i < 2; i++) {
      const f = this.flashes[i]!;
      f.t += dt;
      this.lights[2 + i]!.intensity = f.t < f.dur ? f.peak * (1 - f.t / f.dur) : 0;
    }
  }

  clear(): void {
    for (const f of this.flashes) f.dur = 0;
    for (const l of this.lights) l.intensity = 0;
  }
}
