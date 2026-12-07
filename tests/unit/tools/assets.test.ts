import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { beforeAll, describe, expect, it } from 'vitest';
import { HERO_IDS, HEROES } from '@crossfire/shared/heroes';
import { ENEMY_KINDS } from '@crossfire/shared/types';
import { HERO_CLIPS, MODEL_FILES, SKELETON_CLIPS } from '../../../client/src/render/clips';

/**
 * Checks the committed output of tools/assets.mjs (client/public/models/), so it runs on a
 * fresh clone without the git-ignored KayKit sources. The manifest records the source sizes.
 */
const OUT = join(import.meta.dirname, '../../../client/public/models');
// Stage 2c.2: all eight heroes have a file (the client loads only the playable ones until 2c.3).
const HERO_FILES = HERO_IDS.map((id) => MODEL_FILES.heroes[id]);
/** One skeleton file per enemy kind (stage 1e.2). */
const ENEMY_FILES = [...new Set(ENEMY_KINDS.map((k) => MODEL_FILES.enemies[k]))];
/** Every character file: the eight heroes and the nine skeleton kinds (stage 3i). */
const CHARACTERS = [...HERO_FILES, ...ENEMY_FILES];
/** Every file the client loads. */
const ALL_FILES = [...CHARACTERS, MODEL_FILES.heroAnims, MODEL_FILES.skeletonAnims];

type Box = [number[], number[]];

interface Manifest {
  models: Record<
    string,
    {
      source: string;
      sourceBytes: number;
      bytes: number;
      clips: string[];
      /** Character files only: what the body-part merge did. */
      merge?: {
        /** Parts removed before merging (unused props), with their triangle count. */
        dropped: string[];
        /** Props (not body parts) that stay on the model. */
        keptProps: string[];
        /** Weapon props added from separate files (stage 1e.2), with the bone each is bound to. */
        attached?: { part: string; bone: string }[];
        droppedTriangles: number;
        partsBefore: number;
        drawCallsAfter: number;
        trianglesBefore: number;
        trianglesAfter: number;
        /** Bind-pose bounds of the whole character before and after merging. */
        boxBefore: Box;
        boxAfter: Box;
      };
    }
  >;
}

let io: NodeIO;
let manifest: Manifest;

beforeAll(async () => {
  await MeshoptDecoder.ready;
  io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
  });
  manifest = JSON.parse(readFileSync(join(OUT, 'manifest.json'), 'utf8')) as Manifest;
});

async function read(file: string) {
  return io.read(join(OUT, file));
}

