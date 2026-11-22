import { describe, expect, it } from 'vitest';
import { Sfx, type AudioCtxLike } from '../../../client/src/sound/audio';
import { SoundBank, type FetchLike, type SoundFiles } from '../../../client/src/sound/bank';

/**
 * Stage 3e: sound files. The bank fetches only when asked (the lobby), decodes once the audio
 * context exists, and plays files in turn; any sound without a decoded file plays its recipe.
 */

const FILES: SoundFiles = {
  'attack.fire': { files: ['a/fire1.ogg', 'a/fire2.ogg'], gain: 0.5 },
  crate: { files: ['a/crate.ogg'], gain: 0.8 },
};

/** A fetch stand-in: `bad` urls answer 404, `broken` ones throw; every url asked is logged. */
function fakeFetch(bad: string[] = [], broken: string[] = []) {
  const asked: string[] = [];
  const fetch: FetchLike = (url) => {
    asked.push(url);
    if (broken.some((b) => url.endsWith(b))) return Promise.reject(new Error('network'));
    const ok = !bad.some((b) => url.endsWith(b));
    // The url rides along in the bytes so the fake decoder can tell files apart.
    return Promise.resolve({ ok, arrayBuffer: () => Promise.resolve(new TextEncoder().encode(url).buffer) });
  };
  return { fetch, asked };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

/** A fake audio context that decodes (unless the file name has "undecodable") and logs sources. */
function fakeCtx() {
  const log = { buffers: [] as unknown[], oscillators: 0, starts: 0, decodes: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime: () => undefined,
    linearRampToValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
  });
  const node = () => {
    const n = {
      gain: param(),
      frequency: param(),
      Q: param(),
      pan: param(),
      type: '',
      buffer: null as unknown,
      connect(to: unknown) {
        return to;
      },
      start: () => {
        log.starts++;
        if (n.buffer && (n.buffer as { name?: string }).name)
          log.buffers.push((n.buffer as { name: string }).name);
      },
      stop: () => undefined,
    };
    return n;
  };
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    state: 'running',
    destination: {},
    createGain: () => node(),
    createOscillator: () => {
      log.oscillators++;
      return node();
    },
    createBiquadFilter: () => node(),
    createBufferSource: () => node(),
    createStereoPanner: () => node(),
    createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len), duration: 1 }),
    decodeAudioData: (b: ArrayBuffer) => {
      log.decodes++;
      const name = new TextDecoder().decode(b);
      if (name.includes('undecodable')) return Promise.reject(new Error('EncodingError'));
      return Promise.resolve({ name, duration: 0.3, getChannelData: () => new Float32Array(1) });
    },
    suspend: () => Promise.resolve(),
    resume: () => Promise.resolve(),
  };
  return { ctx, log, factory: () => ctx as unknown as AudioCtxLike };
}

describe('stage 3e: the sound bank', () => {
  it('fetches nothing until load(), then each file once (load twice is a no-op)', async () => {
    const f = fakeFetch();
    const bank = new SoundBank(FILES, f.fetch, '/sounds/');
    await flush();
    expect(f.asked).toEqual([]);
    bank.load();
    bank.load();
    await flush();
    expect(f.asked.sort()).toEqual(['/sounds/a/crate.ogg', '/sounds/a/fire1.ogg', '/sounds/a/fire2.ogg']);
  });

  it('a decoded file plays from the file, not the recipe, and counts in fromFile', async () => {
    const { log, factory } = fakeCtx();
    const bank = new SoundBank(FILES, fakeFetch().fetch, '/sounds/');
    const s = new Sfx(factory, bank);
    s.unlock();
    bank.load();
    await flush();
    await flush();
    expect(bank.stats.loaded).toBe(3);
    expect(s.play('crate')).toBe(true);
    expect(log.buffers).toEqual(['/sounds/a/crate.ogg']);
    expect(log.oscillators).toBe(0);
    expect(s.played.crate).toBe(1);
    expect(s.fromFile.crate).toBe(1);
  });

  it('bytes fetched before the first gesture are decoded on unlock', async () => {
    const { log, factory } = fakeCtx();
    const bank = new SoundBank(FILES, fakeFetch().fetch, '/sounds/');
    const s = new Sfx(factory, bank);
    bank.load();
    await flush();
    expect(log.decodes).toBe(0);
    s.unlock();
    await flush();
    expect(log.decodes).toBe(3);
    expect(s.play('crate')).toBe(true);
    expect(s.fromFile.crate).toBe(1);
  });

  it('variants go in turn', async () => {
    const { ctx, log, factory } = fakeCtx();
    const bank = new SoundBank(FILES, fakeFetch().fetch, '/sounds/');
    const s = new Sfx(factory, bank);
    s.unlock();
    bank.load();
    await flush();
    await flush();
    for (let i = 0; i < 3; i++) {
      expect(s.play('attack.fire')).toBe(true);
      ctx.currentTime += 1;
    }
    expect(log.buffers).toEqual(['/sounds/a/fire1.ogg', '/sounds/a/fire2.ogg', '/sounds/a/fire1.ogg']);
  });

  it('a 404, a network error and a decode failure each fall back to the recipe', async () => {
    const files: SoundFiles = {
      crate: { files: ['a/missing.ogg'], gain: 1 },
      gun: { files: ['a/gone.ogg'], gain: 1 },
      fuse: { files: ['a/undecodable.ogg'], gain: 1 },
    };
    const { log, factory } = fakeCtx();
    const bank = new SoundBank(files, fakeFetch(['missing.ogg'], ['gone.ogg']).fetch, '/sounds/');
    const s = new Sfx(factory, bank);
    s.unlock();
    bank.load();
    await flush();
    await flush();
    expect(bank.stats.failed).toBe(3);
    expect(bank.stats.loaded).toBe(0);
    for (const n of ['crate', 'gun', 'fuse'] as const) expect(s.play(n)).toBe(true);
    expect(log.oscillators + log.starts).toBeGreaterThan(0);
    expect(log.buffers).toEqual([]);
    expect(s.fromFile).toEqual({});
    expect(s.played).toMatchObject({ crate: 1, gun: 1, fuse: 1 });
  });

  it('before its file has loaded, a sound plays its recipe', () => {
    const { log, factory } = fakeCtx();
    const bank = new SoundBank(FILES, fakeFetch().fetch, '/sounds/');
    const s = new Sfx(factory, bank);
    s.unlock();
    bank.load();
    expect(s.play('crate')).toBe(true);
    expect(log.buffers).toEqual([]);
    expect(s.fromFile).toEqual({});
  });

  it('files keep the voice limits, and mute, pause and a hidden tab silence them', async () => {
    const { ctx, factory } = fakeCtx();
    const bank = new SoundBank(FILES, fakeFetch().fetch, '/sounds/');
    const s = new Sfx(factory, bank);
    s.unlock();
    bank.load();
    await flush();
    await flush();
    let n = 0;
    for (let i = 0; i < 20; i++) if (s.play('crate')) n++;
    expect(n).toBe(1);
    ctx.currentTime += 5;
    s.setVolume(0.7, true);
    expect(s.play('crate')).toBe(false);
    s.setVolume(0.7, false);
    s.setPaused(true);
    expect(s.play('crate')).toBe(false);
    s.setPaused(false);
    s.setHidden(true);
    expect(s.play('crate')).toBe(false);
  });

  it('without a bank the player is as before (recipes only)', () => {
    const { log, factory } = fakeCtx();
    const s = new Sfx(factory);
    s.unlock();
    expect(s.play('crate')).toBe(true);
    expect(log.buffers).toEqual([]);
    expect(s.fromFile).toEqual({});
  });
});
