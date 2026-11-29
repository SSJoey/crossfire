// Slims the KayKit source models for the browser (run `npm run fetch-assets` first).
// - Character files keep mesh + skeleton, no clips, merged into one skinned mesh
//   (one draw call per material, see merge-skinned.mjs).
// - Each rig gets one shared animation file with only the clips the game plays.
// - Geometry and animation data are compressed with EXT_meshopt_compression.
// Writes client/public/models/*.glb and manifest.json (committed).
import { readFileSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup,
  mergeDocuments,
  meshopt,
  prune,
  resample,
  unpartition,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { mergeSkinnedParts } from './merge-skinned.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets', 'kaykit');
const OUT = join(ROOT, 'client', 'public', 'models');

// Keep in sync with client/src/render/clips.ts (tests/unit/tools/assets.test.ts checks it).
const HERO_CLIPS = [
  'Idle',
  'Running_A',
  'Spellcast_Shoot',
  'Hit_A',
  'Lie_Down',
  'Lie_Idle',
  'Lie_StandUp',
  'Death_A',
  '1H_Melee_Attack_Chop',
  'Dualwield_Melee_Attack_Chop',
  '1H_Ranged_Shoot',
  'Spellcast_Raise',
  'Block',
  'Dodge_Forward',
  'Cheer',
  'Throw',
  // Stage 2c.2 (JCCJ, 2026-11-15): the new heroes' swings, shots and casts.
  '1H_Melee_Attack_Slice_Diagonal',
  '2H_Ranged_Shoot',
  '2H_Melee_Attack_Slice',
  '2H_Melee_Attack_Chop',
  'Spellcast_Long',
];
const SKELETON_CLIPS = [
  'Spawn_Ground_Skeletons',
  'Walking_D_Skeletons',
  'Idle_Combat',
  '1H_Melee_Attack_Chop',
  'Hit_A',
  'Death_A',
  // Stage 1e.2: the ranged cast, the boss slam, its heavy swing and its summon.
  'Spellcast_Shoot',
  '1H_Melee_Attack_Jump_Chop',
  '2H_Melee_Attack_Chop',
  'Spellcast_Summon',
  // Stage 3h: the archer's aim and shot, the assassin's tell and dash, the shield's block.
  '1H_Ranged_Aiming',
  '1H_Ranged_Shoot',
  'Block',
  'Dodge_Forward',
  'Block_Hit',
  // Stage 3i: the revenant's collapse and rise, the bone priest's pulse and raise.
  'Death_C_Skeletons',
  'Death_C_Skeletons_Resurrect',
  'Spellcast_Raise',
];

/**
 * Props in separate files, bound to a hand bone: the skeleton weapons (stage 1e.2, the default)
 * and the adventurer props (stage 2c.2, a job's `attachDir`).
 */
const WEAPONS = join(SRC, 'skeletons', 'weapons');
const PROPS = join(SRC, 'adventurers', 'props');
const R = 'handslot.r';
const L = 'handslot.l';

/**
 * The eight heroes (stages 1b and 2c.2) and one skeleton per enemy kind (stage 1e.2). Hero props must match `props` in
 * shared/heroes.ts (tests/unit/tools/assets.test.ts checks it): body parts (named after
 * `body`) always stay, and every prop not listed there is dropped.
 */
