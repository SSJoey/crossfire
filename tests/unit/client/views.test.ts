import { describe, expect, it } from 'vitest';
import { KindViews, ViewRegistry } from '../../../client/src/render/views';

interface FakeView {
  n: number;
  visible: boolean;
  dying: boolean;
}

function registry(max: number) {
  let made = 0;
  const log: string[] = [];
  const reg = new ViewRegistry<FakeView>(() => ({ n: made++, visible: false, dying: false }), {
    max,
    onShow: (v) => {
      v.visible = true;
      v.dying = false;
      log.push(`show ${v.n}`);
    },
    onHide: (v) => {
      v.visible = false;
      log.push(`hide ${v.n}`);
    },
    onDie: (v) => {
      v.dying = true;
      log.push(`die ${v.n}`);
    },
  });
  return { reg, log, made: () => made };
}

describe('pooled entity views', () => {
  it('shows a view for a new id and returns the same view for the same id', () => {
    const { reg } = registry(10);
    const a = reg.acquire('1')!;
    expect(a.visible).toBe(true);
    expect(reg.acquire('1')).toBe(a);
    expect(reg.get('1')).toBe(a);
    expect(reg.activeCount).toBe(1);
  });

  it('a killed view plays its death, then goes back to the pool and is reused', () => {
    const { reg, made } = registry(10);
    const a = reg.acquire('1')!;
    reg.kill('1', 3);
    expect(a.dying).toBe(true);
    expect(a.visible).toBe(true);
    expect(reg.get('1')).toBeUndefined();
    expect(reg.dyingCount).toBe(1);
    reg.update(2.9);
    expect(a.visible).toBe(true);
    reg.update(0.2);
    expect(a.visible).toBe(false);
    expect(reg.dyingCount).toBe(0);
    const b = reg.acquire('2')!;
    expect(b).toBe(a);
    expect(b.dying).toBe(false);
    expect(made()).toBe(1);
  });

  it('release hides at once (back to the lobby) without a death', () => {
    const { reg, log } = registry(10);
    reg.acquire('1');
    reg.release('1');
    expect(log).toEqual(['show 0', 'hide 0']);
    expect(reg.activeCount).toBe(0);
  });

  it('never creates more views than its maximum; it recycles the oldest dying view first', () => {
    const { reg, made } = registry(3);
    reg.acquire('a');
    reg.acquire('b');
    reg.acquire('c');
    reg.kill('a', 3);
    reg.update(0.1);
    reg.kill('b', 3);
    const d = reg.acquire('d');
    expect(d).toBeDefined();
    expect(d!.n).toBe(0);
    expect(made()).toBe(3);
    reg.acquire('e');
    expect(made()).toBe(3);
    // Every view is live now: no more room.
    expect(reg.acquire('f')).toBeNull();
  });

  it('releaseAll empties everything', () => {
    const { reg } = registry(5);
    reg.acquire('1');
    reg.acquire('2');
    reg.kill('2', 3);
    reg.releaseAll();
    expect(reg.activeCount).toBe(0);
    expect(reg.dyingCount).toBe(0);
  });

  it('a churn of spawns and kills keeps the pool bounded', () => {
    const { reg, made } = registry(20);
    for (let i = 0; i < 1000; i++) {
      reg.acquire(String(i));
      if (i >= 10) reg.kill(String(i - 10), 1);
      reg.update(0.05);
    }
    expect(made()).toBeLessThanOrEqual(20);
  });
});

describe('per-kind enemy views (1e.2)', () => {
  type Kind = 'a' | 'b';
  function kinds() {
    const made: Record<Kind, number> = { a: 0, b: 0 };
    const views = new KindViews<Kind, FakeView & { kind: Kind }>(['a', 'b'], (kind) => ({
      create: () => ({ n: made[kind]++, visible: false, dying: false, kind }),
      max: kind === 'a' ? 3 : 1,
      onShow: (v) => {
        v.visible = true;
        v.dying = false;
      },
      onHide: (v) => {
        v.visible = false;
      },
      onDie: (v) => {
        v.dying = true;
      },
    }));
    return { views, made };
  }

  it('takes each id from its own kind’s pool and keeps it there', () => {
    const { views, made } = kinds();
    const a = views.acquire('1', 'a')!;
    const b = views.acquire('2', 'b')!;
    expect(a.kind).toBe('a');
    expect(b.kind).toBe('b');
    expect(views.get('1')).toBe(a);
    // Same id again (even with another kind on a bad patch): the same view.
    expect(views.acquire('1', 'b')).toBe(a);
    expect(made).toEqual({ a: 1, b: 1 });
    expect(views.activeCount).toBe(2);
  });

  it('respects each kind’s own pool size', () => {
    const { views } = kinds();
    expect(views.acquire('1', 'b')).not.toBeNull();
    expect(views.acquire('2', 'b')).toBeNull();
    expect(views.acquire('3', 'a')).not.toBeNull();
  });

  it('kills and releases across kinds, and frees the id', () => {
    const { views } = kinds();
    const b = views.acquire('1', 'b')!;
    views.kill('1', 1);
    expect(b.dying).toBe(true);
    expect(views.get('1')).toBeUndefined();
    expect(views.dyingCount).toBe(1);
    views.update(1.5);
    expect(b.visible).toBe(false);
    // The freed view serves the next b.
    expect(views.acquire('2', 'b')).toBe(b);
    views.release('2');
    expect(views.activeCount).toBe(0);
  });

  it('visits every active and dying view of every kind', () => {
    const { views } = kinds();
    views.acquire('1', 'a');
    views.acquire('2', 'b');
    views.acquire('3', 'a');
    views.kill('3', 2);
    const active: string[] = [];
    views.forEachActive((v, id) => active.push(`${id}${v.kind}`));
    expect(active.sort()).toEqual(['1a', '2b']);
    let dying = 0;
    views.forEachDying(() => dying++);
    expect(dying).toBe(1);
  });

  it('releaseAll clears every kind', () => {
    const { views } = kinds();
    views.acquire('1', 'a');
    views.acquire('2', 'b');
    views.kill('2', 3);
    views.releaseAll();
    expect(views.activeCount).toBe(0);
    expect(views.dyingCount).toBe(0);
    expect(views.get('1')).toBeUndefined();
  });
});
