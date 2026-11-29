import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { HEROES, HERO_IDS, type HeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_KINDS, type EnemyKind } from '@crossfire/shared/types';
import { HERO_HEIGHT, MODEL_FILES } from './clips';
import { applyTint } from './tint';

export interface ModelSet {
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
  /** Uniform scale that gives the model its target height. */
  scale: number;
}

export interface Models {
  heroes: Record<HeroId, ModelSet>;
  /** One skeleton per enemy kind (stage 1e.2). */
  enemies: Record<EnemyKind, ModelSet>;
  /** Stage 3a: the citadel (green castle) and its ruin, static meshes at their source size. */
  citadel: { castle: THREE.Group; ruin: THREE.Group };
  /** Stage 3c: the Three gates wall: a straight piece and a gate tower, at their source size. */
  walls: { wall: THREE.Group; tower: THREE.Group };
  /** Stage 3d: the sentry turret's crossbow, a static mesh at its source size. */
  sentry: THREE.Group;
  /** Stage 3h: the archer's arrow, a static mesh at its source size. */
  arrow: THREE.Group;
}

function heightScale(root: THREE.Object3D, target: number): number {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const h = box.max.y - box.min.y;
  return h > 0.05 && h < 500 ? target / h : 1;
}

/** Recolours the eye glow (the KayKit `Glow` material) of one kind's model (stage 1e.2). */
function tintEyes(root: THREE.Object3D, hex: number): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats as THREE.MeshStandardMaterial[]) {
      if (m.name === 'Glow' && m.emissive) m.emissive.setHex(hex);
    }
  });
}

function prepare(scene: THREE.Group): void {
  scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      // Skinned meshes animate outside their bind-pose bounds.
      o.frustumCulled = false;
    }
  });
}

/** Loads the slimmed KayKit models (see tools/assets.mjs). */
export async function loadModels(onProgress: (fraction: number) => void): Promise<Models> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const heroFiles = HERO_IDS.map((id) => MODEL_FILES.heroes[id]);
  const enemyFiles = ENEMY_KINDS.map((k) => MODEL_FILES.enemies[k]);
  const files = [
    ...heroFiles,
    MODEL_FILES.heroAnims,
    MODEL_FILES.skeletonAnims,
    ...enemyFiles,
    MODEL_FILES.citadel,
    MODEL_FILES.citadelRuin,
    MODEL_FILES.wall,
    MODEL_FILES.tower,
    MODEL_FILES.sentry,
    MODEL_FILES.enemyArrow,
  ];
  let done = 0;
  const loaded = await Promise.all(
    files.map(async (f) => {
      const g = await loader.loadAsync(`/models/${f}`);
      onProgress(++done / files.length);
      return g;
    }),
  );
  const n = HERO_IDS.length;
  const heroAnims = loaded[n]!;
  const skelAnims = loaded[n + 1]!;
  const heroes = {} as Record<HeroId, ModelSet>;
  HERO_IDS.forEach((id, i) => {
    const scene = loaded[i]!.scene;
    prepare(scene);
    // Tide's, Quarry's, Surge's and Zephyr's tints: each hero file has its own materials (Surge's
    // attached axe has a second one, tinted too), so tinting them once is enough.
    const tint = HEROES[id].tint;
    if (tint !== null) applyTint(scene, tint);
    heroes[id] = { scene, clips: heroAnims.animations, scale: heightScale(scene, HERO_HEIGHT[id]) };
  });
  const k = TUNING.client.enemies;
  const enemies = {} as Record<EnemyKind, ModelSet>;
  ENEMY_KINDS.forEach((kind, i) => {
    const scene = loaded[n + 2 + i]!.scene;
    prepare(scene);
    // Stage 3h: the assassin's dark red; stage 3i: the revenant and the priest (own files, own materials).
    const tint = k.tints[kind];
    if (tint !== undefined) applyTint(scene, tint);
    const eyes = k.eyes[kind];
    if (eyes !== null) tintEyes(scene, eyes);
    enemies[kind] = { scene, clips: skelAnims.animations, scale: heightScale(scene, k.height[kind]) };
  });
  const castle = loaded[n + 2 + ENEMY_KINDS.length]!.scene;
  const ruin = loaded[n + 3 + ENEMY_KINDS.length]!.scene;
  const wall = loaded[n + 4 + ENEMY_KINDS.length]!.scene;
  const tower = loaded[n + 5 + ENEMY_KINDS.length]!.scene;
  const sentry = loaded[n + 6 + ENEMY_KINDS.length]!.scene;
  const arrow = loaded[n + 7 + ENEMY_KINDS.length]!.scene;
  for (const g of [castle, ruin])
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
    });
  return { heroes, enemies, citadel: { castle, ruin }, walls: { wall, tower }, sentry, arrow };
}
