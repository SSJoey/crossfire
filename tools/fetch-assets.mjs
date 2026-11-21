// Downloads the KayKit source models (CC0) into assets/kaykit/ at pinned commits.
// assets/ is git-ignored; run `npm run fetch-assets` once after cloning, then `npm run assets`.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export const PACKS = [
  {
    dir: 'adventurers',
    repo: 'KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0',
    commit: '672074b73ba276876a19e8816ecdc5241817ab47',
    base: 'addons/kaykit_character_pack_adventures/Characters/gltf',
    // Stage 2c.2: the Barbarian body for Brand (NOTES.md 2026-11-15, 2c planning).
    files: ['Mage.glb', 'Knight.glb', 'Rogue.glb', 'Rogue_Hooded.glb', 'Barbarian.glb'],
    // Stage 2c.2: Surge's two-handed axe and Brand's spiked shield (separate .gltf + .bin, each
    // with its own texture), into props/. tools/assets.mjs binds them to a hand bone.
    extra: {
      base: 'addons/kaykit_character_pack_adventures/Assets/gltf',
      dir: 'props',
      files: [
        ...['axe_2handed', 'shield_spikes'].flatMap((p) => [`${p}.gltf`, `${p}.bin`]),
        'barbarian_texture.png',
        'knight_texture.png',
        // Stage 3d: the sentry turret's crossbow (NOTES.md 2026-11-21, "Stage 3d planning").
        'crossbow_2handed.gltf',
        'crossbow_2handed.bin',
        'rogue_texture.png',
      ],
    },
  },
  {
    dir: 'skeletons',
    repo: 'KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0',
    commit: '15b62b9bad122f72926c10fb14d622c73819fa54',
    base: 'addons/kaykit_character_pack_skeletons/Characters/gltf',
    files: ['Skeleton_Minion.glb', 'Skeleton_Warrior.glb', 'Skeleton_Mage.glb', 'Skeleton_Rogue.glb'],
    // Stage 1e.2: weapon props (separate .gltf + .bin, sharing one texture), into weapons/.
    extra: {
      base: 'addons/kaykit_character_pack_skeletons/Assets/gltf',
      dir: 'weapons',
      files: [
        ...['Blade', 'Axe', 'Staff', 'Shield_Small_A', 'Shield_Large_A'].flatMap((w) => [
          `Skeleton_${w}.gltf`,
          `Skeleton_${w}.bin`,
        ]),
        'skeleton_texture.png',
      ],
    },
  },
  {
    // Stage 3a: the citadel (NOTES.md 2026-11-21): the green castle and the neutral ruin shown
    // after a fall. Each .gltf sits next to its .bin and the shared atlas texture (the green and
    // neutral folders hold the same hexagons_medieval.png).
    dir: 'medieval-hexagon',
    repo: 'KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0',
    commit: '84fa4e91af6a88989be7c99e0891cede11f2ca38',
    base: 'addons/kaykit_medieval_hexagon_pack/Assets/gltf/buildings',
    files: [
      'green/building_castle_green.gltf',
      'green/building_castle_green.bin',
      'green/hexagons_medieval.png',
      'neutral/building_destroyed.gltf',
      'neutral/building_destroyed.bin',
      // Stage 3c: the Three gates wall (NOTES.md 2026-11-21, "Stage 3c planning").
      'neutral/wall_straight.gltf',
      'neutral/wall_straight.bin',
      'green/building_tower_A_green.gltf',
      'green/building_tower_A_green.bin',
    ],
  },
];

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  return buf;
}

async function main() {
  for (const p of PACKS) {
    const raw = `https://raw.githubusercontent.com/${p.repo}/${p.commit}`;
    const out = join(ROOT, 'assets', 'kaykit', p.dir);
    for (const f of [...p.files.map((x) => `${p.base}/${x}`), 'LICENSE.txt']) {
      const dest = join(out, f.split('/').pop());
      if (existsSync(dest)) {
        console.log(`have ${p.dir}/${f.split('/').pop()}`);
        continue;
      }
      const buf = await download(`${raw}/${f}`, dest);
      const sha = createHash('sha256').update(buf).digest('hex').slice(0, 12);
      console.log(`got  ${p.dir}/${f.split('/').pop()} (${buf.length} bytes, sha256 ${sha})`);
    }
    if (p.extra) {
      for (const f of p.extra.files) {
        const dest = join(out, p.extra.dir, f);
        if (existsSync(dest)) {
          console.log(`have ${p.dir}/${p.extra.dir}/${f}`);
          continue;
        }
        const buf = await download(`${raw}/${p.extra.base}/${f}`, dest);
        const sha = createHash('sha256').update(buf).digest('hex').slice(0, 12);
        console.log(`got  ${p.dir}/${p.extra.dir}/${f} (${buf.length} bytes, sha256 ${sha})`);
      }
    }
    await writeFile(join(out, 'SOURCE.txt'), `https://github.com/${p.repo}/tree/${p.commit}\n`);
  }
  // Sanity check: GLB magic bytes (the stage 3a buildings are .gltf + .bin + .png).
  for (const p of PACKS)
    for (const f of p.files.filter((x) => x.endsWith('.glb'))) {
      const b = await readFile(join(ROOT, 'assets', 'kaykit', p.dir, f));
      if (b.toString('ascii', 0, 4) !== 'glTF') throw new Error(`${f} is not a GLB file`);
    }
}

await main();