describe('KayKit asset pipeline output', () => {
  it('writes every model file the client loads', () => {
    for (const f of ALL_FILES) expect(existsSync(join(OUT, f)), f).toBe(true);
  });

  it('character files hold mesh and skeleton but no clips', async () => {
    for (const f of CHARACTERS) {
      const root = (await read(f)).getRoot();
      expect(root.listMeshes().length, f).toBeGreaterThan(0);
      expect(root.listSkins().length, f).toBe(1);
      expect(root.listAnimations().length, f).toBe(0);
    }
  });

  it('each character is one skinned mesh with one draw call per material', async () => {
    const limits: [string, number][] = [
      // Stage 2c.2: a prop attached from its own file brings its own material (Surge, Brand).
      ...HERO_FILES.map((f): [string, number] => [f, 2]),
      // Stage 3h: the Rogue skeleton's hood and cape bring a second material of their own.
      ...ENEMY_FILES.map((f): [string, number] => [
        f,
        f.includes('Archer') || f.includes('Assassin') ? 3 : 2,
      ]),
    ];
    for (const [f, maxDrawCalls] of limits) {
      const root = (await read(f)).getRoot();
      const meshNodes = root.listNodes().filter((n) => n.getMesh());
      expect(meshNodes.length, f).toBe(1);
      expect(meshNodes[0]!.getSkin(), f).toBeTruthy();
      const prims = meshNodes[0]!.getMesh()!.listPrimitives();
      expect(prims.length, f).toBeLessThanOrEqual(maxDrawCalls);
      const mats = new Set(prims.map((p) => p.getMaterial()));
      expect(mats.size, f).toBe(prims.length);
      expect(manifest.models[f]!.merge!.drawCallsAfter, f).toBe(prims.length);
    }
  });

  it('the merge keeps every triangle and the same bind-pose shape', () => {
    for (const f of CHARACTERS) {
      const m = manifest.models[f]!.merge!;
      expect(m.partsBefore, f).toBeGreaterThan(m.drawCallsAfter);
      expect(m.trianglesAfter, f).toBe(m.trianglesBefore);
      for (let k = 0; k < 2; k++)
        for (let a = 0; a < 3; a++)
          expect(m.boxAfter[k]![a]!, `${f} box`).toBeCloseTo(m.boxBefore[k]![a]!, 3);
    }
  });

  it('Ember holds only the staff: the wand and both spellbooks are dropped', () => {
    const m = manifest.models[MODEL_FILES.heroes.ember]!.merge!;
    expect([...m.dropped].sort()).toEqual(['1H_Wand', 'Spellbook', 'Spellbook_open']);
    expect(m.droppedTriangles).toBeGreaterThan(0);
    // The staff, hat and cape stay: 12 parts minus the 3 dropped props.
    expect(m.partsBefore).toBe(9);
    expect(manifest.models[MODEL_FILES.enemies.rusher]!.merge!.dropped).toEqual([]);
  });

  it('each hero keeps exactly its props from shared/heroes.ts (NOTES.md 2026-11-09, 1b.2 default 1)', () => {
    const dropped: Record<string, string[]> = {
      ember: ['1H_Wand', 'Spellbook', 'Spellbook_open'],
      bastion: ['1H_Sword_Offhand', '2H_Sword', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield'],
      tide: ['2H_Crossbow', 'Knife', 'Knife_Offhand', 'Throwable'],
      gale: ['1H_Crossbow', '2H_Crossbow', 'Throwable'],
      // Stage 2c.2 (NOTES.md 2026-11-15, 2c planning answers 2 and 3).
      brand: ['2H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Mug'],
      quarry: ['1H_Crossbow', 'Knife', 'Knife_Offhand', 'Throwable'],
      surge: [
        '1H_Sword_Offhand',
        '2H_Sword',
        '1H_Sword',
        'Badge_Shield',
        'Rectangle_Shield',
        'Round_Shield',
        'Spike_Shield',
      ],
      zephyr: ['2H_Staff', 'Spellbook'],
    };
    for (const id of HERO_IDS) {
      const m = manifest.models[MODEL_FILES.heroes[id]]!;
      expect(m.source, id).toBe(`adventurers/${HEROES[id].model}.glb`);
      expect([...m.merge!.dropped].sort(), id).toEqual([...dropped[id]!].sort());
      expect(m.merge!.droppedTriangles, id).toBeGreaterThan(0);
      // Kept props are recorded by the pipeline and must be the hero's props, nothing more.
      expect([...m.merge!.keptProps].sort(), id).toEqual([...HEROES[id].props].sort());
    }
  });

  it('Surge and Brand carry props attached from their own files (stage 2c.2)', () => {
    const attached = (id: 'surge' | 'brand') => manifest.models[MODEL_FILES.heroes[id]]!.merge!.attached;
    expect(attached('surge')).toEqual([{ part: 'axe_2handed', bone: 'handslot.r' }]);
    expect(attached('brand')).toEqual([{ part: 'shield_spikes', bone: 'handslot.l' }]);
    for (const id of ['ember', 'bastion', 'tide', 'gale', 'quarry', 'zephyr'] as const)
      expect(manifest.models[MODEL_FILES.heroes[id]]!.merge!.attached, id).toBeUndefined();
  });

  it('every hero model has the rig the shared hero clips were made for (stage 2c.2)', async () => {
    const jointNames = async (f: string) =>
      (await read(f))
        .getRoot()
        .listSkins()[0]!
        .listJoints()
        .map((j) => j.getName());
    const rig = manifest.models[MODEL_FILES.heroAnims]!.source;
    const ref = HERO_FILES.find((f) => manifest.models[f]!.source === rig)!;
    const want = await jointNames(ref);
    expect(want.length).toBeGreaterThan(10);
    for (const f of HERO_FILES) expect(await jointNames(f), f).toEqual(want);
  });

  it('each skeleton kind has its own model and weapons on its hand bones (NOTES.md 2026-11-11, 1e.2)', () => {
    const expected: Record<string, { source: string; attached: { part: string; bone: string }[] }> = {
      rusher: {
        source: 'skeletons/Skeleton_Minion.glb',
        attached: [{ part: 'Skeleton_Blade', bone: 'handslot.r' }],
      },
      brute: {
        source: 'skeletons/Skeleton_Warrior.glb',
        attached: [
          { part: 'Skeleton_Axe', bone: 'handslot.r' },
          { part: 'Skeleton_Shield_Small_A', bone: 'handslot.l' },
        ],
      },
      ranged: {
        source: 'skeletons/Skeleton_Mage.glb',
        attached: [{ part: 'Skeleton_Staff', bone: 'handslot.r' }],
      },
      boss: {
        source: 'skeletons/Skeleton_Warrior.glb',
        attached: [
          { part: 'Skeleton_Axe', bone: 'handslot.r' },
          { part: 'Skeleton_Shield_Large_A', bone: 'handslot.l' },
        ],
      },
      // Stage 3h (NOTES.md 2026-11-29, "Stage 3h planning").
      shield: {
        source: 'skeletons/Skeleton_Minion.glb',
        attached: [
          { part: 'Skeleton_Blade', bone: 'handslot.r' },
          { part: 'Skeleton_Shield_Large_B', bone: 'handslot.l' },
        ],
      },
      archer: {
        source: 'skeletons/Skeleton_Rogue.glb',
        attached: [{ part: 'Skeleton_Crossbow', bone: 'handslot.r' }],
      },
      assassin: {
        source: 'skeletons/Skeleton_Rogue.glb',
        attached: [
          { part: 'Skeleton_Blade', bone: 'handslot.r' },
          { part: 'Skeleton_Blade', bone: 'handslot.l' },
        ],
      },
      // Stage 3i (NOTES.md 2026-11-30, "Stage 3i planning").
      revenant: {
        source: 'skeletons/Skeleton_Warrior.glb',
        attached: [{ part: 'Skeleton_Blade', bone: 'handslot.r' }],
      },
      priest: {
        source: 'skeletons/Skeleton_Mage.glb',
        attached: [{ part: 'Skeleton_Staff', bone: 'handslot.r' }],
      },
    };
    expected.mortarMage = expected.ranged!;
    // Stage M1: the Mortar Mage shares the Mage's file until M2 (its own tinted one).
    expect(ENEMY_FILES.length).toBe(ENEMY_KINDS.length - 1);
    for (const k of ENEMY_KINDS) {
      const m = manifest.models[MODEL_FILES.enemies[k]]!;
      expect(m.source, k).toBe(expected[k]!.source);
      expect(m.merge!.attached, k).toEqual(expected[k]!.attached);
      // Attached weapons are props the merge kept (bound rigidly to their bone).
      for (const a of expected[k]!.attached) expect(m.merge!.keptProps, k).toContain(a.part);
    }
  });

  it('every vertex is bound to a real joint with weights summing to 1', async () => {
    for (const f of CHARACTERS) {
      const root = (await read(f)).getRoot();
      const joints = root.listSkins()[0]!.listJoints().length;
      const prim = root.listMeshes()[0]!.listPrimitives()[0]!;
      const J = prim.getAttribute('JOINTS_0')!;
      const W = prim.getAttribute('WEIGHTS_0')!;
      const j: number[] = [];
      const w: number[] = [];
      for (let i = 0; i < J.getCount(); i++) {
        J.getElement(i, j);
        W.getElement(i, w);
        const sum = w.reduce((s, x) => s + x, 0);
        expect(Math.abs(sum - 1), `${f} vertex ${i} weights`).toBeLessThan(0.02);
        for (let c = 0; c < 4; c++) if (w[c]! > 0) expect(j[c]!, `${f} vertex ${i}`).toBeLessThan(joints);
      }
    }
  });

  it('each rig has one shared animation file with exactly the kept clips and no meshes', async () => {
    const cases: [string, readonly string[]][] = [
      [MODEL_FILES.heroAnims, HERO_CLIPS],
      [MODEL_FILES.skeletonAnims, SKELETON_CLIPS],
    ];
    for (const [f, clips] of cases) {
      const root = (await read(f)).getRoot();
      expect(root.listMeshes().length, f).toBe(0);
      const names = root.listAnimations().map((a) => a.getName());
      expect([...names].sort(), f).toEqual([...clips].sort());
    }
  });

  it('the hero clips include the five the new heroes use (stage 2c.2, JCCJ 2026-11-15)', () => {
    for (const c of [
      '1H_Melee_Attack_Slice_Diagonal',
      '2H_Ranged_Shoot',
      '2H_Melee_Attack_Slice',
      '2H_Melee_Attack_Chop',
      'Spellcast_Long',
    ])
      expect(HERO_CLIPS, c).toContain(c);
  });

  it('every clip the client plays exists in the output', () => {
    const all = Object.values(manifest.models).flatMap((m) => m.clips);
    for (const c of [...HERO_CLIPS, ...SKELETON_CLIPS]) expect(all, c).toContain(c);
  });

  it('geometry is compressed and every output is smaller than its source', async () => {
    for (const [file, m] of Object.entries(manifest.models)) {
      const bytes = statSync(join(OUT, file)).size;
      expect(bytes, file).toBe(m.bytes);
      expect(bytes, file).toBeLessThan(m.sourceBytes);
    }
    const used = (await read(MODEL_FILES.heroes.ember))
      .getRoot()
      .listExtensionsUsed()
      .map((e) => e.extensionName);
    expect(used).toContain('EXT_meshopt_compression');
  });

  it('the whole model set stays small enough for a quick join on Wi-Fi', () => {
    // Stage 2c.2 (JCCJ, 2026-11-15): 2 MB -> 3 MB for the eight heroes and their clips.
    // Stage 3h (JCCJ, 2026-11-29): 3 MB -> 3.5 MB for the three new skeletons and their clips.
    const total = ALL_FILES.reduce((n, f) => n + statSync(join(OUT, f)).size, 0);
    expect(total).toBeLessThan(3_500_000);
  });
});