const JOBS = [
  // Ember holds only the staff: the KayKit Mage also carries a wand and two spellbooks.
  {
    out: 'Mage.glb',
    src: 'adventurers/Mage.glb',
    kind: 'character',
    body: 'Mage_',
    dropParts: ['1H_Wand', 'Spellbook', 'Spellbook_open'],
  },
  // Bastion: one-handed sword and the round shield.
  {
    out: 'Knight.glb',
    src: 'adventurers/Knight.glb',
    kind: 'character',
    body: 'Knight_',
    dropParts: ['1H_Sword_Offhand', '2H_Sword', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield'],
  },
  // Tide: the one-handed crossbow (the model is tinted blue at runtime).
  {
    out: 'Rogue_Hooded.glb',
    src: 'adventurers/Rogue_Hooded.glb',
    kind: 'character',
    body: 'Rogue_',
    dropParts: ['2H_Crossbow', 'Knife', 'Knife_Offhand', 'Throwable'],
  },
  // Gale: twin knives.
  {
    out: 'Rogue.glb',
    src: 'adventurers/Rogue.glb',
    kind: 'character',
    body: 'Rogue_',
    dropParts: ['1H_Crossbow', '2H_Crossbow', 'Throwable'],
  },
  // Stage 2c.2 (NOTES.md 2026-11-15, 2c planning): the new four, each in its own file.
  // Brand: the Barbarian's one-handed axe, hat and cape, plus the Knight pack's spiked shield.
  {
    out: 'Barbarian.glb',
    src: 'adventurers/Barbarian.glb',
    kind: 'character',
    body: 'Barbarian_',
    dropParts: ['2H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Mug'],
    attachDir: PROPS,
    attach: [{ part: 'shield_spikes', bone: L }],
  },
  // Quarry: the two-handed crossbow (tinted sandy at runtime, 2c.3).
  {
    out: 'Rogue_Quarry.glb',
    src: 'adventurers/Rogue.glb',
    kind: 'character',
    body: 'Rogue_',
    dropParts: ['1H_Crossbow', 'Knife', 'Knife_Offhand', 'Throwable'],
  },
  // Surge: no Knight prop, the Barbarian pack's two-handed axe instead (tinted blue, 2c.3).
  {
    out: 'Knight_Surge.glb',
    src: 'adventurers/Knight.glb',
    kind: 'character',
    body: 'Knight_',
    dropParts: [
      '1H_Sword_Offhand',
      '2H_Sword',
      '1H_Sword',
      'Badge_Shield',
      'Rectangle_Shield',
      'Round_Shield',
      'Spike_Shield',
    ],
    attachDir: PROPS,
    attach: [{ part: 'axe_2handed', bone: R }],
  },
  // Zephyr: the wand and the open spellbook (tinted pale, 2c.3).
  {
    out: 'Mage_Zephyr.glb',
    src: 'adventurers/Mage.glb',
    kind: 'character',
    body: 'Mage_',
    dropParts: ['2H_Staff', 'Spellbook'],
  },
  { out: 'hero-anims.glb', src: 'adventurers/Mage.glb', kind: 'anims', clips: HERO_CLIPS },
  // Stage 1e.2: one file per enemy kind, each with its weapons (NOTES.md 2026-11-11, 1e.2 planning).
  {
    out: 'Skeleton_Minion.glb',
    src: 'skeletons/Skeleton_Minion.glb',
    kind: 'character',
    body: 'Skeleton_Minion_',
    attach: [{ part: 'Skeleton_Blade', bone: R }],
  },
  {
    out: 'Skeleton_Warrior.glb',
    src: 'skeletons/Skeleton_Warrior.glb',
    kind: 'character',
    body: 'Skeleton_Warrior_',
    attach: [
      { part: 'Skeleton_Axe', bone: R },
      { part: 'Skeleton_Shield_Small_A', bone: L },
    ],
  },
  {
    out: 'Skeleton_Mage.glb',
    src: 'skeletons/Skeleton_Mage.glb',
    kind: 'character',
    body: 'Skeleton_Mage_',
    attach: [{ part: 'Skeleton_Staff', bone: R }],
  },
  // The boss is a Warrior in its own file, so its material can be tinted on its own.
  {
    out: 'Skeleton_Boss.glb',
    src: 'skeletons/Skeleton_Warrior.glb',
    kind: 'character',
    body: 'Skeleton_Warrior_',
    attach: [
      { part: 'Skeleton_Axe', bone: R },
      { part: 'Skeleton_Shield_Large_A', bone: L },
    ],
  },
  // Stage 3h (NOTES.md 2026-11-29, "Stage 3h planning"): the shieldbearer, archer and assassin.
  {
    out: 'Skeleton_Shield.glb',
    src: 'skeletons/Skeleton_Minion.glb',
    kind: 'character',
    body: 'Skeleton_Minion_',
    attach: [
      { part: 'Skeleton_Blade', bone: R },
      { part: 'Skeleton_Shield_Large_B', bone: L },
    ],
  },
  {
    out: 'Skeleton_Archer.glb',
    src: 'skeletons/Skeleton_Rogue.glb',
    kind: 'character',
    body: 'Skeleton_Rogue_',
    attach: [{ part: 'Skeleton_Crossbow', bone: R }],
  },
  // The assassin is a Rogue in its own file, so its material can be tinted on its own.
  {
    out: 'Skeleton_Assassin.glb',
    src: 'skeletons/Skeleton_Rogue.glb',
    kind: 'character',
    body: 'Skeleton_Rogue_',
    attach: [
      { part: 'Skeleton_Blade', bone: R },
      { part: 'Skeleton_Blade', bone: L },
    ],
  },
  // Stage 3i (NOTES.md 2026-11-30, "Stage 3i planning"): the revenant and the bone priest, each in
  // its own file so its material can be tinted on its own.
  {
    out: 'Skeleton_Revenant.glb',
    src: 'skeletons/Skeleton_Warrior.glb',
    kind: 'character',
    body: 'Skeleton_Warrior_',
    attach: [{ part: 'Skeleton_Blade', bone: R }],
  },
  {
    out: 'Skeleton_Priest.glb',
    src: 'skeletons/Skeleton_Mage.glb',
    kind: 'character',
    body: 'Skeleton_Mage_',
    attach: [{ part: 'Skeleton_Staff', bone: R }],
  },
  { out: 'skeleton-anims.glb', src: 'skeletons/Skeleton_Minion.glb', kind: 'anims', clips: SKELETON_CLIPS },
  // Stage 3h: the archer's arrow in flight (static).
  { out: 'Skeleton_Arrow.glb', src: 'skeletons/weapons/Skeleton_Arrow.gltf', kind: 'static' },
  // Stage 3a: the citadel and its ruin (KayKit Medieval Hexagon, CC0; NOTES.md 2026-11-21).
  // Static meshes: no skin, no clips; the atlas texture is embedded in the GLB.
  { out: 'Citadel.glb', src: 'medieval-hexagon/building_castle_green.gltf', kind: 'static' },
  { out: 'Citadel_Ruin.glb', src: 'medieval-hexagon/building_destroyed.gltf', kind: 'static' },
  // Stage 3c: the Three gates wall: a straight piece and the tower beside each gate.
  { out: 'Wall.glb', src: 'medieval-hexagon/wall_straight.gltf', kind: 'static' },
  { out: 'Wall_Tower.glb', src: 'medieval-hexagon/building_tower_A_green.gltf', kind: 'static' },
  // Stage 3d: the sentry turret's crossbow (KayKit Adventurers' prop, CC0), on a post drawn in code.
  { out: 'Sentry_Crossbow.glb', src: 'adventurers/props/crossbow_2handed.gltf', kind: 'static' },
];

/**
 * Copies each weapon's mesh node from its own file under the named bone. The merge then binds it
 * rigidly to that bone like the heroes' props. Returns what was attached, for the manifest.
 */
async function attachParts(io, doc, attach, file, dir = WEAPONS) {
  const root = doc.getRoot();
  for (const { part, bone } of attach) {
    const slot = root.listNodes().find((n) => n.getName() === bone);
    if (!slot) throw new Error(`${file}: no bone named ${bone}`);
    const src = await io.read(join(dir, `${part}.gltf`));
    const map = mergeDocuments(doc, src);
    const scene = map.get(src.getRoot().listScenes()[0]);
    const node = scene.listChildren().find((n) => n.getName() === part && n.getMesh());
    if (!node) throw new Error(`${part}.gltf: no mesh node named ${part}`);
    slot.addChild(node);
    scene.dispose();
  }
  // One buffer for the GLB.
  await doc.transform(unpartition());
  return attach.map(({ part, bone }) => ({ part, bone }));
}

/** Accessors referenced by nothing but the root (left behind by removed clips). */
function disposeOrphanAccessors(root) {
  for (const a of root.listAccessors()) {
    if (a.listParents().every((p) => p.propertyType === 'Root')) a.dispose();
  }
}

/** Removes a clip with its channels and samplers (Animation.dispose alone leaves them). */
function disposeClip(a) {
  for (const c of a.listChannels()) c.dispose();
  for (const s of a.listSamplers()) s.dispose();
  a.dispose();
}

/** Removes named mesh parts (unused props). Returns their triangle count. */
function dropParts(root, names, file) {
  let triangles = 0;
  for (const name of names) {
    const node = root.listNodes().find((n) => n.getName() === name && n.getMesh());
    if (!node) throw new Error(`${file}: no part named ${name}`);
    for (const p of node.getMesh().listPrimitives()) {
      const idx = p.getIndices();
      triangles += (idx ? idx.getCount() : p.getAttribute('POSITION').getCount()) / 3;
    }
    node.setMesh(null);
  }
  return triangles;
}

/**
 * Size of a source model: a .glb is one file; a .gltf (stage 3a buildings) also counts the
 * buffers and images it references, so the output can be compared with the whole source.
 */
function sourceSize(path) {
  if (!path.endsWith('.gltf')) return statSync(path).size;
  const j = JSON.parse(readFileSync(path, 'utf8'));
  const uris = [...(j.buffers ?? []), ...(j.images ?? [])]
    .map((x) => x.uri)
    .filter((u) => u && !u.startsWith('data:'));
  return statSync(path).size + uris.reduce((n, u) => n + statSync(join(dirname(path), u)).size, 0);
}

async function main() {
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

  await mkdir(OUT, { recursive: true });
  const manifest = { generatedBy: 'tools/assets.mjs', models: {} };

  for (const job of JOBS) {
    const srcPath = join(SRC, job.src);
    const doc = await io.read(srcPath);
    const root = doc.getRoot();

    let merge;
    if (job.kind === 'static') {
      for (const a of root.listAnimations()) disposeClip(a);
      disposeOrphanAccessors(root);
      await doc.transform(prune(), dedup(), weld());
    } else if (job.kind === 'character') {
      for (const a of root.listAnimations()) disposeClip(a);
      disposeOrphanAccessors(root);
      const dropped = job.dropParts ?? [];
      const droppedTriangles = dropParts(root, dropped, job.src);
      const attached = job.attach
        ? await attachParts(io, doc, job.attach, job.src, job.attachDir)
        : undefined;
      // Props left on the model (not body parts), recorded for the props check.
      const keptProps = job.body
        ? root
            .listNodes()
            .filter((n) => n.getMesh() && !n.getName().startsWith(job.body))
            .map((n) => n.getName())
        : [];
      await doc.transform(prune(), dedup());
      // Body parts and bone-attached props become one skinned mesh: fewer draw calls per unit.
      merge = {
        dropped,
        droppedTriangles,
        keptProps,
        ...(attached ? { attached } : {}),
        ...mergeSkinnedParts(doc, basename(job.out, '.glb')),
      };
      await doc.transform(prune(), weld());
    } else {
      const have = new Set(root.listAnimations().map((a) => a.getName()));
      const missing = job.clips.filter((c) => !have.has(c));
      if (missing.length) throw new Error(`${job.src} lacks clips: ${missing.join(', ')}`);
      for (const a of root.listAnimations()) if (!job.clips.includes(a.getName())) disposeClip(a);
      for (const n of root.listNodes()) {
        n.setMesh(null);
        n.setSkin(null);
      }
      for (const m of root.listMeshes()) m.dispose();
      for (const s of root.listSkins()) s.dispose();
      disposeOrphanAccessors(root);
      await doc.transform(resample(), prune({ keepLeaves: true }), dedup());
    }
    // One quantization volume for the whole character keeps a single shared skin.
    const volume = job.kind === 'character' ? 'scene' : 'mesh';
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: volume }));
    // Quantization gives the mesh an adjusted copy of its skin; drop the unused original.
    for (const s of root.listSkins()) {
      if (s.listParents().every((p) => p.propertyType === 'Root')) s.dispose();
    }
    disposeOrphanAccessors(root);

    const outPath = join(OUT, job.out);
    await io.write(outPath, doc);
    const clips = root.listAnimations().map((a) => a.getName());
    manifest.models[job.out] = {
      source: job.src,
      sourceBytes: sourceSize(srcPath),
      bytes: statSync(outPath).size,
      clips,
      ...(merge ? { merge } : {}),
    };
    const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
    console.log(
      `${basename(outPath).padEnd(20)} ${kb(sourceSize(srcPath)).padStart(8)} -> ${kb(statSync(outPath).size).padStart(7)}  ${clips.length} clips${merge ? `, ${merge.partsBefore} parts -> ${merge.drawCallsAfter} draw call(s)` : ''}`,
    );
  }
  await writeFile(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}

await main();
