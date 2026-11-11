import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { HEROES, HERO_IDS, type HeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_KINDS, type EnemyKind } from '@crossfire/shared/types';
import { MODEL_FILES } from './clips';
import { applyTint } from './tint';

/** Target heights in metres (look test). */
const HERO_HEIGHT: Readonly<Record<HeroId, number>> = { ember: 1.85, bastion: 1.85, tide: 1.8, gale: 1.8 };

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
  const files = [...heroFiles, MODEL_FILES.heroAnims, MODEL_FILES.skeletonAnims, ...enemyFiles];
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
    // Tide's blue recolour: each hero file has its own material, so tinting it once is enough.
    const tint = HEROES[id].tint;
    if (tint !== null) applyTint(scene, tint);
    heroes[id] = { scene, clips: heroAnims.animations, scale: heightScale(scene, HERO_HEIGHT[id]) };
  });
  const k = TUNING.client.enemies;
  const enemies = {} as Record<EnemyKind, ModelSet>;
  ENEMY_KINDS.forEach((kind, i) => {
    const scene = loaded[n + 2 + i]!.scene;
    prepare(scene);
    const eyes = k.eyes[kind];
    if (eyes !== null) tintEyes(scene, eyes);
    enemies[kind] = { scene, clips: skelAnims.animations, scale: heightScale(scene, k.height[kind]) };
  });
  return { heroes, enemies };
}
