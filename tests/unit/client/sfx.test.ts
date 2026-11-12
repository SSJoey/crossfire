import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { Sfx, type AudioCtxLike } from '../../../client/src/sound/audio';

/** A stand-in for AudioContext: records nodes, connections and starts. */
function fakeCtx() {
  const log = { nodes: 0, starts: 0, toMaster: 0, suspends: 0, resumes: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime: () => undefined,
    linearRampToValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
  });
  let master: unknown = null;
  const node = () => {
    log.nodes++;
    const n = {
      gain: param(),
      frequency: param(),
      Q: param(),
      pan: param(),
      type: '',
      buffer: null as unknown,
      // A real AudioNode throws "Illegal invocation" when connect loses its `this`.
      connect(this: unknown, to: unknown) {
        if (this !== n) throw new Error('connect called without its node');
        if (to === master) log.toMaster++;
        return to;
      },
      start: () => {
        log.starts++;
      },
      stop: () => undefined,
    };
    return n;
  };
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    state: 'running' as string,
    destination: {},
    createGain: () => node(),
    createOscillator: () => node(),
    createBiquadFilter: () => node(),
    createBufferSource: () => node(),
    createStereoPanner: () => node(),
    createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
    suspend: () => {
      log.suspends++;
      ctx.state = 'suspended';
      return Promise.resolve();
    },
    resume: () => {
      log.resumes++;
      ctx.state = 'running';
      return Promise.resolve();
    },
  };
  const made = { ctx, log, count: 0 };
  const factory = () => {
    made.count++;
    const c = ctx as unknown as AudioCtxLike;
    return c;
  };
  // The first gain node made is the master.
  const origGain = ctx.createGain;
  ctx.createGain = () => {
    const g = origGain();
    if (master === null) master = g;
    return g;
  };
  return { made, factory };
}

describe('the sound player (1g.2)', () => {
  it('makes nothing before the first gesture unlocks it', () => {
    const { made, factory } = fakeCtx();
    const s = new Sfx(factory);
    expect(s.play('crate')).toBe(false);
    expect(made.count).toBe(0);
    expect(s.state).toBe('none');
    s.unlock();
    s.unlock();
    expect(made.count).toBe(1);
    expect(s.state).toBe('running');
  });

  it('a sound builds nodes into the master gain and counts as played', () => {
    const { made, factory } = fakeCtx();
    const s = new Sfx(factory);
    s.unlock();
    const before = made.log.nodes;
    expect(s.play('attack.fire')).toBe(true);
    expect(made.log.nodes).toBeGreaterThan(before);
    expect(made.log.starts).toBeGreaterThan(0);
    expect(made.log.toMaster).toBeGreaterThan(0);
    expect(s.played['attack.fire']).toBe(1);
  });

  it('muted or volume 0: nothing plays', () => {
    const { factory } = fakeCtx();
    const s = new Sfx(factory);
    s.unlock();
    s.setVolume(0.7, true);
    expect(s.play('fuse')).toBe(false);
    s.setVolume(0, false);
    expect(s.play('fuse')).toBe(false);
    s.setVolume(0.7, false);
    expect(s.play('fuse')).toBe(true);
  });

  it('a sound beyond `far` from the camera is skipped; a cue without a place always plays', () => {
    const { factory } = fakeCtx();
    const s = new Sfx(factory);
    s.unlock();
    s.setListener(0, 0);
    expect(s.play('enemyDeath', TUNING.client.sound.far + 1, 0)).toBe(false);
    expect(s.play('enemyDeath', 3, 0)).toBe(true);
    expect(s.play('waveStart')).toBe(true);
  });

  it('respects each sound’s cap and gap', () => {
    const { made, factory } = fakeCtx();
    const s = new Sfx(factory);
    s.unlock();
    let n = 0;
    for (let i = 0; i < 50; i++) if (s.play('enemyHit', 1, 1)) n++;
    expect(n).toBe(1); // same instant: the gap stops the rest
    made.ctx.currentTime += 0.05;
    expect(s.play('enemyHit', 1, 1)).toBe(true);
  });

  it('hidden tab: suspended; visible again: resumed', () => {
    const { made, factory } = fakeCtx();
    const s = new Sfx(factory);
    s.unlock();
    s.setHidden(true);
    expect(made.log.suspends).toBe(1);
    expect(s.play('crate')).toBe(false);
    s.setHidden(false);
    expect(made.log.resumes).toBeGreaterThan(0);
    expect(s.play('crate')).toBe(true);
  });

  it('paused: nothing new plays', () => {
    const { factory } = fakeCtx();
    const s = new Sfx(factory);
    s.unlock();
    s.setPaused(true);
    expect(s.play('gun')).toBe(false);
    s.setPaused(false);
    expect(s.play('gun')).toBe(true);
  });

  it('no Web Audio in this browser: silent, no errors', () => {
    const s = new Sfx(() => null);
    s.unlock();
    expect(s.state).toBe('none');
    expect(s.play('crate')).toBe(false);
  });
});
